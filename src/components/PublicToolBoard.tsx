"use client";

import { Show, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import Link from "next/link";
import { useState } from "react";
import { api } from "@convex/_generated/api";
import {
  TOOL_CATEGORIES,
  TOOL_CATEGORY_LABELS,
  type ToolCategory,
} from "@convex/lib/loanRules";
import { BrandMark } from "./BrandMark";
import { isClerkConfigured } from "./Providers";

function NavAuthControl() {
  if (!isClerkConfigured()) {
    return (
      <a
        href="https://dashboard.clerk.com"
        target="_blank"
        rel="noopener noreferrer"
        className="border border-white/40 px-4 py-2 text-sm font-medium text-white transition hover:border-white hover:bg-white/10"
      >
        Configure Clerk
      </a>
    );
  }

  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal" forceRedirectUrl="/dashboard">
          <button
            type="button"
            className="border border-white/45 px-4 py-2 text-sm font-medium text-white transition hover:border-white hover:bg-white/10 cursor-pointer"
          >
            Sign in
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Link
          href="/dashboard"
          className="bg-[#eae8df] px-4 py-2 text-sm font-semibold text-[#132620] transition hover:bg-white"
        >
          Open dashboard
        </Link>
      </Show>
    </>
  );
}

function HeroPrimaryAction() {
  if (!isClerkConfigured()) {
    return (
      <a
        href="https://dashboard.clerk.com"
        target="_blank"
        rel="noopener noreferrer"
        className="inline-block bg-[#eae8df] px-6 py-3 text-sm font-semibold text-[#132620] transition hover:bg-white"
      >
        Configure Clerk keys to sign in
      </a>
    );
  }

  return (
    <>
      <Show when="signed-out">
        <SignInButton mode="modal" forceRedirectUrl="/dashboard">
          <button
            type="button"
            className="inline-block bg-[#eae8df] px-6 py-3 text-sm font-semibold text-[#132620] transition hover:bg-white cursor-pointer"
          >
            Sign in to lend or borrow
          </button>
        </SignInButton>
      </Show>
      <Show when="signed-in">
        <Link
          href="/dashboard"
          className="inline-block bg-[#eae8df] px-6 py-3 text-sm font-semibold text-[#132620] transition hover:bg-white"
        >
          Go to your board
        </Link>
      </Show>
    </>
  );
}

