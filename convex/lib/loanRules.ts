// Pure domain validation, RBAC predicates, DTO minimization, and idempotency keys.
// Intentionally free of Convex `_generated` imports so Vitest can test directly in Node.

export const TOOL_CATEGORIES = [
  "power_tools",
  "garden",
  "kitchen",
  "camping",
  "automotive",
  "other",
] as const;

export type ToolCategory = (typeof TOOL_CATEGORIES)[number];

export const TOOL_CATEGORY_LABELS: Record<ToolCategory, string> = {
  power_tools: "Power Tools",
  garden: "Garden & Yard",
  kitchen: "Kitchen",
  camping: "Camping & Outdoor",
  automotive: "Automotive",
  other: "Other",
};

export const TOOL_CONDITIONS = ["like_new", "good", "fair"] as const;
export type ToolCondition = (typeof TOOL_CONDITIONS)[number];

export const TOOL_CONDITION_LABELS: Record<ToolCondition, string> = {
  like_new: "Like New",
  good: "Good",
  fair: "Fair",
};

export const LOAN_STATUSES = [
  "pending",
  "approved",
  "declined",
  "cancelled",
  "returned",
] as const;

export type LoanStatus = (typeof LOAN_STATUSES)[number];
export type UserRole = "user" | "admin";

export const AUTOMATION_WORKFLOWS = [
  "request_notification",
  "overdue_reminder",
] as const;
export type AutomationWorkflow = (typeof AUTOMATION_WORKFLOWS)[number];

export const AUTOMATION_EVENT_TYPES = [
  "request_created",
  "request_approved",
  "request_declined",
  "request_cancelled",
  "loan_returned",
  "overdue_reminder_sent",
  "webhook_delivery_failed",
] as const;
export type AutomationEventType = (typeof AUTOMATION_EVENT_TYPES)[number];

export const AUTOMATION_STATUSES = ["sent", "logged", "failed"] as const;
export type AutomationStatus = (typeof AUTOMATION_STATUSES)[number];

export const MAX_ACTIVE_TOOLS_PER_USER = 25;
export const MAX_PENDING_REQUESTS_PER_BORROWER = 10;
export const MAX_LOAN_SPAN_DAYS = 60;

export function getTodayUtcIso(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

export function isValidCalendarDate(isoDate: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDate)) return false;
  const [yStr, mStr, dStr] = isoDate.split("-");
  const y = Number(yStr);
  const m = Number(mStr);
  const d = Number(dStr);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

export function diffCalendarDays(startIso: string, endIso: string): number {
  const startMs = Date.parse(`${startIso}T00:00:00Z`);
  const endMs = Date.parse(`${endIso}T00:00:00Z`);
  return Math.round((endMs - startMs) / 86_400_000);
}

export function validateLoanDateRange(
  startDate: string,
  endDate: string,
  todayUtcIso: string = getTodayUtcIso(),
  maxSpanDays: number = MAX_LOAN_SPAN_DAYS
): { ok: true } | { ok: false; error: string } {
  if (!isValidCalendarDate(startDate)) {
    return { ok: false, error: "Start date must be a valid YYYY-MM-DD calendar date." };
  }
  if (!isValidCalendarDate(endDate)) {
    return { ok: false, error: "End date must be a valid YYYY-MM-DD calendar date." };
  }
  if (startDate < todayUtcIso) {
    return { ok: false, error: `Start date cannot be earlier than today (${todayUtcIso} UTC).` };
  }
  if (endDate < startDate) {
    return { ok: false, error: "End date must be on or after the start date." };
  }
  const span = diffCalendarDays(startDate, endDate);
  if (span > maxSpanDays) {
    return { ok: false, error: `Loan duration cannot exceed ${maxSpanDays} days.` };
  }
  return { ok: true };
}

export interface RawToolInput {
  name: string;
  category: string;
  condition: string;
  description: string;
}

export interface SanitizedToolInput {
  name: string;
  category: ToolCategory;
  condition: ToolCondition;
  description: string;
}

