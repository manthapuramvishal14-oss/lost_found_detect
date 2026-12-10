import type { SupabaseClient } from "@supabase/supabase-js";
import {
  DEMO_AGENT_ACTIVITY,
  DEMO_ANSWERS,
  DEMO_FOUND_ITEMS,
  DEMO_LOST_ITEMS,
  DEMO_MATCHES,
  DEMO_NOTIFICATIONS,
  DEMO_QUESTIONS,
  DEMO_RECOVERY_RECORDS,
} from "@/lib/demo-seed";
import { isSupabaseConfigured } from "@/lib/env";
import { createServerSupabaseClient } from "@/lib/supabase/server";
import { isValidUuid } from "@/lib/validation";
import type {
  AgentActivityRecord,
  ConfidenceLevel,
  DemoPersona,
  EvidencePoint,
  FoundItem,
  HydratedMatch,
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

export class DatabasePersistenceError extends Error {
  readonly statusCode: number;
  readonly operation: string;

  constructor(operation: string, detail: string, statusCode = 503) {
    const missingSchema =
      detail.includes("does not exist") ||
      detail.includes("schema cache") ||
      detail.includes("PGRST205");
    const hint = missingSchema
      ? " — Please run supabase/schema.sql in your Supabase SQL Editor."
      : "";
    super(`Database operation failed (${operation}): ${detail}${hint}`);
    this.name = "DatabasePersistenceError";
    this.operation = operation;
    this.statusCode = statusCode;
  }
}

interface InMemoryStore {
  lostItems: LostItem[];
  foundItems: FoundItem[];
  matches: MatchRecord[];
  questions: VerificationQuestion[];
  answers: VerificationAnswer[];
  notifications: NotificationRecord[];
  recoveryRecords: RecoveryRecord[];
  agentActivity: AgentActivityRecord[];
}

const globalForStore = globalThis as unknown as {
  __lfdStore?: InMemoryStore;
  __lfdSupabaseOverride?: SupabaseClient | null;
};

/**
 * Test hook to inject a mock/test Supabase client without mutating process.env.
 */
export function setSupabaseClientForTesting(client: SupabaseClient | null | undefined) {
  globalForStore.__lfdSupabaseOverride = client;
}

function getActiveSupabase(): SupabaseClient | null {
  if (globalForStore.__lfdSupabaseOverride !== undefined) {
    return globalForStore.__lfdSupabaseOverride;
  }
  if (!isSupabaseConfigured()) {
    return null;
  }
  const client = createServerSupabaseClient();
  if (!client) {
    throw new DatabasePersistenceError(
      "init",
      "Supabase environment appears configured but client could not be initialized."
    );
  }
  return client;
}

function createInitialStore(): InMemoryStore {
  return {
    lostItems: structuredClone(DEMO_LOST_ITEMS),
    foundItems: structuredClone(DEMO_FOUND_ITEMS),
    matches: structuredClone(DEMO_MATCHES),
    questions: structuredClone(DEMO_QUESTIONS),
    answers: structuredClone(DEMO_ANSWERS),
    notifications: structuredClone(DEMO_NOTIFICATIONS),
    recoveryRecords: structuredClone(DEMO_RECOVERY_RECORDS),
    agentActivity: structuredClone(DEMO_AGENT_ACTIVITY),
  };
}

export function getDemoStore(): InMemoryStore {
  if (!globalForStore.__lfdStore) {
    globalForStore.__lfdStore = createInitialStore();
  }
  return globalForStore.__lfdStore;
}

export function resetDemoStore(): InMemoryStore {
  globalForStore.__lfdStore = createInitialStore();
  return globalForStore.__lfdStore;
}

function toUuidOrNull(id: string | undefined | null): string | null {
  if (!id) return null;
  return isValidUuid(id) ? id : null;
}

// ----------------------------------------------------------------------------
// PRIVACY & REDACTION HELPERS
// ----------------------------------------------------------------------------

export function sanitizeLostItem(
  item: LostItem,
  options: {
    persona?: DemoPersona;
    role?: string;
    viewerUserId?: string | null;
    allowPrivate?: boolean;
    isVerifiedMatch?: boolean;
  } = {}
): LostItem {
  const isMod =
    options.allowPrivate ||
    options.role === "moderator" ||
    options.role === "admin" ||
    options.persona === "moderator";

  if (isMod) {
    return item;
  }

  const isOwner =
    (options.viewerUserId && item.userId === options.viewerUserId) ||
    (!options.viewerUserId && options.persona === "owner");

  return {
    ...item,
    privateDetails: undefined,
    contactInfo:
      isOwner || options.isVerifiedMatch ? item.contactInfo : undefined,
  };
}

export function sanitizeFoundItem(
  item: FoundItem,
  options: {
    persona?: DemoPersona;
    role?: string;
    viewerUserId?: string | null;
    allowPrivate?: boolean;
    isVerifiedMatch?: boolean;
  } = {}
): FoundItem {
  const isMod =
    options.allowPrivate ||
    options.role === "moderator" ||
    options.role === "admin" ||
    options.persona === "moderator";

  if (isMod) {
    return item;
  }

  const isFinder =
    (options.viewerUserId && item.userId === options.viewerUserId) ||
    (!options.viewerUserId && options.persona === "finder");

  return {
    ...item,
    privateNotes: undefined,
    contactInfo:
      isFinder || options.isVerifiedMatch ? item.contactInfo : undefined,
  };
}

export function sanitizeQuestion(q: VerificationQuestion): VerificationQuestion {
  return {
    id: q.id,
    matchId: q.matchId,
    questionText: q.questionText,
    hintCategory: q.hintCategory,
    generatedBy: q.generatedBy,
    createdAt: q.createdAt,
  };
}

// ----------------------------------------------------------------------------
// LOST & FOUND ITEMS
// ----------------------------------------------------------------------------

export async function listLostItems(
  persona: DemoPersona = "owner",
  authInfo?: { role?: string; viewerUserId?: string | null }
): Promise<LostItem[]> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("lost_items")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      throw new DatabasePersistenceError("listLostItems", error.message);
    }

    return (data ?? []).map((row) =>
      sanitizeLostItem(mapDbLostItem(row as Record<string, unknown>), {
        persona,
        role: authInfo?.role,
        viewerUserId: authInfo?.viewerUserId,
      })
    );
  }

  const store = getDemoStore();
  return store.lostItems
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((item) =>
      sanitizeLostItem(item, {
        persona,
        role: authInfo?.role,
        viewerUserId: authInfo?.viewerUserId,
      })
    );
}

