const DEFAULT_GEMINI_MODEL = "gemini-3.5-flash-lite";
const RETRY_DELAYS_MS = [500, 1200] as const;

export function getConfiguredGeminiModels(): string[] {
  const primary = process.env.GEMINI_MODEL?.trim() || DEFAULT_GEMINI_MODEL;
  const secondary = process.env.GEMINI_FALLBACK_MODEL?.trim();
  return secondary && secondary !== primary ? [primary, secondary] : [primary];
}

export function isTransientGeminiError(err: unknown): boolean {
  const msg = err instanceof Error ? err.message : String(err);
  return /\b(503|429)\b|UNAVAILABLE|RESOURCE_EXHAUSTED|high demand|overloaded|try again later/i.test(
    msg,
  );
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Retries transient Gemini 503/429 spikes with short backoff across configured models.
 */
export async function callGeminiWithRetry<T>(
  operation: (model: string) => Promise<T>,
): Promise<T> {
  const models = getConfiguredGeminiModels();
  let lastError: unknown;

  for (let mIdx = 0; mIdx < models.length; mIdx++) {
    const model = models[mIdx];
    const maxAttempts = mIdx === 0 ? RETRY_DELAYS_MS.length + 1 : 1;

    for (let attempt = 0; attempt < maxAttempts; attempt++) {
      try {
        return await operation(model);
      } catch (err) {
        lastError = err;
        const canRetrySameModel =
          attempt < maxAttempts - 1 && isTransientGeminiError(err);

        if (canRetrySameModel) {
          await sleep(RETRY_DELAYS_MS[attempt]);
          continue;
        }
        break;
      }
    }
  }

  throw lastError;
}

/**
 * Formats raw Gemini SDK error strings into a clean user-facing fallback note.
 */
export function formatGeminiFallbackReason(err: unknown): string {
  const raw = err instanceof Error ? err.message : "Gemini request failed.";

  if (/\b503\b|UNAVAILABLE|high demand/i.test(raw)) {
    return "Gemini is temporarily busy (503 high demand). Showing deterministic fallback results — retry in a few seconds for AI extraction.";
  }

  if (/\b429\b|RESOURCE_EXHAUSTED|quota/i.test(raw)) {
    return "Gemini quota or rate limit reached (429). Showing deterministic fallback results.";
  }

  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string } };
    if (parsed.error?.message) {
      return `Gemini unavailable: ${parsed.error.message}`;
    }
  } catch {
    // Raw message is already plain text
  }

  return `Gemini unavailable: ${raw}`;
}
