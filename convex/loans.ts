import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Doc } from "./_generated/dataModel";
import type { QueryCtx } from "./_generated/server";
import { mutation, query } from "./_generated/server";
import {
  assertCanCancelPendingLoan,
  assertCanManageLoanDecision,
  assertCanViewLoan,
  requireAdmin,
  requireUser,
} from "./lib/auth";
import {
  buildRequestIdempotencyKey,
  canTransitionLoanStatus,
  getTodayUtcIso,
  MAX_PENDING_REQUESTS_PER_BORROWER,
  sanitizeOptionalNote,
  validateLoanDateRange,
} from "./lib/loanRules";

async function enrichLoans(ctx: QueryCtx, loans: Doc<"loans">[]) {
  const toolIds = [...new Set(loans.map((l) => l.toolId))];
  const userIds = [
    ...new Set(loans.flatMap((l) => [l.ownerId, l.borrowerId])),
  ];

  const [tools, users, eventsPerLoan] = await Promise.all([
    Promise.all(toolIds.map((id) => ctx.db.get(id))),
    Promise.all(userIds.map((id) => ctx.db.get(id))),
    Promise.all(
      loans.map((loan) =>
        ctx.db
          .query("automationEvents")
          .withIndex("by_loan_and_created_at", (q) => q.eq("loanId", loan._id))
          .order("desc")
          .take(5)
      )
    ),
  ]);

  const toolById = new Map(
    tools.filter((t): t is Doc<"tools"> => t !== null).map((t) => [t._id, t])
  );
  const userById = new Map(
    users.filter((u): u is Doc<"users"> => u !== null).map((u) => [u._id, u])
  );

  return loans.map((loan, idx) => {
    const tool = toolById.get(loan.toolId);
    const owner = userById.get(loan.ownerId);
    const borrower = userById.get(loan.borrowerId);
    const recentAutomation = eventsPerLoan[idx].map((ev) => ({
      _id: ev._id,
      workflow: ev.workflow,
      eventType: ev.eventType,
      status: ev.status,
      summary: ev.summary,
      createdAt: ev.createdAt,
    }));

    return {
      _id: loan._id,
      toolId: loan.toolId,
      toolName: tool?.name ?? "Archived Tool",
      toolCategory: tool?.category ?? "other",
      toolIsArchived: tool?.isArchived ?? true,
      ownerDisplayName: owner?.displayName ?? "Neighbor",
      ownerIsTrustedLender: owner?.isTrustedLender ?? false,
      borrowerDisplayName: borrower?.displayName ?? "Neighbor",
      startDate: loan.startDate,
      endDate: loan.endDate,
      note: loan.note,
      decisionNote: loan.decisionNote,
      status: loan.status,
      createdAt: loan.createdAt,
      updatedAt: loan.updatedAt,
      recentAutomation,
    };
  });
}

