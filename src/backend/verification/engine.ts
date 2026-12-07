import type {
  ExtractedPage,
  PhotoPayload,
  QuoteVerificationStatus,
  RawGeminiExtraction,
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

const MAX_DEFAULT_A4_QUESTIONS = 6;

const CLINICAL_KEYWORDS = [
  "patient",
  "diagnosis",
  "discharge",
  "prescription",
  "rx",
  "allerg",
  "medication",
  "dose",
  "mg",
  "tablet",
  "capsule",
  "clinic",
  "hospital",
  "doctor",
  "dr.",
  "lab",
  "blood",
  "bp",
  "admission",
  "follow-up",
  "follow up",
  "mrn",
  "symptoms",
  "vital",
];

const NON_MEDICAL_KEYWORDS = [
  "invoice",
  "receipt",
  "gst",
  "curriculum vitae",
  "resume",
  "experience",
  "syllabus",
  "assignment",
  "electricity bill",
  "boarding pass",
  "bank statement",
];

const NEGATION_TOKENS = new Set([
  "no",
  "not",
  "none",
  "nil",
  "never",
  "without",
  "denies",
  "denied",
  "negative",
  "absent",
]);

const CLINICAL_UNIT_TOKENS = new Set([
  "mg",
  "mcg",
  "ug",
  "g",
  "kg",
  "ml",
  "l",
  "dl",
  "iu",
  "u",
  "meq",
  "mmol",
  "tablet",
  "tablets",
  "tab",
  "capsule",
  "capsules",
  "cap",
  "drop",
  "drops",
  "puff",
  "puffs",
]);

/**
 * Normalizes text for resilient token and boundary matching against PDF.js output.
 */
export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/(\d)(mg|mcg|ug|g|kg|ml|dl|iu|meq|mmol)\b/g, "$1 $2")
    .replace(/[^a-z0-9.\s/-]/g, " ")
    .replace(/(^|[^0-9])\.+|\.+([^0-9]|$)/g, "$1 $2")
    .replace(/\s+/g, " ")
    .trim();
}

function hasContiguousTokenMatch(
  pageTokens: string[],
  quoteTokens: string[],
): boolean {
  if (quoteTokens.length === 0 || quoteTokens.length > pageTokens.length) {
    return false;
  }

  for (let i = 0; i <= pageTokens.length - quoteTokens.length; i++) {
    let allMatch = true;
    for (let j = 0; j < quoteTokens.length; j++) {
      if (pageTokens[i + j] !== quoteTokens[j]) {
        allMatch = false;
        break;
      }
    }
    if (!allMatch) continue;

    // Reject a positive/truncated quote if immediately preceded by a negation word
    const prevToken = i > 0 ? pageTokens[i - 1] : null;
    if (
      prevToken &&
      NEGATION_TOKENS.has(prevToken) &&
      !NEGATION_TOKENS.has(quoteTokens[0])
    ) {
      continue;
    }

    return true;
  }

  return false;
}

/**
 * Cross-checks an extracted quote against the exact cited page from PDF.js output.
 */
export function verifyQuoteAgainstPages(
  quote: string,
  fileId: string,
  pageNumber: number,
  pages: ExtractedPage[],
): QuoteVerificationStatus {
  if (fileId === "family" || fileId === "caregiver") {
    return "family_reported";
  }

  // Must match the exact cited page; never fall back to a different page number
  const page = pages.find(
    (p) => p.fileId === fileId && p.pageNumber === pageNumber,
  );

  if (!page) {
    return "source_needs_checking";
  }

  if (!page.hasSelectableText) {
    return "image_derived";
  }

  const normalizedQuote = normalizeForMatch(quote);
  const normalizedPage = normalizeForMatch(page.text);

  if (!normalizedQuote) {
    return "source_needs_checking";
  }

  const quoteTokens = normalizedQuote.split(" ").filter(Boolean);
  const pageTokens = normalizedPage.split(" ").filter(Boolean);
  const pageTokenSet = new Set(pageTokens);

  // Every numeric value, clinical unit, and negation token in the quote must match on the page
  for (const token of quoteTokens) {
    const isCritical =
      /\d/.test(token) ||
      CLINICAL_UNIT_TOKENS.has(token) ||
      NEGATION_TOKENS.has(token);
    if (isCritical && !pageTokenSet.has(token)) {
      return "source_needs_checking";
    }
  }

  if (hasContiguousTokenMatch(pageTokens, quoteTokens)) {
    return "verified";
  }

  // Fallback whole-token overlap check for minor PDF line-wrap differences
  if (quoteTokens.length >= 3) {
    const quoteHasNegation = quoteTokens.some((t) => NEGATION_TOKENS.has(t));
    if (!quoteHasNegation) {
      const firstIdx = pageTokens.indexOf(quoteTokens[0]);
      if (firstIdx > 0 && NEGATION_TOKENS.has(pageTokens[firstIdx - 1])) {
        return "source_needs_checking";
      }
    }

    const matched = quoteTokens.filter((token) =>
      pageTokenSet.has(token),
    ).length;
    if (matched / quoteTokens.length >= 0.85) {
      return "verified";
    }
  }

  return "source_needs_checking";
}

