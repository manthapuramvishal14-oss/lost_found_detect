import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  authorizeModeratorAction,
  authorizeRecoveryUpdate,
  resolveRequestAuth,
  type RequestAuthContext,
} from "@/lib/auth";
import {
  addNotificationDeduplicated,
  DatabasePersistenceError,
  getHydratedMatchById,
  listHydratedMatches,
  markNotificationRead,
  recordAgentActivity,
  resetDemoStore,
  saveFoundItem,
  saveLostItem,
  saveVerificationAnswer,
  saveVerificationQuestions,
  setSupabaseClientForTesting,
  updateRecoveryStage,
  uploadImageIfConfigured,
  upsertMatch,
} from "@/lib/data-store";
import { validateImageInput } from "@/lib/validation";
import { POST as detectivePost } from "@/app/api/detective/route";
import { POST as itemsPost } from "@/app/api/items/route";
import { PATCH as notificationsPatch } from "@/app/api/notifications/route";
import { GET as overviewGet } from "@/app/api/overview/route";
import { PATCH as recoveryPatch } from "@/app/api/recovery/route";
import { POST as verificationPost } from "@/app/api/verification/route";
import type { FoundItem, HydratedMatch, LostItem } from "@/types/domain";

const VALID_PNG_B64 =
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==";
const VALID_PNG_DATA_URL = `data:image/png;base64,${VALID_PNG_B64}`;

function makeJsonReq(
  url: string,
  method: string,
  rawBody: string,
  headers: Record<string, string> = {}
) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json", ...headers },
    body: rawBody,
  });
}

