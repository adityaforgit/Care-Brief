import type { ChatAssistantPort } from "@/application/ports/chat-assistant.port";
import {
  buildChatFallbackReply,
  getClinicalBoundaryReply,
} from "@/domain/policies/chat-fallback";
import type {
  ChatRequest,
  ChatResponse,
} from "@/shared/schemas/carebrief.schema";

export interface ChatWithAssistantDeps {
  chatPort: ChatAssistantPort | null;
}

/**
 * Application use case for the CareBrief clinical visit-prep assistant.
 * Delegates to an outbound ChatAssistantPort and falls back to deterministic
 * non-diagnostic domain guidance when the provider is unavailable.
 */
export function createChatWithAssistantUseCase(
  deps: ChatWithAssistantDeps,
): (input: ChatRequest) => Promise<ChatResponse> {
  return async function chatWithAssistant(
    input: ChatRequest,
  ): Promise<ChatResponse> {
    if (!deps.chatPort) {
      return buildChatFallbackReply(input);
    }

    const boundaryReply = getClinicalBoundaryReply(input);
    if (boundaryReply) return boundaryReply;

    try {
      return await deps.chatPort.generateReply(input);
    } catch {
      return buildChatFallbackReply(input);
    }
  };
}
