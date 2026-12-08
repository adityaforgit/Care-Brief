import type {
  ChatRequest,
  ChatResponse,
} from "@/shared/schemas/carebrief.schema";

export interface ChatAssistantPort {
  generateReply(input: ChatRequest): Promise<ChatResponse>;
}
