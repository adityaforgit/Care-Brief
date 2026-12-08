import type {
  ExtractedPage,
  PhotoPayload,
  RawGeminiExtraction,
  RuleBasedExtraction,
  VisitPurpose,
} from "@/shared/schemas/carebrief.schema";
import { resolveMedicationIngredients } from "@/domain/policies/medication-ingredients";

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

const DEFAULT_FOCUS_QUESTIONS: Record<VisitPurpose, string> = {
  "Pre-Op Intake":
    "Are there any missing allergy, medication, or clearance details needed before the procedure?",
  "Medication Review":
    "Are all listed medications and dosages still current, or should any be adjusted?",
  "Specialist Follow-up":
    "What key changes or test results in these records should guide today's follow-up?",
  "General Consultation":
    "What top points from these records need clarification during today's visit?",
};

const EMPTY_FIELD = /^(?:\[\s*blank\s*\]|_+)?$/i;
const ALLERGY_FIELD = /^(?:(?:known|drug)\s+)*allerg(?:y|ies)\s*:\s*(.*)$/i;
const MEDICATION_FIELD =
  /^(?:(?:current|home|active|regular)\s+)?medications?(?:\s+list)?\s*:\s*(.*)$/i;
const EXPLICIT_NO_ALLERGIES = /\b(?:no known(?: drug)? allergies|nka|nkda)\b/i;
const UNREADABLE = /\b(?:smudged|illegible|unreadable)\b/i;
const DOSE = /\b\d+(?:\.\d+)?\s*(?:mg|mcg|ml|iu)\b/i;
const MEDICATION_PREFIX =
  /^(?:(?:medications?|rx)\s*:\s*|(?:\d+[.)]|\(\d+\))\s+|(?:tab(?:let)?s?|cap(?:sule)?s?)(?:\.\s*|\s+))+/i;
const DOSING_SUFFIX =
  /(?<=[\s,;])(?:\d+(?:\.\d+)?(?:\s*[-‐‑–]\s*\d+(?:\.\d+)?){2,3}|(?:once|twice)\s+daily|tds|bd|od|sos|hs|(?:before|after)\s+food)\b/i;

function findBlankField(lines: string[], field: RegExp): string | undefined {
  return lines.find((line) => {
    const value = line.match(field)?.[1];
    return value !== undefined && EMPTY_FIELD.test(value.trim());
  });
}