export async function listFoundItems(
  persona: DemoPersona = "owner",
  authInfo?: { role?: string; viewerUserId?: string | null }
): Promise<FoundItem[]> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("found_items")
      .select("*")
      .order("created_at", { ascending: false });

    if (error) {
      throw new DatabasePersistenceError("listFoundItems", error.message);
    }

    return (data ?? []).map((row) =>
      sanitizeFoundItem(mapDbFoundItem(row as Record<string, unknown>), {
        persona,
        role: authInfo?.role,
        viewerUserId: authInfo?.viewerUserId,
      })
    );
  }

  const store = getDemoStore();
  return store.foundItems
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((item) =>
      sanitizeFoundItem(item, {
        persona,
        role: authInfo?.role,
        viewerUserId: authInfo?.viewerUserId,
      })
    );
}

export async function getAllRawItems(): Promise<{
  lostItems: LostItem[];
  foundItems: FoundItem[];
}> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const [lostRes, foundRes] = await Promise.all([
      supabase.from("lost_items").select("*"),
      supabase.from("found_items").select("*"),
    ]);

    if (lostRes.error) {
      throw new DatabasePersistenceError("getAllRawItems.lost", lostRes.error.message);
    }
    if (foundRes.error) {
      throw new DatabasePersistenceError("getAllRawItems.found", foundRes.error.message);
    }

    return {
      lostItems: (lostRes.data ?? []).map((r) =>
        mapDbLostItem(r as Record<string, unknown>)
      ),
      foundItems: (foundRes.data ?? []).map((r) =>
        mapDbFoundItem(r as Record<string, unknown>)
      ),
    };
  }

  const store = getDemoStore();
  return {
    lostItems: store.lostItems,
    foundItems: store.foundItems,
  };
}

async function ensureProfileRow(supabase: SupabaseClient, userId: string | null) {
  if (!userId) return;
  await supabase
    .from("profiles")
    .upsert({ id: userId }, { onConflict: "id", ignoreDuplicates: true });
}

export async function saveLostItem(
  item: LostItem
): Promise<{ item: LostItem; persistedToSupabase: boolean }> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const userUuid = toUuidOrNull(item.userId);
    await ensureProfileRow(supabase, userUuid);
    const rowId = isValidUuid(item.id) ? item.id : crypto.randomUUID();
    const payload = {
      id: rowId,
      user_id: userUuid,
      title: item.title,
      category: item.category,
      description: item.description,
      image_url: item.imageUrl,
      visual_attributes: item.visualAttributes ?? {},
      lost_date: item.lostDate,
      lost_time: item.lostTime,
      location_name: item.locationName,
      location_lat: item.locationLat ?? null,
      location_lng: item.locationLng ?? null,
      distinguishing_features: item.distinguishingFeatures,
      private_details: item.privateDetails ?? {},
      contact_info: item.contactInfo ?? "",
      status: item.status,
      is_demo: item.isDemo,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("lost_items")
      .upsert(payload)
      .select()
      .single();

    if (error) {
      throw new DatabasePersistenceError("saveLostItem", error.message);
    }

    return {
      item: data ? mapDbLostItem(data as Record<string, unknown>) : { ...item, id: rowId },
      persistedToSupabase: true,
    };
  }

  const store = getDemoStore();
  const idx = store.lostItems.findIndex((i) => i.id === item.id);
  if (idx >= 0) {
    store.lostItems[idx] = item;
  } else {
    store.lostItems.unshift(item);
  }
  return { item, persistedToSupabase: false };
}

