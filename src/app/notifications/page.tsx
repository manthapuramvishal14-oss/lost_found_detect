"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  Bell,
  CheckCheck,
  PackageCheck,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAppState } from "@/components/AppStateProvider";
import { DemoBadge } from "@/components/StatusBadges";
import type { NotificationRecord } from "@/types/domain";

export default function NotificationsPage() {
  const { data, persona, refresh } = useAppState();
  const [filter, setFilter] = useState<
    "ALL" | "UNREAD" | NotificationRecord["type"]
  >("ALL");
  const [updating, setUpdating] = useState(false);

  const list = useMemo(() => {
    const items = data?.notifications ?? [];
    return items.filter((n) => {
      if (filter === "UNREAD") return !n.isRead;
      if (filter !== "ALL" && n.type !== filter) return false;
      return true;
    });
  }, [data?.notifications, filter]);

  const markRead = async (id: string) => {
    setUpdating(true);
    try {
      await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id }),
      });
      await refresh();
    } finally {
      setUpdating(false);
    }
  };

  const iconForType = (type: NotificationRecord["type"]) => {
    switch (type) {
      case "MATCH_FOUND":
        return <Sparkles className="h-4 w-4 text-blue-600" />;
      case "VERIFICATION_REQUEST":
      case "VERIFICATION_RESULT":
        return <ShieldCheck className="h-4 w-4 text-purple-600" />;
      case "RECOVERY_UPDATE":
        return <PackageCheck className="h-4 w-4 text-emerald-600" />;
    }
  };

  return (
    <AppShell
      title="Notification Center"
      subtitle={`Agent 4 real-time alerts for active view (${persona.toUpperCase()}) with match deduplication.`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
        <div className="flex flex-wrap gap-2">
          {[
            { id: "ALL", label: "All" },
            { id: "UNREAD", label: "Unread" },
            { id: "MATCH_FOUND", label: "Matches" },
            { id: "VERIFICATION_REQUEST", label: "Verification Requests" },
            { id: "VERIFICATION_RESULT", label: "Verification Results" },
            { id: "RECOVERY_UPDATE", label: "Recovery Updates" },
          ].map((tab) => (
            <button
              key={tab.id}
              aria-pressed={filter === tab.id}
              onClick={() =>
                setFilter(tab.id as "ALL" | "UNREAD" | NotificationRecord["type"])
              }
              className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition ${
                filter === tab.id
                  ? "bg-[#0B132B] text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <button
          onClick={() => markRead("ALL")}
          disabled={updating}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition"
        >
          <CheckCheck className="h-4 w-4 text-indigo-600" />
          Mark All Read
        </button>
      </div>

      {list.length === 0 ? (
        <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center space-y-2">
          <Bell className="h-8 w-8 text-slate-300 mx-auto" />
          <h3 className="font-bold text-slate-900">No Notifications</h3>
          <p className="text-xs text-slate-500">
            Switch personas in the top bar (Owner / Finder / Moderator) or submit
            a new report to see Agent 4 alerts.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {list.map((n) => (
            <div
              key={n.id}
              className={`rounded-2xl border p-4 flex flex-wrap items-start justify-between gap-4 transition ${
                n.isRead
                  ? "bg-white border-slate-200"
                  : "bg-indigo-50/40 border-indigo-200 shadow-xs"
              }`}
            >
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div className="h-9 w-9 rounded-xl bg-white border border-slate-200 flex items-center justify-center shrink-0 mt-0.5">
                  {iconForType(n.type)}
                </div>
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h3 className="text-sm font-bold text-slate-900">
                      {n.title}
                    </h3>
                    <DemoBadge isDemo={n.isDemo} />
                    {!n.isRead && (
                      <span className="h-2 w-2 rounded-full bg-purple-600" />
                    )}
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {n.message}
                  </p>
                  <div className="text-[11px] text-slate-600">
                    {new Date(n.createdAt).toLocaleString()} • Target:{" "}
                    {n.targetPersona.toUpperCase()}
                  </div>
                </div>
              </div>

              <div className="flex items-center gap-2">
                {!n.isRead && (
                  <button
                    onClick={() => markRead(n.id)}
                    className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 hover:bg-slate-50"
                  >
                    Mark Read
                  </button>
                )}
                <Link
                  href={
                    n.type === "RECOVERY_UPDATE" ? "/recovery" : "/matches"
                  }
                  className="rounded-lg bg-indigo-600 px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-indigo-700 transition"
                >
                  Open Case →
                </Link>
              </div>
            </div>
          ))}
        </div>
      )}
    </AppShell>
  );
}
