"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertCircle,
  ArrowLeftRight,
  Calendar,
  CheckCircle2,
  Filter,
  Lock,
  MapPin,
  Search,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAppState } from "@/components/AppStateProvider";
import { OwnershipVerificationModal } from "@/components/OwnershipVerificationModal";
import {
  ConfidenceBadge,
  DemoBadge,
  MatchStatusBadge,
  RecoveryStageBadge,
  ScoreBar,
} from "@/components/StatusBadges";
import { ITEM_CATEGORIES } from "@/lib/constants";
import type { HydratedMatch, ItemCategory, MatchStatus } from "@/types/domain";

const FILTER_CATEGORIES: Array<"ALL" | ItemCategory> = [
  "ALL",
  ...ITEM_CATEGORIES,
];

const STATUSES: Array<{ value: "ALL" | MatchStatus; label: string }> = [
  { value: "ALL", label: "All Statuses" },
  { value: "POTENTIAL", label: "Candidate Match" },
  { value: "VERIFICATION_PENDING", label: "Verification Pending" },
  { value: "MANUAL_REVIEW", label: "Moderator Review" },
  { value: "VERIFIED", label: "Verified" },
  { value: "RECOVERED", label: "Recovered" },
];

export default function MatchCenterPage() {
  const { data, loading } = useAppState();
  const [statusFilter, setStatusFilter] = useState<"ALL" | MatchStatus>("ALL");
  const [categoryFilter, setCategoryFilter] = useState<"ALL" | ItemCategory>("ALL");
  const [searchQuery, setSearchQuery] = useState("");
  const [activeVerifyMatch, setActiveVerifyMatch] =
    useState<HydratedMatch | null>(null);

  const filteredMatches = useMemo(() => {
    const list = data?.matches ?? [];
    return list.filter((m) => {
      if (statusFilter !== "ALL" && m.status !== statusFilter) return false;
      if (
        categoryFilter !== "ALL" &&
        m.lostItem.category !== categoryFilter &&
        m.foundItem.category !== categoryFilter
      ) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const hay =
          `${m.lostItem.title} ${m.foundItem.title} ${m.lostItem.description} ${m.foundItem.description} ${m.locationSummary}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [data?.matches, statusFilter, categoryFilter, searchQuery]);

  // Keep modal synced with refreshed match state
  const liveModalMatch = activeVerifyMatch
    ? data?.matches.find((m) => m.id === activeVerifyMatch.id) ??
      activeVerifyMatch
    : null;

  return (
    <AppShell
      title="AI Match Center"
      subtitle="Side-by-side candidate comparisons ranked by visual, textual, location, and temporal evidence."
    >
      {/* Filters Bar */}
      <div className="rounded-2xl bg-white border border-slate-200/80 p-4 mb-6 shadow-xs flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="h-4 w-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            aria-label="Search candidate matches"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by item name, location, or description..."
            className="w-full rounded-xl border border-slate-200 bg-slate-50 pl-10 pr-4 py-2 text-sm focus:bg-white focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="flex items-center gap-2">
          <Filter className="h-4 w-4 text-slate-400" aria-hidden="true" />
          <select
            aria-label="Filter matches by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "ALL" | MatchStatus)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            {STATUSES.map((s) => (
              <option key={s.value} value={s.value}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            aria-label="Filter matches by category"
            value={categoryFilter}
            onChange={(e) =>
              setCategoryFilter(e.target.value as "ALL" | ItemCategory)
            }
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-700 focus:border-indigo-500 focus:outline-none"
          >
            {FILTER_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c === "ALL" ? "All Categories" : c}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Transparent Scoring & Confidence Formula Legend */}
      <div className="mb-6 rounded-2xl bg-indigo-50/70 border border-indigo-200/80 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs text-indigo-950">
        <div>
          <strong>Weighted Match Score:</strong> 40% Visual + 30% Description +
          20% Location + 10% Time (ranking signal only, never proof of
          ownership).
        </div>
        <div className="flex flex-wrap items-center gap-2 font-semibold text-[11px]">
          <span className="rounded-full bg-emerald-100 text-emerald-800 px-2.5 py-0.5">
            HIGH ≥75%
          </span>
          <span className="rounded-full bg-amber-100 text-amber-800 px-2.5 py-0.5">
            MEDIUM 50–74%
          </span>
          <span className="rounded-full bg-slate-200 text-slate-700 px-2.5 py-0.5">
            LOW &lt;50%
          </span>
        </div>
      </div>

      {/* Match Cards */}
      {loading && !data ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center text-sm text-slate-500">
          Loading candidate matches from coordinator...
        </div>
      ) : filteredMatches.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center space-y-3">
          <Sparkles className="h-8 w-8 text-indigo-400 mx-auto" />
          <h3 className="font-bold text-slate-900">No Matching Candidates Found</h3>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Try clearing your category/status filters or report a new lost or
            found item to trigger the AI Coordinator.
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {filteredMatches.map((match) => {
            const isVerifiedOrBeyond =
              match.status === "VERIFIED" ||
              match.status === "RECOVERED" ||
              match.recovery.currentStage === "VERIFIED" ||
              match.recovery.currentStage === "HANDOVER_ARRANGED" ||
              match.recovery.currentStage === "RECOVERED";

            return (
              <article
                key={match.id}
                className="rounded-2xl bg-white border border-slate-200/90 shadow-xs overflow-hidden hover:shadow-md transition"
              >
                {/* Card Top Strip */}
                <div className="bg-slate-50/90 border-b border-slate-200 px-6 py-3.5 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <DemoBadge isDemo={match.isDemo} />
                    <MatchStatusBadge status={match.status} />
                    <RecoveryStageBadge stage={match.recovery.currentStage} />
                    <span className="text-xs font-medium text-slate-500">
                      Category: <strong>{match.lostItem.category}</strong>
                    </span>
                    <span
                      className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                        match.analysisSource === "gemini"
                          ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                          : "bg-slate-100 text-slate-600 ring-slate-500/20"
                      }`}
                    >
                      {match.analysisSource === "gemini"
                        ? "Google Gemini Vision"
                        : "Deterministic Fallback"}
                    </span>
                  </div>
                  <ConfidenceBadge
                    level={match.confidenceLevel}
                    score={match.scores.totalScore}
                  />
                </div>

                {/* Comparison Grid */}
                <div className="p-6 grid lg:grid-cols-12 gap-6">
                  {/* Lost vs Found Side-by-Side */}
                  <div className="lg:col-span-7 grid sm:grid-cols-2 gap-4 relative">
                    {/* Lost Item */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="rounded-md bg-rose-100 text-rose-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                          Lost Report
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {match.lostItem.lostDate} • {match.lostItem.lostTime}
                        </span>
                      </div>
                      <div className="relative h-44 rounded-xl bg-slate-900 overflow-hidden border border-slate-200 flex items-center justify-center">
                        {match.lostItem.imageUrl ? (
                          <Image
                            src={match.lostItem.imageUrl}
                            alt={match.lostItem.title}
                            fill
                            sizes="(max-width: 768px) 100vw, 320px"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <span className="text-xs text-slate-300">
                            No lost photo uploaded
                          </span>
                        )}
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">
                          {match.lostItem.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {match.lostItem.description}
                        </p>
                      </div>
                      <div className="text-xs text-slate-500 flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-rose-500 shrink-0 mt-0.5" />
                        <span>{match.lostItem.locationName}</span>
                      </div>
                    </div>

                    {/* Center Swap Indicator */}
                    <div className="hidden sm:flex absolute left-1/2 top-28 -translate-x-1/2 z-10 h-9 w-9 rounded-full bg-white border border-slate-200 shadow-md items-center justify-center text-indigo-600">
                      <ArrowLeftRight className="h-4 w-4" />
                    </div>

                    {/* Found Item */}
                    <div className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 space-y-3">
                      <div className="flex items-center justify-between">
                        <span className="rounded-md bg-emerald-100 text-emerald-800 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider">
                          Found Report
                        </span>
                        <span className="text-[11px] text-slate-500">
                          {match.foundItem.foundDate} • {match.foundItem.foundTime}
                        </span>
                      </div>
                      <div className="relative h-44 rounded-xl bg-slate-200 overflow-hidden border border-slate-200 flex items-center justify-center">
                        {match.foundItem.imageUrl ? (
                          <Image
                            src={match.foundItem.imageUrl}
                            alt={match.foundItem.title}
                            fill
                            sizes="(max-width: 768px) 100vw, 320px"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <span className="text-xs text-slate-600">
                            No found photo uploaded
                          </span>
                        )}
                      </div>
                      <div>
                        <h3 className="font-bold text-sm text-slate-900">
                          {match.foundItem.title}
                        </h3>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {match.foundItem.description}
                        </p>
                      </div>
                      <div className="text-xs text-slate-500 flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                        <span>{match.foundItem.locationName}</span>
                      </div>
                    </div>
                  </div>

                  {/* Right Panel: AI Confidence, Breakdown, Evidence, Action */}
                  <div className="lg:col-span-5 flex flex-col justify-between space-y-4">
                    <div className="space-y-4">
                      {/* Big Confidence Header */}
                      <div className="rounded-2xl bg-[#0B132B] text-white p-4 flex items-center justify-between">
                        <div>
                          <div className="text-[11px] font-semibold uppercase tracking-wider text-indigo-300">
                            AI Match Confidence
                          </div>
                          <div className="text-3xl font-extrabold mt-0.5">
                            {match.scores.totalScore}%
                          </div>
                          <div className="text-[11px] text-slate-300 flex items-center gap-3 mt-1">
                            <span className="inline-flex items-center gap-1">
                              <Calendar className="h-3 w-3 text-blue-400" />
                              {match.dateDifferenceDays === 0
                                ? "Same day"
                                : `${match.dateDifferenceDays} day(s) diff`}
                            </span>
                            <span className="truncate">{match.locationSummary}</span>
                          </div>
                        </div>
                        <div className="text-right">
                          <span className="text-[10px] uppercase tracking-wider text-slate-400 block">
                            Candidate Signal
                          </span>
                          <span className="text-[11px] text-amber-300 font-semibold">
                            Not Proof of Ownership
                          </span>
                        </div>
                      </div>

                      {/* Weighted Component Bars */}
                      <div className="space-y-2.5">
                        <ScoreBar
                          label="Visual Similarity"
                          value={match.scores.visualScore}
                          weightLabel="40%"
                          accentClass="from-blue-600 to-indigo-600"
                        />
                        <ScoreBar
                          label="Description Similarity"
                          value={match.scores.descriptionScore}
                          weightLabel="30%"
                          accentClass="from-indigo-600 to-purple-600"
                        />
                        <ScoreBar
                          label="Location Proximity"
                          value={match.scores.locationScore}
                          weightLabel="20%"
                          accentClass="from-purple-600 to-fuchsia-600"
                        />
                        <ScoreBar
                          label="Date / Time Proximity"
                          value={match.scores.dateScore}
                          weightLabel="10%"
                          accentClass="from-emerald-500 to-teal-600"
                        />
                      </div>

                      {/* Missing Data Penalties */}
                      {match.scores.missingDataPenalties.length > 0 && (
                        <div className="rounded-xl bg-amber-50 border border-amber-200 p-2.5 text-[11px] text-amber-900 flex gap-2">
                          <AlertCircle className="h-4 w-4 text-amber-600 shrink-0" />
                          <div>
                            {match.scores.missingDataPenalties.join(" ")}
                          </div>
                        </div>
                      )}

                      {/* AI Evidence Reasons */}
                      <div className="space-y-1.5">
                        <div className="text-xs font-bold uppercase tracking-wider text-slate-500">
                          Why AI Ranks This Candidate
                        </div>
                        <p className="text-xs text-slate-700 leading-relaxed">
                          {match.aiSummary}
                        </p>
                        <ul className="space-y-1 pt-1">
                          {match.evidencePoints.slice(0, 4).map((ev, idx) => (
                            <li
                              key={idx}
                              className="text-xs text-slate-600 flex items-start gap-1.5"
                            >
                              <CheckCircle2
                                className={`h-3.5 w-3.5 shrink-0 mt-0.5 ${
                                  ev.impact === "caution"
                                    ? "text-amber-500"
                                    : "text-emerald-500"
                                }`}
                              />
                              <span>
                                <strong>{ev.label}:</strong> {ev.detail}
                              </span>
                            </li>
                          ))}
                        </ul>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="pt-2 border-t border-slate-200 flex flex-wrap items-center justify-between gap-2">
                      {isVerifiedOrBeyond ? (
                        <div className="flex flex-wrap items-center gap-2 w-full justify-between">
                          <div className="text-xs text-emerald-700 font-semibold flex items-center gap-1.5">
                            <ShieldCheck className="h-4 w-4" />
                            Verified! Contact:{" "}
                            <span className="font-mono">
                              {match.foundItem.contactInfo ?? "Protected Desk"}
                            </span>
                          </div>
                          <Link
                            href="/recovery"
                            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition"
                          >
                            Manage Recovery →
                          </Link>
                        </div>
                      ) : (
                        <>
                          <span className="text-[11px] text-slate-500 flex items-center gap-1">
                            <Lock className="h-3.5 w-3.5 text-indigo-500" />
                            Contact hidden until verified
                          </span>
                          <button
                            onClick={() => setActiveVerifyMatch(match)}
                            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:opacity-95 transition"
                          >
                            <ShieldCheck className="h-4 w-4" />
                            Verify Ownership
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {liveModalMatch && (
        <OwnershipVerificationModal
          match={liveModalMatch}
          onClose={() => setActiveVerifyMatch(null)}
        />
      )}
    </AppShell>
  );
}