export async function saveFoundItem(
  item: FoundItem
): Promise<{ item: FoundItem; persistedToSupabase: boolean }> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const userUuid = toUuidOrNull(item.userId);
    await ensureProfileRow(supabase, userUuid);
    const rowId = isValidUuid(item.id) ? item.id : crypto.randomUUID();
    const payload = {
      id: rowId,
      user_id: userUuid,
      title: item.title,
      category: item.category,
      description: item.description,
      image_url: item.imageUrl,
      visual_attributes: item.visualAttributes ?? {},
      found_date: item.foundDate,
      found_time: item.foundTime,
      location_name: item.locationName,
      location_lat: item.locationLat ?? null,
      location_lng: item.locationLng ?? null,
      private_notes: item.privateNotes ?? {},
      contact_info: item.contactInfo ?? "",
      status: item.status,
      is_demo: item.isDemo,
      updated_at: new Date().toISOString(),
    };

    const { data, error } = await supabase
      .from("found_items")
      .upsert(payload)
      .select()
      .single();

    if (error) {
      throw new DatabasePersistenceError("saveFoundItem", error.message);
    }

    return {
      item: data ? mapDbFoundItem(data as Record<string, unknown>) : { ...item, id: rowId },
      persistedToSupabase: true,
    };
  }

  const store = getDemoStore();
  const idx = store.foundItems.findIndex((i) => i.id === item.id);
  if (idx >= 0) {
    store.foundItems[idx] = item;
  } else {
    store.foundItems.unshift(item);
  }
  return { item, persistedToSupabase: false };
}

// ----------------------------------------------------------------------------
// MATCHES
// ----------------------------------------------------------------------------

export async function upsertMatch(match: MatchRecord): Promise<MatchRecord> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const { data: existing, error: fetchErr } = await supabase
      .from("matches")
      .select("*")
      .eq("lost_item_id", match.lostItemId)
      .eq("found_item_id", match.foundItemId)
      .maybeSingle();

    if (fetchErr) {
      throw new DatabasePersistenceError("upsertMatch.lookup", fetchErr.message);
    }

    const rowId = existing?.id
      ? String(existing.id)
      : isValidUuid(match.id)
      ? match.id
      : crypto.randomUUID();

    const preservedStatus = existing?.status as MatchStatus | undefined;
    const nextStatus: MatchStatus =
      preservedStatus === "VERIFIED" ||
      preservedStatus === "RECOVERED" ||
      preservedStatus === "DISMISSED"
        ? preservedStatus
        : match.status;

    const payload = {
      id: rowId,
      lost_item_id: match.lostItemId,
      found_item_id: match.foundItemId,
      total_score: match.scores.totalScore,
      visual_score: match.scores.visualScore,
      description_score: match.scores.descriptionScore,
      location_score: match.scores.locationScore,
      date_score: match.scores.dateScore,
      confidence_level: match.confidenceLevel,
      status: nextStatus,
      ai_reasoning: {
        aiSummary: match.aiSummary,
        weights: match.scores.weights,
        missingDataPenalties: match.scores.missingDataPenalties,
        dateDifferenceDays: match.dateDifferenceDays,
        locationSummary: match.locationSummary,
        analysisSource: match.analysisSource,
      },
      evidence_points: match.evidencePoints,
      recommended_action: match.recommendedAction,
      is_demo: match.isDemo,
      updated_at: new Date().toISOString(),
    };

    const { data: savedRow, error: upsertErr } = await supabase
      .from("matches")
      .upsert(payload, { onConflict: "lost_item_id,found_item_id" })
      .select()
      .single();

    if (upsertErr) {
      throw new DatabasePersistenceError("upsertMatch.save", upsertErr.message);
    }

    // Ensure initial recovery record exists in Supabase
    const { data: existingRec, error: recLookupErr } = await supabase
      .from("recovery_records")
      .select("id")
      .eq("match_id", rowId)
      .maybeSingle();

    if (recLookupErr) {
      throw new DatabasePersistenceError("upsertMatch.recoveryLookup", recLookupErr.message);
    }

    if (!existingRec) {
      const { error: recInsertErr } = await supabase.from("recovery_records").insert({
        id: crypto.randomUUID(),
        match_id: rowId,
        current_stage: "MATCH_FOUND",
        stage_history: [
          {
            stage: "REPORTED",
            timestamp: match.createdAt,
            actor: "Reporter",
            note: "Lost & Found item reports logged.",
          },
          {
            stage: "MATCH_FOUND",
            timestamp: match.createdAt,
            actor: "Coordinator + Agent 2",
            note: `Candidate match ranked at ${Math.round(match.scores.totalScore)}%.`,
          },
        ],
      });
      if (recInsertErr) {
        throw new DatabasePersistenceError("upsertMatch.recoveryInsert", recInsertErr.message);
      }
    }

    return savedRow
      ? mapDbMatch(savedRow as Record<string, unknown>)
      : { ...match, id: rowId, status: nextStatus };
  }

  const store = getDemoStore();
  const existingIdx = store.matches.findIndex(
    (m) =>
      m.id === match.id ||
      (m.lostItemId === match.lostItemId && m.foundItemId === match.foundItemId)
  );

  if (existingIdx >= 0) {
    const preserved = store.matches[existingIdx];
    const updated: MatchRecord = {
      ...match,
      id: preserved.id,
      status:
        preserved.status === "VERIFIED" ||
        preserved.status === "RECOVERED" ||
        preserved.status === "DISMISSED"
          ? preserved.status
          : match.status,
      createdAt: preserved.createdAt,
    };
    store.matches[existingIdx] = updated;
    return updated;
  }

  store.matches.unshift(match);

  const existingRecovery = store.recoveryRecords.find(
    (r) => r.matchId === match.id
  );
  if (!existingRecovery) {
    store.recoveryRecords.unshift({
      id: `rec-${match.id}`,
      matchId: match.id,
      currentStage: "MATCH_FOUND",
      stageHistory: [
        {
          stage: "REPORTED",
          timestamp: match.createdAt,
          actor: "Reporter",
          note: "Lost & Found item reports logged.",
        },
        {
          stage: "MATCH_FOUND",
          timestamp: match.createdAt,
          actor: "Coordinator + Agent 2",
          note: `Candidate match ranked at ${Math.round(match.scores.totalScore)}%.`,
        },
      ],
      updatedAt: match.createdAt,
    });
  }

  return match;
}

