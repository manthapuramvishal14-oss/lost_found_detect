import { NextResponse } from "next/server";
import { DatabasePersistenceError } from "@/lib/data-store";

/**
 * Maps known database persistence errors and unexpected server exceptions
 * into consistent JSON error responses without exposing secrets.
 */
export function handleApiError(
  scope: string,
  error: unknown,
  fallbackMessage: string,
  includeErrorMessage = false
): NextResponse {
  if (error instanceof DatabasePersistenceError) {
    return NextResponse.json(
      { error: error.message },
      { status: error.statusCode }
    );
  }

  console.error(`[${scope}]`, error);
  const message =
    includeErrorMessage && error instanceof Error
      ? `${fallbackMessage}: ${error.message}`
      : fallbackMessage;

  return NextResponse.json({ error: message }, { status: 500 });
}
