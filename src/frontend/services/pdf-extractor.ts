import type { ExtractedPage, PdfCategory } from "@/shared/schemas/carebrief.schema";

const MIN_SELECTABLE_TEXT_CHARS = 25;
const MAX_SCANNED_IMAGE_PAGES_PER_FILE = 4;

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
    reader.onerror = () => reject(reader.error ?? new Error("File read failed."));
    reader.readAsDataURL(blob);
  });
}

/**
 * Extracts text page-by-page using pdfjs-dist in the browser, rendering a JPEG
 * fallback image when a page appears scanned (minimal selectable text).
 */
export async function extractPagesFromPdf(
  doc: PdfUploadInput,
): Promise<ExtractedPage[]> {
  if (!doc.file) {
    throw new Error(`Missing File object for ${doc.name}.`);
  }

  const pdfjs = await import("pdfjs-dist");
  pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.mjs";

  const buffer = await doc.file.arrayBuffer();
  const loadingTask = pdfjs.getDocument({ data: buffer });
  const pdfDoc = await loadingTask.promise;

  const pages: ExtractedPage[] = [];
  let scannedRenderCount = 0;

  try {
    for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber++) {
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

      const text = textParts.join("").replace(/[ \t]+\n/g, "\n").trim();
      const hasSelectableText = text.replace(/\s+/g, "").length >= MIN_SELECTABLE_TEXT_CHARS;

      let imageDataUrl: string | undefined;
      if (!hasSelectableText && scannedRenderCount < MAX_SCANNED_IMAGE_PAGES_PER_FILE) {
        scannedRenderCount += 1;
        const viewport = page.getViewport({ scale: 1.35 });
        const canvas = document.createElement("canvas");
        canvas.width = Math.ceil(viewport.width);
        canvas.height = Math.ceil(viewport.height);
        await page.render({ canvas, viewport }).promise;
        imageDataUrl = canvas.toDataURL("image/jpeg", 0.8);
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
    }
  } finally {
    await loadingTask.destroy();
  }

  return pages;
}
