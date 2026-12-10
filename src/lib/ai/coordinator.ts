import {
  addNotificationDeduplicated,
  getAllRawItems,
  recordAgentActivity,
  saveFoundItem,
  saveLostItem,
  saveVerificationQuestions,
  upsertMatch,
} from "@/lib/data-store";
import {
  analyzeItemWithGemini,
  comparePairWithGemini,
  generateVerificationQuestions,
} from "@/lib/ai/gemini";
import {
  buildEvidenceSummary,
  scoreCandidatePair,
} from "@/lib/matching-engine";
import type {
  AgentActivityRecord,
  FoundItem,
  ItemCategory,
  LostItem,
  MatchRecord,
  MatchWeights,
} from "@/types/domain";

export interface CoordinatorRunResult {
  runId: string;
  itemId: string;
  itemType: "lost" | "found";
  visualAttributes: LostItem["visualAttributes"];
  matchesCreatedOrUpdated: MatchRecord[];
  activities: AgentActivityRecord[];
}

/**
 * Central AI Coordinator controlling the 4-stage agentic pipeline:
 * 1. Agent 1 — Image Intelligence
 * 2. Agent 2 — Smart Matching (with Gemini multimodal pair refinement when configured)
 * 3. Agent 3 — Ownership Verification
 * 4. Agent 4 — Notification & Recovery
 */
