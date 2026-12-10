import { GoogleGenAI } from "@google/genai";
import { getGeminiModel, isGeminiConfigured } from "@/lib/env";
import {
  buildEvidenceSummary,
  STOP_WORDS,
  tokenize,
  type GeminiPairAssessment,
} from "@/lib/matching-engine";
import type {
  ConfidenceLevel,
  EvidencePoint,
  FoundItem,
  ItemCategory,
  LostItem,
  ScoreBreakdown,
  VerificationQuestion,
  VisualAttributes,
} from "@/types/domain";

function getClient(): GoogleGenAI | null {
  if (!isGeminiConfigured()) return null;
  return new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY! });
}

function parseDataUrl(
  imageUrl: string | null
): { mimeType: string; data: string } | null {
  if (!imageUrl) return null;
  const match = imageUrl.match(
    /^data:(image\/(?:png|jpeg|jpg|webp|gif));base64,(.+)$/i
  );
  if (!match) return null;
  return {
    mimeType: match[1].toLowerCase() === "image/jpg" ? "image/jpeg" : match[1],
    data: match[2],
  };
}

export async function resolveRasterImageForGemini(
  imageUrl: string | null
): Promise<{ mimeType: string; data: string } | null> {
  if (!imageUrl) return null;

  const inline = parseDataUrl(imageUrl);
  if (inline) return inline;

  // Skip vector SVG assets (Gemini inlineData expects raster image formats)
  if (
    imageUrl.startsWith("/") ||
    imageUrl.toLowerCase().includes(".svg") ||
    imageUrl.startsWith("data:image/svg")
  ) {
    return null;
  }

  if (/^https?:\/\//i.test(imageUrl)) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    try {
      const res = await fetch(imageUrl, { signal: controller.signal });
      if (!res.ok) return null;
      const contentType = (res.headers.get("content-type") ?? "").toLowerCase();
      if (!/^image\/(png|jpeg|jpg|webp|gif)/.test(contentType)) {
        return null;
      }
      const buf = await res.arrayBuffer();
      if (buf.byteLength === 0 || buf.byteLength > 4 * 1024 * 1024) {
        return null;
      }
      const mimeType =
        contentType.split(";")[0] === "image/jpg"
          ? "image/jpeg"
          : contentType.split(";")[0];
      return {
        mimeType,
        data: Buffer.from(buf).toString("base64"),
      };
    } catch {
      return null;
    } finally {
      clearTimeout(timeout);
    }
  }

  return null;
}