export async function updateMatchStatus(
  matchId: string,
  status: MatchStatus
): Promise<MatchRecord | null> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("matches")
      .update({ status, updated_at: new Date().toISOString() })
      .eq("id", matchId)
      .select()
      .maybeSingle();

    if (error) {
      throw new DatabasePersistenceError("updateMatchStatus", error.message);
    }
    return data ? mapDbMatch(data as Record<string, unknown>) : null;
  }

  const store = getDemoStore();
  const m = store.matches.find((item) => item.id === matchId);
  if (m) {
    m.status = status;
    m.updatedAt = new Date().toISOString();
  }
  return m ?? null;
}

// ----------------------------------------------------------------------------
// VERIFICATION QUESTIONS & ANSWERS
// ----------------------------------------------------------------------------

export async function saveVerificationQuestions(
  matchId: string,
  questions: VerificationQuestion[]
): Promise<VerificationQuestion[]> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const { data: existing, error: fetchErr } = await supabase
      .from("verification_questions")
      .select("*")
      .eq("match_id", matchId);

    if (fetchErr) {
      throw new DatabasePersistenceError(
        "saveVerificationQuestions.lookup",
        fetchErr.message
      );
    }

    if (existing && existing.length > 0) {
      return existing.map((r) => mapDbQuestion(r as Record<string, unknown>));
    }

    const rows = questions.map((q) => ({
      id: isValidUuid(q.id) ? q.id : crypto.randomUUID(),
      match_id: matchId,
      question_text: q.questionText,
      hint_category: q.hintCategory,
      expected_answer_private: q.expectedAnswerPrivate ?? "",
      generated_by: q.generatedBy,
    }));

    const { data: inserted, error: insertErr } = await supabase
      .from("verification_questions")
      .insert(rows)
      .select();

    if (insertErr) {
      throw new DatabasePersistenceError(
        "saveVerificationQuestions.insert",
        insertErr.message
      );
    }

    return (inserted ?? []).map((r) =>
      mapDbQuestion(r as Record<string, unknown>)
    );
  }

  const store = getDemoStore();
  const existing = store.questions.filter((q) => q.matchId === matchId);
  if (existing.length > 0) {
    return existing;
  }
  store.questions.push(...questions);
  return questions;
}

export async function getRawQuestionsForMatch(
  matchId: string
): Promise<VerificationQuestion[]> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("verification_questions")
      .select("*")
      .eq("match_id", matchId)
      .order("created_at", { ascending: true });

    if (error) {
      throw new DatabasePersistenceError("getRawQuestionsForMatch", error.message);
    }

    return (data ?? []).map((r) => mapDbQuestion(r as Record<string, unknown>));
  }

  const store = getDemoStore();
  return store.questions.filter((q) => q.matchId === matchId);
}

export async function saveVerificationAnswer(answer: VerificationAnswer) {
  const supabase = getActiveSupabase();
  if (supabase) {
    const { error } = await supabase.from("verification_answers").insert({
      id: isValidUuid(answer.id) ? answer.id : crypto.randomUUID(),
      match_id: answer.matchId,
      question_id: answer.questionId,
      claimant_id: toUuidOrNull(answer.claimantId),
      answer_text: answer.answerText,
      ai_similarity_score: answer.aiSimilarityScore,
      ai_evaluation: answer.aiEvaluation,
      outcome: answer.outcome,
      reviewed_by: toUuidOrNull(answer.reviewedBy),
      review_notes: answer.reviewNotes ?? null,
    });

    if (error) {
      throw new DatabasePersistenceError("saveVerificationAnswer", error.message);
    }
    return;
  }

  const store = getDemoStore();
  store.answers.push(answer);
}

