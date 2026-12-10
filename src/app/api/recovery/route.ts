import { NextRequest, NextResponse } from "next/server";
import { authorizeRecoveryUpdate, resolveRequestAuth } from "@/lib/auth";
import {
  addNotificationDeduplicated,
  DatabasePersistenceError,
  getHydratedMatchById,
  recordAgentActivity,
  updateRecoveryStage,
} from "@/lib/data-store";
import { parseJsonBody } from "@/lib/validation";
import type { RecoveryStage } from "@/types/domain";

const VALID_STAGES = new Set<RecoveryStage>([
  "REPORTED",
  "MATCH_FOUND",
  "VERIFICATION_PENDING",
  "VERIFIED",
  "HANDOVER_ARRANGED",
  "RECOVERED",
]);

export async function PATCH(req: NextRequest) {
  try {
    const auth = await resolveRequestAuth(req);
    const parsedBody = await parseJsonBody(req);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }
    const body = parsedBody.data;

    const matchId = String(body.matchId ?? "").trim();
    const stage = String(body.stage ?? "").trim() as RecoveryStage;
    const note = String(body.note ?? "").trim();
    const handoverLocation =
      typeof body.handoverLocation === "string"
        ? body.handoverLocation.trim()
        : undefined;
    const handoverTime =
      typeof body.handoverTime === "string"
        ? body.handoverTime.trim()
        : undefined;
    const handoverNotes =
      typeof body.handoverNotes === "string"
        ? body.handoverNotes.trim()
        : undefined;

    if (!matchId || !VALID_STAGES.has(stage)) {
      return NextResponse.json(
        { error: "Invalid matchId or recovery stage." },
        { status: 400 }
      );
    }

    const match = await getHydratedMatchById(matchId, "owner", {
      role: auth.role,
      viewerUserId: auth.userId,
    });
    if (!match) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }

    const authCheck = authorizeRecoveryUpdate(auth, match);
    if (!authCheck.ok) {
      return NextResponse.json(
        { error: authCheck.error },
        { status: authCheck.status }
      );
    }

    // Prevent skipping straight to HANDOVER_ARRANGED or RECOVERED without verification
    if (
      (stage === "HANDOVER_ARRANGED" || stage === "RECOVERED") &&
      match.status !== "VERIFIED" &&
      match.status !== "RECOVERED" &&
      match.recovery.currentStage !== "VERIFIED" &&
      match.recovery.currentStage !== "HANDOVER_ARRANGED"
    ) {
      return NextResponse.json(
        {
          error:
            "Ownership must be VERIFIED before arranging handover or completing recovery.",
        },
        { status: 400 }
      );
    }

    const actor =
      auth.role === "moderator" || auth.role === "admin"
        ? `Authorized Moderator (${auth.email ?? auth.userId})`
        : match.lostItem.userId === auth.userId
        ? "Verified Owner"
        : "Finder / Custodian";

    const updated = await updateRecoveryStage(
      matchId,
      stage,
      actor,
      note || `Recovery status updated to ${stage.replace(/_/g, " ")}.`,
      {
        location: handoverLocation,
        time: handoverTime,
        notes: handoverNotes,
        updatedByUserId: auth.userId,
      }
    );

    await addNotificationDeduplicated({
      userId: match.lostItem.userId,
      targetPersona: "owner",
      matchId,
      type: "RECOVERY_UPDATE",
      title: `Recovery Update: ${stage.replace(/_/g, " ")}`,
      message:
        handoverLocation && stage === "HANDOVER_ARRANGED"
          ? `Pickup arranged at ${handoverLocation}${handoverTime ? ` (${handoverTime})` : ""}.`
          : note ||
            `Case "${match.lostItem.title}" moved to ${stage.replace(/_/g, " ")}.`,
      isDemo: match.isDemo,
    });

    await recordAgentActivity({
      runId: `recovery-${Date.now()}`,
      matchId,
      agentName: "Agent 4 — Notification & Recovery",
      stageOrder: 4,
      status: "COMPLETED",
      summary: `Updated recovery workflow for "${match.lostItem.title}" to ${stage}.`,
      details: { stage, handoverLocation, handoverTime, actorId: auth.userId },
      modelUsed: "Recovery Coordinator",
      isFallback: false,
      durationMs: 32,
    });

    return NextResponse.json({ ok: true, recovery: updated });
  } catch (error) {
    if (error instanceof DatabasePersistenceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("[PATCH /api/recovery]", error);
    return NextResponse.json(
      { error: "Failed to update recovery status." },
      { status: 500 }
    );
  }
}