export function validateToolInput(
  input: RawToolInput
): { ok: true; data: SanitizedToolInput } | { ok: false; error: string } {
  const name = input.name.trim();
  const description = input.description.trim();

  if (name.length < 2 || name.length > 80) {
    return { ok: false, error: "Tool name must be between 2 and 80 characters." };
  }
  if (!(TOOL_CATEGORIES as readonly string[]).includes(input.category)) {
    return { ok: false, error: "Invalid tool category." };
  }
  if (!(TOOL_CONDITIONS as readonly string[]).includes(input.condition)) {
    return { ok: false, error: "Invalid tool condition." };
  }
  if (description.length < 5 || description.length > 400) {
    return { ok: false, error: "Description must be between 5 and 400 characters." };
  }

  return {
    ok: true,
    data: {
      name,
      category: input.category as ToolCategory,
      condition: input.condition as ToolCondition,
      description,
    },
  };
}

export function sanitizeOptionalNote(
  note: string | undefined,
  maxLength = 240
): { ok: true; value: string | undefined } | { ok: false; error: string } {
  if (note === undefined) return { ok: true, value: undefined };
  const trimmed = note.trim();
  if (!trimmed) return { ok: true, value: undefined };
  if (trimmed.length > maxLength) {
    return { ok: false, error: `Note cannot exceed ${maxLength} characters.` };
  }
  return { ok: true, value: trimmed };
}

const VALID_TRANSITIONS: Record<LoanStatus, readonly LoanStatus[]> = {
  pending: ["approved", "declined", "cancelled"],
  approved: ["returned"],
  declined: [],
  cancelled: [],
  returned: [],
};

export function canTransitionLoanStatus(
  current: LoanStatus,
  next: LoanStatus
): boolean {
  return VALID_TRANSITIONS[current].includes(next);
}

// Pure RBAC policy predicates shared by Convex guards and unit tests.
export function canEditTool(actorId: string, toolOwnerId: string): boolean {
  return actorId === toolOwnerId;
}

export function canArchiveTool(
  actorRole: UserRole,
  actorId: string,
  toolOwnerId: string
): boolean {
  return actorRole === "admin" || actorId === toolOwnerId;
}

export function canManageLoanDecision(
  actorId: string,
  loanOwnerId: string
): boolean {
  return actorId === loanOwnerId;
}

export function canCancelPendingLoan(
  actorRole: UserRole,
  actorId: string,
  borrowerId: string
): boolean {
  return actorRole === "admin" || actorId === borrowerId;
}

export function canViewLoan(
  actorRole: UserRole,
  actorId: string,
  loanOwnerId: string,
  borrowerId: string
): boolean {
  return (
    actorRole === "admin" || actorId === loanOwnerId || actorId === borrowerId
  );
}

// Strict DTO projection for anonymous public visitors — strips owner, description, condition, metadata.
export function projectPublicTool<T extends { _id: string; name: string; category: ToolCategory }>(
  tool: T
): { _id: T["_id"]; name: string; category: ToolCategory } {
  return {
    _id: tool._id,
    name: tool.name,
    category: tool.category,
  };
}

export function buildRequestIdempotencyKey(
  loanId: string,
  eventType: AutomationEventType,
  version: number
): string {
  return `req:${loanId}:${eventType}:v${version}`;
}

export function buildOverdueIdempotencyKey(
  loanId: string,
  dateUtcIso: string
): string {
  return `overdue:${loanId}:${dateUtcIso}`;
}

export function parseAdminEmails(envValue: string | undefined): Set<string> {
  if (!envValue) return new Set();
  return new Set(
    envValue
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
  );
}

// Never falls back to personal email addresses (data minimization).
export function deriveSafeDisplayName(identity: {
  givenName?: string | null;
  name?: string | null;
  nickname?: string | null;
  subject: string;
}): string {
  const candidates = [identity.givenName, identity.name, identity.nickname];
  for (const c of candidates) {
    const trimmed = c?.trim();
    if (trimmed && !trimmed.includes("@")) {
      return trimmed.slice(0, 50);
    }
  }
  const suffix = identity.subject.slice(-4) || "user";
  return `Neighbor ${suffix}`;
}
