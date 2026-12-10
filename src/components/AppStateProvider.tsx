"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type {
  AgentActivityRecord,
  DemoPersona,
  FoundItem,
  HydratedMatch,
  LostItem,
  NotificationRecord,
  SystemHealthStatus,
} from "@/types/domain";

export interface OverviewPayload {
  health: SystemHealthStatus;
  auth?: {
    mode: "supabase" | "demo";
    isAuthenticated: boolean;
    role: string;
    userId: string | null;
    demoAuthWarning?: string;
  };
  persona: DemoPersona;
  stats: {
    totalLost: number;
    totalFound: number;
    potentialMatches: number;
    recoveredItems: number;
    pendingVerifications: number;
  };
  lostItems: LostItem[];
  foundItems: FoundItem[];
  matches: HydratedMatch[];
  notifications: NotificationRecord[];
  agentActivity: AgentActivityRecord[];
}

interface AppStateContextValue {
  data: OverviewPayload | null;
  loading: boolean;
  error: string | null;
  persona: DemoPersona;
  setPersona: (p: DemoPersona) => void;
  refresh: () => Promise<void>;
  resetDemo: () => Promise<void>;
}

const AppStateContext = createContext<AppStateContextValue | undefined>(
  undefined
);

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [persona, setPersona] = useState<DemoPersona>("owner");
  const [data, setData] = useState<OverviewPayload | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);

  const fetchOverview = useCallback(
    async (targetPersona: DemoPersona) => {
      const res = await fetch(`/api/overview?persona=${targetPersona}`, {
        cache: "no-store",
      });
      if (!res.ok) {
        let serverDetail = "";
        try {
          const errJson = (await res.json()) as { error?: string };
          if (errJson?.error) serverDetail = `: ${errJson.error}`;
        } catch {
          // ignore non-JSON error body
        }
        throw new Error(`Overview request failed (${res.status})${serverDetail}`);
      }
      return (await res.json()) as OverviewPayload;
    },
    []
  );

  const refresh = useCallback(async () => {
    try {
      const json = await fetchOverview(persona);
      setError(null);
      setData(json);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load application data"
      );
    } finally {
      setLoading(false);
    }
  }, [fetchOverview, persona]);

  useEffect(() => {
    let active = true;
    fetchOverview(persona)
      .then((json) => {
        if (!active) return;
        setError(null);
        setData(json);
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : "Failed to load application data"
        );
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [fetchOverview, persona]);

  const resetDemo = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/overview", { method: "POST" });
      if (!res.ok) throw new Error("Could not reset demo store");
      await refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Reset failed");
      setLoading(false);
    }
  }, [refresh]);

  return (
    <AppStateContext.Provider
      value={{
        data,
        loading,
        error,
        persona,
        setPersona,
        refresh,
        resetDemo,
      }}
    >
      {children}
    </AppStateContext.Provider>
  );
}

export function useAppState() {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error("useAppState must be used inside AppStateProvider");
  }
  return ctx;
}