export function PublicToolBoard() {
  const availableTools = useQuery(api.tools.listPublicAvailable);
  const [selectedCategory, setSelectedCategory] = useState<ToolCategory | "all">(
    "all"
  );
  const clerkReady = isClerkConfigured();

  const filteredTools =
    availableTools?.filter((t) =>
      selectedCategory === "all" ? true : t.category === selectedCategory
    ) ?? [];

  const activeCategoryCounts = new Map<string, number>();
  for (const t of availableTools ?? []) {
    activeCategoryCounts.set(
      t.category,
      (activeCategoryCounts.get(t.category) ?? 0) + 1
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-white">
      {/* Deep Workshop Pine Header + Editorial Hero */}
      <div className="relative overflow-hidden bg-[#132620] text-white">
        {/* Subtle architectural contour lines echoing editorial craft */}
        <svg
          aria-hidden="true"
          viewBox="0 0 1440 420"
          fill="none"
          preserveAspectRatio="none"
          className="pointer-events-none absolute inset-x-0 bottom-0 h-[72%] w-full opacity-35"
        >
          <path
            d="M-60 320C140 240 290 360 510 265C730 170 880 280 1110 205C1260 155 1370 185 1500 220"
            stroke="#345f50"
            strokeWidth="1.2"
          />
          <path
            d="M-60 355C170 270 330 390 560 295C780 205 940 315 1170 245C1300 205 1400 230 1500 255"
            stroke="#2a4f42"
            strokeWidth="1.2"
          />
          <path
            d="M-60 285C160 190 310 320 540 230C760 145 910 240 1140 165C1290 115 1390 145 1500 180"
            stroke="#254439"
            strokeWidth="1.1"
          />
          <path
            d="M-60 390C210 310 390 410 620 330C840 255 1010 355 1240 285C1360 248 1430 275 1500 295"
            stroke="#1e3a30"
            strokeWidth="1.2"
          />
        </svg>

        <header className="relative z-10 border-b border-white/10">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
            <BrandMark light />
            <nav
              aria-label="Primary"
              className="flex items-center gap-6 text-sm"
            >
              <a
                href="#available-tools"
                className="hidden sm:inline text-[#d2ddd8] transition hover:text-white"
              >
                Available tools
              </a>
              <a
                href="#how-it-works"
                className="hidden sm:inline text-[#d2ddd8] transition hover:text-white"
              >
                How it works
              </a>
              <NavAuthControl />
            </nav>
          </div>
        </header>

        <section className="relative z-10 mx-auto grid max-w-6xl gap-10 px-6 py-16 lg:grid-cols-12 lg:items-center lg:py-20">
          <div className="lg:col-span-7">
            <h1 className="font-display text-4xl font-normal leading-[1.08] tracking-[-0.02em] text-white sm:text-5xl lg:text-[54px]">
              Borrow what you need.
              <br />
              Lend what you don&apos;t.
            </h1>
            <p className="mt-5 max-w-xl text-base leading-relaxed text-[#d2ddd8]">
              A neighborhood tool-lending board designed around privacy and
              accountability. Browse available equipment below, then sign in to
              request dates, approve loans, or list your own tools.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-5">
              <HeroPrimaryAction />
              <span className="text-xs text-[#a9bfb6]">
                Public listings omit owner names and contact details.
              </span>
            </div>
          </div>

          <div className="lg:col-span-5 lg:justify-self-end w-full max-w-sm">
            <div className="rounded-[28px] bg-[#cfe3d8] px-8 py-9 text-[#132620]">
              <div className="inline-block rounded-full bg-[#132620] px-3 py-1 text-[11px] font-medium tracking-wide text-white">
                Neighborhood Board
              </div>
              <div className="mt-5 font-display text-5xl font-normal leading-none tracking-tight tabular-nums">
                {availableTools === undefined ? "—" : availableTools.length}
              </div>
              <p className="mt-2 font-display text-xl text-[#132620]">
                {availableTools?.length === 1
                  ? "Tool ready to borrow"
                  : "Tools ready to borrow"}
              </p>
              <p className="mt-3 text-xs leading-relaxed text-[#29493d]">
                Real-time inventory from Convex. Sign in to view tool condition,
                Trusted Lender badges, and request pickup dates.
              </p>
              <div className="mt-6 border-t border-[#132620]/15 pt-4 text-xs text-[#213d33] space-y-1.5">
                <div>1. Request a date range</div>
                <div>2. Lender approves or declines</div>
                <div>3. Automated reminders track returns</div>
              </div>
            </div>
          </div>
        </section>
      </div>

      {/* Main Pure-White Content Canvas */}
      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-14">
        {!clerkReady && (
          <div className="mb-10 border border-amber-300 bg-amber-50 px-5 py-3.5 text-xs text-amber-950">
            <strong>Clerk keys pending in <code>.env.local</code>:</strong>{" "}
            Convex is running locally and serving the public board below. Add{" "}
            <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
            <code>CLERK_SECRET_KEY</code> to enable sign-in and{" "}
            <code>/dashboard</code>.
          </div>
        )}

        <section id="available-tools">
          <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#e4e4e0] pb-4">
            <div>
              <h2 className="font-display text-3xl font-normal tracking-tight text-[#132620]">
                Available Tools
              </h2>
              <p className="mt-1 text-sm text-[#52525b]">
                Read-only directory showing tool name and category only.
              </p>
            </div>
            <span className="font-mono text-xs text-[#52525b] tabular-nums">
              {availableTools === undefined
                ? "Syncing…"
                : `${filteredTools.length} of ${availableTools.length} shown`}
            </span>
          </div>

          {/* Minimal category filter strip */}
          <div
            role="tablist"
            aria-label="Filter available tools by category"
            className="mt-4 flex flex-wrap gap-2"
          >
            <button
              type="button"
              role="tab"
              aria-selected={selectedCategory === "all"}
              onClick={() => setSelectedCategory("all")}
              className={`border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                selectedCategory === "all"
                  ? "border-[#132620] bg-[#132620] text-white"
                  : "border-[#d4d4d0] bg-white text-[#3f3f46] hover:border-[#132620]"
              }`}
            >
              All ({availableTools?.length ?? 0})
            </button>
            {TOOL_CATEGORIES.map((cat) => {
              const count = activeCategoryCounts.get(cat) ?? 0;
              return (
                <button
                  key={cat}
                  type="button"
                  role="tab"
                  aria-selected={selectedCategory === cat}
                  onClick={() => setSelectedCategory(cat)}
                  className={`border px-3 py-1.5 text-xs font-medium transition cursor-pointer ${
                    selectedCategory === cat
                      ? "border-[#132620] bg-[#132620] text-white"
                      : "border-[#d4d4d0] bg-white text-[#3f3f46] hover:border-[#132620]"
                  }`}
                >
                  {TOOL_CATEGORY_LABELS[cat]} ({count})
                </button>
              );
            })}
          </div>

          {/* Crisp Ledger Table */}
          <div className="mt-6 border border-[#e4e4e0]">
            <div className="grid grid-cols-12 border-b border-[#e4e4e0] bg-[#f7f7f5] px-5 py-3 text-xs font-medium text-[#52525b]">
              <div className="col-span-7 sm:col-span-8">Tool name</div>
              <div className="col-span-5 sm:col-span-4 text-right">
                Category
              </div>
            </div>

            {availableTools === undefined ? (
              <div className="px-5 py-12 text-center text-sm text-[#52525b]">
                Loading available tools from Convex…
              </div>
            ) : filteredTools.length === 0 ? (
              <div className="px-6 py-14 text-center">
                <p className="font-display text-xl text-[#132620]">
                  {availableTools.length === 0
                    ? "No tools are listed on the board yet."
                    : "No available tools in this category."}
                </p>
                <p className="mt-1.5 text-sm text-[#52525b]">
                  {availableTools.length === 0
                    ? "Sign in to publish the first drill, ladder, or camping kit in your neighborhood."
                    : "Choose another category or sign in to list one."}
                </p>
                {clerkReady && availableTools.length === 0 && (
                  <div className="mt-5">
                    <Show when="signed-out">
                      <SignInButton mode="modal" forceRedirectUrl="/dashboard">
                        <button
                          type="button"
                          className="bg-[#1c5d4b] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#154739] cursor-pointer"
                        >
                          Sign in to list the first tool
                        </button>
                      </SignInButton>
                    </Show>
                    <Show when="signed-in">
                      <Link
                        href="/dashboard"
                        className="inline-block bg-[#1c5d4b] px-5 py-2.5 text-xs font-semibold text-white transition hover:bg-[#154739]"
                      >
                        Add a tool in dashboard
                      </Link>
                    </Show>
                  </div>
                )}
              </div>
            ) : (
              <div className="divide-y divide-[#ecece8]">
                {filteredTools.map((tool) => (
                  <div
                    key={tool._id}
                    className="grid grid-cols-12 items-center px-5 py-4 transition hover:bg-[#fafaf8]"
                  >
                    <div className="col-span-7 sm:col-span-8 flex items-center gap-3">
                      <span
                        aria-hidden="true"
                        className="h-2 w-2 shrink-0 rounded-full bg-[#1c5d4b]"
                      />
                      <span className="text-sm font-medium text-[#18181b]">
                        {tool.name}
                      </span>
                    </div>
                    <div className="col-span-5 sm:col-span-4 text-right">
                      <span className="inline-block border border-[#e4e4e0] bg-[#f7f7f5] px-2.5 py-1 text-xs text-[#3f3f46]">
                        {TOOL_CATEGORY_LABELS[tool.category as ToolCategory] ??
                          tool.category}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Quiet 3-column operational summary */}
        <section
          id="how-it-works"
          className="mt-16 border-t border-[#e4e4e0] pt-10"
        >
          <div className="grid gap-8 sm:grid-cols-3">
            <div>
              <h3 className="font-display text-lg text-[#132620]">
                Privacy by default
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#52525b]">
                Anonymous visitors only receive tool names and categories.
                Personal emails are never persisted in the database or exposed
                to neighbors.
              </p>
            </div>
            <div>
              <h3 className="font-display text-lg text-[#132620]">
                Clear handoffs
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#52525b]">
                Borrowers request concrete dates, lenders approve or decline,
                and active loans prevent double-booking until marked returned.
              </p>
            </div>
            <div>
              <h3 className="font-display text-lg text-[#132620]">
                Automated reminders
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-[#52525b]">
                Signed n8n workflows log request updates and daily overdue
                reminders back to each loan so nothing gets forgotten.
              </p>
            </div>
          </div>
        </section>
      </main>

      <footer className="border-t border-[#e4e4e0] bg-[#fafaf8] py-6">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-6 text-xs text-[#52525b]">
          <span>LendLoop Neighborhood Tool Library</span>
          <span>Read-only public view</span>
        </div>
      </footer>
    </div>
  );
}
