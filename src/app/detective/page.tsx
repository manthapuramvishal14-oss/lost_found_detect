"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Cpu,
  Eye,
  ScanSearch,
  Sliders,
  Sparkles,
  Upload,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import {
  ConfidenceBadge,
  DemoBadge,
  ScoreBar,
} from "@/components/StatusBadges";
import { ITEM_CATEGORIES } from "@/lib/constants";
import type {
  AgentActivityRecord,
  EvidencePoint,
  ItemCategory,
  ScoreBreakdown,
  VisualAttributes,
} from "@/types/domain";

interface DetectiveResponse {
  runId: string;
  extractedAttributes: VisualAttributes;
  modelUsed: string;
  isFallback: boolean;
  candidates: Array<{
    targetId: string;
    targetTitle: string;
    targetCategory: ItemCategory;
    targetImageUrl: string | null;
    targetLocation: string;
    targetDate: string;
    isDemo: boolean;
    scores: ScoreBreakdown;
    confidenceLevel: "HIGH" | "MEDIUM" | "LOW";
    evidencePoints: EvidencePoint[];
    aiExplanation: string;
    recommendedAction: string;
    analysisSource: "gemini" | "heuristic";
  }>;
  timeline: AgentActivityRecord[];
  safetyNotice: string;
}

export default function AIDetectivePage() {
  const [mode, setMode] = useState<"lost" | "found">("lost");
  const [title, setTitle] = useState("Black Leather Bifold Wallet");
  const [category, setCategory] = useState<ItemCategory>("Wallet");
  const [description, setDescription] = useState(
    "Slim black leather wallet with gray stitching, magnetic coin pocket, and small scuff on the corner."
  );
  const [locationName, setLocationName] = useState(
    "Central Library 3rd Floor"
  );
  const [date, setDate] = useState("2026-12-08");
  const time = "15:00";
  const [imageUrl, setImageUrl] = useState<string | null>(
    "/demo/lost-wallet.svg"
  );

  // Configurable weights (default 40 / 30 / 20 / 10)
  const [wVisual, setWVisual] = useState(40);
  const [wDesc, setWDesc] = useState(30);
  const [wLoc, setWLoc] = useState(20);
  const [wDate, setWDate] = useState(10);

  const [investigating, setInvestigating] = useState(false);
  const [activeStage, setActiveStage] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<DetectiveResponse | null>(null);

  const handleFileUpload = (file: File | undefined) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  };

  const applyPreset = (preset: "wallet" | "bottle" | "id") => {
    setResult(null);
    if (preset === "wallet") {
      setMode("lost");
      setTitle("Black Leather Bifold Wallet");
      setCategory("Wallet");
      setDescription(
        "Slim black full-grain leather bifold wallet with contrast gray stitching and corner scuff."
      );
      setLocationName("Central Library — 3rd Floor");
      setDate("2026-12-08");
      setImageUrl("/demo/lost-wallet.svg");
    } else if (preset === "bottle") {
      setMode("lost");
      setTitle("Cobalt Blue Stainless Water Bottle");
      setCategory("Water Bottle");
      setDescription(
        "Matte blue insulated steel flask with circular white mountain decal and black bottom sleeve."
      );
      setLocationName("Northbridge Recreation Gym");
      setDate("2026-12-09");
      setImageUrl("/demo/lost-bottle.svg");
    } else {
      setMode("lost");
      setTitle("Northbridge University Student ID Card");
      setCategory("ID Card");
      setDescription(
        "University student ID badge with navy header bar and CS-2026 prefix."
      );
      setLocationName("Engineering Commons Courtyard");
      setDate("2026-12-07");
      setImageUrl("/demo/lost-id.svg");
    }
  };

  const runInvestigation = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInvestigating(true);
    setActiveStage(1);

    const t1 = setTimeout(() => setActiveStage(2), 450);
    const t2 = setTimeout(() => setActiveStage(3), 900);

    try {
      const res = await fetch("/api/detective", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode,
          title,
          category,
          description,
          locationName,
          date,
          time,
          imageUrl,
          weights: {
            visual: wVisual,
            description: wDesc,
            location: wLoc,
            dateTime: wDate,
          },
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Investigation failed");
      setResult(json as DetectiveResponse);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Investigation failed");
    } finally {
      clearTimeout(t1);
      clearTimeout(t2);
      setActiveStage(0);
      setInvestigating(false);
    }
  };

  return (
    <AppShell
      title="AI Detective Investigation Lab"
      subtitle="Run live multimodal inspection, extract visual traits, and compare candidate reports with explainable reasoning."
    >
      <div className="grid lg:grid-cols-12 gap-6">
        {/* Left: Investigation Console */}
        <form
          onSubmit={runInvestigation}
          className="lg:col-span-5 rounded-2xl bg-white border border-slate-200/80 p-6 shadow-xs space-y-5 h-fit"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bot className="h-5 w-5 text-indigo-600" />
              <h2 className="font-bold text-base text-slate-900">
                Evidence Input
              </h2>
            </div>
            <div className="flex gap-1.5">
              {(["wallet", "bottle", "id"] as const).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => applyPreset(p)}
                  className="rounded-lg bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-700 hover:bg-indigo-50 hover:text-indigo-700 capitalize transition"
                >
                  {p}
                </button>
              ))}
            </div>
          </div>

          {/* Search Direction */}
          <div className="grid grid-cols-2 gap-2 rounded-xl bg-slate-100 p-1">
            <button
              type="button"
              aria-pressed={mode === "lost"}
              onClick={() => setMode("lost")}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === "lost"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              I Lost This → Search Found
            </button>
            <button
              type="button"
              aria-pressed={mode === "found"}
              onClick={() => setMode("found")}
              className={`rounded-lg py-2 text-xs font-bold transition ${
                mode === "found"
                  ? "bg-white text-indigo-700 shadow-xs"
                  : "text-slate-600"
              }`}
            >
              I Found This → Search Lost
            </button>
          </div>

          {/* Image Upload & Animated Scanner Preview */}
          <div className="relative rounded-2xl overflow-hidden border border-slate-200 bg-slate-900 h-48 flex items-center justify-center">
            {imageUrl ? (
              <Image
                src={imageUrl}
                alt="Investigation target"
                fill
                sizes="(max-width: 1024px) 100vw, 420px"
                className="object-cover"
                unoptimized
              />
            ) : (
              <span className="text-xs text-slate-300">No image selected</span>
            )}
            {investigating && (
              <div className="absolute inset-0 bg-indigo-950/50 backdrop-blur-[1px]">
                <div className="h-1 w-full bg-gradient-to-r from-cyan-400 via-indigo-400 to-purple-500 shadow-[0_0_20px_#818cf8] animate-scan" />
                <div className="absolute bottom-3 left-3 right-3 rounded-lg bg-slate-950/85 px-3 py-2 text-xs font-mono text-indigo-200 flex items-center gap-2">
                  <ScanSearch className="h-4 w-4 text-cyan-400 animate-pulse" />
                  {activeStage === 1 && "Agent 1: Extracting visual attributes..."}
                  {activeStage === 2 && "Agent 2: Comparing spatial & text vectors..."}
                  {activeStage >= 3 && "Coordinator: Synthesizing evidence & next action..."}
                </div>
              </div>
            )}
          </div>

          <label className="flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-slate-50 py-2 text-xs font-semibold text-slate-700 cursor-pointer hover:bg-slate-100 transition">
            <Upload className="h-3.5 w-3.5 text-indigo-600" />
            Upload Custom Photo (PNG / JPG / WEBP)
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => handleFileUpload(e.target.files?.[0])}
            />
          </label>

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              aria-label="Investigation item title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Item title"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <select
              aria-label="Investigation item category"
              value={category}
              onChange={(e) => setCategory(e.target.value as ItemCategory)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs bg-white focus:border-indigo-500 focus:outline-none"
            >
              {ITEM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>

          <textarea
            rows={2}
            aria-label="Investigation item description"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe visual details, scratches, logos..."
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
          />

          <div className="grid grid-cols-2 gap-3">
            <input
              type="text"
              aria-label="Investigation item location"
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="Location"
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
            <input
              type="date"
              aria-label="Investigation item date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="rounded-xl border border-slate-300 px-3 py-2 text-xs focus:border-indigo-500 focus:outline-none"
            />
          </div>

          {/* Configurable Weights */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-700">
              <span className="flex items-center gap-1.5">
                <Sliders className="h-3.5 w-3.5 text-indigo-600" />
                Configurable Engine Weights
              </span>
              <span className="font-mono text-[11px] text-slate-500">
                {wVisual}/{wDesc}/{wLoc}/{wDate}
              </span>
            </div>
            {[
              { label: "Visual", val: wVisual, set: setWVisual },
              { label: "Description", val: wDesc, set: setWDesc },
              { label: "Location", val: wLoc, set: setWLoc },
              { label: "Date/Time", val: wDate, set: setWDate },
            ].map((w) => (
              <div key={w.label} className="flex items-center gap-3 text-[11px]">
                <label
                  htmlFor={`weight-slider-${w.label.toLowerCase()}`}
                  className="w-20 text-slate-600 font-medium"
                >
                  {w.label}
                </label>
                <input
                  id={`weight-slider-${w.label.toLowerCase()}`}
                  type="range"
                  min={0}
                  max={100}
                  value={w.val}
                  onChange={(e) => w.set(Number(e.target.value))}
                  className="flex-1 accent-indigo-600"
                />
                <span className="w-8 text-right font-mono">{w.val}%</span>
              </div>
            ))}
          </div>

          {error && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs text-rose-700"
            >
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={investigating}
            className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 py-3 text-sm font-bold text-white shadow-md hover:opacity-95 transition disabled:opacity-50"
          >
            <Sparkles className="h-4 w-4" />
            {investigating
              ? "Investigating..."
              : "Run AI Detective Investigation"}
          </button>
        </form>

        {/* Right: Investigation Results */}
        <div className="lg:col-span-7 space-y-6" aria-live="polite">
          {!result ? (
            <div className="rounded-2xl bg-white border border-slate-200/80 p-12 text-center space-y-3">
              <div className="h-14 w-14 rounded-2xl bg-indigo-50 text-indigo-600 flex items-center justify-center mx-auto">
                <ScanSearch className="h-7 w-7" />
              </div>
              <h3 className="text-base font-bold text-slate-900">
                Ready to Investigate
              </h3>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Select a preset or upload your own photo on the left, then click{" "}
                <strong>Run AI Detective Investigation</strong> to watch Agent 1
                extract visual characteristics and Agent 2 rank inventory
                candidates.
              </p>
            </div>
          ) : (
            <div className="space-y-6 animate-fade-up">
              {/* Safety Notice */}
              <div className="rounded-xl bg-amber-50 border border-amber-200 p-3.5 text-xs text-amber-950 flex items-start gap-2.5">
                <AlertTriangle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                <div>{result.safetyNotice}</div>
              </div>

              {/* Agent 1 Visual Extraction */}
              <div className="rounded-2xl bg-white border border-slate-200/80 p-6 shadow-xs space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Eye className="h-5 w-5 text-blue-600" />
                    <h3 className="font-bold text-base text-slate-900">
                      Agent 1 — Extracted Visual Characteristics
                    </h3>
                  </div>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      result.isFallback
                        ? "bg-amber-100 text-amber-800"
                        : "bg-emerald-100 text-emerald-800"
                    }`}
                  >
                    <Cpu className="h-3 w-3" />
                    {result.modelUsed}
                  </span>
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                    <span className="text-slate-600 font-semibold block">
                      Category &amp; Shape
                    </span>
                    <span className="font-bold text-slate-900">
                      {result.extractedAttributes.extractedCategory} •{" "}
                      {result.extractedAttributes.shape}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                    <span className="text-slate-600 font-semibold block">
                      Material &amp; Brand
                    </span>
                    <span className="font-bold text-slate-900">
                      {result.extractedAttributes.material} •{" "}
                      {result.extractedAttributes.brandOrLogo ?? "None visible"}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                    <span className="text-slate-600 font-semibold block">
                      Primary Colors
                    </span>
                    <span className="font-bold text-slate-900">
                      {result.extractedAttributes.primaryColors.join(", ")}
                    </span>
                  </div>
                  <div className="rounded-xl bg-slate-50 p-3 border border-slate-200/80">
                    <span className="text-slate-600 font-semibold block">
                      Observed Marks
                    </span>
                    <span className="font-bold text-slate-900">
                      {result.extractedAttributes.distinctiveMarks.join("; ")}
                    </span>
                  </div>
                </div>
                <p className="text-[11px] text-slate-500">
                  {result.extractedAttributes.confidenceNote}
                </p>
              </div>

              {/* Agent 2 Ranked Candidates */}
              <div className="space-y-4">
                <h3 className="font-bold text-base text-slate-900">
                  Agent 2 — Candidate Matches &amp; Recommended Actions
                </h3>

                {result.candidates.map((cand, idx) => (
                  <div
                    key={cand.targetId}
                    className="rounded-2xl bg-white border border-slate-200/80 p-5 shadow-xs space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div className="flex items-center gap-3">
                        <span className="h-7 w-7 rounded-full bg-indigo-50 text-indigo-700 font-bold text-xs flex items-center justify-center">
                          #{idx + 1}
                        </span>
                        <div>
                          <div className="font-bold text-sm text-slate-900 flex flex-wrap items-center gap-2">
                            {cand.targetTitle}
                            <DemoBadge isDemo={cand.isDemo} />
                            <span
                              className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ring-1 ring-inset ${
                                cand.analysisSource === "gemini"
                                  ? "bg-emerald-50 text-emerald-700 ring-emerald-600/20"
                                  : "bg-slate-100 text-slate-600 ring-slate-500/20"
                              }`}
                            >
                              {cand.analysisSource === "gemini"
                                ? "Google Gemini"
                                : "Deterministic Fallback"}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500">
                            {cand.targetLocation} • {cand.targetDate}
                          </div>
                        </div>
                      </div>
                      <ConfidenceBadge
                        level={cand.confidenceLevel}
                        score={cand.scores.totalScore}
                      />
                    </div>

                    <div className="grid sm:grid-cols-12 gap-4 items-center">
                      <div className="relative sm:col-span-4 h-32 rounded-xl overflow-hidden bg-slate-100 border border-slate-200 flex items-center justify-center">
                        {cand.targetImageUrl ? (
                          <Image
                            src={cand.targetImageUrl}
                            alt={cand.targetTitle}
                            fill
                            sizes="(max-width: 640px) 100vw, 240px"
                            className="object-cover"
                            unoptimized
                          />
                        ) : (
                          <span className="text-xs text-slate-600">
                            No photo
                          </span>
                        )}
                      </div>
                      <div className="sm:col-span-8 space-y-2">
                        <ScoreBar
                          label="Visual"
                          value={cand.scores.visualScore}
                          weightLabel={`${Math.round(cand.scores.weights.visual * 100)}%`}
                        />
                        <ScoreBar
                          label="Description"
                          value={cand.scores.descriptionScore}
                          weightLabel={`${Math.round(cand.scores.weights.description * 100)}%`}
                        />
                        <ScoreBar
                          label="Location"
                          value={cand.scores.locationScore}
                          weightLabel={`${Math.round(cand.scores.weights.location * 100)}%`}
                        />
                        <ScoreBar
                          label="Date/Time"
                          value={cand.scores.dateScore}
                          weightLabel={`${Math.round(cand.scores.weights.dateTime * 100)}%`}
                        />
                      </div>
                    </div>

                    <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3.5 space-y-2 text-xs">
                      <p className="text-slate-700 leading-relaxed">
                        <strong>AI Explanation:</strong> {cand.aiExplanation}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <span className="text-indigo-700 font-semibold flex items-center gap-1.5">
                          <CheckCircle2 className="h-3.5 w-3.5" />
                          Next Action: {cand.recommendedAction}
                        </span>
                        <Link
                          href="/matches"
                          className="text-xs font-bold text-indigo-600 hover:underline"
                        >
                          Verify in Match Center →
                        </Link>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </AppShell>
  );
}
