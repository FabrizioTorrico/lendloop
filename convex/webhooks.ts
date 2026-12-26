// Default Convex V8 runtime — do NOT add "use node" so internalAction,
// internalQuery, and internalMutation can coexist cleanly.

import { v } from "convex/values";
import { internal } from "./_generated/api";
import {
  internalAction,
  internalMutation,
  internalQuery,
} from "./_generated/server";
import { buildCanonicalPayload, signHmacSha256 } from "./lib/hmac";
import {
  buildOverdueIdempotencyKey,
  diffCalendarDays,
  getTodayUtcIso,
} from "./lib/loanRules";
import {
  automationEventTypeValidator,
  automationStatusValidator,
  automationWorkflowValidator,
  loanStatusValidator,
} from "./schema";

const MAX_OUTBOUND_ATTEMPTS = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export const notifyLoanEvent = internalAction({
  args: {
    idempotencyKey: v.string(),
    loanId: v.id("loans"),
    eventType: automationEventTypeValidator,
    toolName: v.string(),
    status: loanStatusValidator,
    startDate: v.string(),
    endDate: v.string(),
    recipientRole: v.union(v.literal("lender"), v.literal("borrower")),
    recipientDisplayName: v.string(),
    actorDisplayName: v.string(),
  },
  handler: async (ctx, args) => {
    const webhookUrl = process.env.N8N_REQUEST_WEBHOOK_URL?.trim();
    const secret = process.env.N8N_OUTBOUND_SECRET?.trim();

    if (!webhookUrl || !secret) {
      await ctx.runMutation(internal.webhooks.recordAutomationEventInternal, {
        idempotencyKey: `fail:${args.idempotencyKey}:${Date.now()}`,
        loanId: args.loanId,
        workflow: "request_notification",
        eventType: "webhook_delivery_failed",
        status: "failed",
        summary: "n8n webhook URL or outbound HMAC secret is not configured",
      });
      return { ok: false, reason: "WEBHOOK_NOT_CONFIGURED" };
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(webhookUrl);
    } catch {
      await ctx.runMutation(internal.webhooks.recordAutomationEventInternal, {
        idempotencyKey: `fail:${args.idempotencyKey}:${Date.now()}`,
        loanId: args.loanId,
        workflow: "request_notification",
        eventType: "webhook_delivery_failed",
        status: "failed",
        summary: "Configured n8n webhook URL is invalid",
      });
      return { ok: false, reason: "INVALID_WEBHOOK_URL" };
    }

    const rawBody = JSON.stringify({
      idempotencyKey: args.idempotencyKey,
      loanId: args.loanId,
      eventType: args.eventType,
      toolName: args.toolName,
      status: args.status,
      startDate: args.startDate,
      endDate: args.endDate,
      recipientRole: args.recipientRole,
      recipientDisplayName: args.recipientDisplayName,
      actorDisplayName: args.actorDisplayName,
    });

    const pathnameWithSearch = `${parsedUrl.pathname}${parsedUrl.search}`;
    let lastError = "Unknown delivery error";

    for (let attempt = 1; attempt <= MAX_OUTBOUND_ATTEMPTS; attempt++) {
      try {
        const timestampSec = String(Math.floor(Date.now() / 1000));
        const canonical = buildCanonicalPayload(
          timestampSec,
          "POST",
          pathnameWithSearch,
          rawBody
        );
        const signature = await signHmacSha256(secret, canonical);

        const controller = new AbortController();
        const timer = setTimeout(() => controller.abort(), 8000);
        try {
          const res = await fetch(webhookUrl, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-LendLoop-Timestamp": timestampSec,
              "X-LendLoop-Signature": signature,
            },
            body: rawBody,
            signal: controller.signal,
          });

          if (res.ok) {
            return { ok: true, attempt };
          }

          lastError = `n8n returned HTTP ${res.status}`;
          // Do not retry non-429 client errors (e.g., 401 signature mismatch / 404 wrong webhook path).
          if (res.status >= 400 && res.status < 500 && res.status !== 429) {
            break;
          }
        } finally {
          clearTimeout(timer);
        }
      } catch (err) {
        lastError = err instanceof Error ? err.message : String(err);
      }

      if (attempt < MAX_OUTBOUND_ATTEMPTS) {
        await sleep(attempt * 1000);
      }
    }

    await ctx.runMutation(internal.webhooks.recordAutomationEventInternal, {
      idempotencyKey: `fail:${args.idempotencyKey}:${Date.now()}`,
      loanId: args.loanId,
      workflow: "request_notification",
      eventType: "webhook_delivery_failed",
      status: "failed",
      summary: `Webhook delivery failed after retries (${lastError.slice(0, 90)})`,
    });

    return { ok: false, reason: lastError };
  },
});

