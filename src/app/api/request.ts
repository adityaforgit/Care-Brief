type JsonBody = { data: unknown } | { error: string; status: 400 | 413 };

export async function readJsonBody(
  request: Request,
  byteLimit: number,
): Promise<JsonBody> {
  const tooLarge = {
    error: "Request is too large. Reduce the amount of material and try again.",
    status: 413,
  } as const;
  const invalid = { error: "Invalid JSON request body.", status: 400 } as const;
  const reader = request.body?.getReader();
  if (!reader) return invalid;

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let bytesRead = 0;

  try {
    if (Number(request.headers.get("content-length")) > byteLimit)
      return tooLarge;
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      bytesRead += value.byteLength;
      if (bytesRead > byteLimit) return tooLarge;
      text += decoder.decode(value, { stream: true });
    }
    return { data: JSON.parse(text + decoder.decode()) as unknown };
  } catch {
    return invalid;
  } finally {
    void reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

export function apiJson(
  data: unknown,
  status = 200,
  headers?: HeadersInit,
): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json(data, { status, headers: responseHeaders });
}

const WINDOW_MS = 60_000;
const MAX_CLIENTS_PER_WINDOW = 4096;

function getClientIp(request: Request): string | null {
  const header =
    process.env.VERCEL === "1"
      ? "x-vercel-forwarded-for"
      : process.env.TRUSTED_CLIENT_IP_HEADER?.trim();
  if (!header || !/^[a-z0-9-]+$/i.test(header)) return null;
  const address = request.headers.get(header)?.trim();
  if (!address || address.includes("%")) return null;
  const family = isIP(address);
  if (!family) return null;
  return family === 6 ? new URL(`http://[${address}]/`).hostname : address;
}

export function createRequestLimit(maxRequests: number) {
  let windowEnds = 0;
  const counts = new Map<string, number>();
  return function getRetryAfter(request: Request): number {
    const clientIp = getClientIp(request);
    if (!clientIp) return 0;

    const now = Date.now();
    if (now >= windowEnds) {
      windowEnds = now + WINDOW_MS;
      counts.clear();
    }
    const count = counts.get(clientIp) ?? 0;
    if (
      count >= maxRequests ||
      (count === 0 && counts.size >= MAX_CLIENTS_PER_WINDOW)
    ) {
      return Math.ceil((windowEnds - now) / 1000);
    }
    counts.set(clientIp, count + 1);
    return 0;
  };
}

export function rateLimitedResponse(seconds: number): Response {
  return apiJson(
    { error: "Request limit reached. Please try again shortly." },
    429,
    {
      "Retry-After": String(seconds),
    },
  );
}
import { isIP } from "node:net";
