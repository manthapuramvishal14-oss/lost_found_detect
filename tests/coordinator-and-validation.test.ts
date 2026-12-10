import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { NextRequest } from "next/server";
import {
  runAgenticPipelineForItem,
  runDetectiveInvestigation,
} from "@/lib/ai/coordinator";
import {
  resetDemoStore,
  saveFoundItem,
  saveLostItem,
  setSupabaseClientForTesting,
} from "@/lib/data-store";
import { POST as detectivePost } from "@/app/api/detective/route";
import { POST as itemsPost } from "@/app/api/items/route";
import { GET as overviewGet } from "@/app/api/overview/route";
import { POST as verificationPost } from "@/app/api/verification/route";
import type { FoundItem, HydratedMatch, LostItem } from "@/types/domain";

function makeJsonReq(url: string, method: string, body: unknown) {
  return new NextRequest(url, {
    method,
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
}

afterEach(() => {
  setSupabaseClientForTesting(null);
  delete process.env.NEXT_PUBLIC_SUPABASE_URL;
  delete process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.GEMINI_API_KEY;
  resetDemoStore();
});

describe("Coordinator Pipeline, API Validation & Privacy Isolation", () => {
  it("runs all 4 coordinator stages in sequence and flags deterministic fallback when GEMINI_API_KEY is unset", async () => {
    delete process.env.GEMINI_API_KEY;
    resetDemoStore();

    const foundPartner: FoundItem = {
      id: "found-coord-test-1",
      userId: "demo-finder-1",
      title: "Blue Stainless Water Bottle Found",
      category: "Water Bottle",
      description:
        "Found matte cobalt blue stainless steel water bottle with black chug lid and outdoor club decal near Engineering Hall.",
      imageUrl: "/demo/found-bottle.svg",
      visualAttributes: null,
      foundDate: "2026-12-09",
      foundTime: "12:00",
      locationName: "Engineering Hall Atrium",
      privateNotes: {
        secretContents: "Lemon mint water",
        uniqueMarks: "Initials J.D. under silicone boot",
        verificationHints: ["Ask about underside engraving"],
      },
      contactInfo: "eng-desk@campus.edu",
      status: "REPORTED",
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveFoundItem(foundPartner);

    const lost: LostItem = {
      id: "lost-coord-test-1",
      userId: "demo-owner-1",
      title: "Blue Hydro Flask Stainless Bottle",
      category: "Water Bottle",
      description:
        "Matte cobalt blue stainless steel water bottle with black chug lid and campus outdoor club decal near base.",
      imageUrl: "/demo/lost-bottle.svg",
      visualAttributes: null,
      lostDate: "2026-12-09",
      lostTime: "11:00",
      locationName: "Engineering Hall Atrium",
      distinguishingFeatures: "Outdoor club decal and small base dent",
      privateDetails: {
        secretContents: "Half full of lemon mint water",
        uniqueMarks: "Initials J.D. scratched under silicone boot",
        verificationHints: ["Ask about engraved underside initials"],
      },
      contactInfo: "owner@campus.edu",
      status: "REPORTED",
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };

    await saveLostItem(lost);
    const result = await runAgenticPipelineForItem({
      type: "lost",
      item: lost,
    });

    assert.equal(result.activities.length, 4);
    assert.deepEqual(
      result.activities.map((a) => a.stageOrder),
      [1, 2, 3, 4]
    );
    assert.ok(result.visualAttributes);
    assert.ok(result.visualAttributes.primaryColors.length > 0);
    assert.equal(result.activities[0].isFallback, true);
    assert.ok(result.matchesCreatedOrUpdated.length >= 1);
  });

  it("executes runDetectiveInvestigation with custom weights and safe candidate-ranking disclaimers", async () => {
    delete process.env.GEMINI_API_KEY;
    resetDemoStore();

    const foundExtra: FoundItem = {
      id: "found-coord-det-1",
      userId: "demo-finder-1",
      title: "Black Leather Wallet Found Near Library",
      category: "Wallet",
      description: "Slim black leather bifold wallet with contrast gray stitching.",
      imageUrl: "/demo/found-wallet.svg",
      visualAttributes: null,
      foundDate: "2026-12-08",
      foundTime: "16:00",
      locationName: "Central Library Front Desk",
      privateNotes: {
        secretContents: "Transit pass and key",
        uniqueMarks: "Corner scuff",
        verificationHints: ["Check billfold contents"],
      },
      contactInfo: "desk@campus.edu",
      status: "REPORTED",
      isDemo: false,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    };
    await saveFoundItem(foundExtra);

    const investigation = await runDetectiveInvestigation({
      mode: "lost",
      title: "Black Leather Bifold Wallet",
      category: "Wallet",
      description:
        "Black full-grain leather bifold wallet with gray stitching and subtle corner scuff.",
      locationName: "Central Library 3rd Floor",
      date: "2026-12-08",
      time: "15:00",
      imageUrl: "/demo/lost-wallet.svg",
      weights: { visual: 50, description: 30, location: 10, dateTime: 10 },
    });

    assert.equal(investigation.isFallback, true);
    assert.equal(investigation.timeline.length, 2);
    assert.ok(investigation.candidates.length >= 1);
    assert.ok(
      investigation.safetyNotice
        .toLowerCase()
        .includes("visual similarity alone is never proof of ownership")
    );
    assert.equal(investigation.candidates[0].scores.weights.visual, 0.5);
  });

  it("rejects invalid fields on POST /api/items with HTTP 400 and ignores non-object weights safely", async () => {
    const cases: Array<{ payload: Record<string, unknown>; label: string }> = [
      {
        label: "short title",
        payload: {
          type: "lost",
          title: "ab",
          category: "Wallet",
          description: "Valid long description of lost wallet",
          date: "2026-12-10",
          locationName: "Library",
          contactInfo: "test@example.com",
        },
      },
      {
        label: "invalid category",
        payload: {
          type: "lost",
          title: "Black Leather Wallet",
          category: "InvalidCat",
          description: "Valid long description of lost wallet",
          date: "2026-12-10",
          locationName: "Library",
          contactInfo: "test@example.com",
        },
      },
      {
        label: "short description",
        payload: {
          type: "lost",
          title: "Black Leather Wallet",
          category: "Wallet",
          description: "too short",
          date: "2026-12-10",
          locationName: "Library",
          contactInfo: "test@example.com",
        },
      },
      {
        label: "invalid date",
        payload: {
          type: "lost",
          title: "Black Leather Wallet",
          category: "Wallet",
          description: "Valid long description of lost wallet",
          date: "not-a-date",
          locationName: "Library",
          contactInfo: "test@example.com",
        },
      },
    ];

    for (const c of cases) {
      const res = await itemsPost(
        makeJsonReq("http://localhost:3000/api/items", "POST", c.payload)
      );
      assert.equal(res.status, 400, `Expected 400 for ${c.label}`);
    }

    // Non-object weights array should fall back to default weights instead of throwing 500
    const validRes = await itemsPost(
      makeJsonReq("http://localhost:3000/api/items", "POST", {
        type: "found",
        title: "Silver Keychain Ring",
        category: "Keys",
        description: "Found silver keychain with two brass keys and blue tag.",
        date: "2026-12-10",
        locationName: "Student Union Desk",
        contactInfo: "security@campus.edu",
        weights: [40, 30, 20, 10],
      })
    );
    assert.equal(validRes.status, 201);
  });

  it("validates verification answer elements (empty / non-string / oversized) with HTTP 400", async () => {
    resetDemoStore();
    const ovRes = await overviewGet(
      new NextRequest("http://localhost:3000/api/overview?persona=owner")
    );
    const ovJson = await ovRes.json();
    const targetMatch = (ovJson.matches as HydratedMatch[]).find(
      (m) => m.questions.length > 0
    );
    assert.ok(targetMatch);

    const qId = targetMatch.questions[0].id;

    const emptyAns = await verificationPost(
      makeJsonReq("http://localhost:3000/api/verification", "POST", {
        action: "submit_answers",
        matchId: targetMatch.id,
        answers: [{ questionId: qId, answerText: "   " }],
      })
    );
    assert.equal(emptyAns.status, 400);

    const oversizedAns = await verificationPost(
      makeJsonReq("http://localhost:3000/api/verification", "POST", {
        action: "submit_answers",
        matchId: targetMatch.id,
        answers: [{ questionId: qId, answerText: "x".repeat(2005) }],
      })
    );
    assert.equal(oversizedAns.status, 400);

    const badAction = await verificationPost(
      makeJsonReq("http://localhost:3000/api/verification", "POST", {
        action: "bypass_check",
        matchId: targetMatch.id,
      })
    );
    assert.equal(badAction.status, 400);
  });

  it("rejects empty detective probes (400) and unauthenticated Supabase detective requests (401)", async () => {
    const emptyProbe = await detectivePost(
      makeJsonReq("http://localhost:3000/api/detective", "POST", {
        mode: "lost",
        title: "",
        description: "",
        imageUrl: null,
      })
    );
    assert.equal(emptyProbe.status, 400);

    process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "test-anon-key";

    const unauthProbe = await detectivePost(
      makeJsonReq("http://localhost:3000/api/detective", "POST", {
        mode: "lost",
        title: "Lost Backpack",
        description: "Black laptop backpack lost in engineering hall.",
      })
    );
    assert.equal(unauthProbe.status, 401);
  });

  it("isolates claimant answers from finder view in Demo Mode and returns consistent overview KPIs", async () => {
    resetDemoStore();

    const initialOv = await overviewGet(
      new NextRequest("http://localhost:3000/api/overview?persona=owner")
    );
    const initialJson = await initialOv.json();
    const targetMatch = (initialJson.matches as HydratedMatch[]).find(
      (m) => m.questions.length > 0
    );
    assert.ok(targetMatch);

    // Submit a claimant answer on an active demo match
    const submitRes = await verificationPost(
      makeJsonReq("http://localhost:3000/api/verification", "POST", {
        action: "submit_answers",
        matchId: targetMatch.id,
        answers: targetMatch.questions.map((q) => ({
          questionId: q.id,
          answerText: "Metro transit card and embossed key",
        })),
      })
    );
    assert.equal(submitRes.status, 200);

    const ownerOverview = await overviewGet(
      new NextRequest("http://localhost:3000/api/overview?persona=owner")
    );
    const finderOverview = await overviewGet(
      new NextRequest("http://localhost:3000/api/overview?persona=finder")
    );
    assert.equal(ownerOverview.status, 200);
    assert.equal(finderOverview.status, 200);

    const ownerJson = await ownerOverview.json();
    const finderJson = await finderOverview.json();

    const ownerMatch = ownerJson.matches.find(
      (m: { id: string }) => m.id === targetMatch.id
    );
    const finderMatch = finderJson.matches.find(
      (m: { id: string }) => m.id === targetMatch.id
    );

    assert.ok(ownerMatch.answers.length >= 1);
    assert.equal(finderMatch.answers.length, 0);

    // KPI counts must match actual overview arrays
    assert.equal(ownerJson.stats.totalLost, ownerJson.lostItems.length);
    assert.equal(ownerJson.stats.totalFound, ownerJson.foundItems.length);
  });
});
