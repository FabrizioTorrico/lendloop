import { describe, expect, it } from "vitest";
import {
  buildOverdueIdempotencyKey,
  buildRequestIdempotencyKey,
  canArchiveTool,
  canCancelPendingLoan,
  canEditTool,
  canManageLoanDecision,
  canTransitionLoanStatus,
  canViewLoan,
  deriveSafeDisplayName,
  isValidCalendarDate,
  parseAdminEmails,
  projectPublicTool,
  sanitizeOptionalNote,
  validateLoanDateRange,
  validateToolInput,
} from "../convex/lib/loanRules";

describe("Calendar date and loan range validation", () => {
  it("rejects impossible calendar dates like Feb 31", () => {
    expect(isValidCalendarDate("2026-02-31")).toBe(false);
    expect(isValidCalendarDate("2026-13-01")).toBe(false);
    expect(isValidCalendarDate("2024-02-29")).toBe(true); // leap year
    expect(isValidCalendarDate("2026-02-29")).toBe(false); // non-leap year
  });

  it("enforces startDate >= today, endDate >= startDate, and max 60-day span", () => {
    expect(validateLoanDateRange("2026-12-26", "2026-12-30", "2026-12-26").ok).toBe(true);
    expect(validateLoanDateRange("2026-12-25", "2026-12-30", "2026-12-26").ok).toBe(false);
    expect(validateLoanDateRange("2026-12-30", "2026-12-28", "2026-12-26").ok).toBe(false);
    expect(validateLoanDateRange("2026-12-26", "2027-04-01", "2026-12-26").ok).toBe(false);
  });
});

describe("Tool input and note validation", () => {
  it("trims whitespace and rejects whitespace-only names or descriptions", () => {
    const valid = validateToolInput({
      name: "  Cordless Drill  ",
      category: "power_tools",
      condition: "good",
      description: "  18V drill with charger  ",
    });
    expect(valid.ok).toBe(true);
    if (valid.ok) {
      expect(valid.data.name).toBe("Cordless Drill");
      expect(valid.data.description).toBe("18V drill with charger");
    }

    expect(
      validateToolInput({
        name: "     ",
        category: "power_tools",
        condition: "good",
        description: "Valid description here",
      }).ok
    ).toBe(false);

    expect(
      validateToolInput({
        name: "Drill",
        category: "invalid_cat",
        condition: "good",
        description: "Valid description here",
      }).ok
    ).toBe(false);
  });

  it("sanitizes optional notes and enforces max length", () => {
    expect(sanitizeOptionalNote("   ")).toEqual({ ok: true, value: undefined });
    expect(sanitizeOptionalNote("a".repeat(241)).ok).toBe(false);
    expect(sanitizeOptionalNote("  pickup at 5pm  ")).toEqual({
      ok: true,
      value: "pickup at 5pm",
    });
  });
});

describe("Loan state machine and server-side RBAC predicates", () => {
  it("allows only valid loan status transitions", () => {
    expect(canTransitionLoanStatus("pending", "approved")).toBe(true);
    expect(canTransitionLoanStatus("pending", "declined")).toBe(true);
    expect(canTransitionLoanStatus("pending", "cancelled")).toBe(true);
    expect(canTransitionLoanStatus("pending", "returned")).toBe(false);
    expect(canTransitionLoanStatus("approved", "returned")).toBe(true);
    expect(canTransitionLoanStatus("approved", "declined")).toBe(false);
    expect(canTransitionLoanStatus("returned", "approved")).toBe(false);
  });

  it("enforces owner vs admin RBAC boundaries", () => {
    expect(canEditTool("u1", "u1")).toBe(true);
    expect(canEditTool("u2", "u1")).toBe(false);

    expect(canArchiveTool("user", "u1", "u1")).toBe(true);
    expect(canArchiveTool("user", "u2", "u1")).toBe(false);
    expect(canArchiveTool("admin", "u9", "u1")).toBe(true);

    expect(canManageLoanDecision("u1", "u1")).toBe(true);
    expect(canManageLoanDecision("u9", "u1")).toBe(false);

    expect(canCancelPendingLoan("user", "b1", "b1")).toBe(true);
    expect(canCancelPendingLoan("user", "u1", "b1")).toBe(false);
    expect(canCancelPendingLoan("admin", "u9", "b1")).toBe(true);

    // IDOR protection on loan reads
    expect(canViewLoan("user", "u1", "u1", "b1")).toBe(true);
    expect(canViewLoan("user", "b1", "u1", "b1")).toBe(true);
    expect(canViewLoan("user", "u3", "u1", "b1")).toBe(false);
    expect(canViewLoan("admin", "u9", "u1", "b1")).toBe(true);
  });
});

describe("Data minimization and idempotency keys", () => {
  it("projectPublicTool strips owner, description, condition, and metadata", () => {
    const projected = projectPublicTool({
      _id: "tool_1",
      name: "Pressure Washer",
      category: "garden",
      ownerId: "user_secret_123",
      ownerEmail: "alice@example.com",
      description: "Private pickup instructions",
      condition: "good",
    });

    expect(Object.keys(projected).sort()).toEqual(["_id", "category", "name"]);
    expect(projected).toEqual({
      _id: "tool_1",
      name: "Pressure Washer",
      category: "garden",
    });
  });

  it("deriveSafeDisplayName never leaks email addresses", () => {
    expect(
      deriveSafeDisplayName({
        givenName: "Alice",
        subject: "user_1234",
      })
    ).toBe("Alice");

    expect(
      deriveSafeDisplayName({
        name: "alice@example.com",
        subject: "user_9876",
      })
    ).toBe("Neighbor 9876");
  });

  it("formats deterministic idempotency keys and normalizes ADMIN_EMAILS", () => {
    expect(buildRequestIdempotencyKey("loan1", "request_approved", 2)).toBe(
      "req:loan1:request_approved:v2"
    );
    expect(buildOverdueIdempotencyKey("loan1", "2026-12-26")).toBe(
      "overdue:loan1:2026-12-26"
    );
    expect(parseAdminEmails(" Admin@Test.com , ops@test.com ")).toEqual(
      new Set(["admin@test.com", "ops@test.com"])
    );
  });
});
