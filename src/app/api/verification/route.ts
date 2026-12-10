import { NextRequest, NextResponse } from "next/server";
import { evaluateVerificationAnswers } from "@/lib/ai/gemini";
import { handleApiError } from "@/lib/api-utils";
import { authorizeModeratorAction, resolveRequestAuth } from "@/lib/auth";
import {
  addNotificationDeduplicated,
  getHydratedMatchById,
  getRawQuestionsForMatch,
  recordAgentActivity,
  saveVerificationAnswer,
  updateMatchStatus,
  updateRecoveryStage,
} from "@/lib/data-store";
import { parseJsonBody } from "@/lib/validation";

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveRequestAuth(req);
    const parsedBody = await parseJsonBody(req);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }
    const body = parsedBody.data;

    const action = body.action as "submit_answers" | "moderator_review";
    const matchId = String(body.matchId ?? "").trim();

    if (!matchId) {
      return NextResponse.json({ error: "Missing matchId." }, { status: 400 });
    }

    if (action !== "submit_answers" && action !== "moderator_review") {
      return NextResponse.json(
        { error: "Invalid verification action." },
        { status: 400 }
      );
    }

    if (action === "moderator_review") {
      // Strictly require server-verified moderator/admin credentials
      const modCheck = authorizeModeratorAction(auth);
      if (!modCheck.ok) {
        return NextResponse.json(
          { error: modCheck.error },
          { status: modCheck.status }
        );
      }
    } else if (auth.mode === "supabase" && !auth.isAuthenticated) {
      return NextResponse.json(
        { error: "Authentication required to submit verification answers." },
        { status: 401 }
      );
    }

    const match = await getHydratedMatchById(matchId, "owner", {
      role: auth.role,
      viewerUserId: auth.userId,
    });
    if (!match) {
      return NextResponse.json({ error: "Match not found." }, { status: 404 });
    }

    if (action === "moderator_review") {
      const decision = body.decision === "APPROVE" ? "APPROVE" : "REJECT";
      const notes = String(body.notes ?? "").trim();
      const reviewer = auth.email ?? auth.userId ?? "Authorized Moderator";

      if (decision === "APPROVE") {
        await updateMatchStatus(matchId, "VERIFIED");
        const recovery = await updateRecoveryStage(
          matchId,
          "VERIFIED",
          reviewer,
          notes || "Ownership manually verified after private check review.",
          { updatedByUserId: auth.userId }
        );

        await addNotificationDeduplicated({
          userId: match.lostItem.userId,
          targetPersona: "owner",
          matchId,
          type: "VERIFICATION_RESULT",
          title: `Ownership Verified: ${match.lostItem.title}`,
          message:
            "Authorized review confirmed your ownership. Contact & handover details are now unlocked.",
          isDemo: match.isDemo,
        });

        await recordAgentActivity({
          runId: `verify-mod-${Date.now()}`,
          matchId,
          agentName: "Agent 4 — Notification & Recovery",
          stageOrder: 4,
          status: "COMPLETED",
          summary: `Authorized manual verification approved for "${match.lostItem.title}".`,
          details: { reviewerId: auth.userId, decision },
          modelUsed: "Authorized Moderator Action",
          isFallback: false,
          durationMs: 45,
        });

        return NextResponse.json({ ok: true, status: "VERIFIED", recovery });
      }

      await updateMatchStatus(matchId, "DISMISSED");
      await addNotificationDeduplicated({
        userId: match.lostItem.userId,
        targetPersona: "owner",
        matchId,
        type: "VERIFICATION_RESULT",
        title: `Verification Declined: ${match.lostItem.title}`,
        message:
          notes ||
          "Moderator review could not confirm ownership from the submitted answers.",
        isDemo: match.isDemo,
      });

      return NextResponse.json({ ok: true, status: "DISMISSED" });
    }

    // Claimant submits answers to Agent 3 questions
    const rawAnswers = Array.isArray(body.answers) ? body.answers : [];
    const submittedAnswers = rawAnswers
      .filter(
        (a): a is { questionId: string; answerText: string } =>
          Boolean(a) &&
          typeof a === "object" &&
          typeof (a as Record<string, unknown>).questionId === "string" &&
          typeof (a as Record<string, unknown>).answerText === "string"
      )
      .map((a) => ({
        questionId: a.questionId.trim(),
        answerText: a.answerText.trim(),
      }))
      .filter((a) => a.questionId.length > 0 && a.answerText.length > 0);

    if (submittedAnswers.length === 0) {
      return NextResponse.json(
        { error: "Please provide valid non-empty verification answers." },
        { status: 400 }
      );
    }

    if (submittedAnswers.some((a) => a.answerText.length > 2000)) {
      return NextResponse.json(
        { error: "Verification answers must be 2000 characters or fewer." },
        { status: 400 }
      );
    }

    const rawQuestions = await getRawQuestionsForMatch(matchId);
    if (rawQuestions.length === 0) {
      return NextResponse.json(
        { error: "No verification questions found for this match." },
        { status: 404 }
      );
    }

    const t0 = Date.now();
    const evalResult = await evaluateVerificationAnswers({
      questions: rawQuestions,
      submittedAnswers,
    });

    const claimantId = auth.userId ?? match.lostItem.userId ?? "demo-owner-1";
    const now = new Date().toISOString();
    for (const r of evalResult.results) {
      const sub = submittedAnswers.find((a) => a.questionId === r.questionId);
      await saveVerificationAnswer({
        id: crypto.randomUUID(),
        matchId,
        questionId: r.questionId,
        claimantId,
        answerText: sub?.answerText ?? "",
        aiSimilarityScore: r.similarityScore,
        aiEvaluation: r.evaluation,
        outcome: r.outcome,
        createdAt: now,
      });
    }

    if (evalResult.overallOutcome === "PASSED") {
      await updateMatchStatus(matchId, "VERIFIED");
      await updateRecoveryStage(
        matchId,
        "VERIFIED",
        "Agent 3 + Authorized Policy",
        "Claimant passed all private ownership checks.",
        { updatedByUserId: auth.userId }
      );
      await addNotificationDeduplicated({
        userId: match.lostItem.userId,
        targetPersona: "owner",
        matchId,
        type: "VERIFICATION_RESULT",
        title: `Ownership Verified: ${match.lostItem.title}`,
        message:
          "Your verification responses matched protected item details. You can now arrange handover!",
        isDemo: match.isDemo,
      });
      await addNotificationDeduplicated({
        userId: match.foundItem.userId,
        targetPersona: "finder",
        matchId,
        type: "VERIFICATION_RESULT",
        title: `Claimant Verified: ${match.foundItem.title}`,
        message:
          "Owner passed private verification checks. Proceed to schedule handover.",
        isDemo: match.isDemo,
      });
    } else if (evalResult.overallOutcome === "MANUAL_REVIEW") {
      await updateMatchStatus(matchId, "MANUAL_REVIEW");
      await updateRecoveryStage(
        matchId,
        "VERIFICATION_PENDING",
        "Agent 3 — Ownership Verification",
        "Partial match on private checks — escalated for authorized manual review.",
        { updatedByUserId: auth.userId }
      );
      await addNotificationDeduplicated({
        userId: "demo-moderator-1",
        targetPersona: "moderator",
        matchId,
        type: "VERIFICATION_REQUEST",
        title: `Manual Review Needed: ${match.lostItem.title}`,
        message:
          "Agent 3 flagged partial alignment on private verification answers. Authorized review requested.",
        isDemo: match.isDemo,
      });
    } else {
      await updateMatchStatus(matchId, "VERIFICATION_PENDING");
      await updateRecoveryStage(
        matchId,
        "VERIFICATION_PENDING",
        "Agent 3 — Ownership Verification",
        "Submitted verification details did not match protected item notes.",
        { updatedByUserId: auth.userId }
      );
    }

    await recordAgentActivity({
      runId: `verify-${Date.now()}`,
      matchId,
      agentName: "Agent 3 — Ownership Verification",
      stageOrder: 3,
      status: evalResult.isFallback ? "FALLBACK" : "COMPLETED",
      summary: `Evaluated ${evalResult.results.length} private answer(s) -> Outcome: ${evalResult.overallOutcome}.`,
      details: {
        overallOutcome: evalResult.overallOutcome,
        privacyPolicy: "expected_answers_never_returned",
      },
      modelUsed: evalResult.modelUsed,
      isFallback: evalResult.isFallback,
      durationMs: Date.now() - t0,
    });

    return NextResponse.json({
      ok: true,
      overallOutcome: evalResult.overallOutcome,
      results: evalResult.results,
      modelUsed: evalResult.modelUsed,
      isFallback: evalResult.isFallback,
    });
  } catch (error) {
    return handleApiError(
      "POST /api/verification",
      error,
      "Verification evaluation failed."
    );
  }
}