export async function runAgenticPipelineForItem(params: {
  type: "lost" | "found";
  item: LostItem | FoundItem;
  weights?: Partial<MatchWeights>;
  minCandidateScore?: number;
}): Promise<CoordinatorRunResult> {
  const runId = `run-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
  const minScore = params.minCandidateScore ?? 52;
  const activities: AgentActivityRecord[] = [];

  // --------------------------------------------------------------------------
  // STAGE 1: Agent 1 — Image Intelligence
  // --------------------------------------------------------------------------
  const t1 = Date.now();
  const stage1 = await analyzeItemWithGemini({
    title: params.item.title,
    category: params.item.category,
    description: params.item.description,
    distinguishingFeatures:
      params.type === "lost"
        ? (params.item as LostItem).distinguishingFeatures
        : undefined,
    imageUrl: params.item.imageUrl,
  });

  params.item.visualAttributes = stage1.attributes;
  if (params.type === "lost") {
    const updated = await saveLostItem(params.item as LostItem);
    params.item.id = updated.item.id;
  } else {
    const updated = await saveFoundItem(params.item as FoundItem);
    params.item.id = updated.item.id;
  }

  activities.push(
    await recordAgentActivity({
      runId,
      itemId: params.item.id,
      agentName: "Agent 1 — Image Intelligence",
      stageOrder: 1,
      status: stage1.isFallback ? "FALLBACK" : "COMPLETED",
      summary: `Extracted visual profile for "${params.item.title}": ${stage1.attributes.primaryColors.join(", ")} · ${stage1.attributes.material}.`,
      details: {
        extractedCategory: stage1.attributes.extractedCategory,
        colors: stage1.attributes.primaryColors,
        distinctiveMarks: stage1.attributes.distinctiveMarks,
      },
      modelUsed: stage1.modelUsed,
      isFallback: stage1.isFallback,
      durationMs: Date.now() - t1,
    })
  );

  // --------------------------------------------------------------------------
  // STAGE 2: Agent 2 — Smart Matching
  // --------------------------------------------------------------------------
  const t2 = Date.now();
  const { lostItems, foundItems } = await getAllRawItems();
  const oppositeList = params.type === "lost" ? foundItems : lostItems;

  const shortlisted = oppositeList
    .map((candidate) => {
      const lost =
        params.type === "lost"
          ? (params.item as LostItem)
          : (candidate as LostItem);
      const found =
        params.type === "found"
          ? (params.item as FoundItem)
          : (candidate as FoundItem);
      const baseline = scoreCandidatePair(lost, found, params.weights);
      return { lost, found, baseline };
    })
    .sort((a, b) => b.baseline.scores.totalScore - a.baseline.scores.totalScore)
    .slice(0, 4);

  const imageCache = new Map<
    string,
    Promise<{ mimeType: string; data: string } | null>
  >();
  const evaluatedCandidates = [];
  for (const pair of shortlisted) {
    // Skip redundant Gemini pairwise calls for obvious non-candidates (< 25%)
    const geminiResult =
      pair.baseline.scores.totalScore >= 25
        ? await comparePairWithGemini({
            lost: pair.lost,
            found: pair.found,
            baselineScores: pair.baseline.scores,
            evidencePoints: pair.baseline.evidencePoints,
            confidenceLevel: pair.baseline.confidenceLevel,
            imageCache,
          })
        : {
            summary: buildEvidenceSummary({
              scores: pair.baseline.scores,
              evidencePoints: pair.baseline.evidencePoints,
              confidenceLevel: pair.baseline.confidenceLevel,
            }),
            recommendedAction:
              "Low candidate likelihood — keep monitoring new reports.",
            modelUsed: "Weighted Engine v2",
            isFallback: true,
          };

    // Recompute using configured weights + Gemini multimodal assessment so math stays 100% consistent
    const finalScored = geminiResult.assessment
      ? scoreCandidatePair(
          pair.lost,
          pair.found,
          params.weights,
          geminiResult.assessment
        )
      : pair.baseline;

    if (finalScored.scores.totalScore >= minScore) {
      evaluatedCandidates.push({
        lost: pair.lost,
        found: pair.found,
        scored: finalScored,
        reasoning: geminiResult,
      });
    }
  }

  evaluatedCandidates.sort(
    (a, b) => b.scored.scores.totalScore - a.scored.scores.totalScore
  );
  const topCandidates = evaluatedCandidates.slice(0, 3);
  const savedMatches: MatchRecord[] = [];

  for (const pair of topCandidates) {
    const matchId = crypto.randomUUID();
    const now = new Date().toISOString();

    const record: MatchRecord = {
      id: matchId,
      lostItemId: pair.lost.id,
      foundItemId: pair.found.id,
      scores: pair.scored.scores,
      confidenceLevel: pair.scored.confidenceLevel,
      status: "POTENTIAL",
      aiSummary: pair.reasoning.summary,
      evidencePoints: pair.scored.evidencePoints,
      recommendedAction: pair.reasoning.recommendedAction,
      dateDifferenceDays: pair.scored.dateDifferenceDays,
      locationSummary: pair.scored.locationSummary,
      analysisSource: pair.reasoning.isFallback ? "heuristic" : "gemini",
      isDemo: pair.lost.isDemo && pair.found.isDemo,
      createdAt: now,
      updatedAt: now,
    };

    const persisted = await upsertMatch(record);
    savedMatches.push(persisted);
  }

  activities.push(
    await recordAgentActivity({
      runId,
      matchId: savedMatches[0]?.id,
      itemId: params.item.id,
      agentName: "Agent 2 — Smart Matching",
      stageOrder: 2,
      status: "COMPLETED",
      summary:
        savedMatches.length > 0
          ? `Evaluated ${oppositeList.length} records and ranked ${savedMatches.length} candidate match(es). Top score: ${savedMatches[0].scores.totalScore}%.`
          : `Evaluated ${oppositeList.length} records; no candidates crossed the ${minScore}% threshold yet.`,
      details: {
        evaluatedCount: oppositeList.length,
        matchesFound: savedMatches.length,
        topScore: savedMatches[0]?.scores.totalScore ?? 0,
      },
      modelUsed:
        savedMatches[0]?.analysisSource === "gemini"
          ? "Gemini Multimodal + Weighted Engine"
          : "Weighted Engine v2",
      isFallback: savedMatches[0]?.analysisSource !== "gemini",
      durationMs: Date.now() - t2,
    })
  );

  // --------------------------------------------------------------------------
  // STAGE 3: Agent 3 — Ownership Verification (for top candidates)
  // --------------------------------------------------------------------------
  const t3 = Date.now();
  let totalQuestionsGenerated = 0;
  let stage3Fallback = true;
  let stage3Model = "Verification Policy Engine";

  for (const match of savedMatches) {
    const pair = topCandidates.find(
      (p) => p.lost.id === match.lostItemId && p.found.id === match.foundItemId
    );
    if (!pair) continue;

    const gen = await generateVerificationQuestions({
      matchId: match.id,
      lost: pair.lost,
      found: pair.found,
    });
    await saveVerificationQuestions(match.id, gen.questions);
    totalQuestionsGenerated += gen.questions.length;
    stage3Fallback = gen.isFallback;
    stage3Model = gen.modelUsed;
  }

  activities.push(
    await recordAgentActivity({
      runId,
      matchId: savedMatches[0]?.id,
      itemId: params.item.id,
      agentName: "Agent 3 — Ownership Verification",
      stageOrder: 3,
      status:
        totalQuestionsGenerated > 0 && stage3Fallback ? "FALLBACK" : "COMPLETED",
      summary:
        totalQuestionsGenerated > 0
          ? `Prepared ${totalQuestionsGenerated} private verification question(s) without exposing protected answers.`
          : "Standing by — no matches required challenge generation yet.",
      details: {
        questionsGenerated: totalQuestionsGenerated,
        privacyPolicy: "expected_answers_stored_server_only",
      },
      modelUsed: stage3Model,
      isFallback: stage3Fallback,
      durationMs: Date.now() - t3,
    })
  );

  // --------------------------------------------------------------------------
  // STAGE 4: Agent 4 — Notification & Recovery
  // --------------------------------------------------------------------------
  const t4 = Date.now();
  let alertsDispatched = 0;

  for (const match of savedMatches) {
    const pair = topCandidates.find(
      (p) => p.lost.id === match.lostItemId && p.found.id === match.foundItemId
    );
    const ownerUserId = pair?.lost.userId ?? "demo-owner-1";
    const finderUserId = pair?.found.userId ?? "demo-finder-1";

    const ownerAlert = await addNotificationDeduplicated({
      userId: ownerUserId,
      targetPersona: "owner",
      matchId: match.id,
      type: "MATCH_FOUND",
      title: `${match.scores.totalScore}% Match Candidate Found`,
      message: `Agent 2 detected a ${match.confidenceLevel.toLowerCase()}-confidence candidate for "${params.item.title}". Verify ownership to unlock handover.`,
      metadata: { totalScore: match.scores.totalScore },
      isDemo: match.isDemo,
    });
    if (ownerAlert.created) alertsDispatched++;

    const finderAlert = await addNotificationDeduplicated({
      userId: finderUserId,
      targetPersona: "finder",
      matchId: match.id,
      type: "MATCH_FOUND",
      title: `Potential Match Linked (${match.scores.totalScore}%)`,
      message: `A report matched "${params.item.title}". Private ownership checks are ready; contact details remain protected.`,
      metadata: { totalScore: match.scores.totalScore },
      isDemo: match.isDemo,
    });
    if (finderAlert.created) alertsDispatched++;
  }

  activities.push(
    await recordAgentActivity({
      runId,
      matchId: savedMatches[0]?.id,
      itemId: params.item.id,
      agentName: "Agent 4 — Notification & Recovery",
      stageOrder: 4,
      status: "COMPLETED",
      summary:
        alertsDispatched > 0
          ? `Dispatched ${alertsDispatched} deduplicated match notification(s) and initialized recovery records.`
          : "No new notifications needed (deduplicated or no matches above threshold).",
      details: { alertsDispatched },
      modelUsed: "Recovery Coordinator",
      isFallback: false,
      durationMs: Date.now() - t4,
    })
  );

  return {
    runId,
    itemId: params.item.id,
    itemType: params.type,
    visualAttributes: stage1.attributes,
    matchesCreatedOrUpdated: savedMatches,
    activities,
  };
}

/**
 * Dedicated AI Detective Investigation runner for ad-hoc or existing item inspection.
 */
export async function runDetectiveInvestigation(params: {
  mode: "lost" | "found";
  title: string;
  category: ItemCategory;
  description: string;
  locationName: string;
  date: string;
  time: string;
  imageUrl: string | null;
  weights?: Partial<MatchWeights>;
}) {
  const runId = `detective-${Date.now()}`;
  const t1 = Date.now();
  const vision = await analyzeItemWithGemini({
    title: params.title,
    category: params.category,
    description: params.description,
    imageUrl: params.imageUrl,
  });

  const stage1Activity = await recordAgentActivity({
    runId,
    agentName: "Agent 1 — Image Intelligence",
    stageOrder: 1,
    status: vision.isFallback ? "FALLBACK" : "COMPLETED",
    summary: `Detective vision extracted ${vision.attributes.primaryColors.join(", ")} ${vision.attributes.material} (${vision.attributes.extractedCategory}).`,
    details: { ...vision.attributes },
    modelUsed: vision.modelUsed,
    isFallback: vision.isFallback,
    durationMs: Date.now() - t1,
  });

  const probeLost: LostItem = {
    id: "detective-probe",
    userId: "detective-user",
    title: params.title,
    category: params.category,
    description: params.description,
    imageUrl: params.imageUrl,
    visualAttributes: vision.attributes,
    lostDate: params.date,
    lostTime: params.time,
    locationName: params.locationName,
    distinguishingFeatures: "",
    contactInfo: "",
    status: "REPORTED",
    isDemo: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const probeFound: FoundItem = {
    id: "detective-probe",
    userId: "detective-user",
    title: params.title,
    category: params.category,
    description: params.description,
    imageUrl: params.imageUrl,
    visualAttributes: vision.attributes,
    foundDate: params.date,
    foundTime: params.time,
    locationName: params.locationName,
    contactInfo: "",
    status: "REPORTED",
    isDemo: false,
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const t2 = Date.now();
  const { lostItems, foundItems } = await getAllRawItems();
  const baselineCandidates =
    params.mode === "lost"
      ? foundItems.map((found) => ({
          target: found,
          baseline: scoreCandidatePair(probeLost, found, params.weights),
        }))
      : lostItems.map((lost) => ({
          target: lost,
          baseline: scoreCandidatePair(lost, probeFound, params.weights),
        }));

  baselineCandidates.sort(
    (a, b) => b.baseline.scores.totalScore - a.baseline.scores.totalScore
  );
  const top = baselineCandidates.slice(0, 4);

  const imageCache = new Map<
    string,
    Promise<{ mimeType: string; data: string } | null>
  >();
  const topWithReasoning = await Promise.all(
    top.map(async (entry) => {
      const lost =
        params.mode === "lost" ? probeLost : (entry.target as LostItem);
      const found =
        params.mode === "found" ? probeFound : (entry.target as FoundItem);

      const comparison =
        entry.baseline.scores.totalScore >= 25
          ? await comparePairWithGemini({
              lost,
              found,
              baselineScores: entry.baseline.scores,
              evidencePoints: entry.baseline.evidencePoints,
              confidenceLevel: entry.baseline.confidenceLevel,
              imageCache,
            })
          : {
              summary: buildEvidenceSummary({
                scores: entry.baseline.scores,
                evidencePoints: entry.baseline.evidencePoints,
                confidenceLevel: entry.baseline.confidenceLevel,
              }),
              recommendedAction:
                "Low candidate likelihood — keep monitoring new reports.",
              modelUsed: "Weighted Engine v2",
              isFallback: true,
            };

      const finalScored = comparison.assessment
        ? scoreCandidatePair(lost, found, params.weights, comparison.assessment)
        : entry.baseline;

      return {
        targetId: entry.target.id,
        targetTitle: entry.target.title,
        targetCategory: entry.target.category,
        targetImageUrl: entry.target.imageUrl,
        targetLocation: entry.target.locationName,
        targetDate:
          params.mode === "lost"
            ? (entry.target as FoundItem).foundDate
            : (entry.target as LostItem).lostDate,
        isDemo: entry.target.isDemo,
        scores: finalScored.scores,
        confidenceLevel: finalScored.confidenceLevel,
        evidencePoints: finalScored.evidencePoints,
        aiExplanation: comparison.summary,
        recommendedAction: comparison.recommendedAction,
        analysisSource: comparison.isFallback ? "heuristic" : "gemini",
      };
    })
  );

  topWithReasoning.sort((a, b) => b.scores.totalScore - a.scores.totalScore);

  const stage2Activity = await recordAgentActivity({
    runId,
    agentName: "Agent 2 — Smart Matching",
    stageOrder: 2,
    status: "COMPLETED",
    summary: `Detective compared probe against ${baselineCandidates.length} inventory records; top candidate ranked ${topWithReasoning[0]?.scores.totalScore ?? 0}%.`,
    details: { candidateCount: baselineCandidates.length },
    modelUsed:
      topWithReasoning[0]?.analysisSource === "gemini"
        ? "Gemini Multimodal + Weighted Engine"
        : "Weighted Engine v2",
    isFallback: topWithReasoning[0]?.analysisSource !== "gemini",
    durationMs: Date.now() - t2,
  });

  return {
    runId,
    extractedAttributes: vision.attributes,
    modelUsed: vision.modelUsed,
    isFallback: vision.isFallback,
    candidates: topWithReasoning,
    timeline: [stage1Activity, stage2Activity],
    safetyNotice:
      "AI Detective ranks candidate matches using visual, textual, location, and time signals. Visual similarity alone is never proof of ownership.",
  };
}
