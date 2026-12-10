import type {
  ConfidenceLevel,
  EvidencePoint,
  FoundItem,
  LostItem,
  MatchWeights,
  ScoreBreakdown,
  VisualAttributes,
} from "@/types/domain";

export const DEFAULT_MATCH_WEIGHTS: MatchWeights = {
  visual: 0.4,
  description: 0.3,
  location: 0.2,
  dateTime: 0.1,
};

export interface GeminiPairAssessment {
  visualSimilarityScore?: number;
  semanticSimilarityScore?: number;
  visualObservations?: string[];
  conflictsDetected?: string[];
}

export const STOP_WORDS = new Set([
  "the",
  "a",
  "an",
  "and",
  "or",
  "with",
  "near",
  "in",
  "on",
  "at",
  "to",
  "of",
  "for",
  "by",
  "from",
  "is",
  "was",
  "were",
  "are",
  "it",
  "its",
  "my",
  "this",
  "that",
  "these",
  "those",
  "found",
  "lost",
  "item",
  "report",
  "reported",
  "missing",
  "left",
  "unspecified",
  "unknown",
  "none",
  "standard",
  "generic",
  "photo",
  "image",
  "uploaded",
  "attached",
  "awaiting",
  "live",
  "gemini",
  "vision",
  "fallback",
  "derived",
  "strictly",
  "without",
]);

const PLACEHOLDER_TOKENS = new Set([
  "unspecified",
  "unknown",
  "none",
  "na",
  "n/a",
  "not",
  "verified",
  "awaiting",
  "fallback",
  "standard",
  "generic",
  "unbranded",
]);

const LOCATION_NOISE_WORDS = new Set([
  "floor",
  "level",
  "room",
  "building",
  "bldg",
  "wing",
  "hall",
  "hallway",
  "center",
  "centre",
  "bench",
  "desk",
  "table",
  "tables",
  "gate",
  "stop",
  "area",
  "zone",
  "campus",
  "main",
  "side",
  "1st",
  "2nd",
  "3rd",
  "4th",
  "5th",
  "first",
  "second",
  "third",
]);

const CUSTODY_NOISE_WORDS = new Set([
  ...LOCATION_NOISE_WORDS,
  "tucked",
  "beside",
  "under",
  "turned",
  "security",
  "office",
  "reception",
  "front",
  "dropped",
  "picked",
  "outside",
  "inside",
  "power",
  "outlet",
  "picnic",
]);
const SEMANTIC_SYNONYMS: Record<string, string> = {
  wallet: "concept_wallet",
  billfold: "concept_wallet",
  cardholder: "concept_wallet",
  purse: "concept_wallet",
  bottle: "concept_bottle",
  flask: "concept_bottle",
  hydroflask: "concept_bottle",
  hydro: "concept_bottle",
  tumbler: "concept_bottle",
  thermos: "concept_bottle",
  canteen: "concept_bottle",
  earbuds: "concept_earbuds",
  earbud: "concept_earbuds",
  earphones: "concept_earbuds",
  earphone: "concept_earbuds",
  airpods: "concept_earbuds",
  headphones: "concept_earbuds",
  backpack: "concept_bag",
  rucksack: "concept_bag",
  bookbag: "concept_bag",
  knapsack: "concept_bag",
  daypack: "concept_bag",
  bag: "concept_bag",
  badge: "concept_id_card",
  card: "concept_id_card",
  id: "concept_id_card",
  pass: "concept_id_card",
  scuff: "concept_wear",
  scuffed: "concept_wear",
  scratch: "concept_wear",
  scratched: "concept_wear",
  scratches: "concept_wear",
  scraped: "concept_wear",
  dent: "concept_wear",
  dented: "concept_wear",
  wear: "concept_wear",
  worn: "concept_wear",
  sticker: "concept_decal",
  stickers: "concept_decal",
  decal: "concept_decal",
  decals: "concept_decal",
  patch: "concept_decal",
  sleeve: "concept_cover",
  boot: "concept_cover",
  case: "concept_cover",
  cover: "concept_cover",
  holder: "concept_cover",
  leather: "concept_leather",
  leatherette: "concept_leather",
  suede: "concept_leather",
  stainless: "concept_metal",
  steel: "concept_metal",
  metal: "concept_metal",
  metallic: "concept_metal",
  aluminum: "concept_metal",
  aluminium: "concept_metal",
  plastic: "concept_plastic",
  polycarbonate: "concept_plastic",
  pvc: "concept_plastic",
  silicone: "concept_silicone",
  rubber: "concept_silicone",
  insulated: "concept_insulated",
  thermal: "concept_insulated",
  vacuum: "concept_insulated",
  flap: "concept_closure",
  tab: "concept_closure",
  clasp: "concept_closure",
  closure: "concept_closure",
  snap: "concept_closure",
  magnetic: "concept_magnetic",
  stitching: "concept_stitching",
  stitched: "concept_stitching",
  bottom: "concept_lower",
  lower: "concept_lower",
  corner: "concept_corner",
  water: "concept_bottle",
  bifold: "concept_bifold",
  trifold: "concept_bifold",
  lanyard: "concept_strap",
  strap: "concept_strap",
  loop: "concept_strap",
  cobalt: "color_blue",
  navy: "color_blue",
  blue: "color_blue",
  indigo: "color_blue",
  azure: "color_blue",
  black: "color_black",
  charcoal: "color_black",
  espresso: "color_dark_neutral",
  dark: "color_dark_neutral",
  gray: "color_gray",
  grey: "color_gray",
  slate: "color_gray",
  silver: "color_silver",
  white: "color_white",
  cream: "color_white",
  red: "color_red",
  crimson: "color_red",
  maroon: "color_red",
  green: "color_green",
  olive: "color_green",
  emerald: "color_green",
  purple: "color_purple",
  violet: "color_purple",
  lavender: "color_purple",
  brown: "color_brown",
  tan: "color_brown",
  khaki: "color_brown",
  yellow: "color_yellow",
  gold: "color_yellow",
  orange: "color_orange",
  pink: "color_pink",
};

