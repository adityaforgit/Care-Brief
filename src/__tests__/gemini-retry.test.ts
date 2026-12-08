import { describe, expect, it, vi } from "vitest";
import {
  callGeminiWithRetry,
  formatGeminiFallbackReason,
  isTransientGeminiError,
} from "@/infrastructure/gemini/gemini-retry";

describe("Gemini transient retry & fallback formatting", () => {
  it("detects 503 UNAVAILABLE and 429 rate-limit errors as transient", () => {
    expect(
      isTransientGeminiError(
        new Error(
          '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
        ),
      ),
    ).toBe(true);
    expect(isTransientGeminiError(new Error("429 RESOURCE_EXHAUSTED"))).toBe(
      true,
    );
    expect(isTransientGeminiError(new Error("Invalid API key"))).toBe(false);
  });

  it("retries transient 503 spikes and succeeds on recovery", async () => {
    const fn = vi
      .fn<(model: string) => Promise<string>>()
      .mockRejectedValueOnce(new Error("503 UNAVAILABLE"))
      .mockResolvedValueOnce("ok");

    const result = await callGeminiWithRetry(fn);
    expect(result).toBe("ok");
    expect(fn).toHaveBeenCalledTimes(2);
  });

  it("formats raw 503 JSON errors into friendly fallback text", () => {
    const msg = formatGeminiFallbackReason(
      new Error(
        '{"error":{"code":503,"message":"This model is currently experiencing high demand.","status":"UNAVAILABLE"}}',
      ),
    );
    expect(msg).toContain("503 high demand");
    expect(msg).not.toContain('{"error"');
  });
});