/**
 * Returns minimal fields for approved loans past `endDate` (UTC) that have NOT
 * yet received a sent/logged reminder today, preventing duplicate external
 * notifications if n8n retries mid-batch.
 */
export const getOverdueLoansInternal = internalQuery({
  args: {
    todayUtcIso: v.optional(v.string()),
  },
  handler: async (ctx, args) => {
    const today = args.todayUtcIso ?? getTodayUtcIso();

    const overdueApproved = await ctx.db
      .query("loans")
      .withIndex("by_status_and_end_date", (q) =>
        q.eq("status", "approved").lt("endDate", today)
      )
      .take(200);

    const results: Array<{
      loanId: string;
      idempotencyKey: string;
      toolName: string;
      borrowerDisplayName: string;
      endDate: string;
      daysOverdue: number;
    }> = [];

    for (const loan of overdueApproved) {
      const idempotencyKey = buildOverdueIdempotencyKey(loan._id, today);
      const alreadyReminded = await ctx.db
        .query("automationEvents")
        .withIndex("by_idempotency_key", (q) =>
          q.eq("idempotencyKey", idempotencyKey)
        )
        .first();

      if (
        alreadyReminded &&
        (alreadyReminded.status === "sent" ||
          alreadyReminded.status === "logged")
      ) {
        continue;
      }

      const [tool, borrower] = await Promise.all([
        ctx.db.get(loan.toolId),
        ctx.db.get(loan.borrowerId),
      ]);

      results.push({
        loanId: loan._id,
        idempotencyKey,
        toolName: tool?.name ?? "Tool",
        borrowerDisplayName: borrower?.displayName ?? "Neighbor",
        endDate: loan.endDate,
        daysOverdue: Math.max(1, diffCalendarDays(loan.endDate, today)),
      });
    }

    return { date: today, overdueLoans: results };
  },
});

/**
 * Idempotent write-back mutation called by Convex HTTP Actions (and outbound failure logging).
 * Validates `loanId` via `normalizeId` + existence check so malformed IDs return 400/404 cleanly.
 */
export const recordAutomationEventInternal = internalMutation({
  args: {
    idempotencyKey: v.string(),
    loanId: v.string(),
    workflow: automationWorkflowValidator,
    eventType: automationEventTypeValidator,
    status: automationStatusValidator,
    summary: v.string(),
  },
  handler: async (ctx, args) => {
    const normalizedLoanId = ctx.db.normalizeId("loans", args.loanId);
    if (!normalizedLoanId) {
      return { ok: false as const, code: "INVALID_LOAN_ID" as const };
    }

    const loan = await ctx.db.get(normalizedLoanId);
    if (!loan) {
      return { ok: false as const, code: "LOAN_NOT_FOUND" as const };
    }

    const key = args.idempotencyKey.trim().slice(0, 160);
    if (!key) {
      return { ok: false as const, code: "INVALID_IDEMPOTENCY_KEY" as const };
    }

    const existing = await ctx.db
      .query("automationEvents")
      .withIndex("by_idempotency_key", (q) => q.eq("idempotencyKey", key))
      .first();

    if (existing) {
      return {
        ok: true as const,
        deduplicated: true as const,
        eventId: existing._id,
      };
    }

    const eventId = await ctx.db.insert("automationEvents", {
      idempotencyKey: key,
      loanId: normalizedLoanId,
      workflow: args.workflow,
      eventType: args.eventType,
      status: args.status,
      summary: args.summary.trim().slice(0, 240),
      createdAt: Date.now(),
    });

    return { ok: true as const, deduplicated: false as const, eventId };
  },
});
