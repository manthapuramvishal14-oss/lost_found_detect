import { NextRequest, NextResponse } from "next/server";
import { resolveRequestAuth } from "@/lib/auth";
import {
  DatabasePersistenceError,
  markNotificationRead,
} from "@/lib/data-store";
import { parseJsonBody } from "@/lib/validation";

export async function PATCH(req: NextRequest) {
  try {
    const auth = await resolveRequestAuth(req);
    if (auth.mode === "supabase" && !auth.isAuthenticated) {
      return NextResponse.json(
        { error: "Authentication required to update notifications." },
        { status: 401 }
      );
    }

    const parsedBody = await parseJsonBody(req);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }

    const id = String(parsedBody.data.id ?? "ALL").trim();
    if (!id) {
      return NextResponse.json(
        { error: "Notification id is required." },
        { status: 400 }
      );
    }

    await markNotificationRead(id, {
      role: auth.role,
      viewerUserId: auth.userId,
    });
    return NextResponse.json({ ok: true });
  } catch (error) {
    if (error instanceof DatabasePersistenceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("[PATCH /api/notifications]", error);
    return NextResponse.json(
      { error: "Failed to update notifications." },
      { status: 500 }
    );
  }
}