const COLOR_FAMILIES: Record<string, string> = {
  black: "black",
  charcoal: "black",
  espresso: "black",
  blue: "blue",
  cobalt: "blue",
  navy: "blue",
  indigo: "blue",
  azure: "blue",
  cyan: "blue",
  red: "red",
  crimson: "red",
  maroon: "red",
  burgundy: "red",
  white: "white",
  cream: "white",
  ivory: "white",
  gray: "gray",
  grey: "gray",
  slate: "gray",
  silver: "gray",
  brown: "brown",
  tan: "brown",
  khaki: "brown",
  camel: "brown",
  green: "green",
  olive: "green",
  emerald: "green",
  teal: "green",
  purple: "purple",
  violet: "purple",
  lavender: "purple",
  yellow: "yellow",
  gold: "yellow",
  orange: "orange",
  pink: "pink",
};

const MATERIAL_FAMILIES: Record<string, string> = {
  leather: "leather",
  leatherette: "leather",
  suede: "leather",
  stainless: "metal",
  steel: "metal",
  metal: "metal",
  metallic: "metal",
  aluminum: "metal",
  aluminium: "metal",
  plastic: "plastic",
  polycarbonate: "plastic",
  acrylic: "plastic",
  pvc: "plastic",
  canvas: "fabric",
  nylon: "fabric",
  polyester: "fabric",
  fabric: "fabric",
  cotton: "fabric",
  woven: "fabric",
  silicone: "silicone",
  rubber: "silicone",
  glass: "glass",
};

const KNOWN_BRANDS = [
  "bellroy",
  "apple",
  "sony",
  "samsung",
  "hydro",
  "hydroflask",
  "yeti",
  "nike",
  "adidas",
  "logitech",
  "fjallraven",
  "jansport",
  "patagonia",
  "fossil",
  "coach",
  "nalgene",
  "stanley",
  "bose",
  "anker",
  "dell",
  "lenovo",
  "hp",
];

function stemWord(word: string): string {
  if (word.length > 5 && word.endsWith("ing")) return word.slice(0, -3);
  if (word.length > 4 && word.endsWith("ed")) return word.slice(0, -2);
  if (word.length > 4 && word.endsWith("es")) return word.slice(0, -2);
  if (word.length > 3 && word.endsWith("s") && !word.endsWith("ss")) {
    return word.slice(0, -1);
  }
  return word;
}

export function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 2 && !STOP_WORDS.has(w) && !PLACEHOLDER_TOKENS.has(w));
}

function expandSemanticTokens(rawTokens: string[]): {
  exact: string[];
  concepts: string[];
  canonical: string[];
} {
  const exact: string[] = [];
  const concepts: string[] = [];
  const canonical: string[] = [];
  for (const tok of rawTokens) {
    const stemmed = stemWord(tok);
    exact.push(stemmed);
    const concept = SEMANTIC_SYNONYMS[tok] ?? SEMANTIC_SYNONYMS[stemmed];
    if (concept) {
      concepts.push(concept);
      canonical.push(concept);
    } else {
      canonical.push(stemmed);
    }
  }
  return {
    exact: [...new Set(exact)],
    concepts: [...new Set(concepts)],
    canonical: [...new Set(canonical)],
  };
}

function diceSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  return (2 * intersection) / (setA.size + setB.size);
}

function jaccardSimilarity(a: string[], b: string[]): number {
  if (a.length === 0 || b.length === 0) return 0;
  const setA = new Set(a);
  const setB = new Set(b);
  let intersection = 0;
  for (const token of setA) {
    if (setB.has(token)) intersection++;
  }
  const union = new Set([...setA, ...setB]).size;
  return union === 0 ? 0 : intersection / union;
}

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function normalizeWeights(weights: Partial<MatchWeights>): MatchWeights {
  const raw: MatchWeights = {
    visual: sanitizeWeight(weights.visual, DEFAULT_MATCH_WEIGHTS.visual),
    description: sanitizeWeight(weights.description, DEFAULT_MATCH_WEIGHTS.description),
    location: sanitizeWeight(weights.location, DEFAULT_MATCH_WEIGHTS.location),
    dateTime: sanitizeWeight(weights.dateTime, DEFAULT_MATCH_WEIGHTS.dateTime),
  };

  const sum = raw.visual + raw.description + raw.location + raw.dateTime;
  if (sum <= 0) return DEFAULT_MATCH_WEIGHTS;
  return {
    visual: raw.visual / sum,
    description: raw.description / sum,
    location: raw.location / sum,
    dateTime: raw.dateTime / sum,
  };
}

function sanitizeWeight(val: number | undefined, fallback: number): number {
  if (typeof val !== "number" || !Number.isFinite(val)) return fallback;
  return Math.max(0, val);
}

function extractColorFamilies(attr: VisualAttributes | null, text: string): string[] {
  const fromAttr = (attr?.primaryColors ?? [])
    .flatMap((c) => tokenize(c))
    .map((t) => COLOR_FAMILIES[t])
    .filter(Boolean);

  if (fromAttr.length > 0) return [...new Set(fromAttr)];

  const fromText = tokenize(text)
    .map((t) => COLOR_FAMILIES[t])
    .filter(Boolean);
  return [...new Set(fromText)];
}

function extractMaterialFamilies(attr: VisualAttributes | null, text: string): string[] {
  const raw = `${attr?.material ?? ""} ${text}`;
  const families = tokenize(raw)
    .map((t) => MATERIAL_FAMILIES[t])
    .filter(Boolean);
  return [...new Set(families)];
}

function extractBrands(attr: VisualAttributes | null, text: string): string[] {
  const logoLower = (attr?.brandOrLogo ?? "").toLowerCase().trim();
  if (
    logoLower.includes("unbranded") ||
    logoLower.includes("generic") ||
    logoLower === "none"
  ) {
    return [];
  }

  const cleanText = text.replace(/\b\w+-style\b/gi, "");
  const raw = `${attr?.brandOrLogo ?? ""} ${cleanText}`.toLowerCase();
  const found: string[] = [];
  for (const brand of KNOWN_BRANDS) {
    if (new RegExp(`\\b${brand}\\b`, "i").test(raw)) {
      found.push(brand);
    }
  }
  if (
    found.length === 0 &&
    attr?.brandOrLogo &&
    !PLACEHOLDER_TOKENS.has(logoLower) &&
    !logoLower.includes("sticker") &&
    !logoLower.includes("decal")
  ) {
    const clean = tokenize(attr.brandOrLogo);
    if (clean.length > 0) found.push(clean[0]);
  }
  return [...new Set(found)];
}

function clamp(val: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, val));
}

