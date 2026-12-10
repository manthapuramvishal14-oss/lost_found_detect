import type { NextRequest } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import {
  createServerSupabaseAuthClient,
  createServerSupabaseClient,
} from "@/lib/supabase/server";
import type { DemoPersona, HydratedMatch } from "@/types/domain";

export type AuthRole = "user" | "moderator" | "admin" | "anonymous";

export interface RequestAuthContext {
  mode: "supabase" | "demo";
  isAuthenticated: boolean;
  userId: string | null;
  email: string | null;
  role: AuthRole;
  /** Strictly non-privileged display view for Demo Mode ('owner' | 'finder'). Never 'moderator'. */
  demoView: "owner" | "finder";
  /** Local demo participant ID when running in unconfigured Demo Mode (ignored when Supabase is configured). */
  demoParticipantId: string | null;
}

export type AuthCheckResult =
  | { ok: true }
  | { ok: false; status: 401 | 403; error: string };

const ALLOWED_DEMO_PARTICIPANTS = new Set([
  "demo-owner-1",
  "demo-owner-2",
  "demo-owner-3",
  "demo-finder-1",
  "demo-finder-2",
]);

/**
 * Resolves caller identity from server-side Supabase Auth when configured.
 * Client-supplied `?persona=moderator` is NEVER trusted or granted privileges.
 */
export async function resolveRequestAuth(
  req: NextRequest
): Promise<RequestAuthContext> {
  const rawPersona = req.nextUrl.searchParams.get("persona");
  const safeDemoView: "owner" | "finder" =
    rawPersona === "finder" ? "finder" : "owner";

  if (isSupabaseConfigured()) {
    try {
      const authWrapper = createServerSupabaseAuthClient(req);
      if (authWrapper) {
        const { data, error } = authWrapper.bearerToken
          ? await authWrapper.client.auth.getUser(authWrapper.bearerToken)
          : await authWrapper.client.auth.getUser();

        if (!error && data.user) {
          let role: AuthRole = "user";
          try {
            const adminOrServer = createServerSupabaseClient();
            if (adminOrServer) {
              const { data: profile } = await adminOrServer
                .from("profiles")
                .select("role")
                .eq("id", data.user.id)
                .maybeSingle();

              if (
                profile?.role === "moderator" ||
                profile?.role === "admin" ||
                profile?.role === "user"
              ) {
                role = profile.role;
              }
            }
          } catch {
            // Fall back to standard 'user' role if profile lookup fails
          }

          return {
            mode: "supabase",
            isAuthenticated: true,
            userId: data.user.id,
            email: data.user.email ?? null,
            role,
            demoView: safeDemoView,
            demoParticipantId: null,
          };
        }
      }
    } catch {
      // Unauthenticated or unreachable Supabase Auth session degrades safely to anonymous
    }

    return {
      mode: "supabase",
      isAuthenticated: false,
      userId: null,
      email: null,
      role: "anonymous",
      demoView: safeDemoView,
      demoParticipantId: null,
    };
  }

  // Local Demo Mode (explicitly NOT production-secure authentication)
  const headerParticipant = req.headers.get("x-demo-participant")?.trim() ?? null;
  const validDemoParticipant =
    headerParticipant && ALLOWED_DEMO_PARTICIPANTS.has(headerParticipant)
      ? headerParticipant
      : null;

  return {
    mode: "demo",
    isAuthenticated: Boolean(validDemoParticipant),
    userId: validDemoParticipant,
    email: null,
    role: validDemoParticipant ? "user" : "anonymous",
    demoView: safeDemoView,
    demoParticipantId: validDemoParticipant,
  };
}

/**
 * Only server-verified moderators/admins in Supabase mode may perform moderator_review.
 * Client query params or demo headers NEVER grant moderator privileges.
 */
export function authorizeModeratorAction(
  auth: RequestAuthContext
): AuthCheckResult {
  if (!auth.isAuthenticated || !auth.userId) {
    return {
      ok: false,
      status: 401,
      error:
        "Authentication required. Moderator actions require a verified server session.",
    };
  }
  if (auth.role !== "moderator" && auth.role !== "admin") {
    return {
      ok: false,
      status: 403,
      error:
        "Forbidden: Moderator or administrator privileges are required for this action.",
    };
  }
  return { ok: true };
}

/**
 * Requires an authenticated user who is either the lost item owner,
 * the found item finder, or a server-verified moderator/admin.
 */
export function authorizeRecoveryUpdate(
  auth: RequestAuthContext,
  match: HydratedMatch
): AuthCheckResult {
  if (!auth.isAuthenticated || !auth.userId) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required to update recovery status.",
    };
  }

  if (auth.role === "moderator" || auth.role === "admin") {
    return { ok: true };
  }

  const isLostOwner = match.lostItem.userId === auth.userId;
  const isFoundFinder = match.foundItem.userId === auth.userId;
  if (!isLostOwner && !isFoundFinder) {
    return {
      ok: false,
      status: 403,
      error:
        "Forbidden: Only the verified item owner, finder, or an authorized moderator may update this recovery record.",
    };
  }

  return { ok: true };
}

/**
 * Maps an AuthContext safely into a sanitization persona (never trusts client 'moderator' string).
 */
export function toSafeSanitizePersona(auth: RequestAuthContext): DemoPersona {
  if (auth.role === "moderator" || auth.role === "admin") {
    return "moderator";
  }
  if (auth.mode === "demo") {
    return auth.demoView;
  }
  return "owner";
}
