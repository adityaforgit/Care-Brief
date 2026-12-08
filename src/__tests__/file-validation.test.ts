import { describe, expect, it } from "vitest";
import {
  hasPdfMagicBytes,
  isSafeAudioDataUrl,
  isSafeImageDataUrl,
} from "@/shared/security/file-validation";

describe("File signature & data URL validation", () => {
  it("accepts genuine %PDF- headers and rejects spoofed non-PDF buffers", () => {
    const validPdf = new TextEncoder().encode("%PDF-1.7\n1 0 obj\n");
    const spoofedHtml = new TextEncoder().encode(
      "<html><script>alert(1)</script></html>",
    );

    expect(hasPdfMagicBytes(validPdf)).toBe(true);
    expect(hasPdfMagicBytes(spoofedHtml)).toBe(false);
  });

  it("allows safe JPEG/PNG/WebP image data URLs and rejects SVG/HTML", () => {
    expect(isSafeImageDataUrl("data:image/png;base64,iVBORw0KGgo=")).toBe(true);
    expect(isSafeImageDataUrl("data:image/jpeg;base64,/9j/4AAQ")).toBe(true);
    expect(isSafeImageDataUrl("data:image/webp;base64,UklGRg==")).toBe(true);
    expect(isSafeImageDataUrl("data:image/svg+xml;base64,PHN2Zz4=")).toBe(
      false,
    );
    expect(isSafeImageDataUrl("data:text/html;base64,PGh0bWw+")).toBe(false);
  });

  it("allows safe audio data URLs including codec parameters", () => {
    expect(
      isSafeAudioDataUrl("data:audio/webm;codecs=opus;base64,GkXfo59ChoEB"),
    ).toBe(true);
    expect(isSafeAudioDataUrl("data:audio/wav;base64,UklGRg==")).toBe(true);
    expect(
      isSafeAudioDataUrl("data:application/javascript;base64,YWxlcnQ="),
    ).toBe(false);
  });
});
