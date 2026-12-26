"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Award, Shield, Wrench } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@convex/_generated/api";
import { extractErrorMessage } from "@/lib/format";
import { AdminTab } from "./AdminTab";
import { BrowseToolsTab } from "./BrowseToolsTab";
import { IncomingRequestsTab } from "./IncomingRequestsTab";
import { MyListingsTab } from "./MyListingsTab";
import { MyRequestsTab } from "./MyRequestsTab";

type TabId = "browse" | "my_listings" | "my_requests" | "incoming" | "admin";

export function DashboardShell() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  const me = useQuery(api.users.me, isAuthenticated ? {} : "skip");
  const syncCurrentUser = useMutation(api.users.syncCurrentUser);

  const [activeTab, setActiveTab] = useState<TabId>("browse");
  const [syncError, setSyncError] = useState<string | null>(null);
  const syncedRef = useRef(false);

  // Sync user on every authenticated session mount (symmetric role derivation & first-login bootstrap).
  useEffect(() => {
    if (!isAuthenticated || syncedRef.current) return;
    syncedRef.current = true;
    syncCurrentUser().catch((err) => {
      syncedRef.current = false;
      setSyncError(extractErrorMessage(err));
    });
  }, [isAuthenticated, syncCurrentUser]);

  const isAdmin = me?.role === "admin";

  const tabs: Array<{ id: TabId; label: string }> = [
    { id: "browse", label: "Browse" },
    { id: "my_listings", label: "My listings" },
    { id: "my_requests", label: "My requests" },
    { id: "incoming", label: "Incoming requests" },
    ...(isAdmin ? [{ id: "admin" as const, label: "Admin" }] : []),
  ];

  return (
    <div className="min-h-screen flex flex-col">
      <header className="border-b border-[#e5e2dc] bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-6 py-3.5">
          <Link href="/" className="flex items-center gap-2.5">
            <span className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-[#0f4c5c] text-white">
              <Wrench className="h-4 w-4" />
            </span>
            <span className="text-base font-semibold tracking-tight text-neutral-900">
              LendLoop
            </span>
          </Link>

          <div className="flex items-center gap-3">
            {me && (
              <div className="hidden sm:flex items-center gap-2 text-xs">
                <span className="font-medium text-neutral-700">
                  {me.displayName}
                </span>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-sky-200 bg-sky-50 px-2 py-0.5 font-medium text-sky-800">
                    <Shield className="h-3 w-3" />
                    Admin
                  </span>
                )}
                {me.isTrustedLender && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2 py-0.5 font-medium text-emerald-800">
                    <Award className="h-3 w-3" />
                    Trusted Lender
                  </span>
                )}
              </div>
            )}
            <UserButton afterSignOutUrl="/" />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">
        {syncError && (
          <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
            <strong>Account sync failed:</strong> {syncError}
          </div>
        )}

        {/* Gate all authenticated tab queries until `me` is synced to prevent first-login race */}
        {isLoading || !isAuthenticated || me === undefined || me === null ? (
          <div className="rounded-xl border border-[#e5e2dc] bg-white p-10 text-center text-sm text-neutral-500">
            Setting up your LendLoop session…
          </div>
        ) : (
          <>
            <nav
              aria-label="Dashboard sections"
              className="mb-6 flex flex-wrap gap-1.5 border-b border-[#e5e2dc] pb-3"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`rounded-lg px-3.5 py-2 text-xs font-medium transition cursor-pointer ${
                      active
                        ? "bg-[#0f4c5c] text-white"
                        : "text-neutral-600 hover:bg-neutral-100 hover:text-neutral-900"
                    }`}
                  >
                    {tab.label}
                  </button>
                );
              })}
            </nav>

            {activeTab === "browse" && <BrowseToolsTab />}
            {activeTab === "my_listings" && <MyListingsTab />}
            {activeTab === "my_requests" && <MyRequestsTab />}
            {activeTab === "incoming" && <IncomingRequestsTab />}
            {activeTab === "admin" && isAdmin && <AdminTab />}
          </>
        )}
      </main>
    </div>
  );
}
