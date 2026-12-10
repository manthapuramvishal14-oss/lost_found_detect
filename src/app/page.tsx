"use client";

import React from "react";
import Image from "next/image";
import Link from "next/link";
import {
  ArrowRight,
  BellRing,
  Bot,
  CheckCircle2,
  Eye,
  Lock,
  MapPin,
  PackageCheck,
  PlusCircle,
  SearchCheck,
  Shield,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { useAppState } from "@/components/AppStateProvider";
import { ConfidenceBadge, DemoBadge } from "@/components/StatusBadges";

export default function LandingPage() {
  const { data } = useAppState();
  const topMatch = data?.matches[0];

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Top Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200/80 bg-white/85 backdrop-blur-md">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <Link href="/" className="flex items-center gap-2.5">
            <div className="h-9 w-9 rounded-xl bg-gradient-to-br from-blue-600 via-indigo-600 to-purple-600 flex items-center justify-center shadow-md shadow-indigo-500/25">
              <Shield className="h-5 w-5 text-white" />
            </div>
            <span className="font-bold text-base tracking-tight text-slate-900">
              Lost &amp; Found Detective
            </span>
          </Link>

          <nav className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <Link href="/dashboard" className="hover:text-slate-900 transition">
              Dashboard
            </Link>
            <Link href="/matches" className="hover:text-slate-900 transition">
              AI Match Center
            </Link>
            <Link href="/detective" className="hover:text-slate-900 transition">
              AI Detective
            </Link>
            <Link href="/recovery" className="hover:text-slate-900 transition">
              Recovery
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/dashboard"
              className="rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs sm:text-sm font-semibold text-slate-700 hover:bg-slate-50 transition"
            >
              Open Dashboard
            </Link>
            <Link
              href="/matches"
              className="rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-4 py-2 text-xs sm:text-sm font-semibold text-white shadow-sm hover:opacity-95 transition"
            >
              Live AI Matches
            </Link>
          </div>
        </div>
      </header>

      {/* Dark Navy Hero Section */}
      <section className="relative overflow-hidden bg-[#0B132B] text-white">
        <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,_rgba(124,58,237,0.28),_transparent_55%),radial-gradient(ellipse_at_bottom_left,_rgba(37,99,235,0.25),_transparent_55%)]" />
        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-24 grid lg:grid-cols-12 gap-12 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 border border-white/15 px-3.5 py-1.5 text-xs font-semibold text-indigo-200">
              <Sparkles className="h-3.5 w-3.5 text-purple-300" />
              4-Agent AI Recovery Pipeline • Gemini Vision + Privacy Guardrails
            </div>

            <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.08]">
              Lost Something?{" "}
              <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-purple-400 bg-clip-text text-transparent">
                Let AI Find It.
              </span>
            </h1>

            <p className="text-base sm:text-lg text-slate-300 max-w-2xl leading-relaxed">
              Lost &amp; Found Detective coordinates four specialized AI agents to
              inspect item photos, score candidate matches transparently across
              visual, text, location, and time signals, verify true ownership
              without exposing private details, and manage safe recovery.
            </p>

            <div className="flex flex-wrap items-center gap-3.5 pt-2">
              <Link
                href="/report-lost"
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-blue-600 to-purple-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-indigo-600/30 hover:opacity-95 transition"
              >
                <PlusCircle className="h-4 w-4" />
                Report Lost Item
              </Link>
              <Link
                href="/report-found"
                className="inline-flex items-center gap-2 rounded-xl bg-white text-slate-900 px-6 py-3.5 text-sm font-bold shadow-lg hover:bg-slate-100 transition"
              >
                <SearchCheck className="h-4 w-4 text-indigo-600" />
                Report Found Item
              </Link>
              <Link
                href="/detective"
                className="inline-flex items-center gap-2 rounded-xl border border-white/20 bg-white/5 px-5 py-3.5 text-sm font-semibold text-white hover:bg-white/10 transition"
              >
                <Bot className="h-4 w-4 text-purple-300" />
                Launch AI Detective
              </Link>
            </div>
          </div>

          {/* Live Hero Match Card Preview */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl bg-slate-900/90 border border-slate-700/80 p-5 shadow-2xl space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-wider text-indigo-300">
                  Live Coordinator Preview
                </span>
                <DemoBadge isDemo={topMatch?.isDemo ?? true} />
              </div>

              {topMatch ? (
                <>
                  <div className="grid grid-cols-2 gap-3">
                    <div className="rounded-xl bg-slate-950/70 p-2 border border-slate-800">
                      <Image
                        src={topMatch.lostItem.imageUrl ?? "/demo/lost-wallet.svg"}
                        alt={topMatch.lostItem.title}
                        width={240}
                        height={112}
                        className="w-full h-28 object-cover rounded-lg"
                        unoptimized
                      />
                      <div className="mt-2 text-[11px] font-semibold text-slate-300 truncate">
                        LOST: {topMatch.lostItem.title}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-950/70 p-2 border border-slate-800">
                      <Image
                        src={topMatch.foundItem.imageUrl ?? "/demo/found-wallet.svg"}
                        alt={topMatch.foundItem.title}
                        width={240}
                        height={112}
                        className="w-full h-28 object-cover rounded-lg"
                        unoptimized
                      />
                      <div className="mt-2 text-[11px] font-semibold text-slate-300 truncate">
                        FOUND: {topMatch.foundItem.title}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between">
                    <ConfidenceBadge
                      level={topMatch.confidenceLevel}
                      score={topMatch.scores.totalScore}
                    />
                    <span className="text-xs text-slate-400">
                      40/30/20/10 Weighted
                    </span>
                  </div>

                  <p className="text-xs text-slate-300 leading-relaxed line-clamp-3">
                    {topMatch.aiSummary}
                  </p>

                  <Link
                    href="/matches"
                    className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-blue-500/20 to-purple-500/20 border border-indigo-400/30 py-2.5 text-xs font-semibold text-indigo-200 hover:bg-indigo-500/30 transition"
                  >
                    Inspect &amp; Verify Ownership
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </>
              ) : (
                <div className="h-56 flex items-center justify-center text-sm text-slate-400">
                  Loading live candidate telemetry...
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Statistics Strip */}
      <section className="border-b border-slate-200 bg-slate-50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 grid grid-cols-2 md:grid-cols-4 gap-6">
          {[
            {
              label: "Active Lost Reports",
              value: data?.stats.totalLost ?? 4,
              accent: "text-blue-600",
            },
            {
              label: "Logged Found Items",
              value: data?.stats.totalFound ?? 3,
              accent: "text-indigo-600",
            },
            {
              label: "AI Candidate Matches",
              value: data?.stats.potentialMatches ?? 3,
              accent: "text-purple-600",
            },
            {
              label: "Scoring Transparency",
              value: "40/30/20/10",
              accent: "text-emerald-600",
            },
          ].map((stat) => (
            <div
              key={stat.label}
              className="rounded-2xl bg-white p-5 border border-slate-200/80 shadow-xs"
            >
              <div className={`text-2xl sm:text-3xl font-extrabold ${stat.accent}`}>
                {stat.value}
              </div>
              <div className="text-xs sm:text-sm font-medium text-slate-600 mt-1">
                {stat.label}
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works — 4 Agentic Stages */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 sm:py-20">
        <div className="text-center max-w-2xl mx-auto mb-12 space-y-2">
          <span className="text-xs font-bold uppercase tracking-widest text-indigo-600">
            Agentic AI Workflow
          </span>
          <h2 className="text-3xl font-extrabold tracking-tight text-slate-900">
            Four Coordinated Agents. Zero Guesswork.
          </h2>
          <p className="text-sm sm:text-base text-slate-600">
            Every report triggers our central coordinator, chaining specialized
            agents from visual extraction through verified handover.
          </p>
        </div>

        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {[
            {
              step: "Agent 1",
              title: "Image Intelligence",
              desc: "Extracts visible colors, material, shape, brand, and wear marks without fabricating hidden details.",
              icon: Eye,
              grad: "from-blue-500 to-cyan-500",
            },
            {
              step: "Agent 2",
              title: "Smart Matching",
              desc: "Computes weighted candidate scores (40% visual, 30% text, 20% location, 10% time) with transparent evidence.",
              icon: Sparkles,
              grad: "from-indigo-500 to-blue-600",
            },
            {
              step: "Agent 3",
              title: "Ownership Verification",
              desc: "Asks targeted questions on private markings or contents. Never reveals ground-truth answers to claimants.",
              icon: Lock,
              grad: "from-purple-500 to-indigo-600",
            },
            {
              step: "Agent 4",
              title: "Notification & Recovery",
              desc: "Dispatches deduplicated alerts and tracks status from MATCH FOUND through HANDOVER ARRANGED to RECOVERED.",
              icon: PackageCheck,
              grad: "from-emerald-500 to-teal-600",
            },
          ].map((agent) => {
            const Icon = agent.icon;
            return (
              <div
                key={agent.step}
                className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs hover:shadow-md transition"
              >
                <div
                  className={`h-11 w-11 rounded-xl bg-gradient-to-br ${agent.grad} flex items-center justify-center text-white mb-4 shadow-sm`}
                >
                  <Icon className="h-5 w-5" />
                </div>
                <div className="text-xs font-bold uppercase tracking-wider text-indigo-600">
                  {agent.step}
                </div>
                <h3 className="text-lg font-bold text-slate-900 mt-1">
                  {agent.title}
                </h3>
                <p className="text-sm text-slate-600 mt-2 leading-relaxed">
                  {agent.desc}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Key Platform Features */}
      <section className="bg-[#0B132B] text-white py-16">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid md:grid-cols-3 gap-8">
            {[
              {
                icon: ShieldCheck,
                title: "Privacy-Preserving Verification",
                body: "Finders never have to publish sensitive item secrets, and claimants never see expected answers — preventing false claims.",
              },
              {
                icon: MapPin,
                title: "Spatio-Temporal Proximity",
                body: "Combines venue overlap, Haversine distance, and loss-to-find timestamps to separate genuine matches from lookalikes.",
              },
              {
                icon: BellRing,
                title: "Deduplicated Recovery Alerts",
                body: "In-app notifications alert owners, finders, and moderators at each milestone without spamming duplicate match alerts.",
              },
            ].map((feat) => {
              const Icon = feat.icon;
              return (
                <div
                  key={feat.title}
                  className="rounded-2xl bg-slate-900/80 border border-slate-800 p-6 space-y-3"
                >
                  <Icon className="h-6 w-6 text-indigo-400" />
                  <h3 className="text-lg font-bold">{feat.title}</h3>
                  <p className="text-sm text-slate-300 leading-relaxed">
                    {feat.body}
                  </p>
                </div>
              );
            })}
          </div>

          <div className="mt-12 rounded-2xl bg-gradient-to-r from-blue-600/20 via-indigo-600/20 to-purple-600/20 border border-indigo-500/30 p-6 sm:p-8 flex flex-wrap items-center justify-between gap-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-sm font-bold text-indigo-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                Ready for 2-Minute Live Demo
              </div>
              <p className="text-sm text-slate-300">
                Jump straight into the AI Match Center with pre-seeded demo
                cases (wallet, bottle, student ID) or test a brand-new upload.
              </p>
            </div>
            <Link
              href="/matches"
              className="inline-flex items-center gap-2 rounded-xl bg-white text-slate-900 px-5 py-3 text-sm font-bold hover:bg-slate-100 transition"
            >
              Open AI Match Center
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </section>

      <footer className="border-t border-slate-200 bg-white py-6 text-center text-xs text-slate-500">
        Lost &amp; Found Detective • Built with Next.js App Router, Tailwind CSS,
        Supabase &amp; Google Gemini
      </footer>
    </div>
  );
}
