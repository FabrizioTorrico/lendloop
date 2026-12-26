import { ConvexError } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import {
  canArchiveTool,
  canCancelPendingLoan,
  canEditTool,
  canManageLoanDecision,
  canViewLoan,
} from "./loanRules";

type AuthCtx = QueryCtx | MutationCtx;

export async function requireUser(ctx: AuthCtx): Promise<Doc<"users">> {
  const identity = await ctx.auth.getUserIdentity();
  if (!identity) {
    throw new ConvexError("UNAUTHENTICATED");
  }

  const user = await ctx.db
    .query("users")
    .withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject))
    .unique();

  if (!user) {
    throw new ConvexError("USER_NOT_SYNCED");
  }

  return user;
}

export async function requireAdmin(ctx: AuthCtx): Promise<Doc<"users">> {
  const user = await requireUser(ctx);
  if (user.role !== "admin") {
    throw new ConvexError("FORBIDDEN");
  }
  return user;
}

export function assertCanEditTool(user: Doc<"users">, tool: Doc<"tools">): void {
  if (!canEditTool(user._id, tool.ownerId)) {
    throw new ConvexError("FORBIDDEN");
  }
}

export function assertCanArchiveTool(
  user: Doc<"users">,
  tool: Doc<"tools">
): void {
  if (!canArchiveTool(user.role, user._id, tool.ownerId)) {
    throw new ConvexError("FORBIDDEN");
  }
}

export function assertCanManageLoanDecision(
  user: Doc<"users">,
  loan: Doc<"loans">
): void {
  if (!canManageLoanDecision(user._id, loan.ownerId)) {
    throw new ConvexError("FORBIDDEN");
  }
}

export function assertCanCancelPendingLoan(
  user: Doc<"users">,
  loan: Doc<"loans">
): void {
  if (!canCancelPendingLoan(user.role, user._id, loan.borrowerId)) {
    throw new ConvexError("FORBIDDEN");
  }
}

export function assertCanViewLoan(
  user: Doc<"users">,
  loan: Doc<"loans">
): void {
  if (!canViewLoan(user.role, user._id, loan.ownerId, loan.borrowerId)) {
    throw new ConvexError("FORBIDDEN");
  }
}
