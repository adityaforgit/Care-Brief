import type {
  ExtractedPage,
  QuoteVerificationStatus,
} from "@/shared/schemas/carebrief.schema";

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

/**
 * Normalizes text for resilient token and boundary matching against PDF.js output.
 */
export function normalizeForMatch(text: string): string {
  return text
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u2018\u2019\u201C\u201D]/g, "'")
    .replace(/μg\b/g, "mcg")
    .replace(/(\d)(mg|mcg|ug|g|kg|ml|dl|iu|meq|mmol)\b/g, "$1 $2")
    .replace(/[^\p{L}\p{M}\p{N}.\s/-]/gu, " ")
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
    const prevToken = pageTokens[i - 1];
    const preceding = pageTokens.slice(Math.max(0, i - 3), i).join(" ");
    if (
      (NEGATION_TOKENS.has(prevToken) ||
        /\b(?:no (?:evidence|history|sign) of|negative for|denies any)$/.test(
          preceding,
        )) &&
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
  return createQuoteVerifier(pages).verify(quote, fileId, pageNumber);
}

/** Builds one page index and tokenizes each cited text page at most once per brief. */
export function createQuoteVerifier(pages: ExtractedPage[]) {
  const byFile = new Map<string, Map<number, ExtractedPage>>();
  const pageTokens = new Map<ExtractedPage, string[]>();
  for (const page of pages) {
    let byPage = byFile.get(page.fileId);
    if (!byPage) {
      byPage = new Map();
      byFile.set(page.fileId, byPage);
    }
    if (!byPage.has(page.pageNumber)) byPage.set(page.pageNumber, page);
  }

  function getPage(fileId: string, pageNumber: number) {
    return byFile.get(fileId)?.get(pageNumber);
  }

  function verify(
    quote: string,
    fileId: string,
    pageNumber: number,
    requiredTerms: readonly string[] = [],
  ): QuoteVerificationStatus {
    if (fileId === "family" || fileId === "caregiver") return "family_reported";

    const page = getPage(fileId, pageNumber);
    if (!page) return "source_needs_checking";
    if (!page.hasSelectableText && page.imageDataUrl) return "image_derived";

    const normalizedQuote = normalizeForMatch(quote);
    if (!normalizedQuote) return "source_needs_checking";
    const paddedQuote = ` ${normalizedQuote} `;
    for (const term of requiredTerms) {
      const normalizedTerm = normalizeForMatch(term);
      if (!normalizedTerm || !paddedQuote.includes(` ${normalizedTerm} `))
        return "source_needs_checking";
    }

    let tokens = pageTokens.get(page);
    if (!tokens) {
      tokens = normalizeForMatch(page.text).split(" ");
      pageTokens.set(page, tokens);
    }
    return hasContiguousTokenMatch(tokens, normalizedQuote.split(" "))
      ? "verified"
      : "source_needs_checking";
  }

  return { getPage, verify };
}
