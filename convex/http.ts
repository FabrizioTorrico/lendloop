// Default Convex V8 runtime — HTTP Actions for HMAC-authenticated n8n callbacks.

import { httpRouter } from "convex/server";
import { internal } from "./_generated/api";
import { httpAction } from "./_generated/server";
import { verifySignedRequest } from "./lib/hmac";
import {
  AUTOMATION_EVENT_TYPES,
  AUTOMATION_STATUSES,
  AUTOMATION_WORKFLOWS,
  type AutomationEventType,
  type AutomationStatus,
  type AutomationWorkflow,
} from "./lib/loanRules";

const MAX_BODY_BYTES = 16_384;
const http = httpRouter();

function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json; charset=utf-8" },
  });
}

http.route({
  path: "/api/n8n/overdue-loans",
  method: "GET",
  handler: httpAction(async (ctx, request) => {
    const url = new URL(request.url);
    const verification = await verifySignedRequest({
      secret: process.env.CONVEX_INBOUND_SECRET,
      signatureHeader: request.headers.get("X-LendLoop-Signature"),
      timestampHeader: request.headers.get("X-LendLoop-Timestamp"),
      method: "GET",
      pathnameWithSearch: `${url.pathname}${url.search}`,
      rawBody: "",
    });

    if (!verification.ok) {
      return jsonResponse(
        { ok: false, error: verification.reason },
        verification.status
      );
    }

    const data = await ctx.runQuery(
      internal.webhooks.getOverdueLoansInternal,
      {}
    );
    return jsonResponse({ ok: true, ...data }, 200);
  }),
});

http.route({
  path: "/api/n8n/automation-events",
  method: "POST",
  handler: httpAction(async (ctx, request) => {
    const rawBody = await request.text();
    if (new TextEncoder().encode(rawBody).length > MAX_BODY_BYTES) {
      return jsonResponse({ ok: false, error: "PAYLOAD_TOO_LARGE" }, 413);
    }

    const url = new URL(request.url);
    const verification = await verifySignedRequest({
      secret: process.env.CONVEX_INBOUND_SECRET,
      signatureHeader: request.headers.get("X-LendLoop-Signature"),
      timestampHeader: request.headers.get("X-LendLoop-Timestamp"),
      method: "POST",
      pathnameWithSearch: `${url.pathname}${url.search}`,
      rawBody,
    });

    if (!verification.ok) {
      return jsonResponse(
        { ok: false, error: verification.reason },
        verification.status
      );
    }

    let parsed: Record<string, unknown>;
    try {
      const candidate = JSON.parse(rawBody);
      if (!candidate || typeof candidate !== "object" || Array.isArray(candidate)) {
        return jsonResponse({ ok: false, error: "INVALID_JSON_OBJECT" }, 400);
      }
      parsed = candidate as Record<string, unknown>;
    } catch {
      return jsonResponse({ ok: false, error: "MALFORMED_JSON" }, 400);
    }

    const idempotencyKey =
      typeof parsed.idempotencyKey === "string"
        ? parsed.idempotencyKey.trim()
        : "";
    const loanId = typeof parsed.loanId === "string" ? parsed.loanId.trim() : "";
    const workflow = typeof parsed.workflow === "string" ? parsed.workflow : "";
    const eventType =
      typeof parsed.eventType === "string" ? parsed.eventType : "";
    const status = typeof parsed.status === "string" ? parsed.status : "";
    const summary =
      typeof parsed.summary === "string" ? parsed.summary.trim() : "";

    if (
      !idempotencyKey ||
      !loanId ||
      !summary ||
      !(AUTOMATION_WORKFLOWS as readonly string[]).includes(workflow) ||
      !(AUTOMATION_EVENT_TYPES as readonly string[]).includes(eventType) ||
      !(AUTOMATION_STATUSES as readonly string[]).includes(status)
    ) {
      return jsonResponse({ ok: false, error: "INVALID_PAYLOAD_SCHEMA" }, 400);
    }

    const result = await ctx.runMutation(
      internal.webhooks.recordAutomationEventInternal,
      {
        idempotencyKey,
        loanId,
        workflow: workflow as AutomationWorkflow,
        eventType: eventType as AutomationEventType,
        status: status as AutomationStatus,
        summary,
      }
    );

    if (!result.ok) {
      const httpStatus = result.code === "LOAN_NOT_FOUND" ? 404 : 400;
      return jsonResponse({ ok: false, error: result.code }, httpStatus);
    }

    return jsonResponse(
      {
        ok: true,
        deduplicated: result.deduplicated,
        eventId: result.eventId,
      },
      200
    );
  }),
});

export default http;
