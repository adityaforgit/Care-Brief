import { describe, expect, it } from "vitest";
import { buildChatBriefContext } from "@/shared/schemas/carebrief.schema";
import type {
  ExtractedPage,
  RawGeminiExtraction,
} from "@/shared/schemas/carebrief.schema";
import {
  buildFallbackExtraction,
  runDeterministicVerification,
  verifyQuoteAgainstPages,
} from "@/domain/policies/verification-engine";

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
    expect(
      brief.missingFields.map((m) => [m.field, m.label, m.source.quote]),
    ).toEqual([
      ["Drug Allergies", "Information missing", "Allergies: [Blank]"],
      [
        "Current Medications",
        "Information missing",
        "Current Medications: [Blank]",
      ],
    ]);
    expect(brief.unreadableItems.some((u) => u.label === "Unreadable")).toBe(
      true,
    );
    expect(
      brief.allergies.some((a) => a.displayLabel === "Information missing"),
    ).toBe(true);
  });

  it("preserves fractional doses and keeps an unlabeled frequency missing", () => {
    const pages = [
      {
        ...CASE_A_PAGES[0],
        text: "Patient: Example Patient\nMRN: DEMO-104\nRx: Example Drug 2.5 mg\nRx: Penicillin 250 mg once daily",
      },
    ];
    const extraction = buildFallbackExtraction({
      pages,
      photos: [],
      familyTextNote: "",
      visitPurpose: "Medication Review",
    });

    expect(extraction.documents[0].patientName).toBe("Example Patient");
    expect(extraction.allergies).toEqual([]);
    expect(extraction.medications[0]).toMatchObject({
      name: "Example Drug",
      dose: "2.5 mg",
      frequency: "Information missing",
    });
  });

  it("blocks same-surname patients with different given names when IDs are unavailable", () => {
    const pages = CASE_A_PAGES.map((page, index) => ({
      ...page,
      text: page.text
        .replace("Rajesh Sharma", index ? "Rahul Sharma" : "Rajesh Sharma")
        .replace(/MRN:.*\n/, ""),
    }));
    const input = {
      pages,
      photos: [],
      familyTextNote: "",
      visitPurpose: "General Consultation" as const,
    };
    const brief = runDeterministicVerification({
      ...input,
      extraction: buildFallbackExtraction(input),
      analysisMode: "fallback",
    });

    expect(brief.status).toBe("patient_id_mismatch");
  });

  it("preserves a photo as the source for a fallback photo question", () => {
    const photo = {
      id: "photo-note",
      name: "record.png",
      category: "Report Photo" as const,
      dataUrl: "data:image/png;base64,iVBORw0KGgo=",
    };
    const input = {
      pages: CASE_A_PAGES,
      photos: [photo],
      familyTextNote: "",
      visitPurpose: "General Consultation" as const,
    };
    const brief = runDeterministicVerification({
      ...input,
      extraction: buildFallbackExtraction(input),
      analysisMode: "fallback",
    });

    expect(
      brief.sourcePages.find((page) => page.fileId === photo.id)?.imageDataUrl,
    ).toBe(photo.dataUrl);
    expect(
      brief.questions.find((q) => q.id === "photos-review")?.source,
    ).toMatchObject({
      fileId: photo.id,
      fileName: photo.name,
      verificationStatus: "image_derived",
    });
  });

  it("keeps a recombined medication quotation and a scan without a preview unverified", () => {
    const page = {
      ...CASE_A_PAGES[0],
      text: "Example Drug 5 mg once daily\nOther Drug 10 mg once daily",
    };

    expect(
      verifyQuoteAgainstPages("Example Drug 10 mg once daily", page.fileId, 1, [
        page,
      ]),
    ).toBe("source_needs_checking");
    expect(
      verifyQuoteAgainstPages("Example Drug 5 mg", page.fileId, 1, [
        { ...page, text: "", hasSelectableText: false },
      ]),
    ).toBe("source_needs_checking");
    expect(
      verifyQuoteAgainstPages("penicillin allergy", page.fileId, 1, [
        { ...page, text: "No evidence of penicillin allergy" },
      ]),
    ).toBe("source_needs_checking");
  });

  it("withholds a dose missing from the cited quote even when the quote matches the page", () => {
    const input = {
      pages: CASE_A_PAGES,
      photos: [],
      familyTextNote: "",
      visitPurpose: "Medication Review" as const,
    };
    const fallback = buildFallbackExtraction(input);
    const reported = {
      ...fallback.medications[0],
      status: "verified" as const,
    };
    const extraction = {
      ...fallback,
      medications: [reported, { ...reported, dose: "40 mg" }],
    };

    const brief = runDeterministicVerification({
      ...input,
      extraction,
      analysisMode: "gemini",
    });

    expect(brief.medications[0]).toMatchObject({
      dose: "20 mg",
      source: { verificationStatus: "verified" },
    });
    expect(brief.medications[1]).toMatchObject({
      dose: "Check source",
      source: { verificationStatus: "source_needs_checking" },
    });
    expect(
      buildChatBriefContext(brief).medications.map(
        (medication) => medication.dose,
      ),
    ).toEqual(["20 mg"]);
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

  it("flags dose or unit changes (5 mg -> 10 mg, 5 mg -> 5 mcg) as source_needs_checking", () => {
    const pages: ExtractedPage[] = [
      {
        fileId: "doc-rx",
        fileName: "Outpatient_Rx.pdf",
        category: "Prescription",
        pageNumber: 1,
        hasSelectableText: true,
        text: "Patient: Rajesh Sharma\nRx: Amlodipine 5 mg once daily in the evening.",
      },
    ];

    expect(
      verifyQuoteAgainstPages(
        "Amlodipine 10 mg once daily in the evening",
        "doc-rx",
        1,
        pages,
      ),
    ).toBe("source_needs_checking");

    expect(
      verifyQuoteAgainstPages(
        "Amlodipine 5 mcg once daily in the evening",
        "doc-rx",
        1,
        pages,
      ),
    ).toBe("source_needs_checking");

    expect(
      verifyQuoteAgainstPages(
        "Amlodipine 5 mg once daily in the evening",
        "doc-rx",
        1,
        pages,
      ),
    ).toBe("verified");
  });

  it("flags negation flips (No known drug allergies -> Known drug allergies) as source_needs_checking", () => {
    const pagesWithNo: ExtractedPage[] = [
      {
        fileId: "doc-adm",
        fileName: "Admission_Form.pdf",
        category: "Admission Form",
        pageNumber: 1,
        hasSelectableText: true,
        text: "Patient: Rajesh Sharma\nAllergies: No known drug allergies.",
      },
    ];

    expect(
      verifyQuoteAgainstPages(
        "Known drug allergies",
        "doc-adm",
        1,
        pagesWithNo,
      ),
    ).toBe("source_needs_checking");

    const pagesWithoutNo: ExtractedPage[] = [
      {
        fileId: "doc-adm-2",
        fileName: "Admission_Form_2.pdf",
        category: "Admission Form",
        pageNumber: 1,
        hasSelectableText: true,
        text: "Patient: Rajesh Sharma\nKnown drug allergies: Penicillin hives.",
      },
    ];

    expect(
      verifyQuoteAgainstPages(
        "No known drug allergies",
        "doc-adm-2",
        1,
        pagesWithoutNo,
      ),
    ).toBe("source_needs_checking");
  });

  it("flags out-of-range page citations (page 9 on a 1-page PDF) as source_needs_checking", () => {
    const onePagePdf: ExtractedPage[] = [
      {
        fileId: "doc-single",
        fileName: "Single_Page_Discharge.pdf",
        category: "Discharge Summary",
        pageNumber: 1,
        hasSelectableText: true,
        text: "Patient: Rajesh Sharma\nAllergies: Severe Penicillin allergy.",
      },
    ];

    expect(
      verifyQuoteAgainstPages(
        "Severe Penicillin allergy",
        "doc-single",
        9,
        onePagePdf,
      ),
    ).toBe("source_needs_checking");
  });
});
