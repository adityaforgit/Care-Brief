import { z } from "zod";
import { MAX_ANALYSIS_PAGES, MAX_ANALYSIS_PHOTOS } from "@/shared/limits";
import {
  isSafeAudioDataUrl,
  isSafeImageDataUrl,
} from "@/shared/security/file-validation";

export const VISIT_PURPOSES = [
  "General Consultation",
  "Specialist Follow-up",
  "Medication Review",
  "Pre-Op Intake",
] as const;

export const VisitPurposeSchema = z.enum(VISIT_PURPOSES);
export type VisitPurpose = z.infer<typeof VisitPurposeSchema>;

export const PDF_CATEGORIES = [
  "Discharge Summary",
  "Prescription",
  "Lab Report",
  "Admission Form",
  "Other",
] as const;

export const PdfCategorySchema = z.enum(PDF_CATEGORIES);
export type PdfCategory = z.infer<typeof PdfCategorySchema>;

export const PHOTO_CATEGORIES = [
  "Handwritten Rx",
  "Pill Bottle",
  "Report Photo",
  "Other",
] as const;

export const PhotoCategorySchema = z.enum(PHOTO_CATEGORIES);
export type PhotoCategory = z.infer<typeof PhotoCategorySchema>;

const RecordSourceIdSchema = z
  .string()
  .min(1)
  .refine(
    (id) => id !== "family" && id !== "caregiver",
    "Choose a source ID that is distinct from caregiver notes.",
  );

export const ExtractedPageSchema = z.object({
  fileId: RecordSourceIdSchema,
  fileName: z.string().min(1),
  category: PdfCategorySchema,
  pageNumber: z.number().int().min(1),
  text: z.string(),
  hasSelectableText: z.boolean(),
  imageDataUrl: z
    .string()
    .refine(isSafeImageDataUrl, "Invalid scanned page image data URL.")
    .optional(),
});

export type ExtractedPage = z.infer<typeof ExtractedPageSchema>;

export const PhotoPayloadSchema = z.object({
  id: RecordSourceIdSchema,
  name: z.string().min(1),
  category: PhotoCategorySchema,
  dataUrl: z
    .string()
    .min(1)
    .refine(isSafeImageDataUrl, "Unsupported or oversized image payload."),
});

export type PhotoPayload = z.infer<typeof PhotoPayloadSchema>;

export const AnalyzeRequestSchema = z
  .object({
    visitPurpose: VisitPurposeSchema,
    consentConfirmed: z.boolean(),
    pages: z.array(ExtractedPageSchema).min(1).max(MAX_ANALYSIS_PAGES),
    photos: z.array(PhotoPayloadSchema).max(MAX_ANALYSIS_PHOTOS).default([]),
    familyTextNote: z.string().max(4000).default(""),
    voiceAudioDataUrl: z
      .string()
      .refine(isSafeAudioDataUrl, "Unsupported or oversized audio payload.")
      .optional(),
  })
  .superRefine(({ pages, photos }, ctx) => {
    const pdfs = new Map<
      string,
      { fileName: string; category: PdfCategory; pageNumbers: Set<number> }
    >();
    pages.forEach((page, index) => {
      const pdf = pdfs.get(page.fileId);
      if (!pdf) {
        pdfs.set(page.fileId, {
          fileName: page.fileName,
          category: page.category,
          pageNumbers: new Set([page.pageNumber]),
        });
        return;
      }
      if (pdf.fileName !== page.fileName || pdf.category !== page.category) {
        ctx.addIssue({
          code: "custom",
          path: ["pages", index, "fileId"],
          message: "A PDF source ID must refer to one file name and category.",
        });
      }
      if (pdf.pageNumbers.has(page.pageNumber)) {
        ctx.addIssue({
          code: "custom",
          path: ["pages", index, "pageNumber"],
          message: "Each cited page number must be unique within a PDF.",
        });
      }
      pdf.pageNumbers.add(page.pageNumber);
    });

    const photoIds = new Set<string>();
    photos.forEach((photo, index) => {
      if (pdfs.has(photo.id) || photoIds.has(photo.id)) {
        ctx.addIssue({
          code: "custom",
          path: ["photos", index, "id"],
          message: "Each photo must have its own source ID.",
        });
      }
      photoIds.add(photo.id);
    });
  });

export type AnalyzeRequest = z.infer<typeof AnalyzeRequestSchema>;

const SourceRefSchema = z.object({
  fileId: z.string(),
  fileName: z.string(),
  pageNumber: z.number().int().min(1),
  quote: z.string(),
});