// ----------------------------------------------------------------------------
// RECOVERY RECORDS
// ----------------------------------------------------------------------------

export async function updateRecoveryStage(
  matchId: string,
  stage: RecoveryStage,
  actor: string,
  note: string,
  handover?: { location?: string; time?: string; notes?: string; updatedByUserId?: string | null }
): Promise<RecoveryRecord | null> {
  const supabase = getActiveSupabase();
  const now = new Date().toISOString();

  if (supabase) {
    const { data: matchRow, error: matchErr } = await supabase
      .from("matches")
      .select("id, lost_item_id, found_item_id, status")
      .eq("id", matchId)
      .maybeSingle();

    if (matchErr) {
      throw new DatabasePersistenceError("updateRecoveryStage.matchLookup", matchErr.message);
    }
    if (!matchRow) return null;

    const { data: recRow, error: recErr } = await supabase
      .from("recovery_records")
      .select("*")
      .eq("match_id", matchId)
      .maybeSingle();

    if (recErr) {
      throw new DatabasePersistenceError("updateRecoveryStage.recLookup", recErr.message);
    }

    const existingHistory = Array.isArray(recRow?.stage_history)
      ? (recRow.stage_history as StageHistoryEntry[])
      : [];

    const updatedHistory: StageHistoryEntry[] = [
      ...existingHistory,
      { stage, timestamp: now, actor, note },
    ];

    const recPayload = {
      id: recRow?.id ? String(recRow.id) : crypto.randomUUID(),
      match_id: matchId,
      current_stage: stage,
      stage_history: updatedHistory,
      handover_location: handover?.location ?? recRow?.handover_location ?? null,
      handover_time: handover?.time ?? recRow?.handover_time ?? null,
      handover_notes: handover?.notes ?? recRow?.handover_notes ?? null,
      updated_by: toUuidOrNull(handover?.updatedByUserId),
      updated_at: now,
    };

    const { data: savedRec, error: saveRecErr } = await supabase
      .from("recovery_records")
      .upsert(recPayload, { onConflict: "match_id" })
      .select()
      .single();

    if (saveRecErr) {
      throw new DatabasePersistenceError("updateRecoveryStage.recSave", saveRecErr.message);
    }

    const nextMatchStatus: MatchStatus | undefined =
      stage === "VERIFIED" || stage === "HANDOVER_ARRANGED"
        ? "VERIFIED"
        : stage === "RECOVERED"
        ? "RECOVERED"
        : stage === "VERIFICATION_PENDING"
        ? "VERIFICATION_PENDING"
        : undefined;

    const updates = [
      supabase
        .from("lost_items")
        .update({ status: stage, updated_at: now })
        .eq("id", matchRow.lost_item_id),
      supabase
        .from("found_items")
        .update({ status: stage, updated_at: now })
        .eq("id", matchRow.found_item_id),
    ];

    if (nextMatchStatus) {
      updates.push(
        supabase
          .from("matches")
          .update({ status: nextMatchStatus, updated_at: now })
          .eq("id", matchId)
      );
    }

    const results = await Promise.all(updates);
    for (const r of results) {
      if (r.error) {
        throw new DatabasePersistenceError("updateRecoveryStage.syncStatus", r.error.message);
      }
    }

    return mapDbRecovery(savedRec as Record<string, unknown>);
  }

  const store = getDemoStore();
  const match = store.matches.find((m) => m.id === matchId);
  if (!match) return null;

  let record = store.recoveryRecords.find((r) => r.matchId === matchId);
  if (!record) {
    record = {
      id: `rec-${matchId}`,
      matchId,
      currentStage: stage,
      stageHistory: [],
      updatedAt: now,
    };
    store.recoveryRecords.unshift(record);
  }

  record.currentStage = stage;
  record.updatedAt = now;
  record.stageHistory.push({
    stage,
    timestamp: now,
    actor,
    note,
  });

  if (handover?.location) record.handoverLocation = handover.location;
  if (handover?.time) record.handoverTime = handover.time;
  if (handover?.notes) record.handoverNotes = handover.notes;

  const lostItem = store.lostItems.find((i) => i.id === match.lostItemId);
  const foundItem = store.foundItems.find((i) => i.id === match.foundItemId);
  if (lostItem) lostItem.status = stage;
  if (foundItem) foundItem.status = stage;

  if (stage === "VERIFIED" || stage === "HANDOVER_ARRANGED") {
    match.status = "VERIFIED";
  } else if (stage === "RECOVERED") {
    match.status = "RECOVERED";
  } else if (stage === "VERIFICATION_PENDING") {
    match.status = "VERIFICATION_PENDING";
  }
  match.updatedAt = now;

  return record;
}

