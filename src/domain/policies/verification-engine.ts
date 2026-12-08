import type {
  ExtractedPage,
  PhotoPayload,
  RawGeminiExtraction,
  RuleBasedExtraction,
  VerifiedAllergy,
  VerifiedBrief,
  VerifiedConflict,
  VerifiedMedication,
  VerifiedMissingField,
  VerifiedQuestion,
  VerifiedSourceRef,
  VerifiedUnreadableItem,
  VisitPurpose,
} from "@/shared/schemas/carebrief.schema";
import { detectPatientMismatch } from "@/domain/policies/patient-mismatch";
import { createQuoteVerifier } from "@/domain/policies/quote-matcher";
import { findPossibleDuplicateIngredients } from "@/domain/policies/medication-ingredients";
import { MAX_A4_QUESTIONS } from "@/shared/limits";

export { buildFallbackExtraction } from "@/domain/policies/fallback-extractor";
export { detectPatientMismatch } from "@/domain/policies/patient-mismatch";
export {
  normalizeForMatch,
  verifyQuoteAgainstPages,
} from "@/domain/policies/quote-matcher";

const PURPOSE_KEYWORDS: Record<VisitPurpose, RegExp | null> = {
  "Medication Review":
    /(dose|mg|medication|drug|allergy|rx|tablet|penicillin|antibiotic)/,
  "Pre-Op Intake":
    /(allerg|missing|clearance|bleed|thinner|anesthesia|fasting|intake)/,
  "Specialist Follow-up":
    /(lab|scan|follow|specialist|discharge|progression|result)/,
  "General Consultation": null,
};

function scoreQuestionForPurpose(
  question: RawGeminiExtraction["questions"][number],
  visitPurpose: VisitPurpose,
): number {
  let score = 10 - question.priority * 2;
  if (question.focusRelevance === visitPurpose) {
    score += 5;
  }

  const pattern = PURPOSE_KEYWORDS[visitPurpose];
  if (!pattern) {
    return score + 1;
  }

  const text = `${question.question} ${question.reason}`.toLowerCase();
  return pattern.test(text) ? score + 4 : score;
}

/**
 * Runs deterministic safety, provenance, relevance, and mode-prioritization checks
 * over raw AI (or fallback) extraction output.
 */
