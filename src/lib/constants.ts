import type { ItemCategory, RecoveryStage } from "@/types/domain";

export const ITEM_CATEGORIES: readonly ItemCategory[] = [
  "Wallet",
  "Water Bottle",
  "ID Card",
  "Electronics",
  "Keys",
  "Bag / Backpack",
  "Accessories",
  "Documents",
  "Other",
];

export const VALID_ITEM_CATEGORIES: ReadonlySet<ItemCategory> = new Set(
  ITEM_CATEGORIES
);

export const RECOVERY_PIPELINE_STAGES: ReadonlyArray<{
  key: RecoveryStage;
  label: string;
}> = [
  { key: "REPORTED", label: "Reported" },
  { key: "MATCH_FOUND", label: "Match Found" },
  { key: "VERIFICATION_PENDING", label: "Verification Pending" },
  { key: "VERIFIED", label: "Verified" },
  { key: "HANDOVER_ARRANGED", label: "Handover Arranged" },
  { key: "RECOVERED", label: "Recovered" },
];

export const VALID_RECOVERY_STAGES: ReadonlySet<RecoveryStage> = new Set(
  RECOVERY_PIPELINE_STAGES.map((s) => s.key)
);
