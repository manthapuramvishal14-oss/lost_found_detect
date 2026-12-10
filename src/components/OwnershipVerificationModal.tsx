"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Lock,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { useAppState } from "@/components/AppStateProvider";
import { ConfidenceBadge, DemoBadge } from "@/components/StatusBadges";
import type { HydratedMatch } from "@/types/domain";

interface VerificationEvalResult {
  questionId: string;
  similarityScore: number;
  evaluation: string;
  outcome: "PASSED" | "MANUAL_REVIEW" | "FAILED";
}

export function OwnershipVerificationModal({
  match,
  onClose,
}: {
  match: HydratedMatch;
  onClose: () => void;
}) {
  const { data, refresh } = useAppState();
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    closeButtonRef.current?.focus();
  }, []);
  const isVerifiedModerator =
    data?.auth?.role === "moderator" || data?.auth?.role === "admin";
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [evalResponse, setEvalResponse] = useState<{
    overallOutcome: "PASSED" | "MANUAL_REVIEW" | "FAILED";
    results: VerificationEvalResult[];
    modelUsed: string;
    isFallback: boolean;
  } | null>(null);

  const handleSubmitAnswers = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const payload = match.questions.map((q) => ({
      questionId: q.id,
      answerText: (answers[q.id] ?? "").trim(),
    }));

    if (payload.some((p) => !p.answerText)) {
      setError("Please answer all verification questions before submitting.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "submit_answers",
          matchId: match.id,
          answers: payload,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Verification failed");
      setEvalResponse(json);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to submit answers");
    } finally {
      setSubmitting(false);
    }
  };

  const handleModeratorDecision = async (decision: "APPROVE" | "REJECT") => {
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/verification", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "moderator_review",
          matchId: match.id,
          decision,
          reviewer: "Authorized Desk Moderator",
          notes:
            decision === "APPROVE"
              ? "Authorized manual verification completed."
              : "Claimant did not satisfy ownership criteria.",
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Review action failed");
      await refresh();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Action failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/65 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="verification-modal-title"
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden max-h-[92vh] flex flex-col animate-fade-up">
        {/* Header */}
        <div className="bg-[#0B132B] text-white px-6 py-4 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-500 to-purple-600 flex items-center justify-center">
              <ShieldCheck className="h-5 w-5 text-white" />
            </div>
            <div>
              <h3 id="verification-modal-title" className="font-bold text-base">
                Agent 3 — Ownership Verification
              </h3>
              <p className="text-xs text-indigo-200">
                Private challenge evaluation • Ground-truth answers stay hidden
              </p>
            </div>
          </div>
          <button
            ref={closeButtonRef}
            onClick={onClose}
            aria-label="Close ownership verification dialog"
            className="rounded-lg p-1.5 text-slate-300 hover:bg-slate-800 hover:text-white focus:outline-none focus:ring-2 focus:ring-indigo-400"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 overflow-y-auto space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-slate-50 p-3.5 border border-slate-200">
            <div>
              <div className="text-sm font-bold text-slate-900">
                {match.lostItem.title}
              </div>
              <div className="text-xs text-slate-500">
                Matched with: {match.foundItem.title}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <DemoBadge isDemo={match.isDemo} />
              <ConfidenceBadge
                level={match.confidenceLevel}
                score={match.scores.totalScore}
              />
            </div>
          </div>

          <div className="flex items-start gap-2.5 rounded-xl bg-indigo-50/70 border border-indigo-200/80 p-3.5 text-xs text-indigo-950">
            <Lock className="h-4 w-4 text-indigo-600 shrink-0 mt-0.5" />
            <div>
              <strong>Privacy Guardrail Active:</strong> High visual confidence
              never confirms ownership. Answer the private questions below.
              Expected answers are stored exclusively on the server and are
              never disclosed.
            </div>
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700 font-medium"
            >
              {error}
            </div>
          )}

          {/* Evaluation Result Screen */}
          <div aria-live="polite">
          {evalResponse && (
            <div
              className={`rounded-xl p-4 border space-y-3 ${
                evalResponse.overallOutcome === "PASSED"
                  ? "bg-emerald-50 border-emerald-200"
                  : evalResponse.overallOutcome === "MANUAL_REVIEW"
                  ? "bg-amber-50 border-amber-200"
                  : "bg-rose-50 border-rose-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-bold text-sm">
                  {evalResponse.overallOutcome === "PASSED" ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-600" />
                  ) : (
                    <AlertTriangle className="h-5 w-5 text-amber-600" />
                  )}
                  <span>
                    Outcome:{" "}
                    {evalResponse.overallOutcome.replace(/_/g, " ")}
                  </span>
                </div>
                <span className="text-[11px] font-mono text-slate-600">
                  {evalResponse.modelUsed}
                </span>
              </div>
              <div className="space-y-2">
                {evalResponse.results.map((r, i) => (
                  <div
                    key={r.questionId}
                    className="rounded-lg bg-white/80 p-2.5 text-xs border border-slate-200/80 flex items-center justify-between gap-3"
                  >
                    <div>
                      <span className="font-semibold">Check #{i + 1}:</span>{" "}
                      {r.evaluation}
                    </div>
                    <span className="font-mono font-bold text-slate-900 shrink-0">
                      {r.similarityScore}%
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
          </div>

          {/* Questions Form */}
          {match.questions.length === 0 ? (
            <div className="text-sm text-slate-500 py-4 text-center">
              No verification questions generated for this match yet.
            </div>
          ) : (
            <form onSubmit={handleSubmitAnswers} className="space-y-4">
              {match.questions.map((q, idx) => (
                <div key={q.id} className="space-y-1.5">
                  <label
                    htmlFor={`vq-input-${q.id}`}
                    className="block text-sm font-semibold text-slate-800"
                  >
                    {idx + 1}. {q.questionText}
                  </label>
                  <div className="text-[11px] uppercase tracking-wider text-slate-400 font-semibold">
                    Category: {q.hintCategory.replace("_", " ")} • Generated by{" "}
                    {q.generatedBy}
                  </div>
                  <textarea
                    id={`vq-input-${q.id}`}
                    rows={2}
                    required
                    value={answers[q.id] ?? ""}
                    onChange={(e) =>
                      setAnswers((prev) => ({
                        ...prev,
                        [q.id]: e.target.value,
                      }))
                    }
                    placeholder="Enter specific private details only the true owner would know..."
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
                  />
                </div>
              ))}

              {/* Demo Hint helper ONLY for testing convenience without revealing raw DB secret directly */}
              {match.isDemo && (
                <div className="rounded-xl bg-slate-100 p-3 text-xs text-slate-600">
                  <strong>Hackathon Demo Tip:</strong> Try answering from the
                  owner&apos;s perspective (e.g., for the wallet: mention{" "}
                  <em>&quot;Metro transit pass, coffee punch card, brass key, initials A.K.&quot;</em>{" "}
                  or enter a vague guess to watch Agent 3 flag{" "}
                  <code>MANUAL_REVIEW</code>!).
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-5 py-2.5 text-sm font-semibold text-white shadow-md hover:opacity-95 transition disabled:opacity-50"
                >
                  <Sparkles className="h-4 w-4" />
                  {submitting
                    ? "Agent 3 Evaluating..."
                    : "Submit Private Verification"}
                </button>

                {isVerifiedModerator && (
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleModeratorDecision("APPROVE")}
                      disabled={submitting}
                      className="rounded-xl bg-emerald-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-700 transition"
                    >
                      Authorized Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModeratorDecision("REJECT")}
                      disabled={submitting}
                      className="rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-100 transition"
                    >
                      Decline Match
                    </button>
                  </div>
                )}
              </div>
            </form>
          )}

          {/* Previous Submitted Answers Audit */}
          {match.answers.length > 0 && (
            <div className="border-t border-slate-200 pt-4 space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Verification Submission History
              </h4>
              {match.answers.map((ans) => (
                <div
                  key={ans.id}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-semibold text-slate-800">
                      Outcome: {ans.outcome} ({ans.aiSimilarityScore}%)
                    </span>
                    <span className="text-slate-600">
                      {new Date(ans.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-slate-600">
                    <strong>Submitted:</strong> {ans.answerText}
                  </p>
                  <p className="text-indigo-700">
                    <strong>Agent 3 Note:</strong> {ans.aiEvaluation}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