function computeVisualScore(
  lost: LostItem,
  found: FoundItem,
  penalties: string[],
  geminiAssessment?: GeminiPairAssessment
): { score: number; evidence: EvidencePoint[]; categoryMismatch: boolean } {
  const evidence: EvidencePoint[] = [];
  const lostAttr: VisualAttributes | null = lost.visualAttributes;
  const foundAttr: VisualAttributes | null = found.visualAttributes;

  const hasLostImg = Boolean(lost.imageUrl);
  const hasFoundImg = Boolean(found.imageUrl);

  if (!hasLostImg || !hasFoundImg) {
    penalties.push(
      !hasLostImg && !hasFoundImg
        ? "Neither report includes an image — visual score capped at 35%."
        : "One report is missing an image — visual score capped at 60%."
    );
  }

  let score = 0;
  let categoryMismatch = false;

  // 1. Category alignment (up to 22 pts; mismatch caps score strongly)
  if (lost.category === found.category) {
    score += 22;
  } else if (
    lostAttr?.extractedCategory &&
    foundAttr?.extractedCategory &&
    lostAttr.extractedCategory.toLowerCase() ===
      foundAttr.extractedCategory.toLowerCase()
  ) {
    score += 14;
  } else {
    categoryMismatch = true;
    evidence.push({
      dimension: "visual",
      label: "Category mismatch",
      detail: `Lost reported as ${lost.category}, found reported as ${found.category}.`,
      impact: "caution",
    });
  }

  // 2. Color family alignment & conflict detection (up to +26 pts, or -18 penalty on conflict)
  const lostText = `${lost.title} ${lost.description} ${lost.distinguishingFeatures}`;
  const foundText = `${found.title} ${found.description}`;
  const lostColors = extractColorFamilies(lostAttr, lostText);
  const foundColors = extractColorFamilies(foundAttr, foundText);

  if (lostColors.length > 0 && foundColors.length > 0) {
    const colorDice = diceSimilarity(lostColors, foundColors);
    if (colorDice > 0) {
      score += Math.round(colorDice * 26);
      const sharedColors = lostColors.filter((c) => foundColors.includes(c));
      evidence.push({
        dimension: "visual",
        label: "Color palette alignment",
        detail: `Shared visual color family: ${sharedColors.join(", ")}.`,
        impact: "positive",
      });
    } else {
      score -= 18;
      evidence.push({
        dimension: "visual",
        label: "Color conflict detected",
        detail: `Lost color (${lostColors.join("/")}) conflicts with found color (${foundColors.join("/")}).`,
        impact: "caution",
      });
    }
  } else {
    penalties.push("Visual color attributes incomplete on one or both reports.");
  }

  // 3. Brand / Logo alignment & conflict detection (up to +18 pts, or -20 on conflict)
  const lostBrands = extractBrands(lostAttr, lostText);
  const foundBrands = extractBrands(foundAttr, foundText);
  if (lostBrands.length > 0 && foundBrands.length > 0) {
    const brandOverlap = diceSimilarity(lostBrands, foundBrands);
    if (brandOverlap > 0) {
      score += 18;
      evidence.push({
        dimension: "visual",
        label: "Brand / emblem match",
        detail: `Matching brand identifier: ${lostBrands.filter((b) => foundBrands.includes(b)).join(", ")}.`,
        impact: "positive",
      });
    } else {
      score -= 20;
      evidence.push({
        dimension: "visual",
        label: "Brand conflict detected",
        detail: `Lost brand (${lostBrands.join("/")}) differs from found brand (${foundBrands.join("/")}).`,
        impact: "caution",
      });
    }
  }

  // 4. Material alignment & conflict detection (up to +14 pts, or -12 on conflict)
  const lostMaterials = extractMaterialFamilies(lostAttr, lostText);
  const foundMaterials = extractMaterialFamilies(foundAttr, foundText);
  if (lostMaterials.length > 0 && foundMaterials.length > 0) {
    const matOverlap = diceSimilarity(lostMaterials, foundMaterials);
    if (matOverlap > 0) {
      score += Math.round(matOverlap * 14);
    } else {
      score -= 12;
      evidence.push({
        dimension: "visual",
        label: "Material mismatch",
        detail: `Lost material (${lostMaterials.join("/")}) conflicts with found material (${foundMaterials.join("/")}).`,
        impact: "caution",
      });
    }
  }

  // 5. Shape, distinctive marks & visible text using Dice + semantic concepts (up to +20 pts)
  const lostMarkRaw = [
    ...(lostAttr?.distinctiveMarks ?? []),
    lostAttr?.shape ?? "",
    ...(lostAttr?.visibleText ?? []),
  ].join(" ");
  const foundMarkRaw = [
    ...(foundAttr?.distinctiveMarks ?? []),
    foundAttr?.shape ?? "",
    ...(foundAttr?.visibleText ?? []),
  ].join(" ");

  const lostMarkSem = expandSemanticTokens(tokenize(lostMarkRaw));
  const foundMarkSem = expandSemanticTokens(tokenize(foundMarkRaw));
  const markCanonicalSim = diceSimilarity(
    lostMarkSem.canonical,
    foundMarkSem.canonical
  );
  const markExactSim = diceSimilarity(lostMarkSem.exact, foundMarkSem.exact);
  const markSim = Math.max(markCanonicalSim, markExactSim);

  score += Math.round(markSim * 20);
  if (markSim >= 0.35) {
    evidence.push({
      dimension: "visual",
      label: "Form factor & distinctive marks align",
      detail: `Visual feature alignment of ${Math.round(markSim * 100)}% across shape and surface markings.`,
      impact: "positive",
    });
  }

  let deterministicScore = clamp(score, 0, 100);

  // Blend genuine Gemini multimodal comparison when available
  if (
    typeof geminiAssessment?.visualSimilarityScore === "number" &&
    Number.isFinite(geminiAssessment.visualSimilarityScore)
  ) {
    const gemVisual = clamp(geminiAssessment.visualSimilarityScore, 0, 100);
    deterministicScore = Math.round(gemVisual * 0.6 + deterministicScore * 0.4);
    for (const obs of (geminiAssessment.visualObservations ?? []).slice(0, 2)) {
      evidence.push({
        dimension: "visual",
        label: "Gemini multimodal observation",
        detail: obs,
        impact: gemVisual >= 65 ? "positive" : "neutral",
      });
    }
    for (const conflict of (geminiAssessment.conflictsDetected ?? []).slice(0, 2)) {
      evidence.push({
        dimension: "visual",
        label: "Gemini visual discrepancy",
        detail: conflict,
        impact: "caution",
      });
    }
  }

  // Enforce strict guardrails AFTER blending so missing/conflicting evidence is never masked
  if (categoryMismatch) {
    deterministicScore = Math.min(deterministicScore, 35);
  }
  if (!hasLostImg && !hasFoundImg) {
    deterministicScore = Math.min(deterministicScore, 35);
  } else if (!hasLostImg || !hasFoundImg) {
    deterministicScore = Math.min(deterministicScore, 60);
  }

  return { score: clamp(deterministicScore, 0, 100), evidence, categoryMismatch };
}

