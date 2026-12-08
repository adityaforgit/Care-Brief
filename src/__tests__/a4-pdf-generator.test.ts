import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { describe, expect, it } from "vitest";
import {
  buildFallbackExtraction,
  runDeterministicVerification,
} from "@/domain/policies/verification-engine";
import { DEMO_CASES } from "@/frontend/data/demo-cases";
import { medicationPages } from "./fixtures/medication-pages";
import { generateVisitBriefPdfBlob } from "@/frontend/services/a4-pdf-generator";

function sampleBrief() {
  const input = {
    pages: [
      ...DEMO_CASES.A.samplePages,
      ...medicationPages("Rx: Crocin Advance 500 mg", "Rx: Paracetamol 500 mg"),
    ],
    photos: [],
    familyTextNote: DEMO_CASES.A.familyNote,
    visitPurpose: DEMO_CASES.A.visitFocus,
  };
  return runDeterministicVerification({
    ...input,
    extraction: buildFallbackExtraction(input),
    analysisMode: "fallback",
  });
}

describe("A4 visit brief export", () => {
  it.each([false, true])(
    "exports one true A4 page with a readable footer (crowded: %s)",
    async (crowded) => {
      const brief = sampleBrief();
      if (crowded) {
        const longName =
          "Source with an unusually long filename ".repeat(12) + ".pdf";
        const detailedSource = {
          ...brief.questions[0].source,
          fileName: longName,
        };
        const longText =
          "Review this detail with the treating clinician during the visit. ".repeat(
            12,
          );
        brief.questions = Array.from({ length: 7 }, (_, index) => ({
          ...brief.questions[0],
          id: `q-${index}`,
          question: `Question ${index + 1} ${longText}`,
          source: detailedSource,
        }));
        brief.conflicts = Array.from({ length: 7 }, (_, index) => ({
          ...brief.conflicts[0],
          topic: `Conflict ${index + 1} ${longText}`,
          summary: longText,
          sourceA: detailedSource,
          sourceB: detailedSource,
        }));
        brief.medications = Array.from({ length: 7 }, () => ({
          ...brief.medications[0],
          source: detailedSource,
        }));
        brief.familyReported.textNote = `Long family note ${longText}`;
        brief.familyReported.voiceSummary = `Long voice summary ${longText}`;
        brief.excludedDocuments = [
          { fileId: "excluded", fileName: longName, reason: "Non-medical" },
        ];
      }

      const blob = await generateVisitBriefPdfBlob(brief);
      const loadingTask = getDocument({
        data: new Uint8Array(await blob.arrayBuffer()),
        useSystemFonts: true,
      });
      try {
        const doc = await loadingTask.promise;
        expect(doc.numPages).toBe(1);
        const page = await doc.getPage(1);
        const { width, height } = page.getViewport({ scale: 1 });
        expect(width).toBeCloseTo(595.28, 2);
        expect(height).toBeCloseTo(841.89, 2);

        const items = (await page.getTextContent()).items.flatMap((item) =>
          "str" in item && item.str.trim() ? [item] : [],
        );
        const text = items.map((item) => item.str).join(" ");
        const footer = items.find((item) => item.str.startsWith("Sources:"));
        expect(text).toContain("Caregiver Context".toUpperCase());
        expect(text).toContain("Rule-based candidate");
        expect(text).toContain("POSSIBLE DUPLICATE: paracetamol");
        expect(text).toContain("Can my clinician or pharmacist confirm");
        expect(text).toContain("Crocin Advance · Prescription-1.pdf p.1");
        expect(text).toContain("Paracetamol · Prescription-2.pdf p.1");
        expect(footer).toBeDefined();
        expect(footer?.transform[5]).toBeGreaterThan(15);
        if (crowded) {
          expect(text).toContain("Question 6");
          expect(text).not.toContain("Question 7");
          expect(text).toContain("Long voice summary");
          expect(text).toContain("additional items");
          const content = items.filter(
            (item) =>
              !item.str.startsWith("Sources:") &&
              !item.str.includes("additional items"),
          );
          expect(
            Math.min(...content.map((item) => item.transform[5])),
          ).toBeGreaterThan((footer?.transform[5] ?? 0) + 12);
        }
      } finally {
        await loadingTask.destroy();
      }
    },
  );
});