export const RawGeminiExtractionSchema = z.object({
  documents: z.array(
    z.object({
      fileId: z.string(),
      fileName: z.string(),
      classification: z.enum(["clinical", "non_medical"]),
      documentType: z.string(),
      reason: z.string(),
      patientName: z.string().nullable(),
      patientId: z.string().nullable(),
      documentDate: z.string().nullable(),
    }),
  ),
  allergies: z.array(
    z.object({
      substance: z.string(),
      status: z.enum([
        "confirmed_allergy",
        "no_known_allergies",
        "information_missing",
        "unreadable",
      ]),
      reactionOrDetail: z.string().nullable(),
      fileId: z.string(),
      fileName: z.string(),
      pageNumber: z.number().int().min(1),
      quote: z.string(),
    }),
  ),
  medications: z.array(
    z.object({
      name: z.string(),
      dose: z.string(),
      frequency: z.string(),
      status: z.enum(["verified", "unreadable_dose", "information_missing"]),
      fileId: z.string(),
      fileName: z.string(),
      pageNumber: z.number().int().min(1),
      quote: z.string(),
    }),
  ),
  conflicts: z.array(
    z.object({
      topic: z.string(),
      severity: z.enum(["high", "medium"]),
      summary: z.string(),
      sourceA: SourceRefSchema,
      sourceB: SourceRefSchema,
    }),
  ),
  missingFields: z.array(
    z.object({
      field: z.string(),
      context: z.string(),
      fileId: z.string(),
      fileName: z.string(),
      pageNumber: z.number().int().min(1),
      quote: z.string(),
    }),
  ),
  unreadableItems: z.array(
    z.object({
      item: z.string(),
      reason: z.string(),
      fileId: z.string(),
      fileName: z.string(),
      pageNumber: z.number().int().min(1),
      quote: z.string(),
    }),
  ),
  caregiverSummary: z.object({
    transcriptOrSummary: z.string().nullable(),
    items: z.array(
      z.object({
        point: z.string(),
        category: z.enum(["allergy", "medication", "symptom", "question"]),
      }),
    ),
  }),
  questions: z.array(
    z.object({
      id: z.string(),
      question: z.string(),
      focusRelevance: VisitPurposeSchema,
      priority: z.number().int().min(1).max(3),
      reason: z.string(),
      fileId: z.string(),
      fileName: z.string(),
      pageNumber: z.number().int().min(1),
      quote: z.string(),
    }),
  ),
});

export type RawGeminiExtraction = z.infer<typeof RawGeminiExtractionSchema>;
export type RuleBasedExtraction = Omit<RawGeminiExtraction, "medications"> & {
  medications: Array<
    Omit<RawGeminiExtraction["medications"][number], "status"> & {
      status: "rule_based_candidate";
    }
  >;
};

export type QuoteVerificationStatus =
  "verified" | "source_needs_checking" | "image_derived" | "family_reported";

export interface VerifiedSourceRef {
  fileId: string;
  fileName: string;
  pageNumber: number;
  quote: string;
  verificationStatus: QuoteVerificationStatus;
}

export interface VerifiedAllergy {
  substance: string;
  status:
    | "confirmed_allergy"
    | "no_known_allergies"
    | "information_missing"
    | "unreadable";
  displayLabel: string;
  reactionOrDetail: string | null;
  source: VerifiedSourceRef;
}

export interface VerifiedMedication {
  name: string;
  dose: string;
  frequency: string;
  status:
    | "verified"
    | "unreadable_dose"
    | "information_missing"
    | "rule_based_candidate";
  source: VerifiedSourceRef;
}

export interface VerifiedConflict {
  topic: string;
  severity: "high" | "medium";
  summary: string;
  sourceA: VerifiedSourceRef;
  sourceB: VerifiedSourceRef;
}

export interface PossibleDuplicateIngredient {
  ingredient: string;
  entries: Array<{ name: string; source: VerifiedSourceRef }>;
  question: string;
}

export interface VerifiedMissingField {
  field: string;
  label: "Information missing";
  context: string;
  source: VerifiedSourceRef;
}

export interface VerifiedUnreadableItem {
  item: string;
  label: "Unreadable";
  reason: string;
  source: VerifiedSourceRef;
}

export interface VerifiedQuestion {
  id: string;
  question: string;
  focusRelevance: VisitPurpose;
  priority: number;
  reason: string;
  selected: boolean;
  source: VerifiedSourceRef;
}

