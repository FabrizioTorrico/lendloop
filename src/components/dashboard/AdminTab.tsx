"use client";

import { useMutation, useQuery } from "convex/react";
import { Award, ShieldAlert, Trash2 } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  TOOL_CATEGORY_LABELS,
  type ToolCategory,
} from "@convex/lib/loanRules";
import { extractErrorMessage } from "@/lib/format";
import {
  AutomationActivityBadge,
  type AutomationEventView,
} from "./AutomationActivityBadge";

export function AdminTab() {
  const tools = useQuery(api.tools.listAuthenticated, {});
  const loans = useQuery(api.loans.listAllLoansAdmin);
  const users = useQuery(api.loans.listAllUsersAdmin);
  const archiveTool = useMutation(api.tools.archiveTool);
  const setTrustedLender = useMutation(api.loans.setTrustedLender);

  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  async function handleAdminRemove(toolId: Id<"tools">, name: string) {
    setFeedback(null);
    try {
      const res = await archiveTool({ toolId });
      setFeedback({
        type: "success",
        text: `Archived "${name}" (${res.cancelledPendingCount} pending requests cancelled).`,
      });
    } catch (err) {
      setFeedback({ type: "error", text: extractErrorMessage(err) });
    }
  }

  async function handleToggleTrust(
    targetUserId: Id<"users">,
    nextVal: boolean
  ) {
    setFeedback(null);
    try {
      await setTrustedLender({ targetUserId, isTrustedLender: nextVal });
      setFeedback({
        type: "success",
        text: nextVal
          ? "Marked neighbor as Trusted Lender."
          : "Removed Trusted Lender badge.",
      });
    } catch (err) {
      setFeedback({ type: "error", text: extractErrorMessage(err) });
    }
  }

  return (
    <div className="space-y-8">
      <div className="flex items-center gap-2 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 text-xs text-sky-900">
        <ShieldAlert className="h-4 w-4 shrink-0 text-sky-700" />
        <span>
          Admin actions below are enforced server-side via Convex{" "}
          <code>requireAdmin</code> guards.
        </span>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2 text-sm ${
            feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {/* Lenders / Trusted Lender toggles */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-normal text-[#132620]">
          Neighbors &amp; Trusted Lenders
        </h2>
        <div className="rounded-xl border border-[#e5e2dc] bg-white divide-y divide-[#efede8]">
          {users === undefined ? (
            <div className="p-6 text-sm text-neutral-500">Loading users…</div>
          ) : users.length === 0 ? (
            <div className="p-6 text-sm text-neutral-500">No users yet.</div>
          ) : (
            users.map((u) => (
              <div
                key={u._id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div className="flex items-center gap-2">
                  <span className="text-sm font-medium text-neutral-900">
                    {u.displayName}
                  </span>
                  <span className="rounded bg-neutral-100 px-2 py-0.5 text-[11px] font-medium uppercase text-neutral-600">
                    {u.role}
                  </span>
                  {u.isTrustedLender && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 border border-sky-200">
                      <Award className="h-3 w-3" />
                      Trusted Lender
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleToggleTrust(u._id, !u.isTrustedLender)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium cursor-pointer border ${
                    u.isTrustedLender
                      ? "border-neutral-300 text-neutral-700 hover:bg-neutral-50"
                      : "border-sky-300 bg-sky-600 text-white hover:bg-sky-700"
                  }`}
                >
                  {u.isTrustedLender
                    ? "Revoke Trusted Lender"
                    : "Mark Trusted Lender"}
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* Moderation: remove any listing */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-normal text-[#132620]">
          Moderate Active Listings ({tools ? tools.length : "…"})
        </h2>
        <div className="rounded-xl border border-[#e5e2dc] bg-white divide-y divide-[#efede8]">
          {tools === undefined ? (
            <div className="p-6 text-sm text-neutral-500">Loading tools…</div>
          ) : tools.length === 0 ? (
            <div className="p-6 text-sm text-neutral-500">
              No active listings.
            </div>
          ) : (
            tools.map((tool) => (
              <div
                key={tool._id}
                className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5"
              >
                <div>
                  <span className="text-sm font-medium text-neutral-900">
                    {tool.name}
                  </span>
                  <p className="text-xs text-neutral-500">
                    {TOOL_CATEGORY_LABELS[tool.category as ToolCategory]} ·
                    Owner: {tool.ownerDisplayName} ·{" "}
                    {tool.availabilityStatus === "available"
                      ? "Available"
                      : "On loan"}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleAdminRemove(tool._id, tool.name)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 cursor-pointer"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  Remove listing
                </button>
              </div>
            ))
          )}
        </div>
      </section>

      {/* All Loans across neighbors */}
      <section className="space-y-3">
        <h2 className="font-display text-2xl font-normal text-[#132620]">
          All Neighborhood Loans ({loans ? loans.length : "…"})
        </h2>
        {loans === undefined ? (
          <div className="rounded-xl border border-[#e5e2dc] bg-white p-6 text-sm text-neutral-500">
            Loading loans…
          </div>
        ) : loans.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[#d6d2c9] bg-white p-8 text-center text-sm text-neutral-500">
            No loans recorded yet.
          </div>
        ) : (
          <div className="space-y-3">
            {loans.map((loan) => (
              <article
                key={loan._id}
                className="rounded-xl border border-[#e5e2dc] bg-white p-4 shadow-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <span className="text-sm font-semibold text-neutral-900">
                      {loan.toolName}
                    </span>
                    {loan.toolIsArchived && (
                      <span className="ml-2 rounded bg-neutral-100 px-2 py-0.5 text-[11px] text-neutral-500">
                        Archived
                      </span>
                    )}
                    <p className="mt-0.5 text-xs text-neutral-600">
                      Lender: <strong>{loan.ownerDisplayName}</strong> →
                      Borrower: <strong>{loan.borrowerDisplayName}</strong> ·{" "}
                      {loan.startDate} to {loan.endDate} (UTC)
                    </p>
                  </div>
                  <span className="rounded-full border border-[#d6d2c9] bg-neutral-50 px-2.5 py-0.5 text-xs font-medium capitalize text-neutral-700">
                    {loan.status}
                  </span>
                </div>
                <AutomationActivityBadge
                  events={loan.recentAutomation as AutomationEventView[]}
                />
              </article>
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
