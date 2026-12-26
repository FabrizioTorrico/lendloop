"use client";

import { useMutation, useQuery } from "convex/react";
import { Check, RotateCcw, X } from "lucide-react";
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

export function IncomingRequestsTab() {
  const requests = useQuery(api.loans.listIncomingRequests);
  const respondToRequest = useMutation(api.loans.respondToRequest);
  const markReturned = useMutation(api.loans.markReturned);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  async function handleDecision(
    loanId: Id<"loans">,
    decision: "approved" | "declined"
  ) {
    setBusyId(loanId);
    setError(null);
    try {
      await respondToRequest({ loanId, decision });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  async function handleReturn(loanId: Id<"loans">) {
    setBusyId(loanId);
    setError(null);
    try {
      await markReturned({ loanId });
    } catch (err) {
      setError(extractErrorMessage(err));
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-4">
      <div>
        <h2 className="font-display text-2xl font-normal text-[#132620]">
          Incoming Requests
        </h2>
        <p className="text-xs text-[#52525b]">
          Approve or decline requests for your tools, and mark active loans
          returned.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-sm text-rose-800">
          {error}
        </div>
      )}

      {requests === undefined ? (
        <div className="rounded-xl border border-[#e5e2dc] bg-white p-8 text-center text-sm text-neutral-500">
          Loading incoming requests…
        </div>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d6d2c9] bg-white p-10 text-center text-sm text-neutral-500">
          No borrow requests on your tools yet.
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
                  <p className="mt-1 text-xs text-neutral-600">
                    Borrower: <strong>{loan.borrowerDisplayName}</strong> ·{" "}
                    {loan.startDate} → {loan.endDate} (UTC)
                  </p>
                  {loan.note && (
                    <p className="mt-2 text-xs text-neutral-500">
                      Borrower note: &ldquo;{loan.note}&rdquo;
                    </p>
                  )}
                </div>

                <div className="flex items-center gap-2">
                  {loan.status === "pending" && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === loan._id}
                        onClick={() => handleDecision(loan._id, "approved")}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-medium text-white hover:bg-emerald-800 disabled:opacity-50 cursor-pointer"
                      >
                        <Check className="h-3.5 w-3.5" />
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === loan._id}
                        onClick={() => handleDecision(loan._id, "declined")}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:opacity-50 cursor-pointer"
                      >
                        <X className="h-3.5 w-3.5" />
                        Decline
                      </button>
                    </>
                  )}
                  {loan.status === "approved" && (
                    <button
                      type="button"
                      disabled={busyId === loan._id}
                      onClick={() => handleReturn(loan._id)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c5d4b] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#154739] disabled:opacity-50 cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Mark returned
                    </button>
                  )}
                </div>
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
