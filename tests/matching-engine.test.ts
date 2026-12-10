import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  buildEvidenceSummary,
  normalizeWeights,
  scoreCandidatePair,
} from "@/lib/matching-engine";
import {
  DEMO_FOUND_ITEMS,
  DEMO_LOST_ITEMS,
} from "@/lib/demo-seed";
import {
  sanitizeFoundItem,
  sanitizeLostItem,
  sanitizeQuestion,
} from "@/lib/data-store";
import { deterministicEvaluateVerificationAnswers } from "@/lib/ai/gemini";
import type { FoundItem, LostItem, VerificationQuestion } from "@/types/domain";

function makeLost(overrides: Partial<LostItem> = {}): LostItem {
  return {
    id: "lost-test",
    userId: "u1",
    title: "Black Bellroy Leather Bifold Wallet",
    category: "Wallet",
    description:
      "Slim black full-grain leather bifold wallet with contrast gray stitching and scuff on lower-left corner.",
    imageUrl: "/demo/lost-wallet.svg",
    visualAttributes: {
      extractedCategory: "Wallet",
      primaryColors: ["Black", "Charcoal"],
      material: "Full-grain leather",
      shape: "Rectangular bifold",
      brandOrLogo: "Bellroy",
      distinctiveMarks: ["Corner scuff", "Gray stitching"],
      condition: "Good",
      visibleText: ["BELLROY"],
      confidenceNote: "Test fixture",
      analysisSource: "fallback",
    },
    lostDate: "2026-12-08",
    lostTime: "14:30",
    locationName: "Central Library — 3rd Floor Quiet Study",
    locationLat: 37.7749,
    locationLng: -122.4194,
    distinguishingFeatures: "Lower-left corner scuff",
    privateDetails: {
      secretContents: "Metro Gold transit card, spare brass key",
      uniqueMarks: "Initials A.K.",
      verificationHints: ["Metro Gold transit card", "Initials A.K."],
    },
    contactInfo: "owner@campus.edu",
    status: "REPORTED",
    isDemo: false,
    createdAt: "2026-12-08T15:00:00.000Z",
    updatedAt: "2026-12-08T15:00:00.000Z",
    ...overrides,
  };
}

function makeFound(overrides: Partial<FoundItem> = {}): FoundItem {
  return {
    id: "found-test",
    userId: "u2",
    title: "Black Leather Bifold Wallet",
    category: "Wallet",
    description:
      "Black leather bifold wallet with gray stitching and small lower-left corner scuff found near Desk 14.",
    imageUrl: "/demo/found-wallet.svg",
    visualAttributes: {
      extractedCategory: "Wallet",
      primaryColors: ["Black", "Charcoal"],
      material: "Leather",
      shape: "Rectangular bifold",
      brandOrLogo: "Bellroy",
      distinctiveMarks: ["Corner scuff", "Gray stitching"],
      condition: "Good",
      visibleText: ["BELLROY"],
      confidenceNote: "Test fixture",
      analysisSource: "fallback",
    },
    foundDate: "2026-12-08",
    foundTime: "16:15",
    locationName: "Central Library — 3rd Floor Desk 14",
    locationLat: 37.775,
    locationLng: -122.4193,
    privateNotes: {
      secretContents: "Metro Gold transit card, spare brass key",
      uniqueMarks: "Initials A.K.",
      verificationHints: ["Metro Gold transit card", "Initials A.K."],
    },
    contactInfo: "security@campus.edu",
    status: "REPORTED",
    isDemo: false,
    createdAt: "2026-12-08T16:30:00.000Z",
    updatedAt: "2026-12-08T16:30:00.000Z",
    ...overrides,
  };
}

