import { NextRequest, NextResponse } from "next/server";
import { runDetectiveInvestigation } from "@/lib/ai/coordinator";
import { resolveRequestAuth } from "@/lib/auth";
import { DatabasePersistenceError } from "@/lib/data-store";
import { parseJsonBody, validateImageInput } from "@/lib/validation";
import type { ItemCategory, MatchWeights } from "@/types/domain";

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveRequestAuth(req);
    if (auth.mode === "supabase" && !auth.isAuthenticated) {
      return NextResponse.json(
        { error: "Authentication required to run AI Detective investigations." },
        { status: 401 }
      );
    }

    const parsedBody = await parseJsonBody(req);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }
    const body = parsedBody.data;

    const mode = body.mode === "found" ? "found" : "lost";
    const title = String(body.title ?? "").trim();
    const category = (body.category || "Other") as ItemCategory;
    const description = String(body.description ?? "").trim();
    const locationName = String(body.locationName ?? "").trim();
    const date = String(body.date ?? new Date().toISOString().slice(0, 10));
    const time = String(body.time ?? "12:00");
    const weights = body.weights as Partial<MatchWeights> | undefined;

    const imgCheck = validateImageInput(body.imageUrl);
    if (!imgCheck.ok) {
      return NextResponse.json({ error: imgCheck.error }, { status: 400 });
    }

    if (!title && !description && !imgCheck.value) {
      return NextResponse.json(
        { error: "Provide an item image, title, or description to investigate." },
        { status: 400 }
      );
    }

    const result = await runDetectiveInvestigation({
      mode,
      title: title || "Unlabeled Item Investigation",
      category,
      description:
        description || "Visual investigation initiated without text notes.",
      locationName: locationName || "",
      date,
      time,
      imageUrl: imgCheck.value,
      weights,
    });

    return NextResponse.json(result);
  } catch (error) {
    if (error instanceof DatabasePersistenceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("[POST /api/detective]", error);
    return NextResponse.json(
      { error: "AI Detective investigation failed." },
      { status: 500 }
    );
  }
}
