"use client";

import { useMutation, useQuery } from "convex/react";
import { Award, Calendar, Filter, X } from "lucide-react";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  getTodayUtcIso,
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  TOOL_CONDITION_LABELS,
  type ToolCategory,
  type ToolCondition,
} from "@convex/lib/loanRules";
import { extractErrorMessage } from "@/lib/format";

export function BrowseToolsTab() {
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory | "all">("all");
  const tools = useQuery(
    api.tools.listAuthenticated,
    selectedCategory === "all" ? {} : { category: selectedCategory }
  );
  const requestBorrow = useMutation(api.loans.requestBorrow);

  const [borrowingTool, setBorrowingTool] = useState<{
    _id: Id<"tools">;
    name: string;
  } | null>(null);
  const todayUtc = getTodayUtcIso();
  const [startDate, setStartDate] = useState(todayUtc);
  const [endDate, setEndDate] = useState(todayUtc);
  const [note, setNote] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{
    type: "error" | "success";
    text: string;
  } | null>(null);

  async function handleBorrowSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!borrowingTool) return;
    setSubmitting(true);
    setFeedback(null);
    try {
      await requestBorrow({
        toolId: borrowingTool._id,
        startDate,
        endDate,
        note: note.trim() || undefined,
      });
      setFeedback({
        type: "success",
        text: `Borrow request sent for "${borrowingTool.name}".`,
      });
      setBorrowingTool(null);
      setNote("");
    } catch (err) {
      setFeedback({ type: "error", text: extractErrorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-normal text-[#132620]">
            Neighborhood Tools
          </h2>
          <p className="text-xs text-[#52525b]">
            Filter by category and request available tools. Dates are evaluated
            in UTC.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-neutral-400" />
          <select
            aria-label="Filter tools by category"
            value={selectedCategory}
            onChange={(e) =>
              setSelectedCategory(e.target.value as ToolCategory | "all")
            }
            className="rounded-lg border border-[#d6d2c9] bg-white px-3 py-1.5 text-sm text-neutral-800 focus:border-[#0f4c5c] focus:outline-none"
          >
            <option value="all">All categories</option>
            {TOOL_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {TOOL_CATEGORY_LABELS[cat]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {feedback && (
        <div
          className={`rounded-lg border px-4 py-2.5 text-sm ${
            feedback.type === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.text}
        </div>
      )}

      {tools === undefined ? (
        <div className="rounded-xl border border-[#e5e2dc] bg-white p-8 text-center text-sm text-neutral-500">
          Loading tools…
        </div>
      ) : tools.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#d6d2c9] bg-white p-10 text-center text-sm text-neutral-500">
          No tools found in this category yet.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2">
          {tools.map((tool) => {
            const isAvailable = tool.availabilityStatus === "available";
            return (
              <article
                key={tool._id}
                className="flex flex-col justify-between rounded-xl border border-[#e5e2dc] bg-white p-5 shadow-xs"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="text-base font-semibold text-neutral-900">
                      {tool.name}
                    </h3>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-medium border ${
                        isAvailable
                          ? "border-emerald-200 bg-emerald-50 text-emerald-700"
                          : "border-amber-200 bg-amber-50 text-amber-800"
                      }`}
                    >
                      {isAvailable ? "Available" : "On loan"}
                    </span>
                  </div>

                  <div className="mt-2 flex flex-wrap items-center gap-2 text-xs text-neutral-500">
                    <span className="rounded bg-neutral-100 px-2 py-0.5 font-medium text-neutral-700">
                      {TOOL_CATEGORY_LABELS[tool.category as ToolCategory]}
                    </span>
                    <span className="rounded bg-neutral-100 px-2 py-0.5 text-neutral-600">
                      Condition:{" "}
                      {TOOL_CONDITION_LABELS[tool.condition as ToolCondition]}
                    </span>
                  </div>

                  <p className="mt-3 text-sm text-neutral-600 leading-relaxed">
                    {tool.description}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#efede8] pt-3">
                  <div className="flex items-center gap-1.5 text-xs text-neutral-600">
                    <span>Lent by {tool.ownerDisplayName}</span>
                    {tool.ownerIsTrustedLender && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-medium text-sky-800 border border-sky-200">
                        <Award className="h-3 w-3" />
                        Trusted Lender
                      </span>
                    )}
                  </div>

                  {tool.isOwnTool ? (
                    <span className="text-xs font-medium text-neutral-400">
                      Your listing
                    </span>
                  ) : (
                    <button
                      type="button"
                      disabled={!isAvailable}
                      onClick={() => {
                        setFeedback(null);
                        setStartDate(todayUtc);
                        setEndDate(todayUtc);
                        setBorrowingTool({ _id: tool._id, name: tool.name });
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1c5d4b] px-3 py-1.5 text-xs font-medium text-white transition hover:bg-[#154739] disabled:cursor-not-allowed disabled:bg-neutral-200 disabled:text-neutral-500 cursor-pointer"
                    >
                      <Calendar className="h-3.5 w-3.5" />
                      Request to borrow
                    </button>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {borrowingTool && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="borrow-dialog-title"
        >
          <div className="w-full max-w-md rounded-xl border border-[#e5e2dc] bg-white p-6 shadow-lg">
            <div className="flex items-center justify-between">
              <h3
                id="borrow-dialog-title"
                className="text-base font-semibold text-neutral-900"
              >
                Request to borrow: {borrowingTool.name}
              </h3>
              <button
                type="button"
                onClick={() => setBorrowingTool(null)}
                className="rounded-md p-1 text-neutral-400 hover:bg-neutral-100 hover:text-neutral-700 cursor-pointer"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleBorrowSubmit} className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <label className="block text-xs font-medium text-neutral-700">
                  Start date (UTC)
                  <input
                    type="date"
                    required
                    min={todayUtc}
                    value={startDate}
                    onChange={(e) => {
                      setStartDate(e.target.value);
                      if (e.target.value > endDate) setEndDate(e.target.value);
                    }}
                    className="mt-1 w-full rounded-lg border border-[#d6d2c9] px-3 py-2 text-sm text-neutral-900 focus:border-[#0f4c5c] focus:outline-none"
                  />
                </label>
                <label className="block text-xs font-medium text-neutral-700">
                  End date (UTC)
                  <input
                    type="date"
                    required
                    min={startDate || todayUtc}
                    value={endDate}
                    onChange={(e) => setEndDate(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-[#d6d2c9] px-3 py-2 text-sm text-neutral-900 focus:border-[#0f4c5c] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block text-xs font-medium text-neutral-700">
                Optional note (max 240 chars)
                <textarea
                  rows={3}
                  maxLength={240}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="When you'd like to pick it up or what project it's for"
                  className="mt-1 w-full rounded-lg border border-[#d6d2c9] px-3 py-2 text-sm text-neutral-900 focus:border-[#0f4c5c] focus:outline-none"
                />
              </label>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBorrowingTool(null)}
                  className="rounded-lg border border-[#d6d2c9] px-4 py-2 text-xs font-medium text-neutral-700 hover:bg-neutral-50 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="rounded-lg bg-[#1c5d4b] px-4 py-2 text-xs font-medium text-white hover:bg-[#154739] disabled:opacity-50 cursor-pointer"
                >
                  {submitting ? "Sending…" : "Submit request"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
