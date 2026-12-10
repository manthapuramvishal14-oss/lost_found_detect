"use client";

import React, { useState } from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  Bot,
  CheckCircle2,
  ImagePlus,
  Lock,
  Sparkles,
  Upload,
} from "lucide-react";
import { useAppState } from "@/components/AppStateProvider";
import { ITEM_CATEGORIES } from "@/lib/constants";
import type {
  AgentActivityRecord,
  ItemCategory,
  VisualAttributes,
} from "@/types/domain";

interface CoordinatorResponse {
  ok: boolean;
  persistedToSupabase: boolean;
  storedInSupabase: boolean;
  pipeline: {
    runId: string;
    visualAttributes?: VisualAttributes;
    matchesCreatedOrUpdated: Array<{
      id: string;
      scores: { totalScore: number };
      confidenceLevel: string;
    }>;
    activities: AgentActivityRecord[];
  };
}

export function ItemReportForm({ mode }: { mode: "lost" | "found" }) {
  const { refresh } = useAppState();
  const isLost = mode === "lost";

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<ItemCategory>("Wallet");
  const [description, setDescription] = useState("");
  const [date, setDate] = useState("2026-12-10");
  const [time, setTime] = useState("10:00");
  const [locationName, setLocationName] = useState("");
  const [distinguishingFeatures, setDistinguishingFeatures] = useState("");
  const [secretContents, setSecretContents] = useState("");
  const [uniqueMarks, setUniqueMarks] = useState("");
  const [contactInfo, setContactInfo] = useState("");
  const [imageUrl, setImageUrl] = useState<string | null>(null);

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<CoordinatorResponse | null>(null);

  const handleImageFile = (file: File | undefined) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Please select a valid image file (PNG, JPG, WEBP, SVG).");
      return;
    }
    if (file.size > 4 * 1024 * 1024) {
      setError("Image file must be under 4 MB.");
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setImageUrl(reader.result);
        setError(null);
      }
    };
    reader.readAsDataURL(file);
  };

  const loadSamplePreset = () => {
    if (isLost) {
      setTitle("Black Leather Bifold Wallet (Bellroy)");
      setCategory("Wallet");
      setDescription(
        "Slim black full-grain leather bifold wallet with contrast gray stitching and a small lower-left corner scuff."
      );
      setDate("2026-12-08");
      setTime("15:00");
      setLocationName("Central Library — 3rd Floor Study Wing");
      setDistinguishingFeatures("Lower-left corner scuff and embossed logo.");
      setSecretContents("Metro Gold transit pass, Roastery coffee punch card, brass locker key");
      setUniqueMarks("Stamped initials A.K. inside billfold");
      setContactInfo("sam.taylor@campus.edu • (555) 831-0921");
      setImageUrl("/demo/lost-wallet.svg");
    } else {
      setTitle("Sony Matte Gray Earbuds Charging Case");
      setCategory("Electronics");
      setDescription(
        "Found a compact matte slate-gray Sony wireless earbuds charging case with USB-C port near Campus Shuttle Stop B."
      );
      setDate("2026-12-09");
      setTime("18:20");
      setLocationName("Campus Shuttle Stop B — West Gate");
      setDistinguishingFeatures("Faint silver scratch on lid");
      setSecretContents("Left earbud medium foam tip, right small tip");
      setUniqueMarks("Tiny green star sticker inside the charging lid");
      setContactInfo("Transit Security Desk • (555) 200-8812");
      setImageUrl(null);
    }
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setResult(null);

    if (title.trim().length < 3) {
      setError("Please enter an item name (at least 3 characters).");
      return;
    }
    if (description.trim().length < 10) {
      setError("Please enter a detailed description (at least 10 characters).");
      return;
    }
    if (!date || !locationName.trim() || !contactInfo.trim()) {
      setError("Date, location, and contact information are required.");
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch("/api/items", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: mode,
          title,
          category,
          description,
          date,
          time,
          locationName,
          distinguishingFeatures,
          secretContents,
          uniqueMarks,
          contactInfo,
          imageUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || "Failed to save report");
      }
      setResult(json as CoordinatorResponse);
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Submission failed");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="grid lg:grid-cols-12 gap-6">
      {/* Main Form */}
      <form
        onSubmit={handleSubmit}
        className="lg:col-span-8 rounded-2xl bg-white border border-slate-200/80 p-6 sm:p-8 shadow-xs space-y-6"
      >
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-lg font-bold text-slate-900">
              {isLost ? "Lost Item Details" : "Found Item Details"}
            </h2>
            <p className="text-xs text-slate-500">
              {isLost
                ? "Provide accurate details so our 4-agent pipeline can match and verify your item."
                : "Sensitive identifying marks stay hidden from public view and are used only for Agent 3 verification."}
            </p>
          </div>
          <button
            type="button"
            onClick={loadSamplePreset}
            className="inline-flex items-center gap-1.5 rounded-xl border border-indigo-200 bg-indigo-50 px-3 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-100 transition"
          >
            <Sparkles className="h-3.5 w-3.5" />
            Auto-fill Sample Case
          </button>
        </div>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 text-xs font-semibold text-rose-700"
          >
            {error}
          </div>
        )}

        <div className="grid sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor={`report-${mode}-title`}
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Item Name *
            </label>
            <input
              id={`report-${mode}-title`}
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder={
                isLost
                  ? "e.g., Black Bellroy Leather Wallet"
                  : "e.g., Blue Insulated Water Flask"
              }
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={`report-${mode}-category`}
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Category *
            </label>
            <select
              id={`report-${mode}-category`}
              value={category}
              onChange={(e) => setCategory(e.target.value as ItemCategory)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
            >
              {ITEM_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Image Upload & Preview */}
        <div className="space-y-2">
          <label className="block text-xs font-semibold uppercase tracking-wider text-slate-600">
            Item Image (Recommended for Agent 1 Vision)
          </label>
          <div className="grid sm:grid-cols-12 gap-4 items-center">
            <label className="sm:col-span-7 flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-slate-300 bg-slate-50/70 p-6 cursor-pointer hover:border-indigo-400 hover:bg-indigo-50/30 transition">
              <Upload className="h-6 w-6 text-indigo-600 mb-2" />
              <span className="text-xs font-semibold text-slate-700">
                Click to upload PNG, JPG, or WEBP
              </span>
              <span className="text-[11px] text-slate-600 mt-1">
                Max 4 MB • Analyzed by Agent 1 Vision
              </span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => handleImageFile(e.target.files?.[0])}
              />
            </label>

            <div className="sm:col-span-5 rounded-2xl border border-slate-200 bg-slate-100 h-36 flex items-center justify-center overflow-hidden relative">
              {imageUrl ? (
                <>
                  <Image
                    src={imageUrl}
                    alt="Item preview"
                    fill
                    sizes="(max-width: 640px) 100vw, 260px"
                    className="object-cover"
                    unoptimized
                  />
                  <button
                    type="button"
                    aria-label="Remove uploaded image"
                    onClick={() => setImageUrl(null)}
                    className="absolute top-2 right-2 z-10 rounded-lg bg-slate-900/75 px-2 py-1 text-[10px] font-semibold text-white hover:bg-slate-900"
                  >
                    Remove
                  </button>
                </>
              ) : (
                <div className="text-center text-xs text-slate-600 px-3">
                  <ImagePlus className="h-6 w-6 mx-auto mb-1 opacity-70" />
                  No image attached yet
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Description */}
        <div className="space-y-1.5">
          <label
            htmlFor={`report-${mode}-description`}
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Detailed Description *
          </label>
          <textarea
            id={`report-${mode}-description`}
            rows={3}
            required
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Describe color, material, brand, size, and general appearance (avoid posting sensitive ID numbers publicly)..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/20"
          />
        </div>

        {/* Date, Time, Location */}
        <div className="grid sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label
              htmlFor={`report-${mode}-date`}
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              {isLost ? "Lost Date *" : "Found Date *"}
            </label>
            <input
              id={`report-${mode}-date`}
              type="date"
              required
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor={`report-${mode}-time`}
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              Approx. Time
            </label>
            <input
              id={`report-${mode}-time`}
              type="time"
              value={time}
              onChange={(e) => setTime(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
          <div className="space-y-1.5">
            <label
              htmlFor={`report-${mode}-location`}
              className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
            >
              {isLost ? "Lost Location *" : "Found Location *"}
            </label>
            <input
              id={`report-${mode}-location`}
              type="text"
              required
              value={locationName}
              onChange={(e) => setLocationName(e.target.value)}
              placeholder="Building, floor, or landmark"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
            />
          </div>
        </div>

        {/* Distinguishing Features & Private Verification Details */}
        <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 space-y-4">
          <div className="flex items-center gap-2 text-xs font-bold text-indigo-700">
            <Lock className="h-4 w-4" />
            Protected Ownership Verification Clues (Private — Never Shown Publicly)
          </div>

          {isLost && (
            <div className="space-y-1.5">
              <label
                htmlFor={`report-${mode}-features`}
                className="block text-xs font-semibold text-slate-700"
              >
                Visible Distinguishing Features
              </label>
              <input
                id={`report-${mode}-features`}
                type="text"
                value={distinguishingFeatures}
                onChange={(e) => setDistinguishingFeatures(e.target.value)}
                placeholder="e.g., Diagonal scuff on lower-left corner, mountain sticker"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label
                htmlFor={`report-${mode}-contents`}
                className="block text-xs font-semibold text-slate-700"
              >
                {isLost ? "Hidden Contents (Private)" : "Observed Private Contents (Optional)"}
              </label>
              <input
                id={`report-${mode}-contents`}
                type="text"
                value={secretContents}
                onChange={(e) => setSecretContents(e.target.value)}
                placeholder="e.g., Transit card, locker key, coffee card"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="space-y-1.5">
              <label
                htmlFor={`report-${mode}-marks`}
                className="block text-xs font-semibold text-slate-700"
              >
                {isLost ? "Hidden Marks / Initials (Private)" : "Hidden Marks Observed (Private)"}
              </label>
              <input
                id={`report-${mode}-marks`}
                type="text"
                value={uniqueMarks}
                onChange={(e) => setUniqueMarks(e.target.value)}
                placeholder="e.g., Initials M.R. under silicone boot"
                className="w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>
        </div>

        {/* Contact Info */}
        <div className="space-y-1.5">
          <label
            htmlFor={`report-${mode}-contact`}
            className="block text-xs font-semibold uppercase tracking-wider text-slate-600"
          >
            Contact Information (Released Only After Verification) *
          </label>
          <input
            id={`report-${mode}-contact`}
            type="text"
            required
            value={contactInfo}
            onChange={(e) => setContactInfo(e.target.value)}
            placeholder="Email, phone, or security desk reference"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <button
          type="submit"
          disabled={submitting}
          className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-7 py-3 text-sm font-bold text-white shadow-md hover:opacity-95 transition disabled:opacity-50"
        >
          <Bot className="h-4 w-4" />
          {submitting
            ? "Running 4-Agent AI Pipeline..."
            : isLost
            ? "Submit Lost Report & Run AI Match"
            : "Submit Found Report & Run AI Match"}
        </button>
      </form>

      {/* Right Column: Live Coordinator Feedback */}
      <div className="lg:col-span-4 space-y-4">
        <div className="rounded-2xl bg-[#0B132B] text-white p-6 shadow-md space-y-4">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-5 w-5 text-purple-400" />
            <h3 className="font-bold text-sm">
              What Happens When You Submit
            </h3>
          </div>
          <ol className="space-y-3 text-xs text-slate-300">
            <li className="flex gap-2.5">
              <span className="h-5 w-5 rounded-full bg-blue-600/30 text-blue-300 font-bold flex items-center justify-center shrink-0">
                1
              </span>
              <span>
                <strong>Agent 1 (Image Intelligence)</strong> analyzes your
                photo &amp; text without inventing unseen traits.
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="h-5 w-5 rounded-full bg-indigo-600/30 text-indigo-300 font-bold flex items-center justify-center shrink-0">
                2
              </span>
              <span>
                <strong>Agent 2 (Smart Matching)</strong> scores opposite-side
                items using 40/30/20/10 weights.
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="h-5 w-5 rounded-full bg-purple-600/30 text-purple-300 font-bold flex items-center justify-center shrink-0">
                3
              </span>
              <span>
                <strong>Agent 3 (Ownership Verification)</strong> generates
                private challenge checks.
              </span>
            </li>
            <li className="flex gap-2.5">
              <span className="h-5 w-5 rounded-full bg-emerald-600/30 text-emerald-300 font-bold flex items-center justify-center shrink-0">
                4
              </span>
              <span>
                <strong>Agent 4 (Notification &amp; Recovery)</strong> alerts
                participants and tracks handover.
              </span>
            </li>
          </ol>
        </div>

        <div aria-live="polite">
        {result && (
          <div className="rounded-2xl bg-white border border-emerald-300 p-5 shadow-sm space-y-4 animate-fade-up">
            <div className="flex items-center gap-2 text-emerald-700 font-bold text-sm">
              <CheckCircle2 className="h-5 w-5" />
              Report Saved &amp; Coordinator Complete!
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <div>
                <strong>Matches Discovered:</strong>{" "}
                {result.pipeline.matchesCreatedOrUpdated.length}
              </div>
              {result.pipeline.matchesCreatedOrUpdated[0] && (
                <div>
                  <strong>Top Match Confidence:</strong>{" "}
                  {result.pipeline.matchesCreatedOrUpdated[0].scores.totalScore}% (
                  {result.pipeline.matchesCreatedOrUpdated[0].confidenceLevel})
                </div>
              )}
            </div>

            {result.pipeline.visualAttributes && (
              <div className="rounded-xl bg-indigo-50/70 border border-indigo-200/80 p-3 text-[11px] space-y-1 text-slate-700">
                <div className="font-bold text-indigo-900">
                  Agent 1 — Extracted Visual Attributes
                </div>
                <div>
                  <strong>Colors:</strong>{" "}
                  {result.pipeline.visualAttributes.primaryColors.join(", ")} •{" "}
                  <strong>Material:</strong>{" "}
                  {result.pipeline.visualAttributes.material}
                </div>
                {result.pipeline.visualAttributes.distinctiveMarks.length > 0 && (
                  <div>
                    <strong>Observed Marks:</strong>{" "}
                    {result.pipeline.visualAttributes.distinctiveMarks.join("; ")}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2">
              {result.pipeline.activities.map((act) => (
                <div
                  key={act.id}
                  className="rounded-xl bg-slate-50 border border-slate-200 p-2.5 text-[11px]"
                >
                  <div className="font-bold text-indigo-700">{act.agentName}</div>
                  <div className="text-slate-600 mt-0.5">{act.summary}</div>
                </div>
              ))}
            </div>

            <Link
              href="/matches"
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 py-2.5 text-xs font-bold text-white hover:opacity-95 transition"
            >
              Inspect Candidate Matches
              <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        )}
        </div>
      </div>
    </div>
  );
}