export const requestBorrow = mutation({
  args: {
    toolId: v.id("tools"),
    startDate: v.string(),
    endDate: v.string(),
    note: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const borrower = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.isArchived) {
      throw new ConvexError("TOOL_NOT_FOUND");
    }

    if (tool.ownerId === borrower._id) {
      throw new ConvexError("CANNOT_BORROW_OWN_TOOL");
    }

    const dateCheck = validateLoanDateRange(
      args.startDate,
      args.endDate,
      getTodayUtcIso()
    );
    if (!dateCheck.ok) {
      throw new ConvexError(dateCheck.error);
    }

    const noteCheck = sanitizeOptionalNote(args.note, 240);
    if (!noteCheck.ok) {
      throw new ConvexError(noteCheck.error);
    }

    // Binary availability invariant: at most one active approved loan per tool.
    const activeApproved = await ctx.db
      .query("loans")
      .withIndex("by_tool_and_status", (q) =>
        q.eq("toolId", tool._id).eq("status", "approved")
      )
      .first();
    if (activeApproved) {
      throw new ConvexError("TOOL_CURRENTLY_ON_LOAN");
    }

    // Prevent duplicate pending requests by the same borrower for the same tool.
    const existingForTool = await ctx.db
      .query("loans")
      .withIndex("by_borrower_and_tool", (q) =>
        q.eq("borrowerId", borrower._id).eq("toolId", tool._id)
      )
      .collect();
    if (existingForTool.some((l) => l.status === "pending")) {
      throw new ConvexError("DUPLICATE_PENDING_REQUEST");
    }

    // Per-user open pending request quota.
    const borrowerLoans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", borrower._id))
      .collect();
    const openPendingCount = borrowerLoans.filter(
      (l) => l.status === "pending"
    ).length;
    if (openPendingCount >= MAX_PENDING_REQUESTS_PER_BORROWER) {
      throw new ConvexError(
        `You can have at most ${MAX_PENDING_REQUESTS_PER_BORROWER} open pending requests.`
      );
    }

    const now = Date.now();
    const loanId = await ctx.db.insert("loans", {
      toolId: tool._id,
      ownerId: tool.ownerId,
      borrowerId: borrower._id,
      startDate: args.startDate,
      endDate: args.endDate,
      note: noteCheck.value,
      status: "pending",
      version: 1,
      createdAt: now,
      updatedAt: now,
    });

    const owner = await ctx.db.get(tool.ownerId);
    await ctx.scheduler.runAfter(0, internal.webhooks.notifyLoanEvent, {
      idempotencyKey: buildRequestIdempotencyKey(loanId, "request_created", 1),
      loanId,
      eventType: "request_created",
      toolName: tool.name,
      status: "pending",
      startDate: args.startDate,
      endDate: args.endDate,
      recipientRole: "lender",
      recipientDisplayName: owner?.displayName ?? "Neighbor",
      actorDisplayName: borrower.displayName,
    });

    return loanId;
  },
});

export const respondToRequest = mutation({
  args: {
    loanId: v.id("loans"),
    decision: v.union(v.literal("approved"), v.literal("declined")),
  },
  handler: async (ctx, args) => {
    const owner = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("LOAN_NOT_FOUND");
    }

    assertCanManageLoanDecision(owner, loan);

    if (!canTransitionLoanStatus(loan.status, args.decision)) {
      throw new ConvexError("INVALID_LOAN_TRANSITION");
    }

    const tool = await ctx.db.get(loan.toolId);
    if (args.decision === "approved") {
      if (!tool || tool.isArchived) {
        throw new ConvexError("TOOL_NOT_FOUND");
      }
      const existingApproved = await ctx.db
        .query("loans")
        .withIndex("by_tool_and_status", (q) =>
          q.eq("toolId", loan.toolId).eq("status", "approved")
        )
        .first();
      if (existingApproved) {
        throw new ConvexError("TOOL_CURRENTLY_ON_LOAN");
      }
    }

    const nextVersion = loan.version + 1;
    await ctx.db.patch(loan._id, {
      status: args.decision,
      version: nextVersion,
      updatedAt: Date.now(),
    });

    const borrower = await ctx.db.get(loan.borrowerId);
    const eventType =
      args.decision === "approved" ? "request_approved" : "request_declined";

    await ctx.scheduler.runAfter(0, internal.webhooks.notifyLoanEvent, {
      idempotencyKey: buildRequestIdempotencyKey(
        loan._id,
        eventType,
        nextVersion
      ),
      loanId: loan._id,
      eventType,
      toolName: tool?.name ?? "Tool",
      status: args.decision,
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipientRole: "borrower",
      recipientDisplayName: borrower?.displayName ?? "Neighbor",
      actorDisplayName: owner.displayName,
    });

    return { ok: true };
  },
});

