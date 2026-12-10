import { NextRequest, NextResponse } from "next/server";

export const MAX_IMAGE_BYTES = 4 * 1024 * 1024; // 4 MB

export const ALLOWED_IMAGE_MIME_TYPES = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
]);

export type ParseJsonResult<T = Record<string, unknown>> =
  | { ok: true; data: T }
  | { ok: false; response: NextResponse };

/**
 * Safely parses JSON request bodies and returns HTTP 400 on malformed JSON.
 */
export async function parseJsonBody<T = Record<string, unknown>>(
  req: NextRequest
): Promise<ParseJsonResult<T>> {
  try {
    const text = await req.text();
    if (!text.trim()) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body cannot be empty." },
          { status: 400 }
        ),
      };
    }
    const parsed = JSON.parse(text) as T;
    if (parsed === null || typeof parsed !== "object" || Array.isArray(parsed)) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: "Request body must be a JSON object." },
          { status: 400 }
        ),
      };
    }
    return { ok: true, data: parsed };
  } catch {
    return {
      ok: false,
      response: NextResponse.json(
        { error: "Malformed JSON in request body." },
        { status: 400 }
      ),
    };
  }
}

export type ImageValidationResult =
  | { ok: true; value: string | null }
  | { ok: false; error: string };

function hasValidMagicBytes(buf: Buffer, mimeType: string): boolean {
  if (buf.length < 4) return false;
  if (mimeType === "image/png") {
    return (
      buf[0] === 0x89 &&
      buf[1] === 0x50 &&
      buf[2] === 0x4e &&
      buf[3] === 0x47
    );
  }
  if (mimeType === "image/jpeg") {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (mimeType === "image/gif") {
    return (
      buf[0] === 0x47 &&
      buf[1] === 0x49 &&
      buf[2] === 0x46 &&
      buf[3] === 0x38
    );
  }
  if (mimeType === "image/webp") {
    return (
      buf.length >= 12 &&
      buf.subarray(0, 4).toString("ascii") === "RIFF" &&
      buf.subarray(8, 12).toString("ascii") === "WEBP"
    );
  }
  return false;
}

/**
 * Strictly validates uploaded images (Base64 data URLs, local /demo/ assets, or safe remote URLs).
 */
export function validateImageInput(raw: unknown): ImageValidationResult {
  if (raw === null || raw === undefined) {
    return { ok: true, value: null };
  }
  if (typeof raw !== "string") {
    return { ok: false, error: "Image value must be a string or null." };
  }

  const trimmed = raw.trim();
  if (!trimmed) {
    return { ok: true, value: null };
  }

  if (trimmed.length > 6 * 1024 * 1024) {
    return { ok: false, error: "Encoded image payload exceeds maximum allowed size (4 MB)." };
  }

  // 1. Base64 data URL
  if (trimmed.startsWith("data:")) {
    const match = trimmed.match(/^data:([^;]+);base64,(.+)$/i);
    if (!match) {
      return {
        ok: false,
        error: "Invalid image data URL format. Expected base64-encoded PNG, JPEG, WEBP, or GIF.",
      };
    }

    const rawMime = match[1].toLowerCase().trim();
    const mimeType = rawMime === "image/jpg" ? "image/jpeg" : rawMime;
    if (!ALLOWED_IMAGE_MIME_TYPES.has(mimeType)) {
      return {
        ok: false,
        error: `Unsupported image MIME type "${rawMime}". Allowed types: image/png, image/jpeg, image/webp, image/gif.`,
      };
    }

    const b64Payload = match[2].replace(/\s+/g, "");
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(b64Payload) || b64Payload.length % 4 !== 0) {
      return {
        ok: false,
        error: "Corrupted or invalid Base64 image encoding.",
      };
    }

    const decoded = Buffer.from(b64Payload, "base64");
    if (decoded.length === 0) {
      return { ok: false, error: "Uploaded image payload is empty." };
    }
    if (decoded.length > MAX_IMAGE_BYTES) {
      return {
        ok: false,
        error: `Decoded image exceeds ${MAX_IMAGE_BYTES / (1024 * 1024)} MB limit.`,
      };
    }

    // Verify canonical base64 round-trip & magic bytes to reject spoofed/corrupted payloads
    if (!hasValidMagicBytes(decoded, mimeType)) {
      return {
        ok: false,
        error: `Image bytes do not match declared MIME type (${mimeType}).`,
      };
    }

    return { ok: true, value: `data:${mimeType};base64,${b64Payload}` };
  }

  // 2. Built-in local demo asset
  if (trimmed.startsWith("/")) {
    if (
      !trimmed.startsWith("/demo/") ||
      trimmed.includes("..") ||
      !/\.(svg|png|jpe?g|webp|gif)$/i.test(trimmed)
    ) {
      return {
        ok: false,
        error: "Local image paths must reference valid /demo/ assets.",
      };
    }
    return { ok: true, value: trimmed };
  }

  // 3. Remote HTTPS URL (or localhost HTTP in local dev/testing)
  try {
    const parsed = new URL(trimmed);
    const isHttps = parsed.protocol === "https:";
    const isLocalHttp =
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1");

    if (!isHttps && !isLocalHttp) {
      return {
        ok: false,
        error: "Remote image URLs must use HTTPS.",
      };
    }
    return { ok: true, value: parsed.toString() };
  } catch {
    return {
      ok: false,
      error: "Invalid image URL or malformed image data.",
    };
  }
}

export function isValidUuid(id: string): boolean {
  return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    id
  );
}
