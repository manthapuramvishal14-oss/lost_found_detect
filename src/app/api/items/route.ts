import { NextRequest, NextResponse } from "next/server";
import { runAgenticPipelineForItem } from "@/lib/ai/coordinator";
import { resolveRequestAuth, toSafeSanitizePersona } from "@/lib/auth";
import {
  DatabasePersistenceError,
  listFoundItems,
  listLostItems,
  sanitizeFoundItem,
  sanitizeLostItem,
  saveFoundItem,
  saveLostItem,
  uploadImageIfConfigured,
} from "@/lib/data-store";
import { parseJsonBody, validateImageInput } from "@/lib/validation";
import type {
  FoundItem,
  ItemCategory,
  LostItem,
  MatchWeights,
} from "@/types/domain";

const VALID_CATEGORIES = new Set<ItemCategory>([
  "Wallet",
  "Water Bottle",
  "ID Card",
  "Electronics",
  "Keys",
  "Bag / Backpack",
  "Accessories",
  "Documents",
  "Other",
]);

export async function GET(req: NextRequest) {
  try {
    const auth = await resolveRequestAuth(req);
    const safePersona = toSafeSanitizePersona(auth);
    const authInfo = { role: auth.role, viewerUserId: auth.userId };

    const [lostItems, foundItems] = await Promise.all([
      listLostItems(safePersona, authInfo),
      listFoundItems(safePersona, authInfo),
    ]);

    return NextResponse.json({ lostItems, foundItems });
  } catch (error) {
    if (error instanceof DatabasePersistenceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    return NextResponse.json(
      { error: "Failed to fetch items." },
      { status: 500 }
    );
  }
}

export async function POST(req: NextRequest) {
  try {
    const auth = await resolveRequestAuth(req);
    if (auth.mode === "supabase" && !auth.isAuthenticated) {
      return NextResponse.json(
        { error: "Authentication required to submit an item report." },
        { status: 401 }
      );
    }

    const parsedBody = await parseJsonBody(req);
    if (!parsedBody.ok) {
      return parsedBody.response;
    }
    const body = parsedBody.data;

    const type = body.type === "found" ? "found" : "lost";
    const title = String(body.title ?? "").trim();
    const category = String(body.category ?? "") as ItemCategory;
    const description = String(body.description ?? "").trim();
    const date = String(body.date ?? "").trim();
    const time = String(body.time ?? "12:00").trim();
    const locationName = String(body.locationName ?? "").trim();
    const contactInfo = String(body.contactInfo ?? "").trim();
    const distinguishingFeatures = String(
      body.distinguishingFeatures ?? ""
    ).trim();
    const secretContents = String(body.secretContents ?? "").trim();
    const uniqueMarks = String(body.uniqueMarks ?? "").trim();

    if (!title || title.length < 3) {
      return NextResponse.json(
        { error: "Item name must be at least 3 characters." },
        { status: 400 }
      );
    }
    if (!VALID_CATEGORIES.has(category)) {
      return NextResponse.json(
        { error: "Please select a valid item category." },
        { status: 400 }
      );
    }
    if (!description || description.length < 10) {
      return NextResponse.json(
        { error: "Detailed description must be at least 10 characters." },
        { status: 400 }
      );
    }
    if (!date || Number.isNaN(Date.parse(date))) {
      return NextResponse.json(
        { error: "Please provide a valid date (YYYY-MM-DD)." },
        { status: 400 }
      );
    }
    if (!locationName) {
      return NextResponse.json(
        { error: "Please provide the location." },
        { status: 400 }
      );
    }
    if (!contactInfo) {
      return NextResponse.json(
        { error: "Please provide contact information." },
        { status: 400 }
      );
    }

    const imgCheck = validateImageInput(body.imageUrl);
    if (!imgCheck.ok) {
      return NextResponse.json({ error: imgCheck.error }, { status: 400 });
    }

    let finalImageUrl = imgCheck.value;
    let storedInSupabase = false;
    if (finalImageUrl && finalImageUrl.startsWith("data:image/")) {
      const uploaded = await uploadImageIfConfigured(
        finalImageUrl,
        `${type}-item`
      );
      finalImageUrl = uploaded.url;
      storedInSupabase = uploaded.storedInSupabase;
    }

    const now = new Date().toISOString();
    const id = crypto.randomUUID();
    const ownerUserId =
      auth.userId ?? (type === "lost" ? "demo-owner-1" : "demo-finder-1");
    const hints = [secretContents, uniqueMarks, distinguishingFeatures].filter(
      Boolean
    );
    const weights = body.weights as Partial<MatchWeights> | undefined;

    if (type === "lost") {
      const lostItem: LostItem = {
        id,
        userId: ownerUserId,
        title,
        category,
        description,
        imageUrl: finalImageUrl,
        visualAttributes: null,
        lostDate: date,
        lostTime: time,
        locationName,
        distinguishingFeatures,
        privateDetails: {
          secretContents,
          uniqueMarks,
          verificationHints: hints,
        },
        contactInfo,
        status: "REPORTED",
        isDemo: false,
        createdAt: now,
        updatedAt: now,
      };

      const saved = await saveLostItem(lostItem);
      const pipeline = await runAgenticPipelineForItem({
        type: "lost",
        item: saved.item,
        weights,
      });

      return NextResponse.json(
        {
          ok: true,
          item: sanitizeLostItem(saved.item, {
            viewerUserId: ownerUserId,
            allowPrivate: false,
          }),
          persistedToSupabase: saved.persistedToSupabase,
          storedInSupabase,
          pipeline,
        },
        { status: 201 }
      );
    }

    const foundItem: FoundItem = {
      id,
      userId: ownerUserId,
      title,
      category,
      description,
      imageUrl: finalImageUrl,
      visualAttributes: null,
      foundDate: date,
      foundTime: time,
      locationName,
      privateNotes: {
        secretContents,
        uniqueMarks,
        verificationHints: hints,
      },
      contactInfo,
      status: "REPORTED",
      isDemo: false,
      createdAt: now,
      updatedAt: now,
    };

    const saved = await saveFoundItem(foundItem);
    const pipeline = await runAgenticPipelineForItem({
      type: "found",
      item: saved.item,
      weights,
    });

    return NextResponse.json(
      {
        ok: true,
        item: sanitizeFoundItem(saved.item, {
          viewerUserId: ownerUserId,
          allowPrivate: false,
        }),
        persistedToSupabase: saved.persistedToSupabase,
        storedInSupabase,
        pipeline,
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof DatabasePersistenceError) {
      return NextResponse.json(
        { error: error.message },
        { status: error.statusCode }
      );
    }
    console.error("[POST /api/items]", error);
    return NextResponse.json(
      { error: "Unable to process item submission." },
      { status: 500 }
    );
  }
}
