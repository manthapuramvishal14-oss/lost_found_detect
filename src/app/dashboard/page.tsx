"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  Activity,
  ArrowRight,
  Bot,
  CheckCircle2,
  Clock,
  Cpu,
  PackageCheck,
  PlusCircle,
  SearchCheck,
  Sparkles,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { AppShell } from "@/components/AppShell";
import { useAppState } from "@/components/AppStateProvider";
import {
  ConfidenceBadge,
  DemoBadge,
  RecoveryStageBadge,
} from "@/components/StatusBadges";

export default function DashboardPage() {
  const { data, loading, error } = useAppState();

  const matchChartData = (data?.matches ?? []).map((m) => ({
    name:
      m.lostItem.title.length > 18
        ? m.lostItem.title.slice(0, 18) + "…"
        : m.lostItem.title,
    Visual: m.scores.visualScore,
    Description: m.scores.descriptionScore,
    Location: m.scores.locationScore,
    Total: m.scores.totalScore,
  }));

  return (
    <AppShell
      title="Operations Dashboard"
      subtitle="Live overview of lost & found reports, candidate match scoring, and agentic pipeline telemetry."
    >
      {error && (
        <div className="mb-6 rounded-xl bg-rose-50 border border-rose-200 p-4 text-sm text-rose-700">
          {error}
        </div>
      )}

      {/* 7-Step Recovery Workflow Overview */}
      <div className="mb-6 rounded-2xl bg-white border border-slate-200/80 px-5 py-4 shadow-xs">
        <div className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 mb-2.5">
          End-to-End Agentic Recovery Workflow
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {[
            { label: "1. Report Lost", href: "/report-lost" },
            { label: "2. Report Found", href: "/report-found" },
            { label: "3. AI Vision Extraction", href: "/detective" },
            { label: "4. Smart Matching (40/30/20/10)", href: "/matches" },
            { label: "5. Private Verification", href: "/matches" },
            { label: "6. Alerts", href: "/notifications" },
            { label: "7. Handover & Recovery", href: "/recovery" },
          ].map((step) => (
            <Link
              key={step.label}
              href={step.href}
              className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 font-semibold text-slate-700 hover:border-indigo-300 hover:text-indigo-700 transition"
            >
              {step.label}
            </Link>
          ))}
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        {[
          {
            label: "Total Lost Items",
            value: data?.stats.totalLost ?? "—",
            sub: "Active lost reports",
            icon: PlusCircle,
            color: "text-blue-600 bg-blue-50",
            href: "/report-lost",
          },
          {
            label: "Total Found Items",
            value: data?.stats.totalFound ?? "—",
            sub: "Logged found inventory",
            icon: SearchCheck,
            color: "text-indigo-600 bg-indigo-50",
            href: "/report-found",
          },
          {
            label: "Potential Matches",
            value: data?.stats.potentialMatches ?? "—",
            sub: `${data?.stats.pendingVerifications ?? 0} awaiting verification`,
            icon: Sparkles,
            color: "text-purple-600 bg-purple-50",
            href: "/matches",
          },
          {
            label: "Recovered Items",
            value: data?.stats.recoveredItems ?? "—",
            sub: "Completed handovers",
            icon: PackageCheck,
            color: "text-emerald-600 bg-emerald-50",
            href: "/recovery",
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          return (
            <Link
              key={kpi.label}
              href={kpi.href}
              className="group rounded-2xl bg-white border border-slate-200/80 p-5 shadow-xs hover:shadow-md transition"
            >
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                  {kpi.label}
                </span>
                <div className={`rounded-xl p-2 ${kpi.color}`}>
                  <Icon className="h-4 w-4" />
                </div>
              </div>
              <div className="mt-3 text-3xl font-extrabold text-slate-900">
                {loading && !data ? "…" : kpi.value}
              </div>
              <div className="mt-1 flex items-center justify-between text-xs text-slate-500">
                <span>{kpi.sub}</span>
                <ArrowRight className="h-3.5 w-3.5 opacity-0 group-hover:opacity-100 transition text-indigo-600" />
              </div>
            </Link>
          );
        })}
      </div>

      {/* Middle Row: Recharts Analytics + AI Matching Activity */}
      <div className="grid lg:grid-cols-12 gap-6 mb-8">
        <div className="lg:col-span-7 rounded-2xl bg-white border border-slate-200/80 p-6 shadow-xs">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">
                Candidate Match Confidence Breakdown
              </h2>
              <p className="text-xs text-slate-500">
                Weighted score components across active lost-and-found pairs
              </p>
            </div>
            <Link
              href="/matches"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              View Match Center →
            </Link>
          </div>

          <div className="h-64 w-full">
            {matchChartData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={matchChartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e2e8f0" />
                  <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                  <YAxis domain={[0, 100]} tick={{ fontSize: 11 }} />
                  <Tooltip />
                  <Bar dataKey="Visual" fill="#2563eb" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Description" fill="#7c3aed" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="Total" fill="#0f172a" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-slate-400">
                No match metrics available yet.
              </div>
            )}
          </div>
        </div>

        {/* Agent Activity Timeline */}
        <div className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-6 shadow-xs flex flex-col">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-indigo-600" />
              <h2 className="text-base font-bold text-slate-900">
                Agent Activity Timeline
              </h2>
            </div>
            <Link
              href="/detective"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Run Detective →
            </Link>
          </div>

          <div className="space-y-3 overflow-y-auto max-h-64 pr-1">
            {(data?.agentActivity ?? []).slice(0, 8).map((act) => (
              <div
                key={act.id}
                className="rounded-xl bg-slate-50 border border-slate-200/80 p-3 space-y-1"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-indigo-700">
                    {act.agentName}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                      act.isFallback
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    <Cpu className="h-2.5 w-2.5" />
                    {act.isFallback ? "Fallback" : "Live"} • {act.durationMs}ms
                  </span>
                </div>
                <p className="text-xs text-slate-700 leading-snug">
                  {act.summary}
                </p>
                <div className="flex items-center gap-2 text-[10px] text-slate-600">
                  <Clock className="h-3 w-3" />
                  {new Date(act.createdAt).toLocaleString()} • {act.modelUsed}
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom Row: Top Candidate Matches & Recent Reports */}
      <div className="grid lg:grid-cols-2 gap-6">
        <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <Activity className="h-4 w-4 text-purple-600" />
              AI Matching Activity
            </h2>
            <Link
              href="/matches"
              className="text-xs font-semibold text-indigo-600 hover:underline"
            >
              Inspect All
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.matches ?? []).slice(0, 4).map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-slate-200 p-3.5 flex flex-wrap items-center justify-between gap-3 hover:border-indigo-300 transition"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <Image
                    src={m.lostItem.imageUrl ?? "/demo/lost-wallet.svg"}
                    alt={m.lostItem.title}
                    width={48}
                    height={48}
                    className="h-12 w-12 rounded-lg object-cover border border-slate-200 shrink-0"
                    unoptimized
                  />
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-slate-900 truncate flex items-center gap-2">
                      {m.lostItem.title}
                      <DemoBadge isDemo={m.isDemo} />
                    </div>
                    <div className="text-xs text-slate-500 truncate">
                      {m.locationSummary}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <ConfidenceBadge
                    level={m.confidenceLevel}
                    score={m.scores.totalScore}
                  />
                  <RecoveryStageBadge stage={m.recovery.currentStage} />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <CheckCircle2 className="h-4 w-4 text-blue-600" />
              Recent Lost &amp; Found Reports
            </h2>
            <div className="flex gap-2">
              <Link
                href="/report-lost"
                className="text-xs font-semibold text-blue-600 hover:underline"
              >
                + Lost
              </Link>
              <Link
                href="/report-found"
                className="text-xs font-semibold text-purple-600 hover:underline"
              >
                + Found
              </Link>
            </div>
          </div>

          <div className="space-y-2.5">
            {[
              ...(data?.lostItems ?? []).map((i) => ({
                id: i.id,
                kind: "LOST" as const,
                title: i.title,
                category: i.category,
                location: i.locationName,
                date: i.lostDate,
                status: i.status,
                isDemo: i.isDemo,
              })),
              ...(data?.foundItems ?? []).map((i) => ({
                id: i.id,
                kind: "FOUND" as const,
                title: i.title,
                category: i.category,
                location: i.locationName,
                date: i.foundDate,
                status: i.status,
                isDemo: i.isDemo,
              })),
            ]
              .slice(0, 6)
              .map((rep) => (
                <div
                  key={rep.id}
                  className="rounded-xl border border-slate-200/80 px-3.5 py-2.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                          rep.kind === "LOST"
                            ? "bg-rose-50 text-rose-700"
                            : "bg-emerald-50 text-emerald-700"
                        }`}
                      >
                        {rep.kind}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 truncate">
                        {rep.title}
                      </span>
                      <DemoBadge isDemo={rep.isDemo} />
                    </div>
                    <div className="text-xs text-slate-500 truncate mt-0.5">
                      {rep.category} • {rep.location} • {rep.date}
                    </div>
                  </div>
                  <RecoveryStageBadge stage={rep.status} />
                </div>
              ))}
          </div>
        </div>
      </div>
    </AppShell>
  );
}
