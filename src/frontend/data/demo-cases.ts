import type {
  ChatBriefContext,
  ExtractedPage,
  VisitPurpose,
} from "@/shared/schemas/carebrief.schema";

export type DemoCaseId = "A" | "B";

export interface DemoFinding {
  id: string;
  severity: "conflict" | "missing" | "unreadable" | "family";
  badge: string;
  summary: string;
  citation: string;
  question: string;
}

export interface DemoDocument {
  name: string;
  date: string;
  excerpt: string;
}

export interface DemoCase {
  id: DemoCaseId;
  tabLabel: string;
  title: string;
  visitFocus: VisitPurpose;
  familyNote: string;
  documents: DemoDocument[];
  findings: DemoFinding[];
  samplePages: ExtractedPage[];
}

export const DEMO_CASES: Record<DemoCaseId, DemoCase> = {
  A: {
    id: "A",
    tabLabel: "Case A · Allergy Conflict",
    title: "Penicillin Allergy Contradiction",
    visitFocus: "Medication Review",
    familyNote:
      "Dad broke out in hives after an antibiotic in 2021, though the new form says no allergies.",
    documents: [
      {
        name: "Discharge_Summary_2021.pdf",
        date: "Nov 2021",
        excerpt:
          "Allergies: Severe Penicillin allergy (hives observed on ward).",
      },
      {
        name: "Clinic_Admission_Form_2025.pdf",
        date: "Feb 2025",
        excerpt: "Known Drug Allergies: No known allergies.",
      },
    ],
    findings: [
      {
        id: "a-conflict",
        severity: "conflict",
        badge: "Conflict",
        summary:
          "2021 discharge summary lists severe Penicillin allergy, while 2025 form states no known allergies.",
        citation:
          "Discharge_Summary_2021.pdf p. 1 · Admission_Form_2025.pdf p. 1",
        question:
          "Should Penicillin remain flagged as an active severe allergy despite the 2025 intake entry?",
      },
      {
        id: "a-family",
        severity: "family",
        badge: "Family Note",
        summary:
          "Caregiver recalls past antibiotic hives and wants safe alternatives confirmed.",
        citation: "Caregiver note",
        question:
          "Which alternative antibiotic classes are safest to note in the chart?",
      },
    ],
    samplePages: [
      {
        fileId: "demo-a-doc-1",
        fileName: "Discharge_Summary_2021.pdf",
        category: "Discharge Summary",
        pageNumber: 1,
        hasSelectableText: true,
        text: [
          "Patient: Rajesh Sharma",
          "MRN: MRN-DEMO-104",
          "Date: 14 Nov 2021",
          "Allergies: Severe Penicillin allergy (hives observed on ward).",
          "Medications: Atorvastatin 20 mg once daily.",
        ].join("\n"),
      },
      {
        fileId: "demo-a-doc-2",
        fileName: "Clinic_Admission_Form_2025.pdf",
        category: "Admission Form",
        pageNumber: 1,
        hasSelectableText: true,
        text: [
          "Patient Name: Rajesh Sharma",
          "MRN: MRN-DEMO-104",
          "Date: 02 Feb 2025",
          "Known Drug Allergies: No known allergies.",
        ].join("\n"),
      },
    ],
  },
  B: {
    id: "B",
    tabLabel: "Case B · Missing & Unreadable",
    title: "Blank Intake Fields & Smudged Dose",
    visitFocus: "Specialist Follow-up",
    familyNote:
      "The evening blood pressure tablet strength is smudged on the handwritten prescription.",
    documents: [
      {
        name: "Outpatient_Rx_Smudged.pdf",
        date: "Jan 2025",
        excerpt: "Amlodipine [smudged mg] once daily in the evening.",
      },
      {
        name: "Intake_Checklist_2025.pdf",
        date: "Jan 2025",
        excerpt: "Drug Allergies: [Blank] · Current Medications: [Blank]",
      },
    ],
    findings: [
      {
        id: "b-missing",
        severity: "missing",
        badge: "Information missing",
        summary:
          "Allergy and medication fields were left blank on intake—flagged as missing rather than 'none'.",
        citation: "Intake_Checklist_2025.pdf p. 1",
        question:
          "Can we confirm drug allergies and daily medications today to complete the blank intake fields?",
      },
      {
        id: "b-unreadable",
        severity: "unreadable",
        badge: "Unreadable dose",
        summary:
          "Smudged Amlodipine strength cannot be read safely and is never guessed.",
        citation: "Outpatient_Rx_Smudged.pdf p. 1",
        question: "Can you confirm the prescribed evening amlodipine strength?",
      },
    ],
    samplePages: [
      {
        fileId: "demo-b-doc-1",
        fileName: "Outpatient_Rx_Smudged.pdf",
        category: "Prescription",
        pageNumber: 1,
        hasSelectableText: true,
        text: [
          "Patient: Meera Sen",
          "MRN: MRN-DEMO-209",
          "Date: 19 Jan 2025",
          "Rx: Amlodipine [smudged/illegible mg] once daily in the evening.",
        ].join("\n"),
      },
      {
        fileId: "demo-b-doc-2",
        fileName: "Intake_Checklist_2025.pdf",
        category: "Admission Form",
        pageNumber: 1,
        hasSelectableText: true,
        text: [
          "Patient: Meera Sen",
          "MRN: MRN-DEMO-209",
          "Date: 28 Jan 2025",
          "Drug Allergies: [Blank]",
          "Current Medications: [Blank]",
        ].join("\n"),
      },
    ],
  },
};

export function buildDemoChatContext(current: DemoCase): ChatBriefContext {
  return {
    visitPurpose: current.visitFocus,
    documentNames: current.documents.map((d) => d.name),
    excludedNames: [],
    allergies: [],
    medications: [],
    conflicts: current.findings
      .filter((f) => f.severity === "conflict")
      .map((f) => ({
        topic: current.title,
        summary: f.summary,
        citation: f.citation,
      })),
    missingFields: current.findings
      .filter((f) => f.severity === "missing")
      .map((f) => ({ field: f.badge, citation: f.citation })),
    unreadableItems: current.findings
      .filter((f) => f.severity === "unreadable")
      .map((f) => ({ item: f.badge, citation: f.citation })),
    familyNote: current.familyNote,
    questions: current.findings.map((f) => f.question),
  };
}
