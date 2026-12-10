"use client";

import React, { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Bell,
  Bot,
  CheckCircle2,
  Cpu,
  LayoutDashboard,
  Menu,
  PackageCheck,
  PlusCircle,
  RotateCcw,
  SearchCheck,
  Shield,
  Sparkles,
  UserCheck,
  X,
} from "lucide-react";
import { useAppState } from "@/components/AppStateProvider";
import { createBrowserSupabaseClient } from "@/lib/supabase/client";
import type { DemoPersona } from "@/types/domain";

const NAV_ITEMS = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { href: "/matches", label: "AI Match Center", icon: Sparkles },
  { href: "/detective", label: "AI Detective", icon: Bot },
  { href: "/report-lost", label: "Report Lost Item", icon: PlusCircle },
  { href: "/report-found", label: "Report Found Item", icon: SearchCheck },
  { href: "/recovery", label: "Recovery Tracking", icon: PackageCheck },
  { href: "/notifications", label: "Notifications", icon: Bell },
];

export function AppShell({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { data, persona, setPersona, refresh, resetDemo } = useAppState();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [resetting, setResetting] = useState(false);

  const handleSignOut = async () => {
    const supabase = createBrowserSupabaseClient();
    if (supabase) {
      await supabase.auth.signOut();
      await refresh();
    }
  };

  const unreadCount =
    data?.notifications.filter((n) => !n.isRead).length ?? 0;

  const health = data?.health;

  const handleReset = async () => {
    setResetting(true);
    await resetDemo();
    setResetting(false);
  };

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-indigo-600 focus:px-4 focus:py-2 focus:text-xs focus:font-bold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>
      {/* Desktop Dark Navy Sidebar */}
      <aside className="hidden lg:flex lg:w-72 lg:flex-col lg:fixed lg:inset-y-0 bg-[#0B132B] text-slate-100 border-r border-slate-800/80">
        <div className="flex h-16 items-center gap-3 px-6 border-b border-slate-800/80">
          <Link href="/" className="flex items-center gap-3 group">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-blue-500 via-indigo-500 to-purple-600 shadow-lg shadow-indigo-500/30">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <div>
              <div className="text-sm font-bold tracking-tight text-white">
                Lost &amp; Found Detective
              </div>
              <div className="text-[11px] text-indigo-300 font-medium">
                Agentic Recovery OS
              </div>
            </div>
          </Link>
        </div>

        <nav aria-label="Primary navigation" className="flex-1 space-y-1.5 px-4 py-5 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const active = pathname === item.href;
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                  active
                    ? "bg-gradient-to-r from-blue-600/90 to-purple-600/90 text-white shadow-md shadow-indigo-900/50"
                    : "text-slate-300 hover:bg-slate-800/70 hover:text-white"
                }`}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  {item.label}
                </span>
                {item.href === "/notifications" && unreadCount > 0 && (
                  <span className="rounded-full bg-purple-500 px-2 py-0.5 text-[11px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
                {item.href === "/matches" && data?.stats.potentialMatches ? (
                  <span className="rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-semibold text-indigo-300">
                    {data.stats.potentialMatches}
                  </span>
                ) : null}
              </Link>
            );
          })}
        </nav>

        {/* System Mode & Reset Card */}
        <div className="p-4 border-t border-slate-800/80 space-y-3">
          <div className="rounded-xl bg-slate-900/90 p-3.5 border border-slate-800">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
                Engine Telemetry
              </span>
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                  health?.mode === "live"
                    ? "bg-emerald-500/20 text-emerald-300"
                    : "bg-amber-500/20 text-amber-300"
                }`}
              >
                <Cpu className="h-3 w-3" />
                {health ? health.mode.toUpperCase() : "LOADING"}
              </span>
            </div>
            <div className="space-y-1 text-xs text-slate-300">
              <div className="flex items-center justify-between">
                <span>Gemini Vision</span>
                <span className={health?.geminiConfigured ? "text-emerald-400" : "text-amber-300"}>
                  {health?.geminiConfigured ? "Live API" : "Fallback"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Supabase DB</span>
                <span className={health?.supabaseConfigured ? "text-emerald-400" : "text-amber-300"}>
                  {health?.supabaseConfigured ? "Connected" : "Demo Store"}
                </span>
              </div>
            </div>
          </div>

          <button
            onClick={handleReset}
            disabled={resetting}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-slate-700 bg-slate-800/60 px-3 py-2 text-xs font-medium text-slate-200 hover:bg-slate-800 transition disabled:opacity-50"
          >
            <RotateCcw className={`h-3.5 w-3.5 ${resetting ? "animate-spin" : ""}`} />
            {resetting ? "Resetting Demo..." : "Reset Demo Scenario"}
          </button>
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-50 lg:hidden flex"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
          onKeyDown={(e) => {
            if (e.key === "Escape") setMobileOpen(false);
          }}
        >
          <div
            aria-hidden="true"
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative w-72 max-w-full bg-[#0B132B] text-slate-100 flex flex-col z-10">
            <div className="flex h-16 items-center justify-between px-5 border-b border-slate-800">
              <span className="font-bold text-sm">Lost &amp; Found Detective</span>
              <button
                onClick={() => setMobileOpen(false)}
                aria-label="Close navigation menu"
                className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-800 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <nav aria-label="Mobile navigation" className="flex-1 space-y-1 p-4">
              {NAV_ITEMS.map((item) => {
                const Icon = item.icon;
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    onClick={() => setMobileOpen(false)}
                    className={`flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium ${
                      active
                        ? "bg-gradient-to-r from-blue-600 to-purple-600 text-white"
                        : "text-slate-300 hover:bg-slate-800"
                    }`}
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </Link>
                );
              })}
            </nav>
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 lg:pl-72 flex flex-col min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 bg-white/85 backdrop-blur-md border-b border-slate-200/80">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 sm:px-8 py-3.5">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setMobileOpen(true)}
                className="lg:hidden rounded-lg p-2 text-slate-600 hover:bg-slate-100"
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div>
                <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900">
                  {title}
                </h1>
                {subtitle && (
                  <p className="text-xs sm:text-sm text-slate-500">{subtitle}</p>
                )}
              </div>
            </div>

            <div className="flex items-center gap-2.5 flex-wrap">
              {/* Local Demo View Switcher (non-privileged) or Supabase Auth Status */}
              {data?.auth?.mode === "supabase" ? (
                <div className="flex items-center gap-2">
                  <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-1.5 border border-slate-200 text-xs font-semibold text-slate-700">
                    <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                    {data.auth.isAuthenticated
                      ? `Signed in (${data.auth.role})`
                      : "Guest View"}
                  </div>
                  {data.auth.isAuthenticated ? (
                    <button
                      type="button"
                      onClick={handleSignOut}
                      className="rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
                    >
                      Sign Out
                    </button>
                  ) : (
                    <Link
                      href="/login"
                      className="rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:opacity-95 transition"
                    >
                      Sign In
                    </Link>
                  )}
                </div>
              ) : (
                <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 border border-slate-200">
                  <span className="hidden sm:inline-flex items-center gap-1 px-2 text-[11px] font-semibold text-slate-500">
                    <UserCheck className="h-3.5 w-3.5 text-indigo-600" />
                    Demo View:
                  </span>
                  {(["owner", "finder"] as DemoPersona[]).map((p) => (
                    <button
                      key={p}
                      onClick={() => setPersona(p)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition ${
                        persona === p
                          ? "bg-white text-indigo-700 shadow-xs ring-1 ring-slate-200"
                          : "text-slate-600 hover:text-slate-900"
                      }`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              )}

              <Link
                href="/notifications"
                className="relative rounded-xl border border-slate-200 bg-white p-2 text-slate-600 hover:bg-slate-50 transition"
                aria-label="Notifications"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -top-1 -right-1 flex h-4 w-4 items-center justify-center rounded-full bg-purple-600 text-[10px] font-bold text-white">
                    {unreadCount}
                  </span>
                )}
              </Link>
            </div>
          </div>

          {/* Transparent Demo / Fallback Banner */}
          {health && health.mode !== "live" && (
            <div className="bg-gradient-to-r from-slate-900 via-[#0B132B] to-indigo-950 text-slate-100 px-4 sm:px-8 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                <span>
                  <strong>Local Demo Mode Active:</strong>{" "}
                  {!health.supabaseConfigured &&
                    "Using in-memory sample dataset (not production-secure authentication). "}
                  {!health.geminiConfigured &&
                    "Using transparent deterministic AI fallback (GEMINI_API_KEY not set)."}
                </span>
              </div>
              <span className="text-[11px] text-indigo-300 font-mono">
                Private fields strictly redacted
              </span>
            </div>
          )}
        </header>

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 p-4 sm:p-8 max-w-7xl w-full mx-auto focus:outline-none"
        >
          {children}
        </main>
      </div>
    </div>
  );
}
