import { expect, it } from "vitest";
import { createAnalyzeMedicalPacketUseCase } from "@/application/use-cases/analyze-medical-packet";
import { medicationPages } from "./fixtures/medication-pages";

const analyze = createAnalyzeMedicalPacketUseCase({ extractionPort: null });

async function reviewPrescription(line: string) {
  return analyze({
    pages: medicationPages(line, "Rx: Paracetamol 500 mg"),
    photos: [],
    familyTextNote: "",
    consentConfirmed: true,
    visitPurpose: "Medication Review",
  });
}

it.each([
  ["Rx: Tab. Dolo 650 1-0-1", "1-0-1"],
  ["Rx: Dolo 650 TDS", "TDS"],
  ["Rx: Dolo 650 after food", "after food"],
  ["Rx: 1. Dolo 650", "Information missing"],
  ["1. Rx: Cap. Dolo 650 BD before food", "BD before food"],
  ["Rx: Dolo 650 OD", "OD"],
  ["Rx: Dolo 650 SOS", "SOS"],
  ["Rx: Dolo 650 HS", "HS"],
])(
  "matches %s and preserves its schedule and original quote",
  async (line, frequency) => {
    const brief = await reviewPrescription(line);
    expect(brief.medications[0]).toMatchObject({
      name: "Dolo 650",
      frequency,
      source: { quote: line },
    });
    expect(brief.possibleDuplicates).toEqual([
      expect.objectContaining({
        ingredient: "paracetamol",
        entries: [
          expect.objectContaining({
            name: "Dolo 650",
            source: expect.objectContaining({ quote: line }),
          }),
          expect.objectContaining({ name: "Paracetamol" }),
        ],
      }),
    ]);
  },
);

it("leaves unknown brands unmapped even when the line includes a strength and schedule", async () => {
  const line = "Rx: 1. Tab. Fictional Brand 650 mg BD after food";
  const brief = await reviewPrescription(line);
  expect(brief.medications[0]).toMatchObject({
    name: "Fictional Brand",
    dose: "650 mg",
    frequency: "BD after food",
    source: { quote: line },
  });
  expect(brief.possibleDuplicates).toEqual([]);
});
