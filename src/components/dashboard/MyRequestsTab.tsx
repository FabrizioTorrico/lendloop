"use client";

import { useMutation, useQuery } from "convex/react";
import { Award } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { extractErrorMessage } from "@/lib/format";
import {
  AutomationActivityBadge,
  type AutomationEventView,
} from "./AutomationActivityBadge";

const STATUS_STYLES: Record<string, string> = {
  pending: "border-amber-200 bg-amber-50 text-amber-800",
  approved: "border-emerald-200 bg-emerald-50 text-emerald-700",
  declined: "border-rose-200 bg-rose-50 text-rose-700",
  cancelled: "border-neutral-200 bg-neutral-100 text-neutral-600",
  returned: "border-sky-200 bg-sky-50 text-sky-800",
};

export function MyRequestsTab() {
  const requests = useQuery(api.loans.listMyRequests);
  const cancelRequest = useMutation(api.loans.cancelRequest);
  const [error, setError] = useState<string | null>(null);

  async function handleCancel(loanId: Id<"loans">) {
    setError(null);
    try {
      await cancelRequest({ loanId });
    } catch (err) {
      setError(extractErrorMessage(err));
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-normal text-[#132620]">My Requests</h2>
        <p className="text-xs text-[#52525b]">
          Track tools you have asked to borrow and recent workflow activity.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800">
          {error}
        </div>
      )}

      {requests === undefined ? (
        <div className="rounded-xl border border-[#e5e2dc] bg-white p-8 text-center text-sm text-neutral-500">
          Loading your requests…
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d6d2c9] bg-white p-10 text-center text-sm text-neutral-500">
          You have not requested to borrow any tools yet.
        </div>
      ) : (
        <div className="space-y-3">
          {requests.map((loan) => (
            <article
              key={loan._id}
              className="rounded-xl border border-[#e5e2dc] bg-white p-5 shadow-xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-semibold text-neutral-900">
                      {loan.toolName}
                    </h3>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-medium capitalize ${
                        STATUS_STYLES[loan.status] ?? STATUS_STYLES.cancelled
                      }`}
                    >
                      {loan.status}
                    </span>
                  </div>
                  <p className="mt-1 flex items-center gap-1.5 text-xs text-neutral-600">
                    <span>Owner: {loan.ownerDisplayName}</span>
                    {loan.ownerIsTrustedLender && (
                      <span className="inline-flex items-center gap-0.5 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 border border-sky-200">
                        <Award className="h-3 w-3" />
                        Trusted Lender
                      </span>
                    )}
                    <span>·</span>
                    <span>
                      {loan.startDate} → {loan.endDate} (UTC)
                    </span>
                  </p>
                  {loan.note && (
                    <p className="mt-2 text-xs text-neutral-500">
                      Your note: &ldquo;{loan.note}&rdquo;
                    </p>
                  )}
                  {loan.decisionNote && (
                    <p className="mt-1 text-xs text-neutral-500">
                      Note: {loan.decisionNote}
                    </p>
                  )}
                </div>

                {loan.status === "pending" && (
                  <button
                    type="button"
                    onClick={() => handleCancel(loan._id)}
                    className="rounded-lg border border-[#d6d2c9] px-3 py-1.5 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                  >
                    Cancel request
                  </button>
                )}
              </div>

              <AutomationActivityBadge
                events={loan.recentAutomation as AutomationEventView[]}
              />
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
