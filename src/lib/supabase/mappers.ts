import type {
  AgentActivityRecord,
  ConfidenceLevel,
  DemoPersona,
  EvidencePoint,
  FoundItem,
  LostItem,
  MatchRecord,
  MatchStatus,
  NotificationRecord,
  RecoveryRecord,
  RecoveryStage,
  ScoreBreakdown,
  StageHistoryEntry,
  VerificationAnswer,
  VerificationQuestion,
} from "@/types/domain";

export function mapDbLostItem(row: Record<string, unknown>): LostItem {
  return {
    id: String(row.id),
    userId: String(row.user_id ?? "anon"),
    title: String(row.title ?? ""),
    category: row.category as LostItem["category"],
    description: String(row.description ?? ""),
    imageUrl: (row.image_url as string | null) ?? null,
    visualAttributes:
      (row.visual_attributes as LostItem["visualAttributes"]) ?? null,
    lostDate: String(row.lost_date ?? ""),
    lostTime: String(row.lost_time ?? ""),
    locationName: String(row.location_name ?? ""),
    locationLat: typeof row.location_lat === "number" ? row.location_lat : undefined,
    locationLng: typeof row.location_lng === "number" ? row.location_lng : undefined,
    distinguishingFeatures: String(row.distinguishing_features ?? ""),
    privateDetails: (row.private_details as LostItem["privateDetails"]) ?? undefined,
    contactInfo: String(row.contact_info ?? ""),
    status: (row.status as RecoveryStage) ?? "REPORTED",
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapDbFoundItem(row: Record<string, unknown>): FoundItem {
  return {
    id: String(row.id),
    userId: String(row.user_id ?? "anon"),
    title: String(row.title ?? ""),
    category: row.category as FoundItem["category"],
    description: String(row.description ?? ""),
    imageUrl: (row.image_url as string | null) ?? null,
    visualAttributes:
      (row.visual_attributes as FoundItem["visualAttributes"]) ?? null,
    foundDate: String(row.found_date ?? ""),
    foundTime: String(row.found_time ?? ""),
    locationName: String(row.location_name ?? ""),
    locationLat: typeof row.location_lat === "number" ? row.location_lat : undefined,
    locationLng: typeof row.location_lng === "number" ? row.location_lng : undefined,
    privateNotes: (row.private_notes as FoundItem["privateNotes"]) ?? undefined,
    contactInfo: String(row.contact_info ?? ""),
    status: (row.status as RecoveryStage) ?? "REPORTED",
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapDbMatch(row: Record<string, unknown>): MatchRecord {
  const reasoning = (row.ai_reasoning as Record<string, unknown>) ?? {};
  const weights = (reasoning.weights as ScoreBreakdown["weights"]) ?? {
    visual: 0.4,
    description: 0.3,
    location: 0.2,
    dateTime: 0.1,
  };
  return {
    id: String(row.id),
    lostItemId: String(row.lost_item_id),
    foundItemId: String(row.found_item_id),
    scores: {
      totalScore: Number(row.total_score ?? 0),
      visualScore: Number(row.visual_score ?? 0),
      descriptionScore: Number(row.description_score ?? 0),
      locationScore: Number(row.location_score ?? 0),
      dateScore: Number(row.date_score ?? 0),
      weights,
      missingDataPenalties: Array.isArray(reasoning.missingDataPenalties)
        ? (reasoning.missingDataPenalties as string[])
        : [],
    },
    confidenceLevel: (row.confidence_level as ConfidenceLevel) ?? "LOW",
    status: (row.status as MatchStatus) ?? "POTENTIAL",
    aiSummary: String(reasoning.aiSummary ?? ""),
    evidencePoints: Array.isArray(row.evidence_points)
      ? (row.evidence_points as EvidencePoint[])
      : [],
    recommendedAction: String(row.recommended_action ?? ""),
    dateDifferenceDays: Number(reasoning.dateDifferenceDays ?? 0),
    locationSummary: String(reasoning.locationSummary ?? ""),
    analysisSource:
      reasoning.analysisSource === "gemini" ? "gemini" : "heuristic",
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at ?? new Date().toISOString()),
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapDbQuestion(row: Record<string, unknown>): VerificationQuestion {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    questionText: String(row.question_text ?? ""),
    hintCategory:
      (row.hint_category as VerificationQuestion["hintCategory"]) ?? "unique_mark",
    expectedAnswerPrivate: String(row.expected_answer_private ?? ""),
    generatedBy: String(row.generated_by ?? "Agent 3"),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapDbAnswer(row: Record<string, unknown>): VerificationAnswer {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    questionId: String(row.question_id),
    claimantId: String(row.claimant_id ?? "anon"),
    answerText: String(row.answer_text ?? ""),
    aiSimilarityScore: Number(row.ai_similarity_score ?? 0),
    aiEvaluation: String(row.ai_evaluation ?? ""),
    outcome: (row.outcome as VerificationAnswer["outcome"]) ?? "PENDING",
    reviewedBy: row.reviewed_by ? String(row.reviewed_by) : undefined,
    reviewNotes: row.review_notes ? String(row.review_notes) : undefined,
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapDbRecovery(row: Record<string, unknown>): RecoveryRecord {
  return {
    id: String(row.id),
    matchId: String(row.match_id),
    currentStage: (row.current_stage as RecoveryStage) ?? "MATCH_FOUND",
    stageHistory: Array.isArray(row.stage_history)
      ? (row.stage_history as StageHistoryEntry[])
      : [],
    handoverLocation: row.handover_location
      ? String(row.handover_location)
      : undefined,
    handoverTime: row.handover_time ? String(row.handover_time) : undefined,
    handoverNotes: row.handover_notes ? String(row.handover_notes) : undefined,
    updatedAt: String(row.updated_at ?? new Date().toISOString()),
  };
}

export function mapDbNotification(row: Record<string, unknown>): NotificationRecord {
  const metadata = (row.metadata as Record<string, unknown>) ?? {};
  const targetPersona =
    metadata.targetPersona === "finder" || metadata.targetPersona === "moderator"
      ? (metadata.targetPersona as DemoPersona)
      : "owner";

  return {
    id: String(row.id),
    userId: String(row.user_id ?? "anon"),
    targetPersona,
    matchId: row.match_id ? String(row.match_id) : undefined,
    type: (row.type as NotificationRecord["type"]) ?? "MATCH_FOUND",
    title: String(row.title ?? ""),
    message: String(row.message ?? ""),
    isRead: Boolean(row.is_read),
    metadata: metadata as Record<string, string | number | boolean>,
    isDemo: Boolean(row.is_demo),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}

export function mapDbAgentActivity(row: Record<string, unknown>): AgentActivityRecord {
  return {
    id: String(row.id),
    runId: String(row.run_id ?? ""),
    matchId: row.match_id ? String(row.match_id) : undefined,
    itemId: row.item_id ? String(row.item_id) : undefined,
    agentName:
      (row.agent_name as AgentActivityRecord["agentName"]) ?? "Coordinator",
    stageOrder: Number(row.stage_order ?? 1),
    status: (row.status as AgentActivityRecord["status"]) ?? "COMPLETED",
    summary: String(row.summary ?? ""),
    details: (row.output_snapshot as Record<string, unknown>) ?? {},
    modelUsed: String(row.model_used ?? ""),
    isFallback: Boolean(row.is_fallback),
    durationMs: Number(row.duration_ms ?? 0),
    createdAt: String(row.created_at ?? new Date().toISOString()),
  };
}
