import { describe, expect, it } from "vitest";
import { createAnalyzeMedicalPacketUseCase } from "@/application/use-cases/analyze-medical-packet";
import { buildFallbackExtraction } from "@/domain/policies/verification-engine";
import {
  RawGeminiExtractionSchema,
  type AnalyzeRequest,
} from "@/shared/schemas/carebrief.schema";
import { medicationPages } from "./fixtures/medication-pages";

describe.each(["gemini", "fallback"] as const)(
  "possible duplicate ingredients in %s mode",
  (mode) => {
    const analyze = createAnalyzeMedicalPacketUseCase({
      extractionPort:
        mode === "gemini"
          ? {
              async extract(input) {
                const extraction = buildFallbackExtraction(input);
                return RawGeminiExtractionSchema.parse({
                  ...extraction,
                  medications: extraction.medications.map((medication) => ({
                    ...medication,
                    status: ["See source", "Information missing"].includes(
                      medication.dose,
                    )
                      ? "information_missing"
                      : "verified",
                  })),
                });
              },
            }
          : null,
    });

    async function analyzeRecords(...records: string[]) {
      const input: AnalyzeRequest = {
        pages: medicationPages(...records),
        photos: [],
        familyTextNote: "",
        visitPurpose: "Medication Review",
        consentConfirmed: true,
      };
      const brief = await analyze(input);
      expect(brief.status).toBe("ok");
      expect(brief.analysisMode).toBe(mode);
      return brief.possibleDuplicates ?? [];
    }

    it("matches a brand and a generic alias from different files", async () => {
      const duplicates = await analyzeRecords(
        "Rx: Crocin Advance 500 mg",
        "Rx: Acetaminophen 500 mg",
      );
      expect(duplicates).toEqual([
        expect.objectContaining({
          ingredient: "paracetamol",
          question: expect.stringContaining("clinician or pharmacist"),
          entries: [
            {
              name: "Crocin Advance",
              source: expect.objectContaining({
                fileName: "Prescription-1.pdf",
                pageNumber: 1,
                quote: "Rx: Crocin Advance 500 mg",
              }),
            },
            {
              name: "Acetaminophen",
              source: expect.objectContaining({
                fileName: "Prescription-2.pdf",
                pageNumber: 1,
                quote: "Rx: Acetaminophen 500 mg",
              }),
            },
          ],
        }),
      ]);
    });

    it("matches two curated brands with the same ingredient", async () => {
      const duplicates = await analyzeRecords(
        "Rx: Dolo-650 mg once daily",
        "Rx: Calpol 500 mg once daily",
      );
      expect(duplicates[0]?.ingredient).toBe("paracetamol");
      expect(duplicates[0]?.entries.map(({ name }) => name)).toEqual([
        "Dolo-650",
        "Calpol 500",
      ]);
    });

    it.each(["Rx: Combiflam", "Rx: Ibuprofen 400 mg + Paracetamol 325 mg"])(
      "checks each ingredient in %s across the packet",
      async (combination) => {
        const duplicates = await analyzeRecords(
          combination,
          "Rx: Ibuprofen 200 mg",
          "Rx: Paracetamol 500 mg",
        );
        expect(
          duplicates.map(({ ingredient, entries }) => [
            ingredient,
            entries.map(({ source }) => source.fileId),
          ]),
        ).toEqual([
          ["ibuprofen", ["prescription-1", "prescription-2"]],
          ["paracetamol", ["prescription-1", "prescription-3"]],
        ]);
      },
    );

    it.each([
      ["unrelated medicines", "Rx: Paracetamol 500 mg", "Rx: Ibuprofen 200 mg"],
      [
        "an unknown brand variant",
        "Rx: Combiflam MS 400 mg",
        "Rx: Ibuprofen 200 mg",
      ],
      [
        "a repeat prescription",
        "Rx: Crocin Advance 500 mg once daily",
        "Rx: crocin advance 500mg once daily",
      ],
    ])("does not flag %s", async (_description, first, second) => {
      expect(await analyzeRecords(first, second)).toEqual([]);
    });

    const repeatedRx = "Rx: Crocin Advance 500 mg once daily";

    it("keeps both identical prescriptions when the records name different doctors", async () => {
      const duplicates = await analyzeRecords(
        repeatedRx,
        `Doctor: Dr. Asha Rao, MBBS\n${repeatedRx}`,
        `Prescribed by: Dr. Kiran Shah\n${repeatedRx}`,
      );
      expect(duplicates).toHaveLength(1);
      expect(
        duplicates[0].entries.map(({ source }) => source.fileName),
      ).toEqual(["Prescription-2.pdf", "Prescription-3.pdf"]);
    });

    it("collapses identical prescriptions from the same named doctor", async () => {
      expect(
        await analyzeRecords(
          `Doctor: Dr. Asha Rao, MBBS\n${repeatedRx}`,
          `Doctor: ASHA RAO\n${repeatedRx}`,
        ),
      ).toEqual([]);
    });

    it("collapses identical prescriptions when one doctor is unknown", async () => {
      expect(
        await analyzeRecords(
          `Doctor: Unknown\n${repeatedRx}`,
          `Dr. Asha Rao\n${repeatedRx}`,
        ),
      ).toEqual([]);
    });
  },
);