function computeDescriptionScore(
  lost: LostItem,
  found: FoundItem,
  penalties: string[],
  geminiAssessment?: GeminiPairAssessment
): { score: number; evidence: EvidencePoint[] } {
  const evidence: EvidencePoint[] = [];
  const lostRawTokens = tokenize(
    `${lost.title} ${lost.description} ${lost.distinguishingFeatures}`
  ).filter((t) => !CUSTODY_NOISE_WORDS.has(t));
  const foundRawTokens = tokenize(`${found.title} ${found.description}`).filter(
    (t) => !CUSTODY_NOISE_WORDS.has(t)
  );

  const sparseDescription =
    lostRawTokens.length < 4 || foundRawTokens.length < 4;
  if (sparseDescription) {
    penalties.push("Brief description limits text comparison precision.");
  }

  // Enrich detailed reports with non-placeholder extracted brand/marks so photo-rich custody notes still match item traits
  const enrichFromAttr = (attr: VisualAttributes | null) =>
    !sparseDescription && attr
      ? tokenize(
          `${attr.brandOrLogo ?? ""} ${attr.material ?? ""} ${(attr.distinctiveMarks ?? []).join(" ")}`
        ).filter((t) => !CUSTODY_NOISE_WORDS.has(t))
      : [];

  const lostSem = expandSemanticTokens([
    ...lostRawTokens,
    ...enrichFromAttr(lost.visualAttributes),
  ]);
  const foundSem = expandSemanticTokens([
    ...foundRawTokens,
    ...enrichFromAttr(found.visualAttributes),
  ]);

  const canonicalDice = diceSimilarity(lostSem.canonical, foundSem.canonical);
  const canonicalJaccard = jaccardSimilarity(lostSem.canonical, foundSem.canonical);
  const exactDice = diceSimilarity(lostSem.exact, foundSem.exact);

  // Only allow overlap-ratio boost when BOTH reports provide substantial descriptive detail (>= 5 tokens)
  const bothDetailed =
    lostSem.canonical.length >= 5 && foundSem.canonical.length >= 5;
  const overlapRatio = bothDetailed
    ? (() => {
        const setA = new Set(lostSem.canonical);
        const setB = new Set(foundSem.canonical);
        let hits = 0;
        for (const t of setA) if (setB.has(t)) hits++;
        return hits / Math.min(setA.size, setB.size);
      })()
    : 0;

  let score = bothDetailed
    ? Math.round(
        overlapRatio * 42 + canonicalDice * 40 + exactDice * 18
      )
    : Math.round(
        canonicalDice * 68 + canonicalJaccard * 14 + exactDice * 18
      );

  // Explicit brand/color conflict penalty in descriptions if categories match
  const lostBrands = extractBrands(lost.visualAttributes, `${lost.title} ${lost.description}`);
  const foundBrands = extractBrands(found.visualAttributes, `${found.title} ${found.description}`);
  if (
    lostBrands.length > 0 &&
    foundBrands.length > 0 &&
    diceSimilarity(lostBrands, foundBrands) === 0
  ) {
    score -= 22;
  }

  // Cap sparse descriptions so vague 1–3 word descriptions cannot score artificially high
  if (sparseDescription) {
    score = Math.min(score, 52);
  }
  if (lost.category !== found.category) {
    score = Math.min(score, 45);
  }

  score = clamp(score, 0, 100);

  if (
    typeof geminiAssessment?.semanticSimilarityScore === "number" &&
    Number.isFinite(geminiAssessment.semanticSimilarityScore)
  ) {
    const gemSem = clamp(geminiAssessment.semanticSimilarityScore, 0, 100);
    score = Math.round(gemSem * 0.55 + score * 0.45);
    if (sparseDescription) {
      score = Math.min(score, 58);
    }
    if (lost.category !== found.category) {
      score = Math.min(score, 45);
    }
  }

  const sharedExact = lostSem.exact.filter((t) => foundSem.exact.includes(t)).slice(0, 6);
  const sharedConcepts = lostSem.concepts
    .filter((c) => foundSem.concepts.includes(c))
    .map((c) => c.replace(/^concept_|^color_/, ""))
    .slice(0, 4);

  if (sharedExact.length > 0 || sharedConcepts.length > 0) {
    const parts: string[] = [];
    if (sharedExact.length > 0) parts.push(`terms: ${sharedExact.join(", ")}`);
    if (sharedConcepts.length > 0)
      parts.push(`semantic concepts: ${sharedConcepts.join(", ")}`);
    evidence.push({
      dimension: "description",
      label: "Semantic & lexical alignment",
      detail: `Matching ${parts.join(" | ")}.`,
      impact: score >= 60 ? "positive" : "neutral",
    });
  } else {
    evidence.push({
      dimension: "description",
      label: "Low description overlap",
      detail: "Few shared item descriptors or semantic attributes in text.",
      impact: "caution",
    });
  }

  return { score: clamp(score, 0, 100), evidence };
}

