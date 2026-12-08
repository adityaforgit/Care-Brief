import type { Ref } from "react";
import { Loader2, Plus } from "lucide-react";
import type {
  ChatMessage,
  VisitPurpose,
} from "@/shared/schemas/carebrief.schema";

export interface UiChatMessage extends ChatMessage {
  suggestedQuestion?: string | null;
  mode?: "gemini" | "fallback";
}

interface ChatConversationProps {
  messages: UiChatMessage[];
  visitPurpose?: VisitPurpose;
  starterPrompts: string[];
  addedSuggestions: Set<string>;
  isSending: boolean;
  errorMsg: string | null;
  listEndRef: Ref<HTMLDivElement>;
  onPrompt: (prompt: string) => void;
  onAddSuggested?: (id: string, question: string) => void;
}

export default function ChatConversation({
  messages,
  visitPurpose,
  starterPrompts,
  addedSuggestions,
  isSending,
  errorMsg,
  listEndRef,
  onPrompt,
  onAddSuggested,
}: ChatConversationProps) {
  return (
    <div
      role="log"
      aria-live="polite"
      aria-relevant="additions"
      aria-label="Conversation history"
      className="flex-1 overflow-y-auto bg-[#F4F6F8] p-4"
    >
      {messages.length === 0 ? (
        <div className="flex flex-col gap-3">
          <div className="rounded-xl border border-[#CBD5E1] bg-white p-3.5 text-xs leading-relaxed text-[#334155]">
            {visitPurpose
              ? `Ask me anything about your ${visitPurpose} brief—conflicts, medications, missing info, or what to ask your doctor first.`
              : "Ask how to upload medical PDFs, choose a Visit Focus mode, or prepare questions for your appointment."}
          </div>

          <div className="flex flex-col gap-1.5">
            <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
              Suggested Prompts
            </p>
            {starterPrompts.map((prompt) => (
              <button
                key={prompt}
                type="button"
                onClick={() => onPrompt(prompt)}
                className="rounded-xl border border-[#B8DCE6] bg-white px-3 py-2 text-left text-xs font-medium text-[#0D4F66] transition-colors hover:border-[#0891B2] hover:bg-[#E6F4F8]"
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          {messages.map((msg) => {
            const isUser = msg.role === "user";
            const wasAdded = addedSuggestions.has(msg.id);
            return (
              <div
                key={msg.id}
                className={`flex flex-col ${
                  isUser ? "items-end" : "items-start"
                }`}
              >
                <div
                  className={`max-w-[88%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                    isUser
                      ? "rounded-br-sm bg-[#0D4F66] text-white"
                      : "rounded-bl-sm border border-[#CBD5E1] bg-white text-[#0F172A] shadow-2xs"
                  }`}
                >
                  {msg.content}
                </div>

                {!isUser && msg.suggestedQuestion && (
                  <div className="mt-1.5 max-w-[88%] rounded-xl border border-[#B8DCE6] bg-[#E6F4F8]/80 p-2.5 text-[11px] text-[#0D4F66]">
                    <p className="font-semibold">
                      Draft question: &ldquo;{msg.suggestedQuestion}&rdquo;
                    </p>
                    {onAddSuggested && (
                      <button
                        type="button"
                        disabled={wasAdded}
                        onClick={() =>
                          onAddSuggested(
                            msg.id,
                            msg.suggestedQuestion as string,
                          )
                        }
                        className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-[#0D4F66] px-2.5 py-1 text-[10px] font-semibold text-white transition-colors hover:bg-[#0891B2] disabled:bg-teal-700 disabled:opacity-75"
                      >
                        <Plus className="h-3 w-3" aria-hidden="true" />
                        {wasAdded ? "Added to brief" : "Add to brief questions"}
                      </button>
                    )}
                  </div>
                )}
              </div>
            );
          })}

          {isSending && (
            <div className="flex items-center gap-2 self-start rounded-2xl rounded-bl-sm border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs text-[#475569]">
              <Loader2
                className="h-3.5 w-3.5 animate-spin text-[#0891B2]"
                aria-hidden="true"
              />
              Thinking...
            </div>
          )}

          {errorMsg && (
            <p
              role="alert"
              className="rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] text-rose-800"
            >
              {errorMsg}
            </p>
          )}

          <div ref={listEndRef} />
        </div>
      )}
    </div>
  );
}