function buildVerifiedSourceRef(
  ref: { fileId: string; fileName: string; pageNumber: number; quote: string },
  pages: ExtractedPage[],
): VerifiedSourceRef {
  return {
    fileId: ref.fileId,
    fileName: ref.fileName,
    pageNumber: ref.pageNumber,
    quote: ref.quote,
    verificationStatus: verifyQuoteAgainstPages(
      ref.quote,
      ref.fileId,
      ref.pageNumber,
      pages,
    ),
  };
}

function normalizePatientName(name: string | null): string {
  if (!name) return "";
  return name
    .toLowerCase()
    .replace(/\b(mr|mrs|ms|miss|dr|smt|shri)\.?\b/g, "")
    .replace(/[^a-z\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizePatientId(id: string | null): string {
  if (!id) return "";
  return id.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Detects whether clinical documents belong to conflicting patients.
 */
export function detectPatientMismatch(
  clinicalDocs: RawGeminiExtraction["documents"],
): { mismatch: boolean; reason?: string } {
  const normalizedIds = Array.from(
    new Set(
      clinicalDocs
        .map((doc) => normalizePatientId(doc.patientId))
        .filter((val) => val.length >= 3),
    ),
  );

  if (normalizedIds.length > 1) {
    const rawIds = clinicalDocs
      .map((d) => `${d.fileName} (${d.patientId ?? "unknown"})`)
      .join(" vs. ");
    return {
      mismatch: true,
      reason: `Conflicting patient identifiers detected across uploaded records: ${rawIds}. Separate records per patient before generating a combined brief.`,
    };
  }

  const normalizedNames = Array.from(
    new Set(
      clinicalDocs
        .map((doc) => normalizePatientName(doc.patientName))
        .filter((val) => val.length >= 3),
    ),
  );

  if (normalizedNames.length > 1) {
    // Allow partial name match when one document has middle/initial and shares >= 1 meaningful token
    const baseTokens = new Set(normalizedNames[0].split(" ").filter((t) => t.length > 2));
    const hasDistinctName = normalizedNames.slice(1).some((candidate) => {
      const candidateTokens = candidate.split(" ").filter((t) => t.length > 2);
      return !candidateTokens.some((token) => baseTokens.has(token));
    });

    if (hasDistinctName) {
      const rawNames = clinicalDocs
        .filter((d) => d.patientName)
        .map((d) => `${d.fileName} (${d.patientName})`)
        .join(" vs. ");
      return {
        mismatch: true,
        reason: `Conflicting patient names detected across records: ${rawNames}. CareBrief blocks combining different patients into one brief.`,
      };
    }
  }

  return { mismatch: false };
}

function scoreQuestionForPurpose(
  question: RawGeminiExtraction["questions"][number],
  visitPurpose: VisitPurpose,
): number {
  let score = 10 - question.priority * 2;
  if (question.focusRelevance === visitPurpose) {
    score += 5;
  }

  const text = `${question.question} ${question.reason}`.toLowerCase();
  switch (visitPurpose) {
    case "Medication Review":
      if (/(dose|mg|medication|drug|allergy|rx|tablet|penicillin|antibiotic)/.test(text)) {
        score += 4;
      }
      break;
    case "Pre-Op Intake":
      if (/(allerg|missing|clearance|bleed|thinner|anesthesia|fasting|intake)/.test(text)) {
        score += 4;
      }
      break;
    case "Specialist Follow-up":
      if (/(lab|scan|follow|specialist|discharge|progression|result)/.test(text)) {
        score += 4;
      }
      break;
    case "General Consultation":
      score += 1;
      break;
  }

  return score;
}

/**
 * Runs deterministic safety, provenance, relevance, and mode-prioritization checks
 * over raw AI (or fallback) extraction output.
 */
export function runDeterministicVerification(params: {
  extraction: RawGeminiExtraction;
  pages: ExtractedPage[];
  visitPurpose: VisitPurpose;
  familyTextNote: string;
  analysisMode: "gemini" | "fallback";
  fallbackReason?: string;
}): VerifiedBrief {
  const {
    extraction,
    pages,
    visitPurpose,
    familyTextNote,
    analysisMode,
    fallbackReason,
  } = params;

  const clinicalDocs = extraction.documents.filter(
    (doc) => doc.classification === "clinical",
  );
  const excludedDocs = extraction.documents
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

  // Filter findings to clinical documents only (or caregiver)
  const keepRef = (fileId: string) =>
    clinicalIds.has(fileId) || fileId === "family" || fileId === "caregiver";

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
      source: buildVerifiedSourceRef(item, clinicalPages),
    }));

  const medications: VerifiedMedication[] = extraction.medications
    .filter((item) => keepRef(item.fileId))
    .map((item) => ({
      name: item.name,
      dose:
        item.status === "unreadable_dose"
          ? "Unreadable"
          : item.status === "information_missing"
            ? "Information missing"
            : item.dose,
      frequency: item.frequency,
      status: item.status,
      source: buildVerifiedSourceRef(item, clinicalPages),
    }));

  const conflicts: VerifiedConflict[] = extraction.conflicts
    .filter(
      (c) => keepRef(c.sourceA.fileId) && keepRef(c.sourceB.fileId),
    )
    .map((c) => ({
      topic: c.topic,
      severity: c.severity,
      summary: c.summary,
      sourceA: buildVerifiedSourceRef(c.sourceA, clinicalPages),
      sourceB: buildVerifiedSourceRef(c.sourceB, clinicalPages),
    }));

  // Deterministic guardrail: ensure allergy contradiction is never silently missed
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
      source: buildVerifiedSourceRef(m, clinicalPages),
    }));

  const unreadableItems: VerifiedUnreadableItem[] = extraction.unreadableItems
    .filter((u) => keepRef(u.fileId))
    .map((u) => ({
      item: u.item,
      label: "Unreadable",
      reason: u.reason,
      source: buildVerifiedSourceRef(u, clinicalPages),
    }));

  // Prioritize questions for the chosen VisitPurpose and cap default selected set for 1-page A4 fit
  const sortedQuestions = [...extraction.questions]
    .filter((q) => keepRef(q.fileId))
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
    selected: index < MAX_DEFAULT_A4_QUESTIONS,
    source: buildVerifiedSourceRef(q, clinicalPages),
  }));

  const primaryName =
    clinicalDocs.find((d) => d.patientName)?.patientName ?? null;
  const primaryId =
    clinicalDocs.find((d) => d.patientId)?.patientId ?? null;

  return {
    analysisMode,
    fallbackReason,
    visitPurpose,
    generatedAt: new Date().toISOString(),
    status: "ok",
    patientSummary: {
      name: primaryName,
      identifier: primaryId,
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
    conflicts,
    missingFields,
    unreadableItems,
    familyReported: baseFamilyReported,
    questions,
    sourcePages: clinicalPages,
  };
}