export function runDeterministicVerification(params: {
  extraction: RawGeminiExtraction | RuleBasedExtraction;
  pages: ExtractedPage[];
  photos?: PhotoPayload[];
  visitPurpose: VisitPurpose;
  familyTextNote: string;
  analysisMode: "gemini" | "fallback";
  fallbackReason?: string;
}): VerifiedBrief {
  const {
    extraction,
    pages,
    photos = [],
    visitPurpose,
    familyTextNote,
    analysisMode,
    fallbackReason,
  } = params;

  const pdfIds = new Set(pages.map((page) => page.fileId));
  const pdfDocuments = extraction.documents.filter((doc) =>
    pdfIds.has(doc.fileId),
  );
  const clinicalDocs = pdfDocuments.filter(
    (doc) => doc.classification === "clinical",
  );
  const excludedDocs = pdfDocuments
    .filter((doc) => doc.classification === "non_medical")
    .map((doc) => ({
      fileId: doc.fileId,
      fileName: doc.fileName,
      reason: doc.reason || "Non-medical or out-of-topic document excluded.",
    }));

  const clinicalIds = new Set(clinicalDocs.map((d) => d.fileId));
  const clinicalPages = pages.filter((p) => clinicalIds.has(p.fileId));

  const trimmedNote = familyTextNote.trim() || null;
  const baseFamilyReported = {
    tag: "Family reported" as const,
    textNote: trimmedNote,
    voiceSummary: extraction.caregiverSummary.transcriptOrSummary,
    items: extraction.caregiverSummary.items,
  };

  if (clinicalDocs.length === 0) {
    return {
      analysisMode,
      fallbackReason,
      visitPurpose,
      generatedAt: new Date().toISOString(),
      status: "all_non_medical",
      blockingReason:
        "No clinical medical records were detected in the uploaded PDFs. Please upload discharge summaries, prescriptions, lab reports, or admission forms.",
      patientSummary: { name: null, identifier: null },
      clinicalDocuments: [],
      excludedDocuments: excludedDocs,
      allergies: [],
      medications: [],
      conflicts: [],
      missingFields: [],
      unreadableItems: [],
      familyReported: baseFamilyReported,
      questions: [],
      sourcePages: pages,
    };
  }

  const mismatchCheck = detectPatientMismatch(clinicalDocs);
  if (mismatchCheck.mismatch) {
    return {
      analysisMode,
      fallbackReason,
      visitPurpose,
      generatedAt: new Date().toISOString(),
      status: "patient_id_mismatch",
      blockingReason: mismatchCheck.reason,
      patientSummary: { name: null, identifier: null },
      clinicalDocuments: clinicalDocs.map((doc) => ({
        fileId: doc.fileId,
        fileName: doc.fileName,
        documentType: doc.documentType,
        patientName: doc.patientName,
        patientId: doc.patientId,
        documentDate: doc.documentDate,
      })),
      excludedDocuments: excludedDocs,
      allergies: [],
      medications: [],
      conflicts: [],
      missingFields: [],
      unreadableItems: [],
      familyReported: baseFamilyReported,
      questions: [],
      sourcePages: clinicalPages,
    };
  }

  const photoPages: ExtractedPage[] = photos
    .filter((photo) => !pdfIds.has(photo.id))
    .map((photo) => ({
      fileId: photo.id,
      fileName: photo.name,
      category: "Other",
      pageNumber: 1,
      text: "",
      hasSelectableText: false,
      imageDataUrl: photo.dataUrl,
    }));
  const sourcePages = [...clinicalPages, ...photoPages];
  const documentSourceIds = new Set(sourcePages.map((page) => page.fileId));
  const keepRef = (fileId: string) => documentSourceIds.has(fileId);
  const quoteVerifier = createQuoteVerifier(sourcePages);

  function verifiedSource(
    ref: {
      fileId: string;
      fileName: string;
      pageNumber: number;
      quote: string;
    },
    requiredTerms?: readonly string[],
  ): VerifiedSourceRef {
    const page = quoteVerifier.getPage(ref.fileId, ref.pageNumber);
    return {
      fileId: ref.fileId,
      fileName: page?.fileName ?? ref.fileName,
      pageNumber: ref.pageNumber,
      quote: ref.quote,
      verificationStatus: quoteVerifier.verify(
        ref.quote,
        ref.fileId,
        ref.pageNumber,
        requiredTerms,
      ),
    };
  }

  const allergies: VerifiedAllergy[] = extraction.allergies
    .filter((item) => keepRef(item.fileId))
    .map((item) => ({
      substance:
        item.status === "information_missing"
          ? "Allergy field"
          : item.substance,
      status: item.status,
      displayLabel:
        item.status === "information_missing"
          ? "Information missing"
          : item.status === "unreadable"
            ? "Unreadable"
            : item.status === "no_known_allergies"
              ? "No known allergies (explicitly stated)"
              : item.substance,
      reactionOrDetail: item.reactionOrDetail,
      source: verifiedSource(item),
    }));

  const medications: VerifiedMedication[] = extraction.medications
    .filter((item) => keepRef(item.fileId))
    .map((item) => {
      const reportsDose =
        item.status === "verified" ||
        (item.status === "rule_based_candidate" &&
          item.dose !== "Information missing" &&
          item.dose !== "See source");
      const source = verifiedSource(
        item,
        reportsDose ? [item.name, item.dose] : [item.name],
      );
      const needsReview = source.verificationStatus === "source_needs_checking";
      let dose = item.dose;
      if (item.status === "unreadable_dose") dose = "Unreadable";
      else if (item.status === "information_missing")
        dose = "Information missing";
      else if (needsReview) dose = "Check source";

      return {
        name: item.name,
        dose,
        frequency: needsReview ? "Check source" : item.frequency,
        status: item.status,
        source,
      };
    });

  const conflicts: VerifiedConflict[] = extraction.conflicts
    .filter((c) => keepRef(c.sourceA.fileId) && keepRef(c.sourceB.fileId))
    .map((c) => ({
      topic: c.topic,
      severity: c.severity,
      summary: c.summary,
      sourceA: verifiedSource(c.sourceA),
      sourceB: verifiedSource(c.sourceB),
    }));

  const confirmedAllergy = allergies.find(
    (a) => a.status === "confirmed_allergy",
  );
  const explicitNegativeAllergy = allergies.find(
    (a) => a.status === "no_known_allergies",
  );
  if (
    confirmedAllergy &&
    explicitNegativeAllergy &&
    !conflicts.some((c) => c.topic.toLowerCase().includes("allerg"))
  ) {
    conflicts.unshift({
      topic: `${confirmedAllergy.substance} Allergy Conflict`,
      severity: "high",
      summary: `${confirmedAllergy.source.fileName} documents ${confirmedAllergy.substance} allergy, while ${explicitNegativeAllergy.source.fileName} records No known allergies.`,
      sourceA: confirmedAllergy.source,
      sourceB: explicitNegativeAllergy.source,
    });
  }

  const missingFields: VerifiedMissingField[] = extraction.missingFields
    .filter((m) => keepRef(m.fileId))
    .map((m) => ({
      field: m.field,
      label: "Information missing",
      context: m.context,
      source: verifiedSource(m),
    }));

  const unreadableItems: VerifiedUnreadableItem[] = extraction.unreadableItems
    .filter((u) => keepRef(u.fileId))
    .map((u) => ({
      item: u.item,
      label: "Unreadable",
      reason: u.reason,
      source: verifiedSource(u),
    }));

  const sortedQuestions = [...extraction.questions]
    .filter(
      (q) =>
        keepRef(q.fileId) || q.fileId === "family" || q.fileId === "caregiver",
    )
    .sort(
      (a, b) =>
        scoreQuestionForPurpose(b, visitPurpose) -
        scoreQuestionForPurpose(a, visitPurpose),
    );

  const questions: VerifiedQuestion[] = sortedQuestions.map((q, index) => ({
    id: q.id || `q-${index + 1}`,
    question: q.question,
    focusRelevance: q.focusRelevance,
    priority: q.priority,
    reason: q.reason,
    selected: index < MAX_A4_QUESTIONS,
    source: verifiedSource(q),
  }));

  return {
    analysisMode,
    fallbackReason,
    visitPurpose,
    generatedAt: new Date().toISOString(),
    status: "ok",
    patientSummary: {
      name: clinicalDocs.find((d) => d.patientName)?.patientName ?? null,
      identifier: clinicalDocs.find((d) => d.patientId)?.patientId ?? null,
    },
    clinicalDocuments: clinicalDocs.map((doc) => ({
      fileId: doc.fileId,
      fileName: doc.fileName,
      documentType: doc.documentType,
      patientName: doc.patientName,
      patientId: doc.patientId,
      documentDate: doc.documentDate,
    })),
    excludedDocuments: excludedDocs,
    allergies,
    medications,
    possibleDuplicates: findPossibleDuplicateIngredients(
      medications,
      clinicalPages,
    ),
    conflicts,
    missingFields,
    unreadableItems,
    familyReported: baseFamilyReported,
    questions,
    sourcePages,
  };
}
