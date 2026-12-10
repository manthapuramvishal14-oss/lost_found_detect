import type { SystemHealthStatus } from "@/types/domain";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  return Boolean(
    url &&
      anon &&
      !url.includes("your-project-id") &&
      !anon.includes("your-supabase")
  );
}

export function isSupabaseAdminConfigured(): boolean {
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return (
    isSupabaseConfigured() &&
    Boolean(serviceKey && !serviceKey.includes("your-supabase"))
  );
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY;
  return Boolean(key && !key.includes("your-gemini-api-key") && key.trim().length > 10);
}

export function getGeminiModel(): string {
  return process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
}

export function getSystemHealth(): SystemHealthStatus {
  const supabaseConfigured = isSupabaseConfigured();
  const geminiConfigured = isGeminiConfigured();

  let mode: SystemHealthStatus["mode"] = "demo";
  if (supabaseConfigured && geminiConfigured) {
    mode = "live";
  } else if (supabaseConfigured || geminiConfigured) {
    mode = "hybrid";
  }

  return {
    supabaseConfigured,
    geminiConfigured,
    mode,
    geminiModel: getGeminiModel(),
  };
}
