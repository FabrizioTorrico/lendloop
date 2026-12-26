import { ConvexError, v } from "convex/values";
import { internal } from "./_generated/api";
import type { Id } from "./_generated/dataModel";
import { mutation, query } from "./_generated/server";
import {
  assertCanArchiveTool,
  assertCanEditTool,
  requireUser,
} from "./lib/auth";
import {
  buildRequestIdempotencyKey,
  MAX_ACTIVE_TOOLS_PER_USER,
  projectPublicTool,
  validateToolInput,
} from "./lib/loanRules";
import { toolCategoryValidator, toolConditionValidator } from "./schema";

/**
 * Public read-only query for anonymous visitors on `/`.
 * Enforces strict data minimization: returns ONLY `{ _id, name, category }`
 * for active tools that do not have an approved loan. Zero owner info.
 */
export const listPublicAvailable = query({
  args: {},
  handler: async (ctx) => {
    const [activeTools, approvedLoans] = await Promise.all([
      ctx.db
        .query("tools")
        .withIndex("by_archived_and_category", (q) => q.eq("isArchived", false))
        .take(200),
      ctx.db
        .query("loans")
        .withIndex("by_status_and_end_date", (q) => q.eq("status", "approved"))
        .take(500),
    ]);

    const onLoanToolIds = new Set<Id<"tools">>(
      approvedLoans.map((loan) => loan.toolId)
    );

    return activeTools
      .filter((tool) => !onLoanToolIds.has(tool._id))
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((tool) => projectPublicTool(tool));
  },
});

/**
 * Authenticated browse query with optional category filter.
 * Includes availability status, owner display name, and Trusted Lender badge.
 * Never returns email addresses or Clerk IDs.
 */
export const listAuthenticated = query({
  args: {
    category: v.optional(toolCategoryValidator),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);

    const [tools, approvedLoans] = await Promise.all([
      args.category
        ? ctx.db
            .query("tools")
            .withIndex("by_archived_and_category", (q) =>
              q.eq("isArchived", false).eq("category", args.category!)
            )
            .take(200)
        : ctx.db
            .query("tools")
            .withIndex("by_archived_and_category", (q) =>
              q.eq("isArchived", false)
            )
            .take(200),
      ctx.db
        .query("loans")
        .withIndex("by_status_and_end_date", (q) => q.eq("status", "approved"))
        .take(500),
    ]);

    const onLoanToolIds = new Set<Id<"tools">>(
      approvedLoans.map((loan) => loan.toolId)
    );

    const uniqueOwnerIds = [...new Set(tools.map((t) => t.ownerId))];
    const owners = await Promise.all(uniqueOwnerIds.map((id) => ctx.db.get(id)));
    const ownerById = new Map(
      owners.filter((o): o is NonNullable<typeof o> => o !== null).map((o) => [o._id, o])
    );

    return tools
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((tool) => {
        const owner = ownerById.get(tool.ownerId);
        return {
          _id: tool._id,
          name: tool.name,
          category: tool.category,
          condition: tool.condition,
          description: tool.description,
          createdAt: tool.createdAt,
          availabilityStatus: onLoanToolIds.has(tool._id)
            ? ("on_loan" as const)
            : ("available" as const),
          ownerDisplayName: owner?.displayName ?? "Neighbor",
          ownerIsTrustedLender: owner?.isTrustedLender ?? false,
          isOwnTool: tool.ownerId === user._id,
        };
      });
  },
});

export const listMyListings = query({
  args: {},
  handler: async (ctx) => {
    const user = await requireUser(ctx);

    const [myTools, approvedLoans] = await Promise.all([
      ctx.db
        .query("tools")
        .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
        .collect(),
      ctx.db
        .query("loans")
        .withIndex("by_status_and_end_date", (q) => q.eq("status", "approved"))
        .take(500),
    ]);

    const onLoanToolIds = new Set<Id<"tools">>(
      approvedLoans.map((loan) => loan.toolId)
    );

    return myTools
      .filter((t) => !t.isArchived)
      .sort((a, b) => b.createdAt - a.createdAt)
      .map((tool) => ({
        _id: tool._id,
        name: tool.name,
        category: tool.category,
        condition: tool.condition,
        description: tool.description,
        createdAt: tool.createdAt,
        availabilityStatus: onLoanToolIds.has(tool._id)
          ? ("on_loan" as const)
          : ("available" as const),
      }));
  },
});

