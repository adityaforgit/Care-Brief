import type { ExtractionPort } from "@/application/ports/extraction.port";
import {
  buildFallbackExtraction,
  runDeterministicVerification,
} from "@/domain/policies/verification-engine";
import type {
  AnalyzeRequest,
  VerifiedBrief,
} from "@/shared/schemas/carebrief.schema";

export interface AnalyzeMedicalPacketDeps {
  extractionPort: ExtractionPort | null;
  formatProviderError?: (err: unknown) => string;
  missingPortReason?: string;
}

function defaultFormatProviderError(): string {
  return "Extraction provider unavailable. Showing rule-based results.";
}

function describeInputCoverage(
  brief: VerifiedBrief,
  input: AnalyzeRequest,
): VerifiedBrief {
  const notices: string[] = [];
  const hasScannedPages = input.pages.some((page) => !page.hasSelectableText);
  if (brief.analysisMode === "fallback") {
    if (hasScannedPages || input.photos.length > 0) {
      notices.push(
        "Rule-based analysis uses PDF text. Review the original scans and photos for any details that only appear in images.",
      );
    }
  } else if (
    input.pages.some((page) => !page.hasSelectableText && !page.imageDataUrl)
  ) {
    notices.push(
      "Some scanned pages were submitted without image previews. Review those pages in the original PDFs.",
    );
  }

  if (input.voiceAudioDataUrl && !brief.familyReported.voiceSummary?.trim()) {
    notices.push(
      "The attached voice note was not summarized. Add its key details as a written family note and run the brief again.",
    );
  }

  return { ...brief, reviewNotices: notices };
}

/**
 * Application use case that orchestrates medical packet extraction via an
 * outbound ExtractionPort, enforces domain verification rules, and falls back
 * deterministically when the AI provider is unconfigured or unavailable.
 */
export function createAnalyzeMedicalPacketUseCase(
  deps: AnalyzeMedicalPacketDeps,
): (input: AnalyzeRequest) => Promise<VerifiedBrief> {
  const formatError = deps.formatProviderError ?? defaultFormatProviderError;
  const missingReason =
    deps.missingPortReason ??
    "GEMINI_API_KEY is not configured in .env.local; ran deterministic rule-based extraction.";

  return async function analyzeMedicalPacket(
    input: AnalyzeRequest,
  ): Promise<VerifiedBrief> {
    let fallbackReason = missingReason;
    if (deps.extractionPort) {
      try {
        const extraction = await deps.extractionPort.extract(input);
        return describeInputCoverage(
          runDeterministicVerification({
            ...input,
            extraction,
            analysisMode: "gemini",
          }),
          input,
        );
      } catch (err) {
        fallbackReason = formatError(err);
      }
    }

    return describeInputCoverage(
      runDeterministicVerification({
        ...input,
        extraction: buildFallbackExtraction(input),
        analysisMode: "fallback",
        fallbackReason,
      }),
      input,
    );
  };
}