// ----------------------------------------------------------------------------
// NOTIFICATIONS
// ----------------------------------------------------------------------------

export async function addNotificationDeduplicated(
  notification: Omit<NotificationRecord, "id" | "createdAt" | "isRead">
): Promise<{ created: boolean; notification: NotificationRecord }> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const userUuid = toUuidOrNull(notification.userId);
    const matchUuid = toUuidOrNull(notification.matchId);

    if (notification.type !== "RECOVERY_UPDATE" && matchUuid) {
      let dupQuery = supabase
        .from("notifications")
        .select("*")
        .eq("match_id", matchUuid)
        .eq("type", notification.type);

      if (userUuid) {
        dupQuery = dupQuery.eq("user_id", userUuid);
      } else {
        dupQuery = dupQuery.contains("metadata", {
          targetPersona: notification.targetPersona,
        });
      }

      const { data: existing, error: dupErr } = await dupQuery.maybeSingle();
      if (dupErr) {
        throw new DatabasePersistenceError("addNotification.dedup", dupErr.message);
      }
      if (existing) {
        return {
          created: false,
          notification: mapDbNotification(existing as Record<string, unknown>),
        };
      }
    }

    const rowId = crypto.randomUUID();
    const { data, error } = await supabase
      .from("notifications")
      .insert({
        id: rowId,
        user_id: userUuid,
        match_id: matchUuid,
        type: notification.type,
        title: notification.title,
        message: notification.message,
        is_read: false,
        metadata: {
          ...(notification.metadata ?? {}),
          targetPersona: notification.targetPersona,
        },
        is_demo: notification.isDemo,
      })
      .select()
      .single();

    if (error) {
      // Unique constraint violation on idx_notifications_dedup -> treat as deduplicated
      if (error.code === "23505") {
        return {
          created: false,
          notification: {
            ...notification,
            id: rowId,
            isRead: false,
            createdAt: new Date().toISOString(),
          },
        };
      }
      throw new DatabasePersistenceError("addNotification.insert", error.message);
    }

    return {
      created: true,
      notification: mapDbNotification(data as Record<string, unknown>),
    };
  }

  const store = getDemoStore();
  const existing = store.notifications.find(
    (n) =>
      n.targetPersona === notification.targetPersona &&
      n.matchId === notification.matchId &&
      n.type === notification.type &&
      notification.type !== "RECOVERY_UPDATE"
  );

  if (existing) {
    return { created: false, notification: existing };
  }

  const record: NotificationRecord = {
    ...notification,
    id: crypto.randomUUID(),
    isRead: false,
    createdAt: new Date().toISOString(),
  };

  store.notifications.unshift(record);
  return { created: true, notification: record };
}