function safeJsonParse<T>(raw: string): T | null {
  try {
    const cleaned = raw
      .replace(/^```json\s*/i, "")
      .replace(/^```\s*/i, "")
      .replace(/```\s*$/i, "")
      .trim();
    return JSON.parse(cleaned) as T;
  } catch {
    return null;
  }
}

export function extractVisualAttributesFallback(params: {
  title: string;
  category: ItemCategory;
  description: string;
  distinguishingFeatures?: string;
  hasImage: boolean;
}): VisualAttributes {
  const combined =
    `${params.title} ${params.description} ${params.distinguishingFeatures ?? ""}`.toLowerCase();

  const knownColors = [
    "black",
    "blue",
    "cobalt",
    "navy",
    "red",
    "white",
    "silver",
    "gray",
    "grey",
    "brown",
    "tan",
    "green",
    "purple",
    "gold",
    "pink",
  ];
  const primaryColors = knownColors
    .filter((c) => new RegExp(`\\b${c}\\b`, "i").test(combined))
    .map((c) => c.charAt(0).toUpperCase() + c.slice(1));

  const materialMap: [string, string][] = [
    ["leather", "Leather"],
    ["stainless", "Stainless steel"],
    ["steel", "Stainless steel"],
    ["plastic", "Polycarbonate / Plastic"],
    ["pvc", "PVC card"],
    ["canvas", "Canvas fabric"],
    ["nylon", "Woven nylon"],
    ["metal", "Brushed metal"],
    ["aluminum", "Aluminum"],
  ];
  const matchedMaterial =
    materialMap.find(([key]) => combined.includes(key))?.[1] ??
    "Unspecified (not verified by live vision)";

  const brandCandidates = [
    "Bellroy",
    "Apple",
    "Sony",
    "Samsung",
    "Hydro",
    "HydroFlask",
    "Yeti",
    "Nike",
    "Northbridge",
    "Logitech",
    "Fossil",
    "Nalgene",
    "Stanley",
  ];
  const brandOrLogo =
    brandCandidates.find((b) =>
      new RegExp(`\\b${b.toLowerCase()}\\b`, "i").test(combined)
    ) ?? null;

  const marks: string[] = [];
  if (combined.includes("scuff")) marks.push("Visible scuff mentioned");
  if (combined.includes("scratch")) marks.push("Surface scratch mentioned");
  if (combined.includes("sticker") || combined.includes("decal"))
    marks.push("Sticker / decal described");
  if (combined.includes("stitching")) marks.push("Distinctive stitching");
  if (combined.includes("lanyard")) marks.push("Attached lanyard");
  if (combined.includes("boot") || combined.includes("sleeve"))
    marks.push("Protective sleeve / boot");
  if (params.distinguishingFeatures?.trim()) {
    marks.push(params.distinguishingFeatures.trim());
  }

  return {
    extractedCategory: params.category,
    primaryColors: primaryColors.length > 0 ? primaryColors : ["Unspecified"],
    material: matchedMaterial,
    shape:
      params.category === "Wallet"
        ? "Rectangular bifold / slim wallet"
        : params.category === "Water Bottle"
        ? "Cylindrical insulated bottle"
        : params.category === "ID Card"
        ? "Standard rectangular ID badge"
        : "Standard item form factor",
    brandOrLogo,
    distinctiveMarks:
      marks.length > 0
        ? marks
        : [
            params.hasImage
              ? "Image attached (awaiting live Gemini Vision API key)"
              : "No image uploaded",
          ],
    condition: combined.includes("new")
      ? "Like new"
      : combined.includes("worn") || combined.includes("scuff")
      ? "Used with minor wear"
      : "Good",
    visibleText: brandOrLogo ? [brandOrLogo.toUpperCase()] : [],
    confidenceNote: params.hasImage
      ? "Fallback metadata extractor used (GEMINI_API_KEY not configured for live image inspection)."
      : "No image uploaded; attributes derived strictly from user text without inventing visual details.",
    analysisSource: "fallback",
  };
}

/**
 * Agent 1 — Image Intelligence
 */
export async function analyzeItemWithGemini(params: {
  title: string;
  category: ItemCategory;
  description: string;
  distinguishingFeatures?: string;
  imageUrl: string | null;
}): Promise<{ attributes: VisualAttributes; modelUsed: string; isFallback: boolean }> {
  const ai = getClient();
  const inlineImg = await resolveRasterImageForGemini(params.imageUrl);

  if (!ai) {
    return {
      attributes: extractVisualAttributesFallback({
        ...params,
        hasImage: Boolean(params.imageUrl),
      }),
      modelUsed: "Deterministic Attribute Parser (Fallback)",
      isFallback: true,
    };
  }

  const model = getGeminiModel();

  try {
    const promptText = `You are Agent 1 (Image Intelligence) in Lost & Found Detective.
Analyze the provided item image (if attached) and text report.
STRICT RULES:
1. Extract ONLY visual attributes you can actually observe in the image or that are explicitly stated.
2. NEVER invent details, brand names, serial numbers, or marks that cannot be seen.
3. If no raster image is attached, clearly state that visual image inspection was unavailable and do not invent colors or textures.

Return STRICT JSON matching:
{
  "extractedCategory": "string",
  "primaryColors": ["string"],
  "material": "string",
  "shape": "string",
  "brandOrLogo": "string or null",
  "distinctiveMarks": ["string"],
  "condition": "string",
  "visibleText": ["string"],
  "confidenceNote": "string"
}

Item Title: ${params.title}
Category: ${params.category}
Description: ${params.description}
Distinguishing Features: ${params.distinguishingFeatures ?? "None specified"}`;

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [{ text: promptText }];

    if (inlineImg) {
      parts.push({
        inlineData: {
          mimeType: inlineImg.mimeType,
          data: inlineImg.data,
        },
      });
    }

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: {
        responseMimeType: "application/json",
        temperature: 0.15,
      },
    });

    const parsed = response.text
      ? safeJsonParse<Omit<VisualAttributes, "analysisSource">>(response.text)
      : null;

    if (parsed && parsed.extractedCategory) {
      return {
        attributes: {
          ...parsed,
          primaryColors: Array.isArray(parsed.primaryColors)
            ? parsed.primaryColors
            : ["Unspecified"],
          distinctiveMarks: Array.isArray(parsed.distinctiveMarks)
            ? parsed.distinctiveMarks
            : [],
          visibleText: Array.isArray(parsed.visibleText)
            ? parsed.visibleText
            : [],
          analysisSource: "gemini",
        },
        modelUsed: model,
        isFallback: false,
      };
    }
  } catch (err) {
    console.warn("[Gemini Agent 1 fallback]", err);
  }

  return {
    attributes: extractVisualAttributesFallback({
      ...params,
      hasImage: Boolean(params.imageUrl),
    }),
    modelUsed: "Deterministic Attribute Parser (Fallback)",
    isFallback: true,
  };
}

/**
 * Agent 2 — Multimodal Pairwise Comparison & Reasoning
 * Sends BOTH Lost and Found images (when available) + text reports to Gemini
 * so actual visual inspection and semantic text comparison refine the scores.
 */
export async function comparePairWithGemini(params: {
  lost: LostItem;
  found: FoundItem;
  baselineScores: ScoreBreakdown;
  evidencePoints: EvidencePoint[];
  confidenceLevel: ConfidenceLevel;
  imageCache?: Map<string, Promise<{ mimeType: string; data: string } | null>>;
}): Promise<{
  assessment?: GeminiPairAssessment;
  summary: string;
  recommendedAction: string;
  modelUsed: string;
  isFallback: boolean;
}> {
  const ai = getClient();
  const fallbackSummary = buildEvidenceSummary({
    scores: params.baselineScores,
    evidencePoints: params.evidencePoints,
    confidenceLevel: params.confidenceLevel,
  });
  const fallbackAction =
    params.baselineScores.totalScore >= 70 &&
    params.lost.category === params.found.category
      ? "Initiate Agent 3 ownership verification challenge using hidden item traits."
      : params.baselineScores.totalScore >= 48
      ? "Queue for additional visual evidence or authorized moderator review."
      : "Low candidate likelihood — keep monitoring new reports.";

  if (!ai) {
    return {
      summary: fallbackSummary,
      recommendedAction: fallbackAction,
      modelUsed: "Weighted Engine Reasoning (Fallback)",
      isFallback: true,
    };
  }

  const model = getGeminiModel();
  try {
    const resolveCached = (url: string | null) => {
      if (!url) return Promise.resolve(null);
      if (!params.imageCache) return resolveRasterImageForGemini(url);
      let pending = params.imageCache.get(url);
      if (!pending) {
        pending = resolveRasterImageForGemini(url);
        params.imageCache.set(url, pending);
      }
      return pending;
    };

    const [lostImg, foundImg] = await Promise.all([
      resolveCached(params.lost.imageUrl),
      resolveCached(params.found.imageUrl),
    ]);

    const bothImagesPresent = Boolean(lostImg && foundImg);

    const prompt = `You are Agent 2 (Smart Matching) in Lost & Found Detective.
Compare the LOST item and FOUND item objectively using the attached images (if present) and public report metadata.

STRICT RULES:
1. NEVER claim definite ownership based on visual similarity alone.
2. NEVER expose or reference private_details or privateNotes.
3. If an image is missing or unattached, DO NOT invent visual similarity — set visualSimilarityScore to null when neither raster image is attached.
4. Actively check for false-match contradictions (different brand, different color, conflicting material, mismatched category).

LOST REPORT:
- Title: ${params.lost.title}
- Category: ${params.lost.category}
- Description: ${params.lost.description}
- Visual Attributes: ${JSON.stringify(params.lost.visualAttributes)}
- Date/Time: ${params.lost.lostDate} ${params.lost.lostTime}
- Location: ${params.lost.locationName}
- Raster Image Attached: ${Boolean(lostImg)}

FOUND REPORT:
- Title: ${params.found.title}
- Category: ${params.found.category}
- Description: ${params.found.description}
- Visual Attributes: ${JSON.stringify(params.found.visualAttributes)}
- Date/Time: ${params.found.foundDate} ${params.found.foundTime}
- Location: ${params.found.locationName}
- Raster Image Attached: ${Boolean(foundImg)}

BASELINE DETERMINISTIC SCORES:
${JSON.stringify(params.baselineScores)}

Return STRICT JSON:
{
  "visualSimilarityScore": ${bothImagesPresent ? "number 0-100" : "number 0-100 or null if visual evidence is insufficient"},
  "semanticSimilarityScore": "number 0-100 comparing item meaning/traits beyond exact keywords",
  "visualObservations": ["short concrete visual similarities observed"],
  "conflictsDetected": ["any visual, brand, material, or factual mismatches"],
  "summary": "2-3 concise evidence-based sentences citing agreements, conflicts, and any missing info",
  "recommendedAction": "1 clear next step for the coordinator"
}`;

    const parts: Array<
      | { text: string }
      | { inlineData: { mimeType: string; data: string } }
    > = [{ text: prompt }];

    if (lostImg) {
      parts.push({ text: "LOST ITEM IMAGE:" });
      parts.push({ inlineData: lostImg });
    }
    if (foundImg) {
      parts.push({ text: "FOUND ITEM IMAGE:" });
      parts.push({ inlineData: foundImg });
    }

    const response = await ai.models.generateContent({
      model,
      contents: [{ role: "user", parts }],
      config: { responseMimeType: "application/json", temperature: 0.15 },
    });

    const parsed = response.text
      ? safeJsonParse<{
          visualSimilarityScore?: number | null;
          semanticSimilarityScore?: number | null;
          visualObservations?: string[];
          conflictsDetected?: string[];
          summary?: string;
          recommendedAction?: string;
        }>(response.text)
      : null;

    if (parsed?.summary && parsed?.recommendedAction) {
      return {
        assessment: {
          visualSimilarityScore:
            typeof parsed.visualSimilarityScore === "number"
              ? parsed.visualSimilarityScore
              : undefined,
          semanticSimilarityScore:
            typeof parsed.semanticSimilarityScore === "number"
              ? parsed.semanticSimilarityScore
              : undefined,
          visualObservations: Array.isArray(parsed.visualObservations)
            ? parsed.visualObservations
            : [],
          conflictsDetected: Array.isArray(parsed.conflictsDetected)
            ? parsed.conflictsDetected
            : [],
        },
        summary: parsed.summary,
        recommendedAction: parsed.recommendedAction,
        modelUsed: model,
        isFallback: false,
      };
    }
  } catch (err) {
    console.warn("[Gemini Agent 2 fallback]", err);
  }

  return {
    summary: fallbackSummary,
    recommendedAction: fallbackAction,
    modelUsed: "Weighted Engine Reasoning (Fallback)",
    isFallback: true,
  };
}

/**
 * Backwards-compatible wrapper for callers expecting explainMatchWithGemini
 */
export async function explainMatchWithGemini(params: {
  lost: LostItem;
  found: FoundItem;
  scores: ScoreBreakdown;
  evidencePoints?: EvidencePoint[];
  confidenceLevel?: ConfidenceLevel;
}) {
  return comparePairWithGemini({
    lost: params.lost,
    found: params.found,
    baselineScores: params.scores,
    evidencePoints: params.evidencePoints ?? [],
    confidenceLevel: params.confidenceLevel ?? "MEDIUM",
  });
}

/**
 * Agent 3 — Ownership Verification Question Generator & Evaluator
 */
export async function generateVerificationQuestions(params: {
  matchId: string;
  lost: LostItem;
  found: FoundItem;
}): Promise<{
  questions: VerificationQuestion[];
  modelUsed: string;
  isFallback: boolean;
}> {
  const ai = getClient();
  const privateSource =
    params.found.privateNotes?.secretContents ||
    params.found.privateNotes?.uniqueMarks ||
    params.lost.privateDetails?.secretContents ||
    params.lost.privateDetails?.uniqueMarks ||
    params.lost.distinguishingFeatures;

  const fallbackQuestions: VerificationQuestion[] = [
    {
      id: crypto.randomUUID(),
      matchId: params.matchId,
      questionText: `Describe any non-public contents, engravings, or hidden markings inside or underneath the ${params.lost.category.toLowerCase()}.`,
      hintCategory: "unique_mark",
      expectedAnswerPrivate:
        privateSource ||
        `${params.lost.distinguishingFeatures} ${params.lost.description}`,
      generatedBy: "Agent 3 — Ownership Verification (Policy Fallback)",
      createdAt: new Date().toISOString(),
    },
    {
      id: crypto.randomUUID(),
      matchId: params.matchId,
      questionText: `Confirm the approximate time window and exact spot at "${params.lost.locationName}" where you last had the item.`,
      hintCategory: "context",
      expectedAnswerPrivate: `${params.lost.lostDate} around ${params.lost.lostTime} at ${params.lost.locationName}`,
      generatedBy: "Agent 3 — Ownership Verification (Policy Fallback)",
      createdAt: new Date().toISOString(),
    },
  ];

  if (!ai) {
    return {
      questions: fallbackQuestions,
      modelUsed: "Verification Policy Engine (Fallback)",
      isFallback: true,
    };
  }

  const model = getGeminiModel();
  try {
    const prompt = `You are Agent 3 (Ownership Verification).
Generate 2 targeted verification questions for a claimant trying to prove ownership of a found item.
CRITICAL RULES:
- Questions MUST ask about hidden/private details (contents, inner marks, obscured engraving, ID suffix, etc.).
- NEVER hint at or reveal the answer inside the question text!

Private Finder Notes: ${JSON.stringify(params.found.privateNotes ?? {})}
Private Owner Details: ${JSON.stringify(params.lost.privateDetails ?? {})}
Public Item Category: ${params.found.category}
Lost Context: ${params.lost.lostDate} ${params.lost.lostTime} at ${params.lost.locationName}

Return STRICT JSON array of 2 objects:
[
  {
    "questionText": "string",
    "hintCategory": "contents" | "unique_mark" | "identifier" | "context",
    "expectedAnswerPrivate": "concise ground-truth summary for server-side grading only"
  }
]`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: { responseMimeType: "application/json", temperature: 0.2 },
    });

    const parsed = response.text
      ? safeJsonParse<
          Array<{
            questionText: string;
            hintCategory: VerificationQuestion["hintCategory"];
            expectedAnswerPrivate: string;
          }>
        >(response.text)
      : null;

    if (Array.isArray(parsed) && parsed.length > 0) {
      return {
        questions: parsed.slice(0, 3).map((q) => ({
          id: crypto.randomUUID(),
          matchId: params.matchId,
          questionText: q.questionText,
          hintCategory: q.hintCategory || "unique_mark",
          expectedAnswerPrivate: q.expectedAnswerPrivate,
          generatedBy: `Agent 3 — Ownership Verification (${model})`,
          createdAt: new Date().toISOString(),
        })),
        modelUsed: model,
        isFallback: false,
      };
    }
  } catch (err) {
    console.warn("[Gemini Agent 3 question gen fallback]", err);
  }

  return {
    questions: fallbackQuestions,
    modelUsed: "Verification Policy Engine (Fallback)",
    isFallback: true,
  };
}

export function deterministicEvaluateVerificationAnswers(params: {
  questions: VerificationQuestion[];
  submittedAnswers: Array<{ questionId: string; answerText: string }>;
}) {
  const results = params.submittedAnswers.map((sub) => {
    const q = params.questions.find((item) => item.id === sub.questionId);
    const expected = q?.expectedAnswerPrivate ?? "";
    const answer = sub.answerText.trim();

    // Use matching-engine tokenizer so stop words & filler ("with", "the", "and") cannot inflate score
    const expectedTokens = [...new Set(tokenize(expected))];
    const answerTokens = [...new Set(tokenize(answer))];

    if (answerTokens.length === 0) {
      return {
        questionId: sub.questionId,
        similarityScore: 0,
        evaluation: "No meaningful identifying details provided.",
        outcome: "FAILED" as const,
      };
    }

    if (expectedTokens.length === 0) {
      return {
        questionId: sub.questionId,
        similarityScore: 45,
        evaluation:
          "Private ground-truth notes are sparse; escalated for authorized manual review.",
        outcome: "MANUAL_REVIEW" as const,
      };
    }

    const answerLower = answer.toLowerCase();
    let hits = 0;
    for (const tok of expectedTokens) {
      if (
        answerTokens.includes(tok) ||
        (tok.length >= 4 && answerLower.includes(tok))
      ) {
        hits++;
      }
    }

    const targetDenominator = Math.max(1, Math.min(expectedTokens.length, 6));
    const ratio = hits / targetDenominator;
    const similarityScore =
      hits === 0 ? 5 : Math.min(98, Math.max(10, Math.round(ratio * 100)));

    let outcome: "PASSED" | "MANUAL_REVIEW" | "FAILED" = "FAILED";
    let evaluation = "Answer did not align with protected ownership details.";
    if (similarityScore >= 65) {
      outcome = "PASSED";
      evaluation =
        "Submitted details align strongly with protected verification records (ready for authorization).";
    } else if (similarityScore >= 35) {
      outcome = "MANUAL_REVIEW";
      evaluation =
        "Partial alignment detected; Agent 3 recommends authorized moderator manual review.";
    }

    return {
      questionId: sub.questionId,
      similarityScore,
      evaluation,
      outcome,
    };
  });

  const avg =
    results.reduce((acc, r) => acc + r.similarityScore, 0) /
    Math.max(1, results.length);
  const anyFailed = results.some((r) => r.outcome === "FAILED");
  let overallOutcome: "PASSED" | "MANUAL_REVIEW" | "FAILED" = "FAILED";
  if (avg >= 65 && !anyFailed) {
    overallOutcome = "PASSED";
  } else if (avg >= 35) {
    overallOutcome = "MANUAL_REVIEW";
  }

  return {
    results,
    overallOutcome,
    modelUsed: "Semantic Token Verifier (Fallback)",
    isFallback: true,
  };
}

function redactSecretLeakage(evaluation: string, expectedTruth: string): string {
  const secretTokens = tokenize(expectedTruth).filter(
    (t) => !STOP_WORDS.has(t) && (/\d/.test(t) || t.length >= 5)
  );
  let safe = evaluation;
  for (const tok of secretTokens) {
    const regex = new RegExp(`\\b${tok.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "gi");
    if (regex.test(safe)) {
      safe = safe.replace(regex, "[REDACTED]");
    }
  }
  return safe;
}

export async function evaluateVerificationAnswers(params: {
  questions: VerificationQuestion[];
  submittedAnswers: Array<{ questionId: string; answerText: string }>;
}): Promise<{
  results: Array<{
    questionId: string;
    similarityScore: number;
    evaluation: string;
    outcome: "PASSED" | "MANUAL_REVIEW" | "FAILED";
  }>;
  overallOutcome: "PASSED" | "MANUAL_REVIEW" | "FAILED";
  modelUsed: string;
  isFallback: boolean;
}> {
  const ai = getClient();
  if (!ai) {
    return deterministicEvaluateVerificationAnswers(params);
  }

  const model = getGeminiModel();
  try {
    const pairs = params.submittedAnswers.map((sub) => {
      const q = params.questions.find((item) => item.id === sub.questionId);
      return {
        questionId: sub.questionId,
        question: q?.questionText ?? "",
        expectedPrivateTruth: q?.expectedAnswerPrivate ?? "",
        claimantAnswer: sub.answerText,
      };
    });

    const prompt = `You are Agent 3 (Ownership Verification).
Compare the claimant's submitted answers against the private expected truth.
CRITICAL SECURITY RULES:
- NEVER include, quote, or hint at any words/numbers from expectedPrivateTruth in your evaluation text!
- If uncertain or partially matching, return "MANUAL_REVIEW" so a human moderator decides.
- Do not confirm ownership unilaterally if key details are missing.

Pairs:
${JSON.stringify(pairs)}

Return STRICT JSON:
{
  "results": [
    {
      "questionId": "string",
      "similarityScore": 0-100,
      "evaluation": "safe feedback that NEVER leaks expectedPrivateTruth",
      "outcome": "PASSED" | "MANUAL_REVIEW" | "FAILED"
    }
  ],
  "overallOutcome": "PASSED" | "MANUAL_REVIEW" | "FAILED"
}`;

    const response = await ai.models.generateContent({
      model,
      contents: prompt,
      config: { responseMimeType: "application/json", temperature: 0.1 },
    });

    const parsed = response.text
      ? safeJsonParse<{
          results: Array<{
            questionId: string;
            similarityScore: number;
            evaluation: string;
            outcome: "PASSED" | "MANUAL_REVIEW" | "FAILED";
          }>;
          overallOutcome: "PASSED" | "MANUAL_REVIEW" | "FAILED";
        }>(response.text)
      : null;

    if (parsed?.results && parsed.results.length > 0) {
      const sanitizedResults = parsed.results.map((r) => {
        const q = params.questions.find((item) => item.id === r.questionId);
        return {
          ...r,
          similarityScore: Math.max(0, Math.min(100, Math.round(r.similarityScore))),
          evaluation: redactSecretLeakage(
            r.evaluation,
            q?.expectedAnswerPrivate ?? ""
          ),
        };
      });
      return {
        results: sanitizedResults,
        overallOutcome: parsed.overallOutcome,
        modelUsed: model,
        isFallback: false,
      };
    }
  } catch (err) {
    console.warn("[Gemini Agent 3 eval fallback]", err);
  }

  return deterministicEvaluateVerificationAnswers(params);
}