export interface VerifiedBrief {
  analysisMode: "gemini" | "fallback";
  fallbackReason?: string;
  reviewNotices?: string[];
  visitPurpose: VisitPurpose;
  generatedAt: string;
  status: "ok" | "all_non_medical" | "patient_id_mismatch";
  blockingReason?: string;
  patientSummary: {
    name: string | null;
    identifier: string | null;
  };
  clinicalDocuments: Array<{
    fileId: string;
    fileName: string;
    documentType: string;
    patientName: string | null;
    patientId: string | null;
    documentDate: string | null;
  }>;
  excludedDocuments: Array<{
    fileId: string;
    fileName: string;
    reason: string;
  }>;
  allergies: VerifiedAllergy[];
  medications: VerifiedMedication[];
  possibleDuplicates?: PossibleDuplicateIngredient[];
  conflicts: VerifiedConflict[];
  missingFields: VerifiedMissingField[];
  unreadableItems: VerifiedUnreadableItem[];
  familyReported: {
    tag: "Family reported";
    textNote: string | null;
    voiceSummary: string | null;
    items: Array<{ point: string; category: string }>;
  };
  questions: VerifiedQuestion[];
  sourcePages: ExtractedPage[];
}

/**
 * Produces a Gemini-compatible JSON Schema from RawGeminiExtractionSchema
 * by stripping the top-level $schema URI rejected by responseJsonSchema.
 */
export function getGeminiResponseJsonSchema(): Record<string, unknown> {
  const fullSchema = z.toJSONSchema(RawGeminiExtractionSchema) as Record<
    string,
    unknown
  >;
  const { $schema: _omit, ...rest } = fullSchema;
  void _omit;
  return rest;
}

export const ChatMessageSchema = z.object({
  id: z.string().min(1),
  role: z.enum(["user", "assistant"]),
  content: z.string().min(1).max(3000),
});

export type ChatMessage = z.infer<typeof ChatMessageSchema>;

export const ChatBriefContextSchema = z.object({
  visitPurpose: VisitPurposeSchema,
  documentNames: z.array(z.string()),
  excludedNames: z.array(z.string()),
  allergies: z.array(
    z.object({
      label: z.string(),
      citation: z.string(),
    }),
  ),
  medications: z.array(
    z.object({
      name: z.string(),
      dose: z.string(),
      frequency: z.string(),
      citation: z.string(),
    }),
  ),
  conflicts: z.array(
    z.object({
      topic: z.string(),
      summary: z.string(),
      citation: z.string(),
    }),
  ),
  missingFields: z.array(
    z.object({
      field: z.string(),
      citation: z.string(),
    }),
  ),
  unreadableItems: z.array(
    z.object({
      item: z.string(),
      citation: z.string(),
    }),
  ),
  familyNote: z.string().nullable(),
  questions: z.array(z.string()),
});

export type ChatBriefContext = z.infer<typeof ChatBriefContextSchema>;

export const ChatRequestSchema = z.object({
  messages: z
    .array(ChatMessageSchema)
    .min(1)
    .max(20)
    .refine(
      (messages) => messages.at(-1)?.role === "user",
      "End the conversation with a user message.",
    ),
  visitPurpose: VisitPurposeSchema,
  briefContext: ChatBriefContextSchema.nullable().optional(),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export interface ChatResponse {
  reply: string;
  mode: "gemini" | "fallback";
  suggestedQuestion?: string | null;
}

/**
 * Extracts a compact, PII-minimal brief summary safe to send to /api/chat.
 */
export function buildChatBriefContext(brief: VerifiedBrief): ChatBriefContext {
  return {
    visitPurpose: brief.visitPurpose,
    documentNames: brief.clinicalDocuments.map((d) => d.fileName),
    excludedNames: brief.excludedDocuments.map((d) => d.fileName),
    allergies: brief.allergies.map((a) => ({
      label: a.displayLabel,
      citation: `${a.source.fileName} p.${a.source.pageNumber}`,
    })),
    medications: brief.medications
      .filter(
        (m) =>
          m.status !== "rule_based_candidate" &&
          m.source.verificationStatus === "verified",
      )
      .map((m) => ({
        name: m.name,
        dose: m.dose,
        frequency: m.frequency,
        citation: `${m.source.fileName} p.${m.source.pageNumber}`,
      })),
    conflicts: brief.conflicts.map((c) => ({
      topic: c.topic,
      summary: c.summary,
      citation: `${c.sourceA.fileName} p.${c.sourceA.pageNumber} vs ${c.sourceB.fileName} p.${c.sourceB.pageNumber}`,
    })),
    missingFields: brief.missingFields.map((m) => ({
      field: m.field,
      citation: `${m.source.fileName} p.${m.source.pageNumber}`,
    })),
    unreadableItems: brief.unreadableItems.map((u) => ({
      item: u.item,
      citation: `${u.source.fileName} p.${u.source.pageNumber}`,
    })),
    familyNote:
      brief.familyReported.textNote || brief.familyReported.voiceSummary,
    questions: brief.questions.map((q) => q.question),
  };
}