export const createTool = mutation({
  args: {
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);

    const validation = validateToolInput(args);
    if (!validation.ok) {
      throw new ConvexError(validation.error);
    }

    const existingOwnTools = await ctx.db
      .query("tools")
      .withIndex("by_owner", (q) => q.eq("ownerId", user._id))
      .collect();
    const activeCount = existingOwnTools.filter((t) => !t.isArchived).length;
    if (activeCount >= MAX_ACTIVE_TOOLS_PER_USER) {
      throw new ConvexError(
        `You can maintain at most ${MAX_ACTIVE_TOOLS_PER_USER} active listings.`
      );
    }

    const now = Date.now();
    return await ctx.db.insert("tools", {
      ownerId: user._id,
      name: validation.data.name,
      category: validation.data.category,
      condition: validation.data.condition,
      description: validation.data.description,
      isArchived: false,
      createdAt: now,
      updatedAt: now,
    });
  },
});

export const updateTool = mutation({
  args: {
    toolId: v.id("tools"),
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.isArchived) {
      throw new ConvexError("TOOL_NOT_FOUND");
    }

    assertCanEditTool(user, tool);

    const validation = validateToolInput(args);
    if (!validation.ok) {
      throw new ConvexError(validation.error);
    }

    await ctx.db.patch(tool._id, {
      name: validation.data.name,
      category: validation.data.category,
      condition: validation.data.condition,
      description: validation.data.description,
      updatedAt: Date.now(),
    });

    return { ok: true };
  },
});

/**
 * Soft-deletes (archives) a tool listing so historical and active loan foreign keys never dangle.
 * - Regular owners cannot archive while an `approved` loan is active.
 * - Admins can archive any listing immediately (hiding it from browse/public), cancelling open
 *   `pending` requests while keeping any active `approved` loan returnable.
 */
export const archiveTool = mutation({
  args: {
    toolId: v.id("tools"),
  },
  handler: async (ctx, args) => {
    const user = await requireUser(ctx);
    const tool = await ctx.db.get(args.toolId);
    if (!tool || tool.isArchived) {
      throw new ConvexError("TOOL_NOT_FOUND");
    }

    assertCanArchiveTool(user, tool);

    if (user.role !== "admin") {
      const activeApproved = await ctx.db
        .query("loans")
        .withIndex("by_tool_and_status", (q) =>
          q.eq("toolId", tool._id).eq("status", "approved")
        )
        .first();
      if (activeApproved) {
        throw new ConvexError("TOOL_ON_ACTIVE_LOAN");
      }
    }

    const now = Date.now();
    await ctx.db.patch(tool._id, {
      isArchived: true,
      archivedAt: now,
      updatedAt: now,
    });

    const pendingLoans = await ctx.db
      .query("loans")
      .withIndex("by_tool_and_status", (q) =>
        q.eq("toolId", tool._id).eq("status", "pending")
      )
      .collect();

    const reason =
      user.role === "admin"
        ? "Listing removed by administrator"
        : "Listing removed by owner";

    for (const loan of pendingLoans) {
      const nextVersion = loan.version + 1;
      await ctx.db.patch(loan._id, {
        status: "cancelled",
        decisionNote: reason,
        version: nextVersion,
        updatedAt: now,
      });

      const borrower = await ctx.db.get(loan.borrowerId);
      await ctx.scheduler.runAfter(0, internal.webhooks.notifyLoanEvent, {
        idempotencyKey: buildRequestIdempotencyKey(
          loan._id,
          "request_cancelled",
          nextVersion
        ),
        loanId: loan._id,
        eventType: "request_cancelled",
        toolName: tool.name,
        status: "cancelled",
        startDate: loan.startDate,
        endDate: loan.endDate,
        recipientRole: "borrower",
        recipientDisplayName: borrower?.displayName ?? "Neighbor",
        actorDisplayName: user.displayName,
      });
    }

    return { ok: true, cancelledPendingCount: pendingLoans.length };
  },
});
