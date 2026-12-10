export type ItemCategory =
  | "Wallet"
  | "Water Bottle"
  | "ID Card"
  | "Electronics"
  | "Keys"
  | "Bag / Backpack"
  | "Accessories"
  | "Documents"
  | "Other";

export type RecoveryStage =
  | "REPORTED"
  | "MATCH_FOUND"
  | "VERIFICATION_PENDING"
  | "VERIFIED"
  | "HANDOVER_ARRANGED"
  | "RECOVERED";

export type MatchStatus =
  | "POTENTIAL"
  | "VERIFICATION_PENDING"
  | "VERIFIED"
  | "MANUAL_REVIEW"
  | "DISMISSED"
  | "RECOVERED";

export type ConfidenceLevel = "HIGH" | "MEDIUM" | "LOW";

export type DemoPersona = "owner" | "finder" | "moderator";

export interface VisualAttributes {
  extractedCategory: string;
  primaryColors: string[];
  material: string;
  shape: string;
  brandOrLogo: string | null;
  distinctiveMarks: string[];
  condition: string;
  visibleText: string[];
  confidenceNote: string;
  analysisSource: "gemini" | "fallback";
}

export interface PrivateOwnershipDetails {
  secretContents?: string;
  uniqueMarks?: string;
  identifierSnippet?: string;
  purchaseOrOriginNote?: string;
  verificationHints: string[];
}

export interface LostItem {
  id: string;
  userId: string;
  title: string;
  category: ItemCategory;
  description: string;
  imageUrl: string | null;
  visualAttributes: VisualAttributes | null;
  lostDate: string; // YYYY-MM-DD
  lostTime: string; // HH:mm
  locationName: string;
  locationLat?: number;
  locationLng?: number;
  distinguishingFeatures: string;
  privateDetails?: PrivateOwnershipDetails; // Redacted in public API responses unless owner/moderator
  contactInfo?: string; // Redacted until verified unless owner/moderator
  status: RecoveryStage;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FoundItem {
  id: string;
  userId: string;
  title: string;
  category: ItemCategory;
  description: string;
  imageUrl: string | null;
  visualAttributes: VisualAttributes | null;
  foundDate: string;
  foundTime: string;
  locationName: string;
  locationLat?: number;
  locationLng?: number;
  privateNotes?: PrivateOwnershipDetails; // Kept private by finder/moderator to verify claimants
  contactInfo?: string; // Redacted until verified
  status: RecoveryStage;
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface MatchWeights {
  visual: number; // default 0.40
  description: number; // default 0.30
  location: number; // default 0.20
  dateTime: number; // default 0.10
}

export interface ScoreBreakdown {
  visualScore: number; // 0-100
  descriptionScore: number; // 0-100
  locationScore: number; // 0-100
  dateScore: number; // 0-100
  totalScore: number; // 0-100
  weights: MatchWeights;
  missingDataPenalties: string[];
}

export interface EvidencePoint {
  dimension: "visual" | "description" | "location" | "datetime";
  label: string;
  detail: string;
  impact: "positive" | "neutral" | "caution";
}

export interface MatchRecord {
  id: string;
  lostItemId: string;
  foundItemId: string;
  scores: ScoreBreakdown;
  confidenceLevel: ConfidenceLevel;
  status: MatchStatus;
  aiSummary: string;
  evidencePoints: EvidencePoint[];
  recommendedAction: string;
  dateDifferenceDays: number;
  locationSummary: string;
  analysisSource: "gemini" | "heuristic";
  isDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface VerificationQuestion {
  id: string;
  matchId: string;
  questionText: string;
  hintCategory: "contents" | "unique_mark" | "identifier" | "context";
  expectedAnswerPrivate?: string; // Stripped before sending to client!
  generatedBy: string;
  createdAt: string;
}

export interface VerificationAnswer {
  id: string;
  matchId: string;
  questionId: string;
  claimantId: string;
  answerText: string;
  aiSimilarityScore: number;
  aiEvaluation: string;
  outcome: "PENDING" | "PASSED" | "MANUAL_REVIEW" | "FAILED";
  reviewedBy?: string;
  reviewNotes?: string;
  createdAt: string;
}

export interface NotificationRecord {
  id: string;
  userId: string;
  targetPersona: DemoPersona;
  matchId?: string;
  type: "MATCH_FOUND" | "VERIFICATION_REQUEST" | "VERIFICATION_RESULT" | "RECOVERY_UPDATE";
  title: string;
  message: string;
  isRead: boolean;
  metadata?: Record<string, string | number | boolean>;
  isDemo: boolean;
  createdAt: string;
}

export interface StageHistoryEntry {
  stage: RecoveryStage;
  timestamp: string;
  actor: string;
  note: string;
}

export interface RecoveryRecord {
  id: string;
  matchId: string;
  currentStage: RecoveryStage;
  stageHistory: StageHistoryEntry[];
  handoverLocation?: string;
  handoverTime?: string;
  handoverNotes?: string;
  updatedAt: string;
}

export interface AgentActivityRecord {
  id: string;
  runId: string;
  matchId?: string;
  itemId?: string;
  agentName:
    | "Coordinator"
    | "Agent 1 — Image Intelligence"
    | "Agent 2 — Smart Matching"
    | "Agent 3 — Ownership Verification"
    | "Agent 4 — Notification & Recovery";
  stageOrder: number;
  status: "RUNNING" | "COMPLETED" | "FALLBACK" | "ERROR";
  summary: string;
  details: Record<string, unknown>;
  modelUsed: string;
  isFallback: boolean;
  durationMs: number;
  createdAt: string;
}

export interface SystemHealthStatus {
  supabaseConfigured: boolean;
  geminiConfigured: boolean;
  mode: "live" | "hybrid" | "demo";
  geminiModel: string;
}

export interface HydratedMatch extends MatchRecord {
  lostItem: LostItem;
  foundItem: FoundItem;
  questions: VerificationQuestion[];
  answers: VerificationAnswer[];
  recovery: RecoveryRecord;
}