/**
 * Deterministic fallback extractor used when GEMINI_API_KEY is absent or quota-limited.
 */
export function buildFallbackExtraction(params: {
  pages: ExtractedPage[];
  photos: PhotoPayload[];
  familyTextNote: string;
  visitPurpose: VisitPurpose;
}): RawGeminiExtraction {
  const { pages, photos, familyTextNote, visitPurpose } = params;

  const docsMap = new Map<string, ExtractedPage[]>();
  pages.forEach((page) => {
    const existing = docsMap.get(page.fileId) ?? [];
    existing.push(page);
    docsMap.set(page.fileId, existing);
  });

  const documents: RawGeminiExtraction["documents"] = [];
  const allergies: RawGeminiExtraction["allergies"] = [];
  const medications: RawGeminiExtraction["medications"] = [];
  const missingFields: RawGeminiExtraction["missingFields"] = [];
  const unreadableItems: RawGeminiExtraction["unreadableItems"] = [];
  const questions: RawGeminiExtraction["questions"] = [];

  docsMap.forEach((docPages, fileId) => {
    const first = docPages[0];
    const combinedText = docPages.map((p) => p.text).join("\n");
    const lower = combinedText.toLowerCase();

    const clinicalHits = CLINICAL_KEYWORDS.filter((kw) => lower.includes(kw)).length;
    const nonMedicalHits = NON_MEDICAL_KEYWORDS.filter((kw) => lower.includes(kw)).length;

    const isScanned = docPages.every((p) => !p.hasSelectableText);
    const isClinical = isScanned || (clinicalHits >= 2 && nonMedicalHits <= clinicalHits);

    const nameMatch = combinedText.match(/patient(?:\s+name)?:\s*([a-z][a-z\s.]{2,40})/i);
    const idMatch = combinedText.match(/(?:mrn|patient\s*id|uhid|id):\s*([a-z0-9-]{3,20})/i);

    documents.push({
      fileId,
      fileName: first.fileName,
      classification: isClinical ? "clinical" : "non_medical",
      documentType: isClinical ? first.category : "Non-medical document",
      reason: isClinical
        ? "Contains clinical keywords or scanned medical page."
        : "Does not appear to contain clinical medical record details.",
      patientName: nameMatch ? nameMatch[1].trim() : null,
      patientId: idMatch ? idMatch[1].trim() : null,
      documentDate: null,
    });

    if (!isClinical) return;

    docPages.forEach((page) => {
      const pageLower = page.text.toLowerCase();
      const lines = page.text
        .split(/\r?\n/)
        .map((line) => line.trim())
        .filter(Boolean);

      const findLine = (regex: RegExp) =>
        lines.find((line) => regex.test(line)) ?? lines[0] ?? "";

      if (/no known(?: drug)? allergies|nka\b|nkda\b/i.test(pageLower)) {
        const quote = findLine(/no known|nka\b|nkda\b/i);
        allergies.push({
          substance: "No known allergies",
          status: "no_known_allergies",
          reactionOrDetail: null,
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote,
        });
      } else if (/penicillin|sulfa|allergy:\s*severe|urticaria|anaphylaxis/i.test(pageLower)) {
        const quote = findLine(/penicillin|sulfa|allerg|urticaria|anaphylaxis/i);
        const substance = /penicillin/i.test(quote)
          ? "Penicillin"
          : /sulfa/i.test(quote)
            ? "Sulfa"
            : "Documented Allergy";
        allergies.push({
          substance,
          status: "confirmed_allergy",
          reactionOrDetail: quote,
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote,
        });
      }

      if (/allerg(?:y|ies):\s*(?:\[\s*blank\s*\]|_+|\s*$)/im.test(page.text)) {
        const quote = findLine(/allerg/i);
        allergies.push({
          substance: "Allergies",
          status: "information_missing",
          reactionOrDetail: null,
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote,
        });
        missingFields.push({
          field: "Drug Allergies",
          context: "Allergy field is blank on this form.",
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote,
        });
        questions.push({
          id: `missing-allergy-${fileId}-${page.pageNumber}`,
          question:
            "Allergy fields were left blank on the form—can we confirm any drug allergies before treatment?",
          focusRelevance: visitPurpose,
          priority: 1,
          reason: "Blank intake field flagged as Information missing.",
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote,
        });
      }

      if (/smudged|illegible|unclear|unreadable/i.test(pageLower)) {
        const quote = findLine(/smudged|illegible|unclear|unreadable/i);
        unreadableItems.push({
          item: "Medication dosage",
          reason: "Text appears smudged or illegible in source record.",
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote,
        });
        questions.push({
          id: `unreadable-${fileId}-${page.pageNumber}`,
          question:
            "A medication dosage was unclear in the prescription—can you confirm the exact strength and schedule?",
          focusRelevance: "Medication Review",
          priority: 1,
          reason: "Unreadable medication strength flagged rather than guessed.",
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote,
        });
      }

      const medMatches = lines.filter((line) =>
        /\b\d+\s?(?:mg|mcg|ml|iu)\b/i.test(line),
      );
      medMatches.slice(0, 4).forEach((line, idx) => {
        medications.push({
          name: line.split(/\s+\d/)[0] || `Medication ${idx + 1}`,
          dose: line.match(/\b\d+\s?(?:mg|mcg|ml|iu)\b/i)?.[0] ?? "See record",
          frequency: /twice|bd/i.test(line)
            ? "Twice daily"
            : /once|od|evening|morning/i.test(line)
              ? "Once daily"
              : "As directed",
          status: "verified",
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote: line,
        });
      });

      if (isScanned) {
        questions.push({
          id: `scanned-${fileId}-${page.pageNumber}`,
          question: `Please review the scanned page from ${page.fileName} (p. ${page.pageNumber}) for any handwritten updates.`,
          focusRelevance: visitPurpose,
          priority: 2,
          reason: "Page had no selectable text; requires visual clinician review.",
          fileId,
          fileName: page.fileName,
          pageNumber: page.pageNumber,
          quote: "Scanned image page",
        });
      }
    });
  });

  if (photos.length > 0) {
    questions.push({
      id: "photos-review",
      question: `We attached ${photos.length} record photo(s) (${photos.map((p) => p.category).join(", ")})—can we verify these details during the visit?`,
      focusRelevance: visitPurpose,
      priority: 2,
      reason: "Uploaded photo attachments require visual confirmation.",
      fileId: documents.find((d) => d.classification === "clinical")?.fileId ?? "photo",
      fileName: photos[0].name,
      pageNumber: 1,
      quote: photos[0].name,
    });
  }

  if (familyTextNote.trim()) {
    questions.push({
      id: "family-note-q",
      question: `Family reported: "${familyTextNote.trim().slice(0, 120)}" — how should this be factored into today's plan?`,
      focusRelevance: visitPurpose,
      priority: 2,
      reason: "Caregiver observation tagged as Family reported.",
      fileId: "family",
      fileName: "Family Note",
      pageNumber: 1,
      quote: familyTextNote.trim().slice(0, 120),
    });
  }

  const confirmed = allergies.find((a) => a.status === "confirmed_allergy");
  const nka = allergies.find((a) => a.status === "no_known_allergies");
  const conflicts: RawGeminiExtraction["conflicts"] = [];
  if (confirmed && nka) {
    conflicts.push({
      topic: `${confirmed.substance} Allergy Conflict`,
      severity: "high",
      summary: `${confirmed.fileName} lists ${confirmed.substance} allergy, while ${nka.fileName} states No known allergies.`,
      sourceA: {
        fileId: confirmed.fileId,
        fileName: confirmed.fileName,
        pageNumber: confirmed.pageNumber,
        quote: confirmed.quote,
      },
      sourceB: {
        fileId: nka.fileId,
        fileName: nka.fileName,
        pageNumber: nka.pageNumber,
        quote: nka.quote,
      },
    });
    questions.unshift({
      id: "allergy-conflict-q",
      question: `Should ${confirmed.substance} remain flagged as an active allergy despite "${nka.quote}" in ${nka.fileName}?`,
      focusRelevance: "Medication Review",
      priority: 1,
      reason: "Cross-record allergy contradiction.",
      fileId: confirmed.fileId,
      fileName: confirmed.fileName,
      pageNumber: confirmed.pageNumber,
      quote: confirmed.quote,
    });
  }

  // Ensure at least one general visit-focus question if clinical docs had no specific triggers
  if (questions.length === 0) {
    const firstClinical = documents.find((d) => d.classification === "clinical");
    if (firstClinical) {
      const firstPage = pages.find((p) => p.fileId === firstClinical.fileId);
      const firstLine =
        firstPage?.text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find(Boolean) ?? firstClinical.fileName;
      questions.push({
        id: "focus-summary-q",
        question:
          visitPurpose === "Pre-Op Intake"
            ? "Are there any missing allergy, medication, or clearance details needed before the procedure?"
            : visitPurpose === "Medication Review"
              ? "Are all listed medications and dosages still current, or should any be adjusted?"
              : visitPurpose === "Specialist Follow-up"
                ? "What key changes or test results in these records should guide today's follow-up?"
                : "What top points from these records need clarification during today's visit?",
        focusRelevance: visitPurpose,
        priority: 2,
        reason: `Prioritized for ${visitPurpose}.`,
        fileId: firstClinical.fileId,
        fileName: firstClinical.fileName,
        pageNumber: firstPage?.pageNumber ?? 1,
        quote: firstLine,
      });
    }
  }

  return {
    documents,
    allergies,
    medications,
    conflicts,
    missingFields,
    unreadableItems,
    caregiverSummary: {
      transcriptOrSummary: null,
      items: familyTextNote.trim()
        ? [{ point: familyTextNote.trim(), category: "question" }]
        : [],
    },
    questions,
  };
}
