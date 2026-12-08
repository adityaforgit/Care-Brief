import type {
  ExtractedPage,
  PdfCategory,
} from "@/shared/schemas/carebrief.schema";
import { MAX_ANALYSIS_PAGES, MAX_PDF_FILE_BYTES } from "@/shared/limits";
import { hasPdfMagicBytes } from "@/shared/security/file-validation";

const MIN_SELECTABLE_TEXT_CHARS = 25;
const MAX_SCANNED_IMAGE_PAGES_PER_FILE = 4;
const MAX_SCAN_DIMENSION = 1600;

export interface PdfUploadInput {
  id: string;
  name: string;
  category: PdfCategory;
  file?: File;
}

/**
 * Converts a File or Blob to a base64 data URL on the client.
 */
export function blobToDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        resolve(reader.result);
      } else {
        reject(new Error("Failed to read file as data URL."));
      }
    };
    reader.onerror = () =>
      reject(reader.error ?? new Error("File read failed."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Extracts text page-by-page using pdfjs-dist in the browser, rendering a JPEG
 * fallback image when a page appears scanned (minimal selectable text).
 */
export async function extractPagesFromPdf(
  doc: PdfUploadInput,
  remainingPages = MAX_ANALYSIS_PAGES,
  signal?: AbortSignal,
): Promise<ExtractedPage[]> {
  if (!doc.file) {
    throw new Error(`Missing File object for ${doc.name}.`);
  }
  if (doc.file.size > MAX_PDF_FILE_BYTES) {
    throw new Error(`${doc.name} exceeds the 25 MB limit per PDF.`);
  }

  signal?.throwIfAborted();
  const buffer = await doc.file.arrayBuffer();
  if (!hasPdfMagicBytes(buffer)) {
    throw new Error(
      `${doc.name} does not have a valid PDF signature (%PDF-). Please upload a valid PDF file.`,
    );
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const loadingTask = pdfjs.getDocument({ data: buffer });
  const pages: ExtractedPage[] = [];
  let scannedRenderCount = 0;

  try {
    const pdfDoc = await loadingTask.promise;
    if (pdfDoc.numPages > remainingPages) {
      throw new Error(
        `This batch exceeds ${MAX_ANALYSIS_PAGES} PDF pages. Split it into smaller batches.`,
      );
    }

    for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber++) {
      signal?.throwIfAborted();
      const page = await pdfDoc.getPage(pageNumber);
      const textContent = await page.getTextContent();

      const textParts: string[] = [];
      for (const item of textContent.items) {
        if ("str" in item && typeof item.str === "string") {
          textParts.push(item.str);
          if ("hasEOL" in item && item.hasEOL) {
            textParts.push("\n");
          } else {
            textParts.push(" ");
          }
        }
      }

      const text = textParts
        .join("")
        .replace(/[ \t]+\n/g, "\n")
        .trim();
      const hasSelectableText =
        text.replace(/\s+/g, "").length >= MIN_SELECTABLE_TEXT_CHARS;

      let imageDataUrl: string | undefined;
      if (
        !hasSelectableText &&
        scannedRenderCount < MAX_SCANNED_IMAGE_PAGES_PER_FILE
      ) {
        scannedRenderCount += 1;
        const original = page.getViewport({ scale: 1 });
        const scale = Math.min(
          1.35,
          MAX_SCAN_DIMENSION / Math.max(original.width, original.height),
        );
        const viewport = page.getViewport({ scale });
        const canvas = document.createElement("canvas");
        canvas.width = Math.max(1, Math.ceil(viewport.width));
        canvas.height = Math.max(1, Math.ceil(viewport.height));
        try {
          await page.render({ canvas, viewport }).promise;
          imageDataUrl = canvas.toDataURL("image/jpeg", 0.8);
        } finally {
          canvas.width = 0;
          canvas.height = 0;
        }
      }

      pages.push({
        fileId: doc.id,
        fileName: doc.name,
        category: doc.category,
        pageNumber,
        text,
        hasSelectableText,
        imageDataUrl,
      });
      page.cleanup();
    }
  } finally {
    await loadingTask.destroy();
  }

  return pages;
}