describe("AI Matching Engine — Core & Edge-Case Verification", () => {
  it("ranks true demo matches strongly with accurate supporting evidence", () => {
    const pairs = [
      { lostId: "lost-demo-wallet", foundId: "found-demo-wallet", minScore: 80, minLevel: "HIGH" },
      { lostId: "lost-demo-bottle", foundId: "found-demo-bottle", minScore: 75, minLevel: "HIGH" },
      { lostId: "lost-demo-id", foundId: "found-demo-id", minScore: 70, minLevel: "MEDIUM" },
    ] as const;

    for (const pair of pairs) {
      const lost = DEMO_LOST_ITEMS.find((i) => i.id === pair.lostId)!;
      const found = DEMO_FOUND_ITEMS.find((i) => i.id === pair.foundId)!;
      const result = scoreCandidatePair(lost, found);
      assert.ok(
        result.scores.totalScore >= pair.minScore,
        `Expected >= ${pair.minScore} for ${pair.lostId}, got ${result.scores.totalScore}`
      );
      if (pair.minLevel === "HIGH") {
        assert.equal(result.confidenceLevel, "HIGH", `${pair.lostId} should be HIGH`);
      } else {
        assert.ok(
          result.confidenceLevel === "HIGH" || result.confidenceLevel === "MEDIUM",
          `${pair.lostId} should be at least MEDIUM`
        );
      }
      assert.ok(result.evidencePoints.some((e) => e.impact === "positive"));
    }
  });

  it("matches semantic synonyms (water bottle vs insulated flask, cobalt vs navy)", () => {
    const lost = makeLost({
      title: "Cobalt Blue Insulated Water Bottle",
      category: "Water Bottle",
      description: "Cobalt stainless steel water bottle with mountain sticker and rubber boot.",
      visualAttributes: {
        extractedCategory: "Water Bottle",
        primaryColors: ["Cobalt Blue"],
        material: "Stainless steel",
        shape: "Cylindrical bottle",
        brandOrLogo: null,
        distinctiveMarks: ["Mountain sticker", "Rubber boot"],
        condition: "Good",
        visibleText: [],
        confidenceNote: "Test",
        analysisSource: "fallback",
      },
    });
    const found = makeFound({
      title: "Navy Thermal Metal Flask",
      category: "Water Bottle",
      description: "Navy vacuum metal flask with mountain decal and silicone sleeve.",
      visualAttributes: {
        extractedCategory: "Water Bottle",
        primaryColors: ["Navy"],
        material: "Metal",
        shape: "Cylindrical flask",
        brandOrLogo: null,
        distinctiveMarks: ["Mountain decal", "Silicone sleeve"],
        condition: "Good",
        visibleText: [],
        confidenceNote: "Test",
        analysisSource: "fallback",
      },
    });

    const result = scoreCandidatePair(lost, found);
    assert.ok(result.scores.descriptionScore >= 60, `Expected semantic desc >= 60, got ${result.scores.descriptionScore}`);
    assert.ok(result.scores.visualScore >= 70, `Expected visual >= 70, got ${result.scores.visualScore}`);
    assert.ok(result.scores.totalScore >= 75);
  });

  it("rejects false matches across different categories and conflicting visual attributes", () => {
    const lostWallet = makeLost();
    const foundRedBottle = makeFound({
      title: "Red Plastic Sports Water Bottle",
      category: "Water Bottle",
      description: "Bright red polycarbonate sports bottle found outside gym.",
      locationName: "South Athletic Field — Track Gate",
      locationLat: 37.785,
      locationLng: -122.435,
      foundDate: "2026-12-18",
      visualAttributes: {
        extractedCategory: "Water Bottle",
        primaryColors: ["Red"],
        material: "Polycarbonate plastic",
        shape: "Cylindrical bottle",
        brandOrLogo: "Nalgene",
        distinctiveMarks: ["Clear measurement ticks"],
        condition: "Good",
        visibleText: ["NALGENE"],
        confidenceNote: "Test",
        analysisSource: "fallback",
      },
    });

    const result = scoreCandidatePair(lostWallet, foundRedBottle);
    assert.equal(result.confidenceLevel, "LOW");
    assert.ok(result.scores.visualScore <= 35, `Visual score must be capped <= 35 on category mismatch, got ${result.scores.visualScore}`);
    assert.ok(result.scores.totalScore < 35, `False match total must be < 35, got ${result.scores.totalScore}`);
    assert.ok(result.evidencePoints.some((e) => e.label === "Category mismatch"));
    assert.ok(result.evidencePoints.some((e) => e.label === "Color conflict detected"));
  });

  it("penalizes impossible chronology (found days before reported lost) and different buildings sharing floor noise", () => {
    const lost = makeLost({
      locationName: "Central Library — 3rd Floor",
      locationLat: undefined,
      locationLng: undefined,
      lostDate: "2026-12-10",
      lostTime: "14:00",
    });
    const found = makeFound({
      locationName: "Engineering Building — 3rd Floor",
      locationLat: undefined,
      locationLng: undefined,
      foundDate: "2026-12-06",
      foundTime: "10:00",
    });

    const result = scoreCandidatePair(lost, found);
    assert.ok(result.scores.locationScore < 35, `Different buildings sharing '3rd Floor' should score < 35, got ${result.scores.locationScore}`);
    assert.equal(result.scores.dateScore, 10);
    assert.ok(result.evidencePoints.some((e) => e.label === "Chronology conflict"));
  });

  it("does NOT produce artificially high scores when information is missing", () => {
    const vagueLost = makeLost({
      title: "Lost wallet",
      description: "Lost wallet",
      distinguishingFeatures: "",
      imageUrl: null,
      locationName: "",
      locationLat: undefined,
      locationLng: undefined,
      lostDate: "",
      lostTime: "",
      visualAttributes: {
        extractedCategory: "Wallet",
        primaryColors: ["Unspecified"],
        material: "Unspecified (not verified by live vision)",
        shape: "Standard item form factor",
        brandOrLogo: null,
        distinctiveMarks: ["No image uploaded"],
        condition: "Good",
        visibleText: [],
        confidenceNote: "No image uploaded",
        analysisSource: "fallback",
      },
    });
    const sparseFound = makeFound({
      title: "Found wallet",
      description: "Found wallet",
      imageUrl: null,
      locationName: "",
      locationLat: undefined,
      locationLng: undefined,
      foundDate: "",
      foundTime: "",
      visualAttributes: {
        extractedCategory: "Wallet",
        primaryColors: ["Unspecified"],
        material: "Unspecified (not verified by live vision)",
        shape: "Standard item form factor",
        brandOrLogo: null,
        distinctiveMarks: ["No image uploaded"],
        condition: "Good",
        visibleText: [],
        confidenceNote: "No image uploaded",
        analysisSource: "fallback",
      },
    });

    const result = scoreCandidatePair(vagueLost, sparseFound);
    assert.equal(result.confidenceLevel, "LOW");
    assert.ok(result.scores.visualScore <= 35, `Expected missing-image visual cap <= 35, got ${result.scores.visualScore}`);
    assert.ok(result.scores.totalScore <= 40, `Expected missing-info total <= 40, got ${result.scores.totalScore}`);
    assert.ok(result.scores.missingDataPenalties.length >= 4);
  });

  it("caps temporal confidence when exact time is missing instead of assuming 12:00", () => {
    const lost = makeLost({ lostDate: "2026-12-08", lostTime: "" });
    const found = makeFound({ foundDate: "2026-12-08", foundTime: "12:05" });

    const result = scoreCandidatePair(lost, found);
    assert.ok(result.scores.dateScore <= 82);
    assert.ok(
      result.scores.missingDataPenalties.some((p) => p.toLowerCase().includes("missing time"))
    );
  });

  it("distinguishes similar-looking items with conflicting brands or materials", () => {
    const lostBellroy = makeLost();
    const trueMatch = makeFound();
    const lookalikeFossil = makeFound({
      id: "found-lookalike",
      title: "Black Fossil Leather Bifold Wallet",
      description:
        "Black leather bifold wallet with Fossil metal crest and brown interior lining found near library.",
      visualAttributes: {
        extractedCategory: "Wallet",
        primaryColors: ["Black"],
        material: "Leather",
        shape: "Rectangular bifold",
        brandOrLogo: "Fossil",
        distinctiveMarks: ["Metal crest"],
        condition: "Good",
        visibleText: ["FOSSIL"],
        confidenceNote: "Test",
        analysisSource: "fallback",
      },
    });

    const trueScore = scoreCandidatePair(lostBellroy, trueMatch);
    const lookalikeScore = scoreCandidatePair(lostBellroy, lookalikeFossil);

    assert.ok(
      trueScore.scores.totalScore - lookalikeScore.scores.totalScore >= 15,
      `True match (${trueScore.scores.totalScore}) should decisively outrank brand-conflicting lookalike (${lookalikeScore.scores.totalScore})`
    );
    assert.ok(
      lookalikeScore.evidencePoints.some((e) => e.label === "Brand conflict detected")
    );
  });

  it("keeps totalScore mathematically consistent with arbitrary normalized weights", () => {
    const lost = makeLost();
    const found = makeFound({ foundDate: "2026-12-15" });

    const customWeightsList = [
      { visual: 0.4, description: 0.3, location: 0.2, dateTime: 0.1 },
      { visual: 80, description: 10, location: 5, dateTime: 5 },
      { visual: 0, description: 0, location: 1, dateTime: 1 },
      { visual: -5, description: 50, location: Number.NaN, dateTime: 50 },
    ];

    for (const w of customWeightsList) {
      const normalized = normalizeWeights(w);
      const weightSum =
        normalized.visual +
        normalized.description +
        normalized.location +
        normalized.dateTime;
      assert.ok(Math.abs(weightSum - 1) < 1e-9);

      const res = scoreCandidatePair(lost, found, w, {
        visualSimilarityScore: 88,
        semanticSimilarityScore: 76,
      });

      const expectedTotal = Math.round(
        res.scores.visualScore * res.scores.weights.visual +
          res.scores.descriptionScore * res.scores.weights.description +
          res.scores.locationScore * res.scores.weights.location +
          res.scores.dateScore * res.scores.weights.dateTime
      );
      assert.equal(res.scores.totalScore, expectedTotal);

      const summary = buildEvidenceSummary({
        scores: res.scores,
        evidencePoints: res.evidencePoints,
        confidenceLevel: res.confidenceLevel,
      });
      assert.ok(summary.includes(`${res.scores.totalScore}%`));
      assert.ok(summary.includes("not prove") || summary.includes("required before handover"));
    }
  });

  it("maintains ownership verification privacy and resists stop-word inflation", () => {
    const lost = makeLost();
    const found = makeFound();
    const redactedLost = sanitizeLostItem(lost, { persona: "finder" });
    const redactedFoundUnverified = sanitizeFoundItem(found, {
      persona: "owner",
      isVerifiedMatch: false,
    });
    const unlockedFoundVerified = sanitizeFoundItem(found, {
      persona: "owner",
      isVerifiedMatch: true,
    });

    assert.equal(redactedLost.privateDetails, undefined);
    assert.equal(redactedLost.contactInfo, undefined);
    assert.equal(redactedFoundUnverified.privateNotes, undefined);
    assert.equal(redactedFoundUnverified.contactInfo, undefined);
    assert.equal(unlockedFoundVerified.privateNotes, undefined);
    assert.equal(unlockedFoundVerified.contactInfo, "security@campus.edu");

    const q: VerificationQuestion = {
      id: "vq-1",
      matchId: "m-1",
      questionText: "Name two non-cash items inside the wallet.",
      hintCategory: "contents",
      expectedAnswerPrivate: "Metro Gold transit pass and spare brass locker key",
      generatedBy: "Agent 3",
      createdAt: "2026-12-08T00:00:00.000Z",
    };
    const publicQ = sanitizeQuestion(q);
    assert.equal(publicQ.expectedAnswerPrivate, undefined);

    // Stop-word spam must FAIL
    const spamEval = deterministicEvaluateVerificationAnswers({
      questions: [q],
      submittedAnswers: [{ questionId: "vq-1", answerText: "the and with for item" }],
    });
    assert.equal(spamEval.overallOutcome, "FAILED");
    assert.equal(spamEval.results[0].similarityScore, 0);

    // Genuine owner answer must PASS
    const ownerEval = deterministicEvaluateVerificationAnswers({
      questions: [q],
      submittedAnswers: [
        {
          questionId: "vq-1",
          answerText: "Metro Gold transit pass and spare brass locker key",
        },
      ],
    });
    assert.equal(ownerEval.overallOutcome, "PASSED");
    assert.ok(ownerEval.results[0].similarityScore >= 85);
  });
});
