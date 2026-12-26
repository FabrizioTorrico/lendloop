#!/usr/bin/env node
/**
 * End-to-end security & idempotency smoke test for LendLoop Convex HTTP Actions.
 *
 * Usage:
 *   CONVEX_SITE_URL=http://127.0.0.1:3211 \
 *   CONVEX_INBOUND_SECRET=<your-32+-char-secret> \
 *   TEST_LOAN_ID=<optional-existing-loan-id> \
 *   npm run test:webhooks
 */
import crypto from "node:crypto";
import assert from "node:assert/strict";

const siteUrl = (
  process.env.CONVEX_SITE_URL || "http://127.0.0.1:3211"
).replace(/\/$/, "");
const secret = (process.env.CONVEX_INBOUND_SECRET || "").trim();
const explicitLoanId =
  process.argv.find((a) => a.startsWith("--loan-id="))?.split("=")[1] ||
  process.env.TEST_LOAN_ID ||
  "";

if (secret.length < 32) {
  console.error(
    "ERROR: Set CONVEX_INBOUND_SECRET (>= 32 chars) in your environment before running this smoke test."
  );
  process.exit(1);
}

function sign(ts, method, pathnameWithSearch, rawBody = "") {
  const canonical = `${ts}.${method.toUpperCase()}.${pathnameWithSearch}.${rawBody}`;
  return `v1=${crypto.createHmac("sha256", secret).update(canonical).digest("hex")}`;
}

async function run() {
  const nowSec = () => String(Math.floor(Date.now() / 1000));

  // 1. Reject invalid HMAC signature (401)
  {
    const res = await fetch(`${siteUrl}/api/n8n/overdue-loans`, {
      method: "GET",
      headers: {
        "X-LendLoop-Timestamp": nowSec(),
        "X-LendLoop-Signature": "v1=" + "0".repeat(64),
      },
    });
    assert.equal(res.status, 401, `Expected 401 on bad signature, got ${res.status}`);
    console.log("[PASS] 1. Bad HMAC signature rejected with 401");
  }

  // 2. Reject stale timestamp outside 5-minute replay window (401)
  {
    const staleTs = String(Math.floor(Date.now() / 1000) - 600);
    const sig = sign(staleTs, "GET", "/api/n8n/overdue-loans", "");
    const res = await fetch(`${siteUrl}/api/n8n/overdue-loans`, {
      method: "GET",
      headers: {
        "X-LendLoop-Timestamp": staleTs,
        "X-LendLoop-Signature": sig,
      },
    });
    assert.equal(res.status, 401, `Expected 401 on stale timestamp, got ${res.status}`);
    console.log("[PASS] 2. Stale timestamp (>300s) rejected with 401");
  }

  // 3. Valid signed GET /api/n8n/overdue-loans (200)
  let discoveredLoanId = explicitLoanId;
  {
    const ts = nowSec();
    const sig = sign(ts, "GET", "/api/n8n/overdue-loans", "");
    const res = await fetch(`${siteUrl}/api/n8n/overdue-loans`, {
      method: "GET",
      headers: {
        "X-LendLoop-Timestamp": ts,
        "X-LendLoop-Signature": sig,
      },
    });
    assert.equal(res.status, 200, `Expected 200 on valid GET, got ${res.status}`);
    const data = await res.json();
    assert.equal(data.ok, true);
    assert.ok(Array.isArray(data.overdueLoans));
    console.log(
      `[PASS] 3. Valid signed GET /api/n8n/overdue-loans returned 200 (${data.overdueLoans.length} overdue)`
    );
    if (!discoveredLoanId && data.overdueLoans.length > 0) {
      discoveredLoanId = data.overdueLoans[0].loanId;
    }
  }

  // 4. Malformed loanId rejected cleanly with 400 (not 500)
  {
    const rawBody = JSON.stringify({
      idempotencyKey: `smoke-bad-id:${Date.now()}`,
      loanId: "not-a-valid-convex-id",
      workflow: "request_notification",
      eventType: "request_created",
      status: "logged",
      summary: "Smoke test malformed loan ID",
    });
    const ts = nowSec();
    const sig = sign(ts, "POST", "/api/n8n/automation-events", rawBody);
    const res = await fetch(`${siteUrl}/api/n8n/automation-events`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-LendLoop-Timestamp": ts,
        "X-LendLoop-Signature": sig,
      },
      body: rawBody,
    });
    assert.equal(res.status, 400, `Expected 400 on malformed loanId, got ${res.status}`);
    console.log("[PASS] 4. Malformed loanId rejected with 400");
  }

  // 5. Idempotent POST /api/n8n/automation-events (deduplicates retries)
  if (!discoveredLoanId) {
    console.log(
      "[SKIP] 5. Pass --loan-id=<convex_loan_id> (or create an overdue loan) to run POST idempotency verification."
    );
    return;
  }

  const idemKey = `smoke-idem:${discoveredLoanId}:${Date.now()}`;
  const rawBody = JSON.stringify({
    idempotencyKey: idemKey,
    loanId: discoveredLoanId,
    workflow: "request_notification",
    eventType: "request_created",
    status: "logged",
    summary: "Smoke test idempotent write-back",
  });

  const firstTs = nowSec();
  const r1 = await fetch(`${siteUrl}/api/n8n/automation-events`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-LendLoop-Timestamp": firstTs,
      "X-LendLoop-Signature": sign(firstTs, "POST", "/api/n8n/automation-events", rawBody),
    },
    body: rawBody,
  });
  assert.equal(r1.status, 200);
  const d1 = await r1.json();
  assert.equal(d1.deduplicated, false);

  const secondTs = nowSec();
  const r2 = await fetch(`${siteUrl}/api/n8n/automation-events`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "X-LendLoop-Timestamp": secondTs,
      "X-LendLoop-Signature": sign(secondTs, "POST", "/api/n8n/automation-events", rawBody),
    },
    body: rawBody,
  });
  assert.equal(r2.status, 200);
  const d2 = await r2.json();
  assert.equal(d2.deduplicated, true);
  assert.equal(d1.eventId, d2.eventId);
  console.log("[PASS] 5. Duplicate POST /api/n8n/automation-events deduplicated cleanly");
}

run().catch((err) => {
  console.error("Smoke test failed:", err);
  process.exit(1);
});
