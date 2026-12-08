type JsonBody = { data: unknown } | { error: string; status: 400 | 413 };

export async function readJsonBody(request: Request, byteLimit: number): Promise<JsonBody> {
  const tooLarge = { error: "Request is too large. Reduce the amount of material and try again.", status: 413 } as const;
  const invalid = { error: "Invalid JSON request body.", status: 400 } as const;
  const reader = request.body?.getReader();
  if (!reader) return invalid;

  const decoder = new TextDecoder("utf-8", { fatal: true });
  let text = "";
  let bytesRead = 0;

  try {
    if (Number(request.headers.get("content-length")) > byteLimit) return tooLarge;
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

export function apiJson(data: unknown, status = 200, headers?: HeadersInit): Response {
  const responseHeaders = new Headers(headers);
  responseHeaders.set("Cache-Control", "no-store");
  return Response.json(data, { status, headers: responseHeaders });
}

// An instance-local safeguard. Deployment-wide limits belong at the hosting edge.
export function createRequestLimit(maxRequests: number) {
  let windowEnds = 0;
  let requests = 0;
  return function getRetryAfter(): number {
    const now = Date.now();
    if (now >= windowEnds) {
      windowEnds = now + 60_000;
      requests = 0;
    }
    if (requests >= maxRequests) return Math.ceil((windowEnds - now) / 1000);
    requests += 1;
    return 0;
  };
}

export function rateLimitedResponse(seconds: number): Response {
  return apiJson({ error: "CareBrief is busy. Please try again shortly." }, 429, {
    "Retry-After": String(seconds),
  });
}
