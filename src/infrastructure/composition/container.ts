import { createAnalyzeMedicalPacketUseCase } from "@/application/use-cases/analyze-medical-packet";
import { createChatWithAssistantUseCase } from "@/application/use-cases/chat-with-assistant";
import { GeminiChatAdapter } from "@/infrastructure/gemini/gemini-chat.adapter";
import { GeminiExtractionAdapter } from "@/infrastructure/gemini/gemini-extraction.adapter";
import { formatGeminiFallbackReason } from "@/infrastructure/gemini/gemini-retry";
import type {
  AnalyzeRequest,
  ChatRequest,
  ChatResponse,
  VerifiedBrief,
} from "@/shared/schemas/carebrief.schema";

/**
 * Composition root wiring hexagonal application use-cases with concrete
 * Gemini outbound adapters (or null ports for deterministic fallback).
 */
export function createCareBriefServices(apiKey?: string) {
  const normalizedKey = apiKey?.trim();

  const extractionPort = normalizedKey
    ? new GeminiExtractionAdapter(normalizedKey)
    : null;
  const chatPort = normalizedKey ? new GeminiChatAdapter(normalizedKey) : null;

  return {
    analyzeMedicalPacket: createAnalyzeMedicalPacketUseCase({
      extractionPort,
      formatProviderError: formatGeminiFallbackReason,
    }),
    generateChatReply: createChatWithAssistantUseCase({
      chatPort,
    }),
  };
}

export async function analyzeMedicalPacket(
  input: AnalyzeRequest,
): Promise<VerifiedBrief> {
  return createCareBriefServices(
    process.env.GEMINI_API_KEY,
  ).analyzeMedicalPacket(input);
}

export async function generateChatReply(
  input: ChatRequest,
): Promise<ChatResponse> {
  return createCareBriefServices(process.env.GEMINI_API_KEY).generateChatReply(
    input,
  );
}
