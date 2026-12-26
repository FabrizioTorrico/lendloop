import { defineSchema, defineTable } from "convex/server";
import { v } from "convex/values";

export const toolCategoryValidator = v.union(
  v.literal("power_tools"),
  v.literal("garden"),
  v.literal("kitchen"),
  v.literal("camping"),
  v.literal("automotive"),
  v.literal("other")
);

export const toolConditionValidator = v.union(
  v.literal("like_new"),
  v.literal("good"),
  v.literal("fair")
);

export const loanStatusValidator = v.union(
  v.literal("pending"),
  v.literal("approved"),
  v.literal("declined"),
  v.literal("cancelled"),
  v.literal("returned")
);

export const automationWorkflowValidator = v.union(
  v.literal("request_notification"),
  v.literal("overdue_reminder")
);

export const automationEventTypeValidator = v.union(
  v.literal("request_created"),
  v.literal("request_approved"),
  v.literal("request_declined"),
  v.literal("request_cancelled"),
  v.literal("loan_returned"),
  v.literal("overdue_reminder_sent"),
  v.literal("webhook_delivery_failed")
);

export const automationStatusValidator = v.union(
  v.literal("sent"),
  v.literal("logged"),
  v.literal("failed")
);

export default defineSchema({
  // Note: Personal email addresses are intentionally NOT stored in `users` (data minimization).
  // Verified Clerk JWT email claims are evaluated transiently during session sync for ADMIN_EMAILS.
  users: defineTable({
    clerkId: v.string(),
    displayName: v.string(),
    role: v.union(v.literal("user"), v.literal("admin")),
    isTrustedLender: v.boolean(),
    createdAt: v.number(),
  }).index("by_clerk_id", ["clerkId"]),

  tools: defineTable({
    ownerId: v.id("users"),
    name: v.string(),
    category: toolCategoryValidator,
    condition: toolConditionValidator,
    description: v.string(),
    isArchived: v.boolean(),
    archivedAt: v.optional(v.number()),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_owner", ["ownerId"])
    .index("by_archived_and_category", ["isArchived", "category"]),

  loans: defineTable({
    toolId: v.id("tools"),
    ownerId: v.id("users"),
    borrowerId: v.id("users"),
    startDate: v.string(), // YYYY-MM-DD (UTC)
    endDate: v.string(), // YYYY-MM-DD (UTC)
    note: v.optional(v.string()),
    decisionNote: v.optional(v.string()),
    status: loanStatusValidator,
    version: v.number(),
    createdAt: v.number(),
    updatedAt: v.number(),
  })
    .index("by_tool_and_status", ["toolId", "status"])
    .index("by_owner", ["ownerId"])
    .index("by_borrower", ["borrowerId"])
    .index("by_borrower_and_tool", ["borrowerId", "toolId"])
    .index("by_status_and_end_date", ["status", "endDate"]),

  automationEvents: defineTable({
    idempotencyKey: v.string(),
    loanId: v.id("loans"),
    workflow: automationWorkflowValidator,
    eventType: automationEventTypeValidator,
    status: automationStatusValidator,
    summary: v.string(),
    createdAt: v.number(),
  })
    .index("by_idempotency_key", ["idempotencyKey"])
    .index("by_loan_and_created_at", ["loanId", "createdAt"]),
});
