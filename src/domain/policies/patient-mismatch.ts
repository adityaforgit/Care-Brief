import type { RawGeminiExtraction } from "@/shared/schemas/carebrief.schema";

function normalizePatientName(name: string | null): string {
  if (!name) return "";
  return name
    .normalize("NFKD")
    .toLowerCase()
    .replace(/\p{M}/gu, "")
    .replace(/\b(mr|mrs|ms|miss|dr|smt|shri)\.?\b/g, "")
    .replace(/[^\p{L}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function namesMatch(first: string, second: string): boolean {
  const a = first.split(" ");
  const b = second.split(" ");
  if (a.length === 1 || b.length === 1) {
    return a.length === 1 ? b.includes(a[0]) : a.includes(b[0]);
  }
  const givenNamesMatch =
    a[0] === b[0] ||
    (a[0].length === 1 && b[0].startsWith(a[0])) ||
    (b[0].length === 1 && a[0].startsWith(b[0]));
  return givenNamesMatch && a.at(-1) === b.at(-1);
}

function normalizePatientId(id: string | null): string {
  if (!id) return "";
  return id.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/**
 * Detects whether clinical documents belong to conflicting patients by MRN/ID or name.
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
        .filter(Boolean),
    ),
  );

  if (normalizedNames.length > 1) {
    const hasDistinctName = normalizedNames.some((name, i) =>
      normalizedNames
        .slice(i + 1)
        .some((candidate) => !namesMatch(name, candidate)),
    );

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
