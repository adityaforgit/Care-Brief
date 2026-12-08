import { MAX_ANALYSIS_REQUEST_BYTES } from "@/shared/limits";

const PDF_MAGIC = [0x25, 0x50, 0x44, 0x46, 0x2d] as const; // %PDF-

/**
 * Verifies the PDF magic-byte header (%PDF-) within the first 1024 bytes.
 */
export function hasPdfMagicBytes(input: ArrayBuffer | Uint8Array): boolean {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const limit = Math.min(bytes.length, 1024);

  for (let i = 0; i <= limit - PDF_MAGIC.length; i++) {
    if (
      bytes[i] === PDF_MAGIC[0] &&
      bytes[i + 1] === PDF_MAGIC[1] &&
      bytes[i + 2] === PDF_MAGIC[2] &&
      bytes[i + 3] === PDF_MAGIC[3] &&
      bytes[i + 4] === PDF_MAGIC[4]
    ) {
      return true;
    }
  }

  return false;
}

/**
 * Validates that an image attachment uses an allowed base64 image MIME type.
 */
export function isSafeImageDataUrl(value: string): boolean {
  if (value.length > MAX_ANALYSIS_REQUEST_BYTES) return false;
  return /^data:image\/(?:jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(
    value,
  );
}

/**
 * Validates that a voice note attachment uses an allowed base64 audio MIME type.
 */
export function isSafeAudioDataUrl(value: string): boolean {
  if (value.length > MAX_ANALYSIS_REQUEST_BYTES) return false;
  return /^data:audio\/[a-z0-9.+-]+(?:;codecs=[a-z0-9.,-]+)?;base64,[A-Za-z0-9+/=]+$/i.test(
    value,
  );
}
