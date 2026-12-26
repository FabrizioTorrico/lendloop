"use client";

import { SignedIn, SignedOut, SignInButton } from "@clerk/nextjs";
import { useQuery } from "convex/react";
import { ArrowRight, ShieldCheck, Wrench } from "lucide-react";
import Link from "next/link";
import { api } from "@convex/_generated/api";
import {
  TOOL_CATEGORY_LABELS,
  type ToolCategory,
} from "@convex/lib/loanRules";
import { isClerkConfigured } from "./Providers";

function AuthActionButton({ size = "sm" }: { size?: "sm" | "md" }) {
  const padding = size === "md" ? "px-5 py-2.5" : "px-4 py-2";
  const clerkReady = isClerkConfigured();

  if (!clerkReady) {
    return (
      <a
        href="https://dashboard.clerk.com"
        target="_blank"
        rel="noopener noreferrer"
        className={`inline-flex items-center gap-2 rounded-lg bg-[#0f4c5c] ${padding} text-sm font-medium text-white transition hover:bg-[#0a3642]`}
      >
        Configure Clerk to sign in
        <ArrowRight className="h-4 w-4" />
      </a>
    );
  }

  return (
    <>
      <SignedOut>
        <SignInButton mode="modal" forceRedirectUrl="/dashboard">
          <button
            type="button"
            className={`inline-flex items-center gap-2 rounded-lg bg-[#0f4c5c] ${padding} text-sm font-medium text-white transition hover:bg-[#0a3642] cursor-pointer`}
          >
            Sign in to lend or borrow
            <ArrowRight className="h-4 w-4" />
          </button>
        </SignInButton>
      </SignedOut>
      <SignedIn>
        <Link
          href="/dashboard"
          className={`inline-flex items-center gap-2 rounded-lg bg-[#0f4c5c] ${padding} text-sm font-medium text-white transition hover:bg-[#0a3642]`}
        >
          {size === "md" ? "Open Neighborhood Board" : "Go to Dashboard"}
          <ArrowRight className="h-4 w-4" />
        </Link>
      </SignedIn>
    </>
  );
}

export function PublicToolBoard() {
  const availableTools = useQuery(api.tools.listPublicAvailable);
  const clerkReady = isClerkConfigured();

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[#e5e2dc] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-lg bg-[#0f4c5c] text-white">
              <Wrench className="h-5 w-5" />
            </span>
            <span className="text-lg font-semibold tracking-tight text-neutral-900">
              LendLoop
            </span>
          </div>

          <div className="flex items-center gap-3">
            <AuthActionButton size="sm" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-12">
        {!clerkReady && (
          <div className="mb-8 rounded-xl border border-amber-200 bg-amber-50 px-5 py-3.5 text-xs text-amber-900">
            <strong>Clerk keys pending in <code>.env.local</code>:</strong>{" "}
            Convex is connected locally and serving the public board below. Add{" "}
            <code>NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY</code> and{" "}
            <code>CLERK_SECRET_KEY</code> to <code>.env.local</code> (and set{" "}
            <code>CLERK_JWT_ISSUER_DOMAIN</code> in Convex) to activate sign-in
            and <code>/dashboard</code>.
          </div>
        )}

        <section className="mb-10 max-w-2xl">
          <h1 className="text-3xl font-bold tracking-tight text-neutral-900 sm:text-4xl">
            Borrow what you need. Lend what you don&apos;t.
          </h1>
          <p className="mt-3 text-base text-neutral-600 leading-relaxed">
            A neighborhood tool-lending board built with privacy first. Browse
            currently available tools below, then sign in to see details,
            request dates, or list your own gear.
          </p>
          <div className="mt-6 flex flex-wrap items-center gap-4">
            <AuthActionButton size="md" />
            <span className="inline-flex items-center gap-1.5 text-xs text-neutral-500">
              <ShieldCheck className="h-4 w-4 text-[#0f4c5c]" />
              Public view omits owner details by design
            </span>
          </div>
        </section>

        <section className="rounded-xl border border-[#e5e2dc] bg-white shadow-xs">
          <div className="flex items-center justify-between border-b border-[#e5e2dc] px-6 py-4">
            <div>
              <h2 className="text-base font-semibold text-neutral-900">
                Available Tools Nearby
              </h2>
              <p className="text-xs text-neutral-500">
                Read-only list showing tool name and category only.
              </p>
            </div>
            <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-medium text-emerald-700 border border-emerald-200">
              {availableTools ? `${availableTools.length} available` : "Loading…"}
            </span>
          </div>

          {availableTools === undefined ? (
            <div className="p-8 text-center text-sm text-neutral-500">
              Loading available tools from Convex…
            </div>
          ) : availableTools.length === 0 ? (
            <div className="p-10 text-center">
              <p className="text-sm font-medium text-neutral-700">
                No tools are currently available.
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                Sign in to list the first tool in your neighborhood.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-[#efede8]">
              {availableTools.map((tool) => (
                <div
                  key={tool._id}
                  className="flex items-center justify-between px-6 py-3.5"
                >
                  <span className="text-sm font-medium text-neutral-900">
                    {tool.name}
                  </span>
                  <span className="rounded-md bg-neutral-100 px-2.5 py-1 text-xs font-medium text-neutral-700">
                    {TOOL_CATEGORY_LABELS[tool.category as ToolCategory] ??
                      tool.category}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      </main>

      <footer className="border-t border-[#e5e2dc] bg-white py-5 text-center text-xs text-neutral-500">
        LendLoop · Neighborhood Tool-Lending Board
      </footer>
    </div>
  );
}
