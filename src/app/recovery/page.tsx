"use client";

import React, { useState } from "react";
import {
  CalendarClock,
  CheckCircle2,
  MapPin,
  PackageCheck,
  PartyPopper,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAppState } from "@/components/AppStateProvider";
import { OwnershipVerificationModal } from "@/components/OwnershipVerificationModal";
import {
  ConfidenceBadge,
  DemoBadge,
  RecoveryStageBadge,
} from "@/components/StatusBadges";
import type { HydratedMatch, RecoveryStage } from "@/types/domain";

const PIPELINE_STAGES: Array<{ key: RecoveryStage; label: string }> = [
  { key: "REPORTED", label: "Reported" },
  { key: "MATCH_FOUND", label: "Match Found" },
  { key: "VERIFICATION_PENDING", label: "Verification Pending" },
  { key: "VERIFIED", label: "Verified" },
  { key: "HANDOVER_ARRANGED", label: "Handover Arranged" },
  { key: "RECOVERED", label: "Recovered" },
];

export default function RecoveryTrackingPage() {
  const { data, persona, refresh } = useAppState();
  const [verifyTarget, setVerifyTarget] = useState<HydratedMatch | null>(null);
  const [handoverDrafts, setHandoverDrafts] = useState<
    Record<string, { location: string; time: string; notes: string }>
  >({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const matches = data?.matches ?? [];
  const liveVerifyTarget = verifyTarget
    ? matches.find((m) => m.id === verifyTarget.id) ?? verifyTarget
    : null;

  const updateStage = async (
    matchId: string,
    stage: RecoveryStage,
    note: string,
    handover?: { location?: string; time?: string; notes?: string }
  ) => {
    setBusyId(matchId);
    setError(null);
    try {
      const targetMatch = matches.find((m) => m.id === matchId);
      const headers: Record<string, string> = {
        "Content-Type": "application/json",
      };
      if (data?.auth?.mode === "demo" && targetMatch) {
        headers["x-demo-participant"] =
          persona === "finder"
            ? targetMatch.foundItem.userId
            : targetMatch.lostItem.userId;
      }

      const res = await fetch("/api/recovery", {
        method: "PATCH",
        headers,
        body: JSON.stringify({
          matchId,
          stage,
          note,
          handoverLocation: handover?.location,
          handoverTime: handover?.time,
          handoverNotes: handover?.notes,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Update failed");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not update recovery stage");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <AppShell
      title="Recovery Tracking & Handover"
      subtitle="Manage verified cases from REPORTED through HANDOVER ARRANGED to RECOVERED."
    >
      {error && (
        <div className="mb-6 rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-700">
          {error}
        </div>
      )}

      <div className="space-y-6">
        {matches.map((m) => {
          const currentIdx = PIPELINE_STAGES.findIndex(
            (s) => s.key === m.recovery.currentStage
          );
          const isRecovered = m.recovery.currentStage === "RECOVERED";
          const isVerified =
            m.recovery.currentStage === "VERIFIED" ||
            m.recovery.currentStage === "HANDOVER_ARRANGED" ||
            isRecovered;

          const draft = handoverDrafts[m.id] ?? {
            location:
              m.recovery.handoverLocation ??
              "Campus Student Union — Lost & Found Desk",
            time: m.recovery.handoverTime ?? "2026-12-10 16:00",
            notes:
              m.recovery.handoverNotes ??
              "Bring student/government photo ID for final sign-off.",
          };

          return (
            <section
              key={m.id}
              className={`rounded-2xl border bg-white shadow-xs overflow-hidden ${
                isRecovered ? "border-emerald-300" : "border-slate-200/90"
              }`}
            >
              {/* Header */}
              <div className="px-6 py-4 bg-slate-50 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-3">
                  <img
                    src={m.lostItem.imageUrl ?? "/demo/lost-wallet.svg"}
                    alt={m.lostItem.title}
                    className="h-11 w-11 rounded-xl object-cover border border-slate-200"
                  />
                  <div>
                    <div className="font-bold text-sm text-slate-900 flex items-center gap-2">
                      {m.lostItem.title}
                      <DemoBadge isDemo={m.isDemo} />
                    </div>
                    <div className="text-xs text-slate-500">
                      Found at: {m.foundItem.locationName}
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

              <div className="p-6 space-y-6">
                {/* 6-Stage Stepper */}
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
                  {PIPELINE_STAGES.map((stage, idx) => {
                    const completed = idx <= currentIdx;
                    const active = idx === currentIdx;
                    return (
                      <div
                        key={stage.key}
                        className={`rounded-xl border p-3 text-center transition ${
                          active
                            ? "bg-gradient-to-br from-blue-600 to-purple-600 text-white border-transparent shadow-sm"
                            : completed
                            ? "bg-emerald-50 border-emerald-200 text-emerald-900"
                            : "bg-slate-50 border-slate-200 text-slate-400"
                        }`}
                      >
                        <div className="text-[10px] font-bold uppercase tracking-wider opacity-80">
                          Step {idx + 1}
                        </div>
                        <div className="text-xs font-bold mt-0.5">
                          {stage.label}
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Recovery Success Screen */}
                {isRecovered && (
                  <div className="rounded-2xl bg-gradient-to-r from-emerald-500/10 via-teal-500/10 to-blue-500/10 border border-emerald-300 p-5 flex flex-wrap items-center justify-between gap-4 animate-fade-up">
                    <div className="flex items-center gap-3.5">
                      <div className="h-12 w-12 rounded-2xl bg-emerald-600 text-white flex items-center justify-center shadow-md">
                        <PartyPopper className="h-6 w-6" />
                      </div>
                      <div>
                        <h3 className="font-extrabold text-base text-emerald-950">
                          Recovery Completed Successfully!
                        </h3>
                        <p className="text-xs text-emerald-800">
                          &quot;{m.lostItem.title}&quot; was verified, handed
                          over at{" "}
                          <strong>
                            {m.recovery.handoverLocation ?? "Authorized Desk"}
                          </strong>
                          , and marked RECOVERED.
                        </p>
                      </div>
                    </div>
                    <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-600 px-3.5 py-1.5 text-xs font-bold text-white">
                      <CheckCircle2 className="h-4 w-4" />
                      Case Closed
                    </span>
                  </div>
                )}

                {/* Action Area Based on Stage */}
                {!isVerified && (
                  <div className="rounded-xl bg-indigo-50/70 border border-indigo-200 p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="text-xs text-indigo-950">
                      <strong>Verification Required:</strong> Ownership must be
                      verified by Agent 3 or an authorized moderator before
                      handover can be arranged.
                    </div>
                    <button
                      onClick={() => setVerifyTarget(m)}
                      className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs font-bold text-white hover:opacity-95 transition"
                    >
                      <ShieldCheck className="h-4 w-4" />
                      Complete Verification
                    </button>
                  </div>
                )}

                {isVerified && !isRecovered && (
                  <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4 space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="text-xs font-bold text-slate-800 flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-indigo-600" />
                        Handover Coordination Console
                      </div>
                      {m.foundItem.contactInfo && (
                        <span className="text-xs font-mono text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-lg border border-emerald-200">
                          Unlocked Contact: {m.foundItem.contactInfo}
                        </span>
                      )}
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          <MapPin className="h-3 w-3 inline mr-1" />
                          Pickup Location
                        </label>
                        <input
                          type="text"
                          value={draft.location}
                          onChange={(e) =>
                            setHandoverDrafts((prev) => ({
                              ...prev,
                              [m.id]: { ...draft, location: e.target.value },
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          <CalendarClock className="h-3 w-3 inline mr-1" />
                          Scheduled Time
                        </label>
                        <input
                          type="text"
                          value={draft.time}
                          onChange={(e) =>
                            setHandoverDrafts((prev) => ({
                              ...prev,
                              [m.id]: { ...draft, time: e.target.value },
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                          Handover Notes
                        </label>
                        <input
                          type="text"
                          value={draft.notes}
                          onChange={(e) =>
                            setHandoverDrafts((prev) => ({
                              ...prev,
                              [m.id]: { ...draft, notes: e.target.value },
                            }))
                          }
                          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs"
                        />
                      </div>
                    </div>

                    <div className="flex flex-wrap gap-2.5">
                      {m.recovery.currentStage === "VERIFIED" && (
                        <button
                          onClick={() =>
                            updateStage(
                              m.id,
                              "HANDOVER_ARRANGED",
                              `Handover scheduled at ${draft.location} (${draft.time}).`,
                              draft
                            )
                          }
                          disabled={busyId === m.id}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-indigo-600 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-700 transition disabled:opacity-50"
                        >
                          <CalendarClock className="h-4 w-4" />
                          Arrange Handover
                        </button>
                      )}

                      <button
                        onClick={() =>
                          updateStage(
                            m.id,
                            "RECOVERED",
                            `Item returned to verified owner at ${draft.location}.`,
                            draft
                          )
                        }
                        disabled={busyId === m.id}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white hover:bg-emerald-700 transition disabled:opacity-50"
                      >
                        <PackageCheck className="h-4 w-4" />
                        Confirm Item Recovered
                      </button>
                    </div>
                  </div>
                )}

                {/* Audit History */}
                <div className="border-t border-slate-200 pt-4">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    Recovery Audit Timeline
                  </div>
                  <div className="space-y-1.5">
                    {m.recovery.stageHistory.map((h, i) => (
                      <div
                        key={i}
                        className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600"
                      >
                        <div>
                          <span className="font-semibold text-slate-900">
                            {h.stage.replace(/_/g, " ")}
                          </span>{" "}
                          — {h.note}{" "}
                          <span className="text-slate-400">({h.actor})</span>
                        </div>
                        <span className="text-[11px] text-slate-400">
                          {new Date(h.timestamp).toLocaleString()}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      {liveVerifyTarget && (
        <OwnershipVerificationModal
          match={liveVerifyTarget}
          onClose={() => setVerifyTarget(null)}
        />
      )}
    </AppShell>
  );
}