function createFakeSupabase(options: { failTable?: string } = {}) {
  const tables: Record<string, Array<Record<string, unknown>>> = {
    profiles: [],
    lost_items: [],
    found_items: [],
    matches: [],
    verification_questions: [],
    verification_answers: [],
    recovery_records: [],
    notifications: [],
    agent_activity: [],
  };

  class QueryBuilder {
    private table: string;
    private filters: Array<{ op: string; col: string; val: unknown }> = [];
    private pendingInsert: Array<Record<string, unknown>> | null = null;
    private pendingUpsert: Array<Record<string, unknown>> | null = null;
    private pendingUpdate: Record<string, unknown> | null = null;
    private singleMode: "single" | "maybe" | null = null;

    constructor(table: string) {
      this.table = table;
    }

    select() {
      return this;
    }
    eq(col: string, val: unknown) {
      this.filters.push({ op: "eq", col, val });
      return this;
    }
    or() {
      return this;
    }
    contains(col: string, val: unknown) {
      this.filters.push({ op: "contains", col, val });
      return this;
    }
    order() {
      return this;
    }
    limit() {
      return this;
    }
    insert(rows: Record<string, unknown> | Array<Record<string, unknown>>) {
      this.pendingInsert = Array.isArray(rows) ? rows : [rows];
      return this;
    }
    upsert(rows: Record<string, unknown> | Array<Record<string, unknown>>) {
      this.pendingUpsert = Array.isArray(rows) ? rows : [rows];
      return this;
    }
    update(patch: Record<string, unknown>) {
      this.pendingUpdate = patch;
      return this;
    }
    single() {
      this.singleMode = "single";
      return this.exec();
    }
    maybeSingle() {
      this.singleMode = "maybe";
      return this.exec();
    }
    then<TResult1 = unknown, TResult2 = never>(
      onfulfilled?: ((value: { data: unknown; error: unknown }) => TResult1 | PromiseLike<TResult1>) | null,
      onrejected?: ((reason: unknown) => TResult2 | PromiseLike<TResult2>) | null
    ) {
      return this.exec().then(onfulfilled, onrejected);
    }

    private async exec(): Promise<{ data: unknown; error: { message: string; code?: string } | null }> {
      if (options.failTable === this.table || options.failTable === "*") {
        return { data: null, error: { message: `Simulated failure on ${this.table}` } };
      }

      const rows = tables[this.table] ?? [];
      const matchesFilters = (r: Record<string, unknown>) =>
        this.filters.every((f) => {
          if (f.op === "eq") return r[f.col] === f.val;
          if (f.op === "contains" && typeof f.val === "object" && f.val !== null) {
            const target = (r[f.col] as Record<string, unknown>) ?? {};
            return Object.entries(f.val as Record<string, unknown>).every(
              ([k, v]) => target[k] === v
            );
          }
          return true;
        });

      if (this.pendingInsert) {
        const inserted: Array<Record<string, unknown>> = [];
        for (const item of this.pendingInsert) {
          const copy = { created_at: new Date().toISOString(), ...item };
          rows.push(copy);
          inserted.push(copy);
        }
        return {
          data: this.singleMode ? inserted[0] : inserted,
          error: null,
        };
      }

      if (this.pendingUpsert) {
        const upserted: Array<Record<string, unknown>> = [];
        for (const item of this.pendingUpsert) {
          const idx = rows.findIndex(
            (r) =>
              r.id === item.id ||
              (item.match_id && r.match_id === item.match_id) ||
              (item.lost_item_id &&
                r.lost_item_id === item.lost_item_id &&
                r.found_item_id === item.found_item_id)
          );
          const merged = {
            created_at: new Date().toISOString(),
            ...(idx >= 0 ? rows[idx] : {}),
            ...item,
          };
          if (idx >= 0) rows[idx] = merged;
          else rows.push(merged);
          upserted.push(merged);
        }
        return {
          data: this.singleMode ? upserted[0] : upserted,
          error: null,
        };
      }

      if (this.pendingUpdate) {
        const updated: Array<Record<string, unknown>> = [];
        for (let i = 0; i < rows.length; i++) {
          if (matchesFilters(rows[i])) {
            rows[i] = { ...rows[i], ...this.pendingUpdate };
            updated.push(rows[i]);
          }
        }
        return {
          data: this.singleMode ? updated[0] ?? null : updated,
          error: null,
        };
      }

      const filtered = rows.filter(matchesFilters);
      if (this.singleMode === "single") {
        return {
          data: filtered[0] ?? null,
          error: filtered[0] ? null : { message: "Row not found" },
        };
      }
      if (this.singleMode === "maybe") {
        return { data: filtered[0] ?? null, error: null };
      }
      return { data: filtered, error: null };
    }
  }

  const client = {
    from(table: string) {
      return new QueryBuilder(table);
    },
    storage: {
      from() {
        return {
          async upload(path: string) {
            if (options.failTable === "storage" || options.failTable === "*") {
              return { data: null, error: { message: "Storage upload failed" } };
            }
            return { data: { path }, error: null };
          },
          getPublicUrl(path: string) {
            return {
              data: {
                publicUrl: `https://example.supabase.co/storage/v1/object/public/item-images/${path}`,
              },
            };
          },
        };
      },
    },
  };

  return { client: client as unknown as SupabaseClient, tables };
}

afterEach(() => {
  setSupabaseClientForTesting(undefined);
  resetDemoStore();
});