function splitVenueAndZone(location: string): {
  venueTokens: string[];
  zoneTokens: string[];
} {
  const parts = location.split(/—|--|-|,|\|/);
  const venueRaw = parts[0] ?? location;
  const zoneRaw = parts.slice(1).join(" ");

  const filterLoc = (raw: string) =>
    tokenize(raw).filter((t) => !LOCATION_NOISE_WORDS.has(t));

  const venueTokens = filterLoc(venueRaw);
  const zoneTokens = filterLoc(zoneRaw);

  return {
    venueTokens: venueTokens.length > 0 ? venueTokens : tokenize(venueRaw),
    zoneTokens,
  };
}

function computeLocationScore(
  lost: LostItem,
  found: FoundItem,
  penalties: string[]
): { score: number; summary: string; evidence: EvidencePoint[] } {
  const evidence: EvidencePoint[] = [];

  if (!lost.locationName.trim() || !found.locationName.trim()) {
    penalties.push("Location missing on one report — proximity score reduced.");
    return {
      score: 12,
      summary: "Incomplete location data",
      evidence: [
        {
          dimension: "location",
          label: "Incomplete location metadata",
          detail: "One or both reports lack specific venue details.",
          impact: "caution",
        },
      ],
    };
  }

  const lostParts = splitVenueAndZone(lost.locationName);
  const foundParts = splitVenueAndZone(found.locationName);

  const venueDice = diceSimilarity(lostParts.venueTokens, foundParts.venueTokens);
  const fullCleanLost = tokenize(lost.locationName).filter(
    (t) => !LOCATION_NOISE_WORDS.has(t)
  );
  const fullCleanFound = tokenize(found.locationName).filter(
    (t) => !LOCATION_NOISE_WORDS.has(t)
  );
  const fullDice = diceSimilarity(fullCleanLost, fullCleanFound);
  const zoneDice = diceSimilarity(lostParts.zoneTokens, foundParts.zoneTokens);

  // Venue name matters most so "Central Library 3rd Floor" != "Engineering Bldg 3rd Floor"
  const textScore = Math.round(
    venueDice * 70 + fullDice * 20 + zoneDice * 10
  );

  let geoScore = -1;
  let distanceNote = "";
  if (
    typeof lost.locationLat === "number" &&
    typeof lost.locationLng === "number" &&
    typeof found.locationLat === "number" &&
    typeof found.locationLng === "number"
  ) {
    const meters = haversineMeters(
      lost.locationLat,
      lost.locationLng,
      found.locationLat,
      found.locationLng
    );
    if (meters <= 50) {
      geoScore = 98;
      distanceNote = `~${Math.max(5, Math.round(meters))}m apart`;
    } else if (meters <= 250) {
      geoScore = 88;
      distanceNote = `~${Math.round(meters)}m apart`;
    } else if (meters <= 1000) {
      geoScore = 68;
      distanceNote = `~${(meters / 1000).toFixed(2)}km apart`;
    } else if (meters <= 5000) {
      geoScore = Math.round(45 - (meters - 1000) / 150);
      distanceNote = `~${(meters / 1000).toFixed(1)}km apart`;
    } else {
      geoScore = Math.max(0, Math.round(18 - meters / 2000));
      distanceNote = `~${(meters / 1000).toFixed(1)}km apart`;
    }
  }

  // If coordinates prove venues are >1km apart, trust coordinate distance primarily
  let score = textScore;
  if (geoScore >= 0) {
    score =
      geoScore < 50
        ? Math.round(geoScore * 0.8 + textScore * 0.2)
        : Math.round(geoScore * 0.65 + textScore * 0.35);
  }

  score = clamp(score, 0, 100);

  const summary = distanceNote
    ? `${lost.locationName.split("—")[0].trim()} (${distanceNote})`
    : `${lost.locationName} ↔ ${found.locationName}`;

  if (score >= 70) {
    evidence.push({
      dimension: "location",
      label: "Strong location proximity",
      detail: `${lost.locationName} vs. ${found.locationName}${distanceNote ? ` (${distanceNote})` : ""}.`,
      impact: "positive",
    });
  } else {
    evidence.push({
      dimension: "location",
      label: "Different or distant locations",
      detail: `${lost.locationName} vs. ${found.locationName}${distanceNote ? ` (${distanceNote})` : ""}.`,
      impact: score < 30 ? "caution" : "neutral",
    });
  }

  return { score, summary, evidence };
}

