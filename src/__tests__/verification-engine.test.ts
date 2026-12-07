import { describe, expect, it } from "vitest";
import type { ExtractedPage, RawGeminiExtraction } from "@/shared/schemas/carebrief.schema";
import {
  buildFallbackExtraction,
  runDeterministicVerification,
  verifyQuoteAgainstPages,
} from "@/backend/verification/engine";

const CASE_A_PAGES: ExtractedPage[] = [
  {
    fileId: "doc-1",
    fileName: "Discharge_Summary_2021.pdf",
    category: "Discharge Summary",
    pageNumber: 1,
    hasSelectableText: true,
    text: "Patient: Rajesh Sharma\nMRN: MRN-104\nAllergies: Severe Penicillin allergy (widespread urticaria observed on ward).\nMedications: Atorvastatin 20 mg once daily.",
  },
  {
    fileId: "doc-2",
    fileName: "Clinic_Admission_Form_2025.pdf",
    category: "Admission Form",
    pageNumber: 1,
    hasSelectableText: true,
    text: "Patient Name: Rajesh Sharma\nMRN: MRN-104\nKnown Drug Allergies: No known allergies.",
  },
];

const CASE_B_PAGES: ExtractedPage[] = [
  {
    fileId: "doc-b1",
    fileName: "Outpatient_Rx_Smudged.pdf",
    category: "Prescription",
    pageNumber: 1,
    hasSelectableText: true,
    text: "Patient: Meera Sen\nRx: Amlodipine [smudged/illegible mg] once daily in the evening.",
  },
  {
    fileId: "doc-b2",
    fileName: "Intake_Checklist_Blank.pdf",
    category: "Admission Form",
    pageNumber: 1,
    hasSelectableText: true,
    text: "Patient: Meera Sen\nAllergies: [Blank]\nCurrent Medications: [Blank]",
  },
];

