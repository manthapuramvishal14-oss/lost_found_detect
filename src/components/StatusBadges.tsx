import React from "react";
import type { ConfidenceLevel, MatchStatus, RecoveryStage } from "@/types/domain";

export function DemoBadge({ isDemo }: { isDemo?: boolean }) {
  if (!isDemo) return null;
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700 ring-1 ring-inset ring-indigo-600/20">
      DEMO RECORD
    </span>
  );
}

export function ConfidenceBadge({
  level,
  score,
}: {
  level: ConfidenceLevel;
  score?: number;
}) {
  const styles: Record<ConfidenceLevel, string> = {
    HIGH: "bg-emerald-50 text-emerald-700 ring-emerald-600/25",
    MEDIUM: "bg-amber-50 text-amber-700 ring-amber-600/25",
    LOW: "bg-slate-100 text-slate-600 ring-slate-500/20",
  };
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${styles[level]}`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          level === "HIGH"
            ? "bg-emerald-500"
            : level === "MEDIUM"
            ? "bg-amber-500"
            : "bg-slate-400"
        }`}
      />
      {typeof score === "number" ? `${score}% ` : ""}
      {level} CONFIDENCE
    </span>
  );
}

export function RecoveryStageBadge({ stage }: { stage: RecoveryStage }) {
  const map: Record<RecoveryStage, { label: string; cls: string }> = {
    REPORTED: {
      label: "Reported",
      cls: "bg-slate-100 text-slate-700 ring-slate-500/20",
    },
    MATCH_FOUND: {
      label: "Match Found",
      cls: "bg-blue-50 text-blue-700 ring-blue-600/20",
    },
    VERIFICATION_PENDING: {
      label: "Verification Pending",
      cls: "bg-purple-50 text-purple-700 ring-purple-600/20",
    },
    VERIFIED: {
      label: "Ownership Verified",
      cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    },
    HANDOVER_ARRANGED: {
      label: "Handover Arranged",
      cls: "bg-indigo-50 text-indigo-700 ring-indigo-600/20",
    },
    RECOVERED: {
      label: "Recovered",
      cls: "bg-teal-50 text-teal-800 ring-teal-600/30",
    },
  };
  const info = map[stage];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${info.cls}`}
    >
      {info.label}
    </span>
  );
}

export function MatchStatusBadge({ status }: { status: MatchStatus }) {
  const map: Record<MatchStatus, { label: string; cls: string }> = {
    POTENTIAL: {
      label: "Candidate Match",
      cls: "bg-blue-50 text-blue-700 ring-blue-600/20",
    },
    VERIFICATION_PENDING: {
      label: "Verification Pending",
      cls: "bg-purple-50 text-purple-700 ring-purple-600/20",
    },
    VERIFIED: {
      label: "Verified",
      cls: "bg-emerald-50 text-emerald-700 ring-emerald-600/20",
    },
    MANUAL_REVIEW: {
      label: "Moderator Review",
      cls: "bg-amber-50 text-amber-800 ring-amber-600/25",
    },
    DISMISSED: {
      label: "Dismissed",
      cls: "bg-slate-100 text-slate-700 ring-slate-500/20",
    },
    RECOVERED: {
      label: "Recovered",
      cls: "bg-teal-50 text-teal-800 ring-teal-600/25",
    },
  };
  const info = map[status];
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset ${info.cls}`}
    >
      {info.label}
    </span>
  );
}

export function ScoreBar({
  label,
  value,
  weightLabel,
  accentClass = "from-blue-600 to-purple-600",
}: {
  label: string;
  value: number;
  weightLabel: string;
  accentClass?: string;
}) {
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="font-medium text-slate-700">
          {label}{" "}
          <span className="text-slate-600 font-normal">({weightLabel})</span>
        </span>
        <span className="font-mono font-semibold text-slate-900">{value}%</span>
      </div>
      <div className="h-2 w-full overflow-hidden rounded-full bg-slate-100">
        <div
          className={`h-full rounded-full bg-gradient-to-r ${accentClass} transition-all duration-500`}
          style={{ width: `${Math.max(4, Math.min(100, value))}%` }}
        />
      </div>
    </div>
  );
}
