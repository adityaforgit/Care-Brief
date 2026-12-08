import { normalizeForMatch } from "@/domain/policies/quote-matcher";
import type {
  ExtractedPage,
  PossibleDuplicateIngredient,
  VerifiedMedication,
} from "@/shared/schemas/carebrief.schema";

// Exact Indian product variants. Manufacturer references are listed in the README.
const BRANDS = new Map<string, readonly string[]>([
  ["dolo 650", ["paracetamol"]],
  ["crocin advance", ["paracetamol"]],
  ["calpol 500", ["paracetamol"]],
  ["calpol 650", ["paracetamol"]],
  ["combiflam", ["ibuprofen", "paracetamol"]],
  ["combiflam plus", ["paracetamol", "caffeine"]],
]);

const GENERICS = new Map([
  ["acetaminophen", "paracetamol"],
  ["paracetamol", "paracetamol"],
  ["ibuprofen", "ibuprofen"],
  ["caffeine", "caffeine"],
]);

const FORM_PREFIX = /^(?:tab(?:let)?s?|cap(?:sule)?s?)\.?\s+/;
const FORM_SUFFIX = /\s+(?:tab(?:let)?s?|cap(?:sule)?s?)\.?$/;
const STRENGTH_SUFFIX = /\s+\d+(?:\.\d+)?\s*(?:mg|mcg|g)\b$/;

function normalizeName(name: string): string {
  return name
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[®™]/g, "")
    .replace(/[-‐‑–]/g, " ")
    .trim()
    .replace(FORM_PREFIX, "")
    .replace(FORM_SUFFIX, "")
    .replace(/\s+/g, " ")
    .trim();
}

export function resolveMedicationIngredients(name: string, dose: string) {
  const product = normalizeName(name);
  const withoutStrength = product.replace(STRENGTH_SUFFIX, "");
  const strength = normalizeForMatch(dose).match(/^(\d+) mg$/)?.[1];
  const candidates = [
    product,
    product.replace(/(\d)\s*mg$/, "$1"),
    withoutStrength,
  ];
  if (strength) candidates.push(`${product} ${strength}`);

  for (const candidate of candidates) {
    const ingredients = BRANDS.get(candidate);
    if (ingredients) return { product: candidate, ingredients };
  }

  const ingredients = new Set<string>();
  for (const part of product.split(/\s*(?:[+/&]|\band\b)\s*/)) {
    const generic = GENERICS.get(part.replace(STRENGTH_SUFFIX, ""));
    if (!generic) return null;
    ingredients.add(generic);
  }
  const distinct = [...ingredients].sort();
  return { product: distinct.join("+"), ingredients: distinct };
}

const PRESCRIBER_LINE =
  /^[ \t]*(?:(?:prescriber|doctor|physician)(?:[ \t]+name)?[ \t]*:[ \t]*|prescribed[ \t]+by[ \t]*:?[ \t]+|(?=dr\.[ \t]*))([^\r\n]+)$/gim;

function readPrescribers(pages: readonly ExtractedPage[]) {
  const byFile = new Map<string, string | null>();
  for (const { fileId, text } of pages) {
    for (const [, label] of text.matchAll(PRESCRIBER_LINE)) {
      const name = label
        .trim()
        .replace(/^dr(?:\.[ \t]*|[ \t]+)/i, "")
        .replace(/[, (]+(?:mbbs|md|ms|dnb)\b.*$/i, "")
        .trim();
      if (!/^[\p{L}\p{M} .’'-]+$/u.test(name)) continue;
      const normalized = normalizeForMatch(name.replace(/[-‐‑–]/g, " "));
      if (
        !normalized ||
        /^(?:unknown|none|na|n a|not (?:available|provided|specified|recorded))$/.test(
          normalized,
        )
      )
        continue;

      const previous = byFile.get(fileId);
      // Treat a file with multiple named doctors as ambiguous.
      byFile.set(
        fileId,
        previous === undefined || previous === normalized ? normalized : null,
      );
    }
  }
  return byFile;
}

export function findPossibleDuplicateIngredients(
  medications: readonly VerifiedMedication[],
  pages: readonly ExtractedPage[],
): PossibleDuplicateIngredient[] {
  type Prescription = Map<
    string | null,
    PossibleDuplicateIngredient["entries"][number]
  >;
  const byIngredient = new Map<string, Prescription[]>();
  const prescriptions = new Map<string, Prescription>();
  const prescribers = readPrescribers(pages);

  for (const { name, dose, frequency, source } of medications) {
    if (
      source.verificationStatus !== "verified" &&
      source.verificationStatus !== "image_derived"
    )
      continue;
    const identity = resolveMedicationIngredients(name, dose);
    if (!identity) continue;

    // Verify the named product is present even when the citation is image-derived.
    const quote = ` ${normalizeForMatch(source.quote)} `;
    if (!quote.includes(` ${normalizeForMatch(name)} `)) continue;

    const reference = JSON.stringify([
      identity.product,
      normalizeForMatch(dose),
      normalizeForMatch(frequency),
    ]);
    const citedPrescription = JSON.stringify([identity.product, quote]);
    const doctor = prescribers.get(source.fileId) ?? null;
    const existing =
      prescriptions.get(reference) ?? prescriptions.get(citedPrescription);
    if (existing) {
      if (doctor && !existing.has(doctor)) {
        existing.delete(null);
        existing.set(doctor, { name, source });
      }
      continue;
    }

    const prescription: Prescription = new Map([[doctor, { name, source }]]);
    prescriptions.set(reference, prescription);
    prescriptions.set(citedPrescription, prescription);

    for (const ingredient of identity.ingredients) {
      const entries = byIngredient.get(ingredient) ?? [];
      entries.push(prescription);
      byIngredient.set(ingredient, entries);
    }
  }

  return Array.from(byIngredient, ([ingredient, entries]) => ({
    ingredient,
    entries: entries.flatMap((prescription) => [...prescription.values()]),
    question:
      "Can my clinician or pharmacist confirm which of these medicines are current?",
  })).filter(({ entries }) => entries.length >= 2);
}
