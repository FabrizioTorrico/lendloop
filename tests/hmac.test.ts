import { describe, expect, it } from "vitest";
import {
  buildCanonicalPayload,
  constantTimeEqual,
  signHmacSha256,
  verifySignedRequest,
} from "../convex/lib/hmac";

const VALID_SECRET = "a".repeat(64);
const OTHER_SECRET = "b".repeat(64);

describe("HMAC-SHA256 signing and verification", () => {
  it("builds consistent canonical payloads for GET and POST", () => {
    expect(
      buildCanonicalPayload("1735200000", "get", "/api/n8n/overdue-loans", "")
    ).toBe("1735200000.GET./api/n8n/overdue-loans.");

    expect(
      buildCanonicalPayload(
        "1735200000",
        "POST",
        "/api/n8n/automation-events",
        '{"ok":true}'
      )
    ).toBe('1735200000.POST./api/n8n/automation-events.{"ok":true}');
  });

  it("verifies a valid POST signature within the 300s replay window", async () => {
    const nowSec = 1_735_200_100;
    const ts = String(nowSec - 15);
    const rawBody = JSON.stringify({ loanId: "abc", status: "logged" });
    const canonical = buildCanonicalPayload(
      ts,
      "POST",
      "/api/n8n/automation-events",
      rawBody
    );
    const signature = await signHmacSha256(VALID_SECRET, canonical);

    const res = await verifySignedRequest({
      secret: VALID_SECRET,
      signatureHeader: signature,
      timestampHeader: ts,
      method: "POST",
      pathnameWithSearch: "/api/n8n/automation-events",
      rawBody,
      nowSec,
    });

    expect(res).toEqual({ ok: true });
  });

  it("rejects tampered body bytes with 401", async () => {
    const nowSec = 1_735_200_100;
    const ts = String(nowSec);
    const originalBody = JSON.stringify({ loanId: "abc", status: "logged" });
    const signature = await signHmacSha256(
      VALID_SECRET,
      buildCanonicalPayload(ts, "POST", "/api/n8n/automation-events", originalBody)
    );

    const res = await verifySignedRequest({
      secret: VALID_SECRET,
      signatureHeader: signature,
      timestampHeader: ts,
      method: "POST",
      pathnameWithSearch: "/api/n8n/automation-events",
      rawBody: JSON.stringify({ loanId: "abc", status: "sent" }),
      nowSec,
    });

    expect(res).toEqual({
      ok: false,
      status: 401,
      reason: "SIGNATURE_MISMATCH",
    });
  });

  it("rejects cross-endpoint signature replay (different path or method)", async () => {
    const nowSec = 1_735_200_100;
    const ts = String(nowSec);
    const signature = await signHmacSha256(
      VALID_SECRET,
      buildCanonicalPayload(ts, "GET", "/api/n8n/overdue-loans", "")
    );

    const res = await verifySignedRequest({
      secret: VALID_SECRET,
      signatureHeader: signature,
      timestampHeader: ts,
      method: "POST",
      pathnameWithSearch: "/api/n8n/automation-events",
      rawBody: "",
      nowSec,
    });

    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.status).toBe(401);
  });

  it("rejects expired timestamps (>300s old) and future timestamps (>300s ahead)", async () => {
    const nowSec = 1_735_200_500;
    for (const ts of [String(nowSec - 301), String(nowSec + 301)]) {
      const sig = await signHmacSha256(
        VALID_SECRET,
        buildCanonicalPayload(ts, "GET", "/api/n8n/overdue-loans", "")
      );
      const res = await verifySignedRequest({
        secret: VALID_SECRET,
        signatureHeader: sig,
        timestampHeader: ts,
        method: "GET",
        pathnameWithSearch: "/api/n8n/overdue-loans",
        nowSec,
      });
      expect(res).toEqual({
        ok: false,
        status: 401,
        reason: "TIMESTAMP_OUT_OF_WINDOW",
      });
    }
  });

  it("rejects malformed or short signatures with 401 without throwing", async () => {
    const nowSec = 1_735_200_500;
    const res = await verifySignedRequest({
      secret: VALID_SECRET,
      signatureHeader: "v1=short",
      timestampHeader: String(nowSec),
      method: "GET",
      pathnameWithSearch: "/api/n8n/overdue-loans",
      nowSec,
    });
    expect(res).toEqual({
      ok: false,
      status: 401,
      reason: "MALFORMED_SIGNATURE",
    });
  });

  it("rejects signatures created with a different secret", async () => {
    const nowSec = 1_735_200_500;
    const ts = String(nowSec);
    const sig = await signHmacSha256(
      OTHER_SECRET,
      buildCanonicalPayload(ts, "GET", "/api/n8n/overdue-loans", "")
    );
    const res = await verifySignedRequest({
      secret: VALID_SECRET,
      signatureHeader: sig,
      timestampHeader: ts,
      method: "GET",
      pathnameWithSearch: "/api/n8n/overdue-loans",
      nowSec,
    });
    expect(res).toEqual({
      ok: false,
      status: 401,
      reason: "SIGNATURE_MISMATCH",
    });
  });

  it("fails closed with 500 when server secret is missing or shorter than 32 chars", async () => {
    const res = await verifySignedRequest({
      secret: "too-short",
      signatureHeader: "v1=" + "0".repeat(64),
      timestampHeader: "1735200500",
      method: "GET",
      pathnameWithSearch: "/api/n8n/overdue-loans",
      nowSec: 1_735_200_500,
    });
    expect(res).toEqual({
      ok: false,
      status: 500,
      reason: "SERVER_SECRET_MISCONFIGURED",
    });
  });

  it("constantTimeEqual handles unequal lengths safely", () => {
    expect(constantTimeEqual("abc", "abc")).toBe(true);
    expect(constantTimeEqual("abc", "abd")).toBe(false);
    expect(constantTimeEqual("abc", "abcd")).toBe(false);
  });
});
