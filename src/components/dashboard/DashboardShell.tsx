"use client";

import { UserButton } from "@clerk/nextjs";
import { useConvexAuth, useMutation, useQuery } from "convex/react";
import { Award, Shield } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { api } from "@convex/_generated/api";
import { BrandMark } from "@/components/BrandMark";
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
    <div className="min-h-screen flex flex-col bg-white">
      <header className="bg-[#132620] text-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-4">
          <Link href="/" className="transition hover:opacity-90">
            <BrandMark light />
          </Link>

          <div className="flex items-center gap-3">
            {me && (
              <div className="hidden sm:flex items-center gap-2 text-xs">
                <span className="font-medium text-[#e4ece8]">
                  {me.displayName}
                </span>
                {isAdmin && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-[#cfe3d8] px-2.5 py-0.5 font-semibold text-[#132620]">
                    <Shield className="h-3 w-3" />
                    Admin
                  </span>
                )}
                {me.isTrustedLender && (
                  <span className="inline-flex items-center gap-1 rounded-full border border-[#8bc4ae]/60 px-2.5 py-0.5 font-medium text-[#cfe3d8]">
                    <Award className="h-3 w-3" />
                    Trusted Lender
                  </span>
                )}
              </div>
            )}
            <UserButton />
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl flex-1 px-6 py-8">
        {syncError && (
          <div className="mb-6 border border-rose-300 bg-rose-50 p-4 text-sm text-rose-900">
            <strong>Account sync failed:</strong> {syncError}
          </div>
        )}

        {/* Gate authenticated tab queries until `me` is synced to prevent first-login race */}
        {isLoading || !isAuthenticated || me === undefined || me === null ? (
          <div className="border border-[#e4e4e0] bg-[#fafaf8] p-12 text-center text-sm text-[#52525b]">
            Setting up your LendLoop session…
          </div>
        ) : (
          <>
            <nav
              aria-label="Dashboard sections"
              className="mb-8 flex flex-wrap gap-1 border-b border-[#e4e4e0]"
            >
              {tabs.map((tab) => {
                const active = activeTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveTab(tab.id)}
                    className={`-mb-px border-b-2 px-4 py-3 text-sm font-medium transition cursor-pointer ${
                      active
                        ? "border-[#132620] text-[#132620]"
                        : "border-transparent text-[#52525b] hover:border-[#d4d4d0] hover:text-[#18181b]"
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
