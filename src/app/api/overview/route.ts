import { NextRequest, NextResponse } from "next/server";
import {
  authorizeModeratorAction,
  resolveRequestAuth,
  toSafeSanitizePersona,
} from "@/lib/auth";
import {
  DatabasePersistenceError,
  listAgentActivity,
  listFoundItems,
  listHydratedMatches,
  listLostItems,
  listNotifications,
  resetDemoStore,
} from "@/lib/data-store";
import { getSystemHealth } from "@/lib/env";

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveRequestAuth(req);
    const safePersona = toSafeSanitizePersona(auth);
    const authInfo = { role: auth.role, viewerUserId: auth.userId };

    const [lostItems, foundItems, matches, notifications, agentActivity] =
      await Promise.all([
        listLostItems(safePersona, authInfo),
        listFoundItems(safePersona, authInfo),
        listHydratedMatches(safePersona, authInfo),
        listNotifications(safePersona, authInfo),
        listAgentActivity(40),
      ]);

    const health = getSystemHealth();
    const recoveredCount = matches.filter(
      (m) => m.recovery.currentStage === "RECOVERED" || m.status === "RECOVERED"
    ).length;
    const activeMatchesCount = matches.filter(
      (m) => m.status !== "DISMISSED"
    ).length;

    return NextResponse.json({
      health,
      auth: {
        mode: auth.mode,
        isAuthenticated: auth.isAuthenticated,
        role: auth.role,
        userId: auth.userId,
        demoAuthWarning:
          auth.mode === "demo"
            ? "Local Demo Mode active — not production-secure authentication."
            : undefined,
      },
      persona: auth.demoView,
      stats: {
        totalLost: lostItems.length,
        totalFound: foundItems.length,
        potentialMatches: activeMatchesCount,
        recoveredItems: recoveredCount,
        pendingVerifications: matches.filter(
          (m) =>
            m.recovery.currentStage === "VERIFICATION_PENDING" ||
            m.status === "MANUAL_REVIEW"
        ).length,
      },
      lostItems,
      foundItems,
      matches,
      notifications,
      agentActivity,
    });
  } catch (error) {
    if (error instanceof DatabasePersistenceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("[GET /api/overview]", error);
    const detail =
      error instanceof Error ? error.message : "Failed to load application state.";
    return NextResponse.json(
      { error: `Failed to load application state: ${detail}` },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveRequestAuth(req);
    if (auth.mode === "supabase") {
      const check = authorizeModeratorAction(auth);
      if (!check.ok) {
        return NextResponse.json({ error: check.error }, { status: check.status });
      }
      return NextResponse.json(
        { error: "Demo store reset is disabled while Supabase persistence is active." },
        { status: 400 }
      );
    }

    resetDemoStore();
    return NextResponse.json({
      ok: true,
      message: "Local demo workspace reset to baseline.",
    });
  } catch (error) {
    console.error("[POST /api/overview]", error);
    return NextResponse.json(
      { error: "Failed to reset demo data." },
      { status: 500 }
    );
  }
}
