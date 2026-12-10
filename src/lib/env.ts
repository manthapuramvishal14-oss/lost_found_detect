import type { SystemHealthStatus } from "@/types/domain";

function cleanEnv(value: string | undefined): string {
  if (!value) return "";
  return value.trim().replace(/^["']|["']$/g, "");
}

export function getSupabaseUrl(): string {
  const url = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_URL);
  if (!url || url.includes("your-project-id")) return "";
  try {
    const parsed = new URL(url);
    if (parsed.protocol === "https:" || parsed.protocol === "http:") {
      return parsed.origin;
    }
  } catch {
    return "";
  }
  return "";
}

export function getSupabaseAnonKey(): string {
  const anon = cleanEnv(process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);
  if (!anon || anon.includes("your-supabase")) return "";
  return anon;
}

export function getSupabaseServiceRoleKey(): string {
  const serviceKey = cleanEnv(process.env.SUPABASE_SERVICE_ROLE_KEY);
  if (!serviceKey || serviceKey.includes("your-supabase")) return "";
  return serviceKey;
}

export function isSupabaseConfigured(): boolean {
  return Boolean(getSupabaseUrl() && getSupabaseAnonKey());
}

export function isSupabaseAdminConfigured(): boolean {
  return isSupabaseConfigured() && Boolean(getSupabaseServiceRoleKey());
}

export function getGeminiApiKey(): string {
  const key = cleanEnv(process.env.GEMINI_API_KEY);
  if (!key || key.includes("your-gemini-api-key") || key.length <= 10) {
    return "";
  }
  return key;
}

export function isGeminiConfigured(): boolean {
  return Boolean(getGeminiApiKey());
}

export function getGeminiModel(): string {
  return cleanEnv(process.env.GEMINI_MODEL) || "gemini-2.5-flash";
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