describe("CareBrief deterministic verification engine", () => {
  it("flags cross-record Penicillin conflict and verifies matching quotes in Case A", () => {
    const extraction = buildFallbackExtraction({
      pages: CASE_A_PAGES,
      photos: [],
      familyTextNote: "Dad had hives after an antibiotic in 2021.",
      visitPurpose: "Medication Review",
    });

    const brief = runDeterministicVerification({
      extraction,
      pages: CASE_A_PAGES,
      visitPurpose: "Medication Review",
      familyTextNote: "Dad had hives after an antibiotic in 2021.",
      analysisMode: "fallback",
    });

    expect(brief.status).toBe("ok");
    expect(brief.conflicts.length).toBeGreaterThanOrEqual(1);
    expect(brief.conflicts[0].severity).toBe("high");
    expect(brief.conflicts[0].sourceA.verificationStatus).toBe("verified");
    expect(brief.conflicts[0].sourceB.verificationStatus).toBe("verified");
    expect(brief.familyReported.tag).toBe("Family reported");
    expect(brief.questions.length).toBeGreaterThanOrEqual(1);
  });

  it("keeps blank intake fields as Information missing and smudged doses as Unreadable in Case B", () => {
    const extraction = buildFallbackExtraction({
      pages: CASE_B_PAGES,
      photos: [],
      familyTextNote: "",
      visitPurpose: "Specialist Follow-up",
    });

    const brief = runDeterministicVerification({
      extraction,
      pages: CASE_B_PAGES,
      visitPurpose: "Specialist Follow-up",
      familyTextNote: "",
      analysisMode: "fallback",
    });

    expect(brief.status).toBe("ok");
    expect(brief.missingFields.some((m) => m.label === "Information missing")).toBe(true);
    expect(brief.unreadableItems.some((u) => u.label === "Unreadable")).toBe(true);
    expect(
      brief.allergies.some((a) => a.displayLabel === "Information missing"),
    ).toBe(true);
  });

  it("flags hallucinated or unmatched quotes as source_needs_checking", () => {
    const status = verifyQuoteAgainstPages(
      "Aspirin 325 mg twice daily",
      "doc-1",
      1,
      CASE_A_PAGES,
    );
    expect(status).toBe("source_needs_checking");
  });

  it("excludes out-of-topic non-medical PDFs while keeping valid clinical records", () => {
    const mixedPages: ExtractedPage[] = [
      ...CASE_A_PAGES,
      {
        fileId: "doc-offtopic",
        fileName: "Electric_Bill_Jan.pdf",
        category: "Other",
        pageNumber: 1,
        hasSelectableText: true,
        text: "Electricity Bill Invoice Receipt Amount Due Rs 1450 GST included.",
      },
    ];

    const extraction = buildFallbackExtraction({
      pages: mixedPages,
      photos: [],
      familyTextNote: "",
      visitPurpose: "General Consultation",
    });

    const brief = runDeterministicVerification({
      extraction,
      pages: mixedPages,
      visitPurpose: "General Consultation",
      familyTextNote: "",
      analysisMode: "fallback",
    });

    expect(brief.status).toBe("ok");
    expect(brief.clinicalDocuments).toHaveLength(2);
    expect(brief.excludedDocuments).toHaveLength(1);
    expect(brief.excludedDocuments[0].fileName).toBe("Electric_Bill_Jan.pdf");
  });

  it("blocks brief generation when all uploaded PDFs are out-of-topic non-medical files", () => {
    const nonMedicalPages: ExtractedPage[] = [
      {
        fileId: "doc-resume",
        fileName: "Software_Engineer_Resume.pdf",
        category: "Other",
        pageNumber: 1,
        hasSelectableText: true,
        text: "Curriculum Vitae Resume Experience React TypeScript B.Tech Syllabus.",
      },
    ];

    const extraction = buildFallbackExtraction({
      pages: nonMedicalPages,
      photos: [],
      familyTextNote: "",
      visitPurpose: "General Consultation",
    });

    const brief = runDeterministicVerification({
      extraction,
      pages: nonMedicalPages,
      visitPurpose: "General Consultation",
      familyTextNote: "",
      analysisMode: "fallback",
    });

    expect(brief.status).toBe("all_non_medical");
    expect(brief.questions).toHaveLength(0);
  });

  it("blocks combined brief generation when clinical records have conflicting patient IDs", () => {
    const extraction: RawGeminiExtraction = {
      documents: [
        {
          fileId: "doc-1",
          fileName: "Record_A.pdf",
          classification: "clinical",
          documentType: "Discharge Summary",
          reason: "Clinical record",
          patientName: "Rajesh Sharma",
          patientId: "MRN-104",
          documentDate: null,
        },
        {
          fileId: "doc-2",
          fileName: "Record_B.pdf",
          classification: "clinical",
          documentType: "Prescription",
          reason: "Clinical record",
          patientName: "Anita Verma",
          patientId: "MRN-999",
          documentDate: null,
        },
      ],
      allergies: [],
      medications: [],
      conflicts: [],
      missingFields: [],
      unreadableItems: [],
      caregiverSummary: { transcriptOrSummary: null, items: [] },
      questions: [],
    };

    const brief = runDeterministicVerification({
      extraction,
      pages: CASE_A_PAGES,
      visitPurpose: "Pre-Op Intake",
      familyTextNote: "",
      analysisMode: "gemini",
    });

    expect(brief.status).toBe("patient_id_mismatch");
    expect(brief.blockingReason).toContain("MRN-104");
    expect(brief.blockingReason).toContain("MRN-999");
  });

  it("prioritizes questions matching the selected VisitPurpose mode and caps default selection to 6", () => {
    const manyQuestions: RawGeminiExtraction["questions"] = Array.from(
      { length: 8 },
      (_, idx) => ({
        id: `q-${idx + 1}`,
        question:
          idx === 7
            ? "Pre-op clearance and anesthesia allergy check?"
            : `General note question ${idx + 1}`,
        focusRelevance: idx === 7 ? "Pre-Op Intake" : "General Consultation",
        priority: 2,
        reason: idx === 7 ? "Pre-op anesthesia clearance" : "Routine",
        fileId: "doc-1",
        fileName: "Discharge_Summary_2021.pdf",
        pageNumber: 1,
        quote: "Severe Penicillin allergy",
      }),
    );

    const extraction: RawGeminiExtraction = {
      documents: [
        {
          fileId: "doc-1",
          fileName: "Discharge_Summary_2021.pdf",
          classification: "clinical",
          documentType: "Discharge Summary",
          reason: "Clinical",
          patientName: "Rajesh Sharma",
          patientId: "MRN-104",
          documentDate: null,
        },
      ],
      allergies: [],
      medications: [],
      conflicts: [],
      missingFields: [],
      unreadableItems: [],
      caregiverSummary: { transcriptOrSummary: null, items: [] },
      questions: manyQuestions,
    };

    const brief = runDeterministicVerification({
      extraction,
      pages: CASE_A_PAGES,
      visitPurpose: "Pre-Op Intake",
      familyTextNote: "",
      analysisMode: "gemini",
    });

    expect(brief.questions[0].id).toBe("q-8");
    expect(brief.questions.filter((q) => q.selected)).toHaveLength(6);
  });
});