function computeDateScore(
  lost: LostItem,
  found: FoundItem,
  penalties: string[]
): { score: number; diffDays: number; evidence: EvidencePoint[] } {
  const evidence: EvidencePoint[] = [];

  if (!lost.lostDate?.trim() || !found.foundDate?.trim()) {
    penalties.push("Missing date — temporal confidence reduced.");
    return {
      score: 15,
      diffDays: 0,
      evidence: [
        {
          dimension: "datetime",
          label: "Missing date metadata",
          detail: "One or both reports lack a valid date.",
          impact: "caution",
        },
      ],
    };
  }

  const hasLostTime = Boolean(lost.lostTime?.trim());
  const hasFoundTime = Boolean(found.foundTime?.trim());
  const missingTime = !hasLostTime || !hasFoundTime;

  if (missingTime) {
    penalties.push("Approximate or missing time on one report — using day-level comparison.");
  }

  const lostDt = new Date(`${lost.lostDate}T${hasLostTime ? lost.lostTime : "12:00"}:00`);
  const foundDt = new Date(`${found.foundDate}T${hasFoundTime ? found.foundTime : "12:00"}:00`);

  if (Number.isNaN(lostDt.getTime()) || Number.isNaN(foundDt.getTime())) {
    penalties.push("Unparseable timestamp — temporal score reduced.");
    return { score: 15, diffDays: 0, evidence };
  }

  const diffHours = (foundDt.getTime() - lostDt.getTime()) / (1000 * 60 * 60);
  const absHours = Math.abs(diffHours);
  const diffDays = Math.floor(absHours / 24);

  let score = 40;
  if (diffHours < -24) {
    score = 10;
    evidence.push({
      dimension: "datetime",
      label: "Chronology conflict",
      detail: `Found date is ${Math.max(1, diffDays)} day(s) before reported lost date.`,
      impact: "caution",
    });
  } else if (diffHours < -2) {
    score = 42;
    evidence.push({
      dimension: "datetime",
      label: "Chronology caution",
      detail: `Found time precedes reported lost time by ~${Math.round(absHours)} hour(s).`,
      impact: "caution",
    });
  } else if (absHours <= 4) {
    score = missingTime ? 82 : 98;
    evidence.push({
      dimension: "datetime",
      label: missingTime ? "Same-day recovery window" : "Tight recovery window (<4 hours)",
      detail: missingTime
        ? "Reported on the same calendar day (exact time missing on one report)."
        : `Found within ${Math.max(1, Math.round(absHours))} hour(s) of loss.`,
      impact: "positive",
    });
  } else if (absHours <= 24) {
    score = missingTime ? 78 : 90;
    evidence.push({
      dimension: "datetime",
      label: "Same 24-hour window",
      detail: `Reported ${Math.round(absHours)} hour(s) apart.`,
      impact: "positive",
    });
  } else if (absHours <= 72) {
    score = 74;
    evidence.push({
      dimension: "datetime",
      label: "Within 3 days",
      detail: `Reported ${Math.max(1, Math.round(absHours / 24))} day(s) apart.`,
      impact: "positive",
    });
  } else if (diffDays <= 7) {
    score = 58;
  } else if (diffDays <= 14) {
    score = 42;
  } else if (diffDays <= 30) {
    score = 25;
  } else {
    score = Math.max(0, 20 - Math.floor((diffDays - 30) / 7));
    evidence.push({
      dimension: "datetime",
      label: "Wide time gap",
      detail: `Reported ${diffDays} day(s) apart.`,
      impact: "caution",
    });
  }

  return { score: clamp(score, 0, 100), diffDays, evidence };
}

