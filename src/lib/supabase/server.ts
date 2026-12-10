import { createClient } from "@supabase/supabase-js";
import { createServerClient } from "@supabase/ssr";
import type { NextRequest } from "next/server";
import { isSupabaseAdminConfigured, isSupabaseConfigured } from "@/lib/env";

/**
 * Server-side Supabase admin/service client for backend persistence.
 * Uses SUPABASE_SERVICE_ROLE_KEY when available so server routes can enforce
 * application-level authorization and write verified records cleanly.
 * Returns null in Demo Mode.
 */
export function createServerSupabaseClient() {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const key = isSupabaseAdminConfigured()
    ? process.env.SUPABASE_SERVICE_ROLE_KEY!
    : process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/**
 * Request-scoped Supabase auth client using SSR cookies or Bearer JWT
 * so server routes can verify the caller's real identity & profile role.
 */
export function createServerSupabaseAuthClient(req: NextRequest) {
  if (!isSupabaseConfigured()) {
    return null;
  }

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;
  const authHeader = req.headers.get("authorization");

  if (authHeader?.startsWith("Bearer ")) {
    const token = authHeader.slice(7).trim();
    return {
      client: createClient(url, anon, {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      }),
      bearerToken: token,
    };
  }

  return {
    client: createServerClient(url, anon, {
      cookies: {
        getAll() {
          return req.cookies.getAll();
        },
        setAll() {
          // Read-only inside API routes checking caller identity
        },
      },
    }),
    bearerToken: undefined,
  };
}