export const cancelRequest = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const actor = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("LOAN_NOT_FOUND");
    }

    assertCanCancelPendingLoan(actor, loan);

    if (!canTransitionLoanStatus(loan.status, "cancelled")) {
      throw new ConvexError("INVALID_LOAN_TRANSITION");
    }

    const nextVersion = loan.version + 1;
    await ctx.db.patch(loan._id, {
      status: "cancelled",
      decisionNote: "Cancelled by borrower",
      version: nextVersion,
      updatedAt: Date.now(),
    });

    const [tool, owner] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.ownerId),
    ]);

    await ctx.scheduler.runAfter(0, internal.webhooks.notifyLoanEvent, {
      idempotencyKey: buildRequestIdempotencyKey(
        loan._id,
        "request_cancelled",
        nextVersion
      ),
      loanId: loan._id,
      eventType: "request_cancelled",
      toolName: tool?.name ?? "Tool",
      status: "cancelled",
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipientRole: "lender",
      recipientDisplayName: owner?.displayName ?? "Neighbor",
      actorDisplayName: actor.displayName,
    });

    return { ok: true };
  },
});

export const markReturned = mutation({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const owner = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("LOAN_NOT_FOUND");
    }

    assertCanManageLoanDecision(owner, loan);

    if (!canTransitionLoanStatus(loan.status, "returned")) {
      throw new ConvexError("INVALID_LOAN_TRANSITION");
    }

    const nextVersion = loan.version + 1;
    await ctx.db.patch(loan._id, {
      status: "returned",
      version: nextVersion,
      updatedAt: Date.now(),
    });

    const [tool, borrower] = await Promise.all([
      ctx.db.get(loan.toolId),
      ctx.db.get(loan.borrowerId),
    ]);

    await ctx.scheduler.runAfter(0, internal.webhooks.notifyLoanEvent, {
      idempotencyKey: buildRequestIdempotencyKey(
        loan._id,
        "loan_returned",
        nextVersion
      ),
      loanId: loan._id,
      eventType: "loan_returned",
      toolName: tool?.name ?? "Tool",
      status: "returned",
      startDate: loan.startDate,
      endDate: loan.endDate,
      recipientRole: "borrower",
      recipientDisplayName: borrower?.displayName ?? "Neighbor",
      actorDisplayName: owner.displayName,
    });

    return { ok: true };
  },
});

export const listMyRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_borrower", (q) => q.eq("borrowerId", user._id))
      .collect();
    loans.sort((a, b) => b.createdAt - a.createdAt);
    return await enrichLoans(ctx, loans);
  },
});

export const listIncomingRequests = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);
    const loans = await ctx.db
      .query("loans")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    loans.sort((a, b) => b.createdAt - a.createdAt);
    return await enrichLoans(ctx, loans);
  },
});

export const getLoanAutomationEvents = query({
  args: {
    loanId: v.id("loans"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const loan = await ctx.db.get(args.loanId);
    if (!loan) {
      throw new ConvexError("LOAN_NOT_FOUND");
    }
    assertCanViewLoan(user, loan);

    return await ctx.db
      .query("automationEvents")
      .withIndex("by_loan_and_created_at", (q) => q.eq("loanId", loan._id))
      .order("desc")
      .take(10);
  },
});

// ======================== ADMIN-ONLY FUNCTIONS ========================

export const listAllLoansAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const loans = await ctx.db.query("loans").take(300);
    loans.sort((a, b) => b.createdAt - a.createdAt);
    return await enrichLoans(ctx, loans);
  },
});

export const listAllUsersAdmin = query({
  args: {},
  handler: async (ctx) => {
    await requireAdmin(ctx);
    const users = await ctx.db.query("users").take(200);
    return users
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((u) => ({
        _id: u._id,
        displayName: u.displayName,
        role: u.role,
        isTrustedLender: u.isTrustedLender,
        createdAt: u.createdAt,
      }));
  },
});

export const setTrustedLender = mutation({
  args: {
    targetUserId: v.id("users"),
    isTrustedLender: v.boolean(),
  },
  handler: async (ctx, args) => {
    await requireAdmin(ctx);
    const target = await ctx.db.get(args.targetUserId);
    if (!target) {
      throw new ConvexError("USER_NOT_FOUND");
    }
    await ctx.db.patch(target._id, {
      isTrustedLender: args.isTrustedLender,
    });
    return { ok: true };
  },
});