function extractPageSignals(
  page: ExtractedPage,
  fileId: string,
  visitPurpose: VisitPurpose,
  acc: Pick<
    RuleBasedExtraction,
    | "allergies"
    | "medications"
    | "missingFields"
    | "unreadableItems"
    | "questions"
  >,
): void {
  const lines = page.text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const source = {
    fileId,
    fileName: page.fileName,
    pageNumber: page.pageNumber,
  };
  const negativeAllergy = lines.find((line) =>
    EXPLICIT_NO_ALLERGIES.test(line),
  );
  const documentedAllergy = lines.find((line) => {
    const value = line.match(ALLERGY_FIELD)?.[1];
    return (
      value &&
      !/^(?:no\b|none\b|denies\b|unknown\b|not\b|unreadable\b)/i.test(value) &&
      /\b(?:penicillin|sulfa|urticaria|anaphylaxis|severe)\b/i.test(value)
    );
  });

  if (negativeAllergy) {
    acc.allergies.push({
      substance: "No known allergies",
      status: "no_known_allergies",
      reactionOrDetail: null,
      fileId,
      fileName: page.fileName,
      pageNumber: page.pageNumber,
      quote: negativeAllergy,
    });
  } else if (documentedAllergy) {
    const quote = documentedAllergy;
    const substance = /penicillin/i.test(quote)
      ? "Penicillin"
      : /sulfa/i.test(quote)
        ? "Sulfa"
        : "Documented Allergy";
    acc.allergies.push({
      substance,
      status: "confirmed_allergy",
      reactionOrDetail: quote,
      fileId,
      fileName: page.fileName,
      pageNumber: page.pageNumber,
      quote,
    });
  }

  const blankAllergy = findBlankField(lines, ALLERGY_FIELD);
  if (blankAllergy) {
    const quote = blankAllergy;
    acc.allergies.push({
      substance: "Allergies",
      status: "information_missing",
      reactionOrDetail: null,
      fileId,
      fileName: page.fileName,
      pageNumber: page.pageNumber,
      quote,
    });
    acc.missingFields.push({
      field: "Drug Allergies",
      context: "Allergy field is blank on this form.",
      fileId,
      fileName: page.fileName,
      pageNumber: page.pageNumber,
      quote,
    });
    acc.questions.push({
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

  const blankMedication = findBlankField(lines, MEDICATION_FIELD);
  if (blankMedication) {
    acc.missingFields.push({
      ...source,
      field: "Current Medications",
      context: "Medication field is blank on this form.",
      quote: blankMedication,
    });
    acc.questions.push({
      ...source,
      id: `missing-medication-${fileId}-${page.pageNumber}`,
      question:
        "Can we review the current medications and doses to complete the blank medication field?",
      focusRelevance: visitPurpose,
      priority: 1,
      reason: "The current medications field was left blank.",
      quote: blankMedication,
    });
  }

  const unreadableLine = lines.find(
    (line) =>
      UNREADABLE.test(line) || /\b(?:dose|strength)\b.*\bunclear\b/i.test(line),
  );
  if (unreadableLine) {
    const quote = unreadableLine;
    acc.unreadableItems.push({
      item: "Medication dosage",
      reason: "Text appears smudged or illegible in source record.",
      fileId,
      fileName: page.fileName,
      pageNumber: page.pageNumber,
      quote,
    });
    acc.questions.push({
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

  let otherCandidates = 0;
  for (const line of lines) {
    if (line === unreadableLine || UNREADABLE.test(line)) continue;
    const recordText = line.replace(MEDICATION_PREFIX, "");
    const dosing = DOSING_SUFFIX.exec(recordText);
    const productText = recordText
      .slice(0, dosing?.index)
      .trim()
      .replace(/[,;]$/, "")
      .trimEnd();
    const doseMatch = productText.match(DOSE);
    const nameOnly = productText.split(DOSE)[0].trim();
    const known = resolveMedicationIngredients(nameOnly, doseMatch?.[0] ?? "");
    const brandStrength = doseMatch?.[0].match(/^(\d+)\s*mg$/i)?.[1];
    const doseIsPartOfName =
      brandStrength &&
      known?.product.endsWith(` ${brandStrength}`) &&
      !resolveMedicationIngredients(nameOnly, "");
    const label =
      doseIsPartOfName && doseMatch?.index !== undefined
        ? productText.slice(0, doseMatch.index + brandStrength.length)
        : nameOnly;
    const combination = /[+&/]|\band\b/i.test(productText)
      ? resolveMedicationIngredients(productText, "")
      : null;
    const hasInlineIngredients =
      combination &&
      combination.ingredients.length > (known?.ingredients.length ?? 0);
    if (!known && !hasInlineIngredients) {
      if (!doseMatch || otherCandidates >= 4) continue;
      otherCandidates += 1;
    }

    acc.medications.push({
      name:
        (hasInlineIngredients ? productText : label) ||
        `Medication ${otherCandidates}`,
      dose:
        hasInlineIngredients || doseIsPartOfName
          ? "See source"
          : (doseMatch?.[0] ?? "Information missing"),
      frequency: dosing
        ? recordText.slice(dosing.index)
        : "Information missing",
      status: "rule_based_candidate",
      fileId,
      fileName: page.fileName,
      pageNumber: page.pageNumber,
      quote: line,
    });
  }

  if (!page.hasSelectableText) {
    acc.questions.push({
      id: `scanned-${fileId}-${page.pageNumber}`,
      question: `Please review the scanned page from ${page.fileName} (p. ${page.pageNumber}) for any handwritten updates.`,
      focusRelevance: visitPurpose,
      priority: 2,
      reason: "Page had no selectable text; requires visual clinician review.",
      fileId,
      fileName: page.fileName,
      pageNumber: page.pageNumber,
      quote: page.imageDataUrl ? "Scanned image page" : page.text,
    });
  }
}

/**
 * Deterministic fallback extractor used when GEMINI_API_KEY is absent or quota-limited.
 */
export function buildFallbackExtraction(params: {
  pages: ExtractedPage[];
  photos: PhotoPayload[];
  familyTextNote: string;
  visitPurpose: VisitPurpose;
}): RuleBasedExtraction {
  const { pages, photos, familyTextNote, visitPurpose } = params;

  const docsMap = new Map<string, ExtractedPage[]>();
  pages.forEach((page) => {
    const existing = docsMap.get(page.fileId) ?? [];
    existing.push(page);
    docsMap.set(page.fileId, existing);
  });

  const documents: RawGeminiExtraction["documents"] = [];
  const acc = {
    allergies: [] as RawGeminiExtraction["allergies"],
    medications: [] as RuleBasedExtraction["medications"],
    missingFields: [] as RawGeminiExtraction["missingFields"],
    unreadableItems: [] as RawGeminiExtraction["unreadableItems"],
    questions: [] as RawGeminiExtraction["questions"],
  };

  docsMap.forEach((docPages, fileId) => {
    const first = docPages[0];
    const combinedText = docPages.map((p) => p.text).join("\n");
    const lower = combinedText.toLowerCase();

    const clinicalHits = CLINICAL_KEYWORDS.filter((kw) =>
      lower.includes(kw),
    ).length;
    const nonMedicalHits = NON_MEDICAL_KEYWORDS.filter((kw) =>
      lower.includes(kw),
    ).length;

    const isScanned = docPages.every((p) => !p.hasSelectableText);
    const isClinical =
      isScanned || (clinicalHits >= 2 && nonMedicalHits <= clinicalHits);

    const nameMatch = combinedText.match(
      /^\s*patient(?:[ \t]+name)?[ \t]*:[ \t]*([\p{L}][\p{L}\p{M} .'’,-]{1,79})(?=[ \t]|$)/imu,
    );
    const idMatch = combinedText.match(
      /(?:\b(?:mrn|patient[ \t]*id|uhid)|^id)[ \t]*:[ \t]*([a-z0-9-]{3,30})\b/im,
    );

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
    docPages.forEach((page) =>
      extractPageSignals(page, fileId, visitPurpose, acc),
    );
  });

  if (photos.length > 0) {
    acc.questions.push({
      id: "photos-review",
      question: `We attached ${photos.length} record photo(s) (${photos
        .map((p) => p.category)
        .join(", ")})—can we verify these details during the visit?`,
      focusRelevance: visitPurpose,
      priority: 2,
      reason: "Uploaded photo attachments require visual confirmation.",
      fileId: photos[0].id,
      fileName: photos[0].name,
      pageNumber: 1,
      quote: photos[0].name,
    });
  }

  if (familyTextNote.trim()) {
    acc.questions.push({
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

  const confirmed = acc.allergies.find((a) => a.status === "confirmed_allergy");
  const nka = acc.allergies.find((a) => a.status === "no_known_allergies");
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
    acc.questions.unshift({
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

  if (acc.questions.length === 0) {
    const firstClinical = documents.find(
      (d) => d.classification === "clinical",
    );
    if (firstClinical) {
      const firstPage = pages.find((p) => p.fileId === firstClinical.fileId);
      const firstLine =
        firstPage?.text
          .split(/\r?\n/)
          .map((l) => l.trim())
          .find(Boolean) ?? firstClinical.fileName;
      acc.questions.push({
        id: "focus-summary-q",
        question: DEFAULT_FOCUS_QUESTIONS[visitPurpose],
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
    ...acc,
    conflicts,
    caregiverSummary: {
      transcriptOrSummary: null,
      items: familyTextNote.trim()
        ? [{ point: familyTextNote.trim(), category: "question" }]
        : [],
    },
  };
}