describe("Security, Authorization, Validation & Persistence Remediation", () => {
  it("blocks unauthenticated moderator access and ignores ?persona=moderator escalation", async () => {
    const reqWithEscalation = new NextRequest(
      "http://localhost:3000/api/overview?persona=moderator"
    );
    const auth = await resolveRequestAuth(reqWithEscalation);
    assert.notEqual(auth.demoView, "moderator");
    assert.equal(auth.role, "anonymous");

    const anonCheck = authorizeModeratorAction(auth);
    assert.equal(anonCheck.ok, false);
    if (!anonCheck.ok) assert.equal(anonCheck.status, 401);

    const standardUserAuth: RequestAuthContext = {
      mode: "supabase",
      isAuthenticated: true,
      userId: "user-123",
      email: "user@example.com",
      role: "user",
      demoView: "owner",
      demoParticipantId: null,
    };
    const userCheck = authorizeModeratorAction(standardUserAuth);
    assert.equal(userCheck.ok, false);
    if (!userCheck.ok) assert.equal(userCheck.status, 403);

    // HTTP check against POST /api/verification
    const modRes = await verificationPost(
      makeJsonReq(
        "http://localhost:3000/api/verification?persona=moderator",
        "POST",
        JSON.stringify({
          action: "moderator_review",
          matchId: "match-demo-wallet",
          decision: "APPROVE",
        })
      )
    );
    assert.equal(modRes.status, 401);
  });

  it("blocks unauthorized recovery updates (unauthenticated and non-owner users)", async () => {
    const demoMatch = (await getHydratedMatchById("match-demo-id", "owner")) as HydratedMatch;
    assert.ok(demoMatch);

    const unauthCheck = authorizeRecoveryUpdate(
      {
        mode: "demo",
        isAuthenticated: false,
        userId: null,
        email: null,
        role: "anonymous",
        demoView: "owner",
        demoParticipantId: null,
      },
      demoMatch
    );
    assert.equal(unauthCheck.ok, false);
    if (!unauthCheck.ok) assert.equal(unauthCheck.status, 401);

    const wrongUserCheck = authorizeRecoveryUpdate(
      {
        mode: "supabase",
        isAuthenticated: true,
        userId: "different-user-999",
        email: "other@campus.edu",
        role: "user",
        demoView: "owner",
        demoParticipantId: null,
      },
      demoMatch
    );
    assert.equal(wrongUserCheck.ok, false);
    if (!wrongUserCheck.ok) assert.equal(wrongUserCheck.status, 403);

    // HTTP unauthenticated recovery PATCH -> 401
    const unauthHttp = await recoveryPatch(
      makeJsonReq(
        "http://localhost:3000/api/recovery",
        "PATCH",
        JSON.stringify({ matchId: "match-demo-id", stage: "RECOVERED" })
      )
    );
    assert.equal(unauthHttp.status, 401);

    // HTTP wrong participant recovery PATCH -> 403
    const wrongHttp = await recoveryPatch(
      makeJsonReq(
        "http://localhost:3000/api/recovery",
        "PATCH",
        JSON.stringify({ matchId: "match-demo-id", stage: "RECOVERED" }),
        { "x-demo-participant": "demo-owner-2" }
      )
    );
    assert.equal(wrongHttp.status, 403);

    // Authorized demo owner succeeds -> 200
    const ownerHttp = await recoveryPatch(
      makeJsonReq(
        "http://localhost:3000/api/recovery",
        "PATCH",
        JSON.stringify({ matchId: "match-demo-id", stage: "RECOVERED" }),
        { "x-demo-participant": "demo-owner-1" }
      )
    );
    assert.equal(ownerHttp.status, 200);
  });

  it("never leaks privateDetails, privateNotes, or expectedAnswerPrivate even with ?persona=moderator", async () => {
    const res = await overviewGet(
      new NextRequest("http://localhost:3000/api/overview?persona=moderator")
    );
    assert.equal(res.status, 200);
    const bodyText = await res.text();
    assert.equal(bodyText.includes("expectedAnswerPrivate"), false);
    assert.equal(bodyText.includes("privateDetails"), false);
    assert.equal(bodyText.includes("privateNotes"), false);
    assert.equal(bodyText.includes("Roastery loyalty punch card"), false);
  });

  it("strictly validates valid and invalid Base64 images, MIME types, sizes, and remote URLs", async () => {
    assert.equal(validateImageInput(VALID_PNG_DATA_URL).ok, true);
    assert.equal(validateImageInput("/demo/lost-wallet.svg").ok, true);
    assert.equal(
      validateImageInput("https://abc.supabase.co/storage/v1/object/public/item-images/a.png").ok,
      true
    );

    assert.equal(validateImageInput("data:image/png;base64,!!!NOT_BASE64!!!").ok, false);
    assert.equal(
      validateImageInput(`data:image/png;base64,${Buffer.from("plain text spoof").toString("base64")}`).ok,
      false
    );
    assert.equal(
      validateImageInput(`data:image/svg+xml;base64,${Buffer.from("<svg/>").toString("base64")}`).ok,
      false
    );
    assert.equal(validateImageInput("javascript:alert(1)").ok, false);
    assert.equal(validateImageInput("http://evil.example.com/a.png").ok, false);

    // Oversized > 4MB Base64 check
    const hugeBuf = Buffer.alloc(4 * 1024 * 1024 + 100, 0x41);
    hugeBuf[0] = 0x89;
    hugeBuf[1] = 0x50;
    hugeBuf[2] = 0x4e;
    hugeBuf[3] = 0x47;
    assert.equal(
      validateImageInput(`data:image/png;base64,${hugeBuf.toString("base64")}`).ok,
      false
    );

    // HTTP 400 on /api/items and /api/detective with corrupted image
    const badItemRes = await itemsPost(
      makeJsonReq(
        "http://localhost:3000/api/items",
        "POST",
        JSON.stringify({
          type: "lost",
          title: "Test Wallet",
          category: "Wallet",
          description: "Valid long enough description here",
          date: "2026-12-10",
          locationName: "Central Library",
          contactInfo: "test@campus.edu",
          imageUrl: "data:image/png;base64,!!!CORRUPTED!!!",
        })
      )
    );
    assert.equal(badItemRes.status, 400);

    const badDetRes = await detectivePost(
      makeJsonReq(
        "http://localhost:3000/api/detective",
        "POST",
        JSON.stringify({
          mode: "lost",
          title: "Test Wallet",
          category: "Wallet",
          description: "Black wallet",
          imageUrl: "javascript:alert(1)",
        })
      )
    );
    assert.equal(badDetRes.status, 400);
  });

  it("returns HTTP 400 on malformed JSON across all POST and PATCH endpoints", async () => {
    const endpoints: Array<{ fn: (r: NextRequest) => Promise<Response>; method: string; url: string }> = [
      { fn: itemsPost, method: "POST", url: "http://localhost:3000/api/items" },
      { fn: detectivePost, method: "POST", url: "http://localhost:3000/api/detective" },
      { fn: verificationPost, method: "POST", url: "http://localhost:3000/api/verification" },
      { fn: recoveryPatch, method: "PATCH", url: "http://localhost:3000/api/recovery" },
      { fn: notificationsPatch, method: "PATCH", url: "http://localhost:3000/api/notifications" },
    ];

    for (const ep of endpoints) {
      const res = await ep.fn(makeJsonReq(ep.url, ep.method, "{malformed json"));
      assert.equal(res.status, 400, `${ep.method} ${ep.url} should return 400 on malformed JSON`);
    }
  });

  it("persists items, matches, verification, recovery, notifications, storage, and activity to Supabase", async () => {
    const { client, tables } = createFakeSupabase();
    setSupabaseClientForTesting(client);

    const uploaded = await uploadImageIfConfigured(VALID_PNG_DATA_URL, "lost-item");
    assert.equal(uploaded.storedInSupabase, true);
    assert.ok(uploaded.url.startsWith("https://example.supabase.co/"));

    const lostId = crypto.randomUUID();
    const foundId = crypto.randomUUID();
    const userId = crypto.randomUUID();

    const lostItem: LostItem = {
      id: lostId,
      userId,
      title: "Black Bellroy Wallet",
      category: "Wallet",
      description: "Black leather bifold wallet",
      imageUrl: uploaded.url,
      visualAttributes: null,
      lostDate: "2026-12-10",
      lostTime: "10:00",
      locationName: "Central Library",
      distinguishingFeatures: "Corner scuff",
      privateDetails: { secretContents: "Metro card", verificationHints: ["Metro card"] },
      contactInfo: "owner@campus.edu",
      status: "REPORTED",
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    const foundItem: FoundItem = {
      id: foundId,
      userId: crypto.randomUUID(),
      title: "Black Wallet Found",
      category: "Wallet",
      description: "Black leather bifold wallet found in library",
      imageUrl: uploaded.url,
      visualAttributes: null,
      foundDate: "2026-12-10",
      foundTime: "11:00",
      locationName: "Central Library",
      privateNotes: { secretContents: "Metro card", verificationHints: ["Metro card"] },
      contactInfo: "desk@campus.edu",
      status: "REPORTED",
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    const savedLost = await saveLostItem(lostItem);
    const savedFound = await saveFoundItem(foundItem);
    assert.equal(savedLost.persistedToSupabase, true);
    assert.equal(savedFound.persistedToSupabase, true);

    const matchId = crypto.randomUUID();
    await upsertMatch({
      id: matchId,
      lostItemId: lostId,
      foundItemId: foundId,
      scores: {
        visualScore: 90,
        descriptionScore: 85,
        locationScore: 95,
        dateScore: 95,
        totalScore: 90,
        weights: { visual: 0.4, description: 0.3, location: 0.2, dateTime: 0.1 },
        missingDataPenalties: [],
      },
      confidenceLevel: "HIGH",
      status: "POTENTIAL",
      aiSummary: "Strong match",
      evidencePoints: [],
      recommendedAction: "Verify ownership",
      dateDifferenceDays: 0,
      locationSummary: "Central Library",
      analysisSource: "heuristic",
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });

    const qId = crypto.randomUUID();
    await saveVerificationQuestions(matchId, [
      {
        id: qId,
        matchId,
        questionText: "What transit card is inside?",
        hintCategory: "contents",
        expectedAnswerPrivate: "Metro card",
        generatedBy: "Agent 3",
        createdAt: new Date().toISOString(),
      },
    ]);

    await saveVerificationAnswer({
      id: crypto.randomUUID(),
      matchId,
      questionId: qId,
      claimantId: userId,
      answerText: "Metro card",
      aiSimilarityScore: 95,
      aiEvaluation: "Aligned",
      outcome: "PASSED",
      createdAt: new Date().toISOString(),
    });

    const updatedRec = await updateRecoveryStage(matchId, "RECOVERED", "Verified Owner", "Handed over");
    assert.equal(updatedRec?.currentStage, "RECOVERED");

    await addNotificationDeduplicated({
      userId,
      targetPersona: "owner",
      matchId,
      type: "MATCH_FOUND",
      title: "Match Found",
      message: "Check match",
      isDemo: false,
    });

    await recordAgentActivity({
      runId: "run-sb-1",
      matchId,
      itemId: lostId,
      agentName: "Agent 2 — Smart Matching",
      stageOrder: 2,
      status: "COMPLETED",
      summary: "Persisted to Supabase",
      details: { totalScore: 90 },
      modelUsed: "Weighted Engine v2",
      isFallback: true,
      durationMs: 25,
    });

    assert.equal(tables.lost_items.length, 1);
    assert.equal(tables.found_items.length, 1);
    assert.equal(tables.matches.length, 1);
    assert.equal(tables.verification_questions.length, 1);
    assert.equal(tables.verification_answers.length, 1);
    assert.equal(tables.recovery_records.length, 1);
    assert.equal(tables.notifications.length, 1);
    assert.equal(tables.agent_activity.length, 1);

    const hydrated = await listHydratedMatches("owner", { role: "user", viewerUserId: userId });
    assert.equal(hydrated.length, 1);
    assert.equal(hydrated[0].recovery.currentStage, "RECOVERED");
    assert.equal(hydrated[0].questions[0].expectedAnswerPrivate, undefined);
  });

  it("throws DatabasePersistenceError instead of silently falling back when Supabase fails", async () => {
    const { client } = createFakeSupabase({ failTable: "*" });
    setSupabaseClientForTesting(client);

    await assert.rejects(
      () => uploadImageIfConfigured(VALID_PNG_DATA_URL, "lost-item"),
      DatabasePersistenceError
    );

    await assert.rejects(
      () => listHydratedMatches("owner"),
      DatabasePersistenceError
    );

    await assert.rejects(
      () =>
        saveLostItem({
          id: crypto.randomUUID(),
          userId: crypto.randomUUID(),
          title: "DB Fail Probe",
          category: "Wallet",
          description: "Testing honest DB failure propagation",
          imageUrl: null,
          visualAttributes: null,
          lostDate: "2026-12-10",
          lostTime: "10:00",
          locationName: "Library",
          distinguishingFeatures: "",
          contactInfo: "a@b.com",
          status: "REPORTED",
          isDemo: false,
          createdAt: new Date().toISOString(),
          updatedAt: new Date().toISOString(),
        }),
      DatabasePersistenceError
    );
  });

  it("preserves full local Demo Mode functionality when Supabase is not configured", async () => {
    setSupabaseClientForTesting(null);
    const matches = await listHydratedMatches("owner");
    assert.ok(matches.length >= 3);
    assert.ok(matches.some((m) => m.id === "match-demo-wallet" && m.isDemo));
  });

  it("blocks unauthenticated single-notification updates in Supabase mode", async () => {
    const { client } = createFakeSupabase();
    setSupabaseClientForTesting(client);

    await assert.rejects(
      () => markNotificationRead(crypto.randomUUID(), { role: "anonymous", viewerUserId: null }),
      (err: unknown) => err instanceof DatabasePersistenceError && err.statusCode === 401
    );
  });

  it("executes the complete Lost -> Found -> Match -> Verification -> Notifications -> Recovery workflow", async () => {
    setSupabaseClientForTesting(null);

    // 1. Report Lost Item
    const lostRes = await itemsPost(
      makeJsonReq(
        "http://localhost:3000/api/items",
        "POST",
        JSON.stringify({
          type: "lost",
          title: "Brushed Titanium Keyring with Tile Tracker",
          category: "Keys",
          description: "Titanium carabiner keyring with white Tile Mate tracker and brass house key.",
          date: "2026-12-10",
          time: "08:30",
          locationName: "Science Auditorium — Main Entrance",
          distinguishingFeatures: "Mountain icon engraved on carabiner",
          secretContents: "Three keys: brass Yale key, silver mailbox key, padlock key",
          uniqueMarks: "Scratch across back of white Tile tracker",
          contactInfo: "owner.e2e@campus.edu",
          imageUrl: VALID_PNG_DATA_URL,
        })
      )
    );
    assert.equal(lostRes.status, 201);
    const lostJson = await lostRes.json();
    assert.equal(lostJson.pipeline.activities.length, 4);

    // 2. Report Found Item
    const foundRes = await itemsPost(
      makeJsonReq(
        "http://localhost:3000/api/items",
        "POST",
        JSON.stringify({
          type: "found",
          title: "Titanium Carabiner Keyring with Tile",
          category: "Keys",
          description: "Found brushed titanium carabiner keyring with white Tile tracker near Science Auditorium.",
          date: "2026-12-10",
          time: "09:45",
          locationName: "Science Auditorium — Front Entrance",
          secretContents: "Three keys: brass Yale key, silver mailbox key, padlock key",
          uniqueMarks: "Scratch on back of white Tile tracker",
          contactInfo: "Campus Desk C",
          imageUrl: VALID_PNG_DATA_URL,
        })
      )
    );
    assert.equal(foundRes.status, 201);
    const foundJson = await foundRes.json();
    const match = foundJson.pipeline.matchesCreatedOrUpdated.find(
      (m: { lostItemId: string }) => m.lostItemId === lostJson.item.id
    );
    assert.ok(match, "Newly submitted Lost & Found items should produce a candidate match");

    // 3. Fetch Overview to obtain public sanitized questions (no expectedAnswerPrivate!)
    const ovRes = await overviewGet(new NextRequest("http://localhost:3000/api/overview?persona=owner"));
    const ovJson = await ovRes.json();
    const hydratedMatch = ovJson.matches.find((m: HydratedMatch) => m.id === match.id) as HydratedMatch;
    assert.ok(hydratedMatch);
    assert.ok(hydratedMatch.questions.length > 0);
    assert.equal(hydratedMatch.questions[0].expectedAnswerPrivate, undefined);

    // 4. Wrong verification answer fails & recovery cannot skip
    const badVerify = await verificationPost(
      makeJsonReq(
        "http://localhost:3000/api/verification",
        "POST",
        JSON.stringify({
          action: "submit_answers",
          matchId: match.id,
          answers: hydratedMatch.questions.map((q) => ({
            questionId: q.id,
            answerText: "blue plastic car fob",
          })),
        })
      )
    );
    assert.equal((await badVerify.json()).overallOutcome, "FAILED");

    const skipRecovery = await recoveryPatch(
      makeJsonReq(
        "http://localhost:3000/api/recovery",
        "PATCH",
        JSON.stringify({ matchId: match.id, stage: "RECOVERED" }),
        { "x-demo-participant": "demo-owner-1" }
      )
    );
    assert.equal(skipRecovery.status, 400);

    // 5. Accurate private verification passes -> Handover -> Recovered
    const goodVerify = await verificationPost(
      makeJsonReq(
        "http://localhost:3000/api/verification",
        "POST",
        JSON.stringify({
          action: "submit_answers",
          matchId: match.id,
          answers: [
            {
              questionId: hydratedMatch.questions[0].id,
              answerText: "Three keys: brass Yale key, silver mailbox key, padlock key, scratch across back of white Tile tracker",
            },
            ...(hydratedMatch.questions[1]
              ? [
                  {
                    questionId: hydratedMatch.questions[1].id,
                    answerText: "2026-12-10 around 08:30 at Science Auditorium Main Entrance",
                  },
                ]
              : []),
          ],
        })
      )
    );
    assert.equal((await goodVerify.json()).overallOutcome, "PASSED");

    const handoverRes = await recoveryPatch(
      makeJsonReq(
        "http://localhost:3000/api/recovery",
        "PATCH",
        JSON.stringify({
          matchId: match.id,
          stage: "HANDOVER_ARRANGED",
          handoverLocation: "Campus Desk C",
          handoverTime: "2026-12-10 15:00",
        }),
        { "x-demo-participant": "demo-owner-1" }
      )
    );
    assert.equal(handoverRes.status, 200);

    const recoveredRes = await recoveryPatch(
      makeJsonReq(
        "http://localhost:3000/api/recovery",
        "PATCH",
        JSON.stringify({
          matchId: match.id,
          stage: "RECOVERED",
          handoverLocation: "Campus Desk C",
        }),
        { "x-demo-participant": "demo-owner-1" }
      )
    );
    assert.equal(recoveredRes.status, 200);
    assert.equal((await recoveredRes.json()).recovery.currentStage, "RECOVERED");
  });

  it("ignores malformed NEXT_PUBLIC_SUPABASE_URL instead of crashing /api/overview with 500", async () => {
    const prevUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const prevAnon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
    try {
      process.env.NEXT_PUBLIC_SUPABASE_URL = "not-a-valid-url";
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "some-anon-key";
      const res = await overviewGet(new NextRequest("http://localhost:3000/api/overview"));
      assert.equal(res.status, 200);
    } finally {
      if (prevUrl === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_URL;
      else process.env.NEXT_PUBLIC_SUPABASE_URL = prevUrl;
      if (prevAnon === undefined) delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
      else process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = prevAnon;
    }
  });
});
