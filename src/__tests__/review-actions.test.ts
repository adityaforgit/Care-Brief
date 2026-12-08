import { describe, expect, it } from "vitest";
import { createAnalyzeMedicalPacketUseCase } from "@/application/use-cases/analyze-medical-packet";
import { buildReviewActions } from "@/frontend/data/review-actions";
import { medicationPages } from "./fixtures/medication-pages";

async function prepare(...records: string[]) {
  return createAnalyzeMedicalPacketUseCase({ extractionPort: null })({
    pages: medicationPages(...records),
    photos: [],
    familyTextNote: "",
    visitPurpose: "Medication Review",
    consentConfirmed: true,
  });
}

describe("Action now rules", () => {
  it("prioritizes the four kinds of action, keeps citations, and moves each flag only once", async () => {
    const brief = await prepare(
      "Allergies: Severe Penicillin allergy\nRx: Crocin Advance 500 mg",
      "Known Drug Allergies: No known allergies.\nRx: Paracetamol 500 mg",
      "Drug Allergies: [Blank]\nCurrent Medications: [Blank]\nRx: Amlodipine [smudged mg]",
    );
    const { actions, remainingFlags } = buildReviewActions(brief);

    expect(
      actions.map(({ kind, priority, citations }) => [
        kind,
        priority,
        citations.map(({ source }) => source.fileId),
      ]),
    ).toEqual([
      ["possible-duplicate", "High", ["prescription-1", "prescription-2"]],
      ["allergy-conflict", "High", ["prescription-1", "prescription-2"]],
      ["unreadable-dose", "High", ["prescription-3"]],
      ["missing-allergy", "Review", ["prescription-3"]],
    ]);
    expect(remainingFlags).toEqual({
      conflicts: [],
      unreadableItems: [],
      missingFields: [
        expect.objectContaining({ field: "Current Medications" }),
      ],
    });
    expect(actions.map(({ id }) => id)).toEqual(
      buildReviewActions(brief).actions.map(({ id }) => id),
    );
  });

  it("deduplicates unreadable findings that also appear as a structured medication", async () => {
    const brief = await prepare("Rx: Amlodipine [smudged mg]");
    brief.medications.push({
      name: "Amlodipine",
      status: "unreadable_dose",
      dose: "Unreadable",
      frequency: "Information missing",
      source: brief.unreadableItems[0].source,
    });
    expect(buildReviewActions(brief).actions.map(({ kind }) => kind)).toEqual([
      "unreadable-dose",
    ]);
    brief.unreadableItems = [];
    expect(buildReviewActions(brief).actions).toEqual([
      expect.objectContaining({ title: "Amlodipine", kind: "unreadable-dose" }),
    ]);
  });

  it("creates no actions from a record without any relevant findings", async () => {
    const brief = await prepare("Rx: Ibuprofen 200 mg");
    expect(buildReviewActions(brief).actions).toEqual([]);
  });
});