export async function listNotifications(
  persona?: DemoPersona,
  authInfo?: { role?: string; viewerUserId?: string | null }
): Promise<NotificationRecord[]> {
  const supabase = getActiveSupabase();
  if (supabase) {
    let query = supabase
      .from("notifications")
      .select("*")
      .order("created_at", { ascending: false });

    const isMod = authInfo?.role === "moderator" || authInfo?.role === "admin";
    if (!isMod) {
      if (authInfo?.viewerUserId) {
        query = query.or(
          `user_id.eq.${authInfo.viewerUserId},is_demo.eq.true`
        );
      } else {
        query = query.eq("is_demo", true);
      }
    }

    const { data, error } = await query;
    if (error) {
      throw new DatabasePersistenceError("listNotifications", error.message);
    }

    return (data ?? []).map((r) =>
      mapDbNotification(r as Record<string, unknown>)
    );
  }

  const store = getDemoStore();
  const items =
    persona && persona !== "moderator"
      ? store.notifications.filter((n) => n.targetPersona === persona)
      : store.notifications;

  return items.slice().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function markNotificationRead(
  id: string,
  authInfo?: { role?: string; viewerUserId?: string | null }
) {
  const supabase = getActiveSupabase();
  if (supabase) {
    const isMod = authInfo?.role === "moderator" || authInfo?.role === "admin";
    if (id === "ALL") {
      let query = supabase.from("notifications").update({ is_read: true });
      if (!isMod && authInfo?.viewerUserId) {
        query = query.eq("user_id", authInfo.viewerUserId);
      } else if (!isMod) {
        throw new DatabasePersistenceError(
          "markNotificationRead",
          "Authentication required to mark notifications as read.",
          401
        );
      }
      const { error } = await query;
      if (error) {
        throw new DatabasePersistenceError("markNotificationRead.all", error.message);
      }
      return;
    }

    let query = supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", id);
    if (!isMod && authInfo?.viewerUserId) {
      query = query.eq("user_id", authInfo.viewerUserId);
    } else if (!isMod) {
      throw new DatabasePersistenceError(
        "markNotificationRead",
        "Authentication required to mark notifications as read.",
        401
      );
    }
    const { error } = await query;
    if (error) {
      throw new DatabasePersistenceError("markNotificationRead.one", error.message);
    }
    return;
  }

  const store = getDemoStore();
  if (id === "ALL") {
    store.notifications.forEach((n) => {
      n.isRead = true;
    });
    return;
  }
  const found = store.notifications.find((n) => n.id === id);
  if (found) {
    found.isRead = true;
  }
}

// ----------------------------------------------------------------------------
// AGENT ACTIVITY
// ----------------------------------------------------------------------------

export async function recordAgentActivity(
  entry: Omit<AgentActivityRecord, "id" | "createdAt">
): Promise<AgentActivityRecord> {
  const supabase = getActiveSupabase();
  const now = new Date().toISOString();

  if (supabase) {
    const rowId = crypto.randomUUID();
    const { data, error } = await supabase
      .from("agent_activity")
      .insert({
        id: rowId,
        run_id: entry.runId,
        match_id: toUuidOrNull(entry.matchId),
        item_id: toUuidOrNull(entry.itemId),
        agent_name: entry.agentName,
        stage_order: entry.stageOrder,
        status: entry.status,
        summary: entry.summary,
        input_snapshot: {},
        output_snapshot: entry.details ?? {},
        model_used: entry.modelUsed,
        is_fallback: entry.isFallback,
        duration_ms: entry.durationMs,
      })
      .select()
      .single();

    if (error) {
      throw new DatabasePersistenceError("recordAgentActivity", error.message);
    }

    return data
      ? mapDbAgentActivity(data as Record<string, unknown>)
      : { ...entry, id: rowId, createdAt: now };
  }

  const store = getDemoStore();
  const record: AgentActivityRecord = {
    ...entry,
    id: crypto.randomUUID(),
    createdAt: now,
  };
  store.agentActivity.unshift(record);
  return record;
}

export async function listAgentActivity(
  limit = 40
): Promise<AgentActivityRecord[]> {
  const supabase = getActiveSupabase();
  if (supabase) {
    const { data, error } = await supabase
      .from("agent_activity")
      .select("*")
      .order("created_at", { ascending: false })
      .limit(limit);

    if (error) {
      throw new DatabasePersistenceError("listAgentActivity", error.message);
    }

    return (data ?? []).map((r) =>
      mapDbAgentActivity(r as Record<string, unknown>)
    );
  }

  const store = getDemoStore();
  return store.agentActivity
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .slice(0, limit);
}

// ----------------------------------------------------------------------------
// HYDRATED MATCHES
// ----------------------------------------------------------------------------

export async function listHydratedMatches(
  persona: DemoPersona = "owner",
  authInfo?: { role?: string; viewerUserId?: string | null }
): Promise<HydratedMatch[]> {
  const supabase = getActiveSupabase();

  if (supabase) {
    const [mRes, lRes, fRes, qRes, aRes, rRes] = await Promise.all([
      supabase.from("matches").select("*").order("total_score", { ascending: false }),
      supabase.from("lost_items").select("*"),
      supabase.from("found_items").select("*"),
      supabase.from("verification_questions").select("*"),
      supabase.from("verification_answers").select("*"),
      supabase.from("recovery_records").select("*"),
    ]);

    if (mRes.error) throw new DatabasePersistenceError("listHydratedMatches.matches", mRes.error.message);
    if (lRes.error) throw new DatabasePersistenceError("listHydratedMatches.lost", lRes.error.message);
    if (fRes.error) throw new DatabasePersistenceError("listHydratedMatches.found", fRes.error.message);
    if (qRes.error) throw new DatabasePersistenceError("listHydratedMatches.questions", qRes.error.message);
    if (aRes.error) throw new DatabasePersistenceError("listHydratedMatches.answers", aRes.error.message);
    if (rRes.error) throw new DatabasePersistenceError("listHydratedMatches.recovery", rRes.error.message);

    const lostMap = new Map(
      (lRes.data ?? []).map((r) => {
        const mapped = mapDbLostItem(r as Record<string, unknown>);
        return [mapped.id, mapped];
      })
    );
    const foundMap = new Map(
      (fRes.data ?? []).map((r) => {
        const mapped = mapDbFoundItem(r as Record<string, unknown>);
        return [mapped.id, mapped];
      })
    );
    const questions = (qRes.data ?? []).map((r) =>
      mapDbQuestion(r as Record<string, unknown>)
    );
    const answers = (aRes.data ?? []).map((r) =>
      mapDbAnswer(r as Record<string, unknown>)
    );
    const recoveryMap = new Map(
      (rRes.data ?? []).map((r) => {
        const mapped = mapDbRecovery(r as Record<string, unknown>);
        return [mapped.matchId, mapped];
      })
    );

    const isMod = authInfo?.role === "moderator" || authInfo?.role === "admin";

    return (mRes.data ?? [])
      .map((row) => {
        const match = mapDbMatch(row as Record<string, unknown>);
        const rawLost = lostMap.get(match.lostItemId);
        const rawFound = foundMap.get(match.foundItemId);
        if (!rawLost || !rawFound) return null;

        const isVerifiedMatch =
          match.status === "VERIFIED" || match.status === "RECOVERED";

        const lostItem = sanitizeLostItem(rawLost, {
          persona,
          role: authInfo?.role,
          viewerUserId: authInfo?.viewerUserId,
          isVerifiedMatch,
        });
        const foundItem = sanitizeFoundItem(rawFound, {
          persona,
          role: authInfo?.role,
          viewerUserId: authInfo?.viewerUserId,
          isVerifiedMatch,
        });

        const matchQuestions = questions
          .filter((q) => q.matchId === match.id)
          .map(sanitizeQuestion);

        const matchAnswers = answers.filter(
          (a) =>
            a.matchId === match.id &&
            (isMod || (authInfo?.viewerUserId && a.claimantId === authInfo.viewerUserId))
        );

        const recovery = recoveryMap.get(match.id) ?? {
          id: `rec-${match.id}`,
          matchId: match.id,
          currentStage: "MATCH_FOUND" as RecoveryStage,
          stageHistory: [],
          updatedAt: match.updatedAt,
        };

        return {
          ...match,
          lostItem,
          foundItem,
          questions: matchQuestions,
          answers: matchAnswers,
          recovery,
        };
      })
      .filter((m): m is HydratedMatch => m !== null);
  }

  const store = getDemoStore();
  return store.matches
    .slice()
    .sort((a, b) => b.scores.totalScore - a.scores.totalScore)
    .map((match) => {
      const rawLost = store.lostItems.find((i) => i.id === match.lostItemId);
      const rawFound = store.foundItems.find((i) => i.id === match.foundItemId);
      if (!rawLost || !rawFound) return null;

      const isVerifiedMatch =
        match.status === "VERIFIED" || match.status === "RECOVERED";

      const lostItem = sanitizeLostItem(rawLost, {
        persona,
        role: authInfo?.role,
        viewerUserId: authInfo?.viewerUserId,
        isVerifiedMatch,
      });
      const foundItem = sanitizeFoundItem(rawFound, {
        persona,
        role: authInfo?.role,
        viewerUserId: authInfo?.viewerUserId,
        isVerifiedMatch,
      });

      const questions = store.questions
        .filter((q) => q.matchId === match.id)
        .map(sanitizeQuestion);

      const answers = store.answers.filter((a) => a.matchId === match.id);
      const recovery = store.recoveryRecords.find(
        (r) => r.matchId === match.id
      ) ?? {
        id: `rec-${match.id}`,
        matchId: match.id,
        currentStage: "MATCH_FOUND" as RecoveryStage,
        stageHistory: [],
        updatedAt: match.updatedAt,
      };

      return {
        ...match,
        lostItem,
        foundItem,
        questions,
        answers,
        recovery,
      };
    })
    .filter((m): m is HydratedMatch => m !== null);
}

export async function getHydratedMatchById(
  matchId: string,
  persona: DemoPersona = "owner",
  authInfo?: { role?: string; viewerUserId?: string | null }
): Promise<HydratedMatch | null> {
  const all = await listHydratedMatches(persona, authInfo);
  return all.find((m) => m.id === matchId) ?? null;
}

export async function uploadImageIfConfigured(
  base64DataUrl: string,
  filenamePrefix: string
): Promise<{ url: string; storedInSupabase: boolean }> {
  const supabase = getActiveSupabase();
  if (!supabase) {
    return { url: base64DataUrl, storedInSupabase: false };
  }

  const match = base64DataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) {
    throw new DatabasePersistenceError(
      "uploadImage",
      "Invalid base64 image payload provided for storage upload.",
      400
    );
  }

  const contentType = match[1];
  const ext = contentType.split("/")[1]?.replace("jpeg", "jpg") || "png";
  const buffer = Buffer.from(match[2], "base64");
  const filePath = `uploads/${filenamePrefix}-${crypto.randomUUID()}.${ext}`;

  const { error } = await supabase.storage
    .from("item-images")
    .upload(filePath, buffer, { contentType, upsert: false });

  if (error) {
    throw new DatabasePersistenceError("uploadImage", error.message);
  }

  const { data } = supabase.storage.from("item-images").getPublicUrl(filePath);
  return { url: data.publicUrl, storedInSupabase: true };
}

// ----------------------------------------------------------------------------
// DB ROW MAPPERS
// ----------------------------------------------------------------------------

function mapDbLostItem(row: Record<string, unknown>): LostItem {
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

function mapDbFoundItem(row: Record<string, unknown>): FoundItem {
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

function mapDbMatch(row: Record<string, unknown>): MatchRecord {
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

function mapDbQuestion(row: Record<string, unknown>): VerificationQuestion {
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

function mapDbAnswer(row: Record<string, unknown>): VerificationAnswer {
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

function mapDbRecovery(row: Record<string, unknown>): RecoveryRecord {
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

function mapDbNotification(row: Record<string, unknown>): NotificationRecord {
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

function mapDbAgentActivity(row: Record<string, unknown>): AgentActivityRecord {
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
