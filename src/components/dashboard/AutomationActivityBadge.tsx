"use client";

import { Activity, AlertTriangle, CheckCircle2 } from "lucide-react";
import { formatRelativeTime } from "@/lib/format";

export interface AutomationEventView {
  _id: string;
  workflow: "request_notification" | "overdue_reminder";
  eventType: string;
  status: "sent" | "logged" | "failed";
  summary: string;
  createdAt: number;
}

export function AutomationActivityBadge({
  events,
}: {
  events: AutomationEventView[];
}) {
  if (!events || events.length === 0) {
    return (
      <div className="mt-3 flex items-center gap-1.5 text-xs text-neutral-400">
        <Activity className="h-3.5 w-3.5" />
        <span>No automation events logged yet</span>
      </div>
    );
  }

  const latest = events[0];
  const isFailed = latest.status === "failed";

  return (
    <div
      className={`mt-3 rounded-lg border px-3 py-2 text-xs ${
        isFailed
          ? "border-rose-200 bg-rose-50 text-rose-800"
          : "border-[#e5e2dc] bg-[#faf9f7] text-neutral-700"
      }`}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 font-medium">
          {isFailed ? (
            <AlertTriangle className="h-3.5 w-3.5 text-rose-600" />
          ) : (
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />
          )}
          {latest.summary}
        </span>
        <span className="shrink-0 text-neutral-500">
          {formatRelativeTime(latest.createdAt)}
        </span>
      </div>
      {events.length > 1 && (
        <details className="mt-1.5">
          <summary className="cursor-pointer text-[11px] text-neutral-500 hover:text-neutral-700">
            View {events.length - 1} earlier automation{" "}
            {events.length - 1 === 1 ? "event" : "events"}
          </summary>
          <ul className="mt-1.5 space-y-1 border-t border-[#e5e2dc] pt-1.5">
            {events.slice(1).map((ev) => (
              <li
                key={ev._id}
                className="flex items-center justify-between gap-2 text-[11px] text-neutral-600"
              >
                <span>{ev.summary}</span>
                <span className="shrink-0 text-neutral-400">
                  {formatRelativeTime(ev.createdAt)}
                </span>
              </li>
            ))}
          </ul>
        </details>
      )}
    </div>
  );
}