export function buildEvidenceSummary(params: {
  scores: ScoreBreakdown;
  evidencePoints: EvidencePoint[];
  confidenceLevel: ConfidenceLevel;
}): string {
  const positives = params.evidencePoints
    .filter((e) => e.impact === "positive")
    .map((e) => e.label.toLowerCase())
    .slice(0, 3);
  const cautions = params.evidencePoints
    .filter((e) => e.impact === "caution")
    .map((e) => e.detail)
    .slice(0, 2);

  const signalPart =
    positives.length > 0
      ? `Supporting evidence: ${positives.join(", ")}.`
      : "Limited supporting evidence across report fields.";
  const cautionPart =
    cautions.length > 0 ? ` Discrepancies: ${cautions.join(" ")}` : "";
  const penaltyPart =
    params.scores.missingDataPenalties.length > 0
      ? ` Missing-data note: ${params.scores.missingDataPenalties[0]}`
      : "";

  return `Candidate ranked at ${params.scores.totalScore}% (${params.confidenceLevel} confidence — Visual ${params.scores.visualScore}%, Description ${params.scores.descriptionScore}%, Location ${params.scores.locationScore}%, Time ${params.scores.dateScore}%). ${signalPart}${cautionPart}${penaltyPart} Visual similarity is a candidate signal only — private ownership verification is required before handover.`;
}

export function scoreCandidatePair(
  lost: LostItem,
  found: FoundItem,
  customWeights?: Partial<MatchWeights>,
  geminiAssessment?: GeminiPairAssessment
): {
  scores: ScoreBreakdown;
  confidenceLevel: ConfidenceLevel;
  evidencePoints: EvidencePoint[];
  dateDifferenceDays: number;
  locationSummary: string;
} {
  const weights = normalizeWeights(customWeights ?? {});
  const missingDataPenalties: string[] = [];

  const visual = computeVisualScore(
    lost,
    found,
    missingDataPenalties,
    geminiAssessment
  );
  const desc = computeDescriptionScore(
    lost,
    found,
    missingDataPenalties,
    geminiAssessment
  );
  const loc = computeLocationScore(lost, found, missingDataPenalties);
  const date = computeDateScore(lost, found, missingDataPenalties);

  const weightedTotal =
    visual.score * weights.visual +
    desc.score * weights.description +
    loc.score * weights.location +
    date.score * weights.dateTime;

  const totalScore = Math.round(clamp(weightedTotal, 0, 100));

  const hasAnyImage = Boolean(lost.imageUrl || found.imageUrl);
  let confidenceLevel: ConfidenceLevel = "LOW";
  if (totalScore >= 75 && !visual.categoryMismatch && hasAnyImage) {
    confidenceLevel = "HIGH";
  } else if (totalScore >= 50) {
    confidenceLevel = "MEDIUM";
  }

  return {
    scores: {
      visualScore: visual.score,
      descriptionScore: desc.score,
      locationScore: loc.score,
      dateScore: date.score,
      totalScore,
      weights,
      missingDataPenalties,
    },
    confidenceLevel,
    evidencePoints: [
      ...visual.evidence,
      ...desc.evidence,
      ...loc.evidence,
      ...date.evidence,
    ],
    dateDifferenceDays: date.diffDays,
    locationSummary: loc.summary,
  };
}
