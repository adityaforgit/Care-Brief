"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import {
  MessageCircle,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  buildChatBriefContext,
  type ChatBriefContext,
  type ChatResponse,
  type VerifiedBrief,
  type VisitPurpose,
} from "@/shared/schemas/carebrief.schema";

import ChatConversation, { type UiChatMessage } from "./ChatConversation";

interface CareBriefChatbotProps {
  visitPurpose: VisitPurpose;
  brief?: VerifiedBrief | null;
  demoBriefContext?: ChatBriefContext | null;
  onAddQuestion?: (question: string) => void;
}

const INTAKE_PROMPTS = [
  "What records should I upload?",
  "Explain the 4 Visit Focus modes",
  "How does CareBrief protect my privacy?",
];

const REVIEW_PROMPTS = [
  "What should I ask my doctor first?",
  "Why were items flagged in my brief?",
  "Summarize my listed medications",
];

export default function CareBriefChatbot({
  visitPurpose,
  brief = null,
  demoBriefContext = null,
  onAddQuestion,
}: CareBriefChatbotProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [messages, setMessages] = useState<UiChatMessage[]>([]);
  const [inputValue, setInputValue] = useState("");
  const [isSending, setIsSending] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [addedSuggestions, setAddedSuggestions] = useState<Set<string>>(
    () => new Set(),
  );

  const listEndRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const launcherRef = useRef<HTMLButtonElement>(null);
  const wasOpenRef = useRef(false);
  const requestRef = useRef<AbortController | null>(null);
  const dialogId = useId();

  const activeContext = useMemo<ChatBriefContext | null>(
    () =>
      brief?.status === "ok" ? buildChatBriefContext(brief) : demoBriefContext,
    [brief, demoBriefContext],
  );

  const starterPrompts = activeContext ? REVIEW_PROMPTS : INTAKE_PROMPTS;

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsOpen(false);
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [isOpen]);

  useEffect(() => {
    if (isOpen) {
      const prefersReducedMotion = window.matchMedia(
        "(prefers-reduced-motion: reduce)",
      ).matches;
      listEndRef.current?.scrollIntoView({
        behavior: prefersReducedMotion ? "instant" : "smooth",
      });
    }
  }, [messages, isSending, isOpen]);

  useEffect(() => {
    if (isOpen) {
      wasOpenRef.current = true;
      inputRef.current?.focus();
    } else if (wasOpenRef.current) {
      wasOpenRef.current = false;
      launcherRef.current?.focus();
    }
  }, [isOpen]);

  useEffect(() => () => requestRef.current?.abort(), []);

  const sendMessage = async (rawText: string) => {
    const trimmed = rawText.trim();
    if (!trimmed || requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;

    setErrorMsg(null);
    const userMsg: UiChatMessage = {
      id: crypto.randomUUID(),
      role: "user",
      content: trimmed,
    };

    const nextMessages = [...messages, userMsg];
    setMessages(nextMessages);
    setInputValue("");
    setIsSending(true);

    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          visitPurpose,
          briefContext: activeContext,
          messages: nextMessages.slice(-12).map((m) => ({
            id: m.id,
            role: m.role,
            content: m.content,
          })),
        }),
      });

      const data = (await res.json()) as Partial<ChatResponse> & {
        error?: string;
      };

      if (!res.ok || !data.reply) {
        throw new Error(data.error || "Unable to get a response right now.");
      }

      controller.signal.throwIfAborted();
      setMessages((prev) => [
        ...prev,
        {
          id: crypto.randomUUID(),
          role: "assistant",
          content: data.reply as string,
          suggestedQuestion: data.suggestedQuestion ?? null,
          mode: data.mode,
        },
      ]);
    } catch (err) {
      if (controller.signal.aborted) return;
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Failed to reach CareBrief Assistant.",
      );
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setIsSending(false);
      }
    }
  };

  const handleAddSuggested = (msgId: string, question: string) => {
    if (!onAddQuestion) return;
    onAddQuestion(question);
    setAddedSuggestions((prev) => {
      const next = new Set(prev);
      next.add(msgId);
      return next;
    });
  };

  return (
    <div className="fixed bottom-5 right-5 z-40 flex flex-col items-end gap-3">
      {isOpen && (
        <section
          id={dialogId}
          role="dialog"
          aria-label="CareBrief Assistant"
          className="flex max-h-[78vh] w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-2xl border border-[#CBD5E1] bg-white shadow-xl sm:w-[390px]"
        >
          {/* Header */}
          <div
            className="flex items-center justify-between gap-3 px-4 py-3 text-white"
            style={{
              background: "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
            }}
          >
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-white/15">
                <Sparkles className="h-4 w-4 text-white" aria-hidden="true" />
              </div>
              <div>
                <h2 className="text-sm font-bold leading-tight">
                  CareBrief Assistant
                </h2>
                <p className="text-[11px] text-white/85">
                  {activeContext
                    ? `Grounded in ${activeContext.documentNames.length} record(s)`
                    : "Visit prep help · Non-diagnostic"}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-1">
              {messages.length > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    requestRef.current?.abort();
                    requestRef.current = null;
                    setIsSending(false);
                    setMessages([]);
                    setAddedSuggestions(new Set());
                    setErrorMsg(null);
                    inputRef.current?.focus();
                  }}
                  aria-label="Clear chat history"
                  className="rounded-lg p-1.5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
                >
                  <Trash2 className="h-4 w-4" aria-hidden="true" />
                </button>
              )}
              <button
                type="button"
                onClick={() => setIsOpen(false)}
                aria-label="Close CareBrief Assistant"
                className="rounded-lg p-1.5 text-white/85 transition-colors hover:bg-white/15 hover:text-white"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Safety Sub-strip */}
          <div className="flex items-center gap-2 border-b border-[#E2E8F0] bg-[#E6F4F8]/70 px-4 py-2 text-[11px] text-[#0D4F66]">
            <ShieldCheck
              className="h-3.5 w-3.5 shrink-0 text-[#0891B2]"
              aria-hidden="true"
            />
            <span>
              Prepares visit questions only — never diagnoses or prescribes.
            </span>
          </div>

          <ChatConversation
            messages={messages}
            visitPurpose={activeContext?.visitPurpose}
            starterPrompts={starterPrompts}
            addedSuggestions={addedSuggestions}
            isSending={isSending}
            errorMsg={errorMsg}
            listEndRef={listEndRef}
            onPrompt={(prompt) => void sendMessage(prompt)}
            onAddSuggested={
              onAddQuestion && brief?.status === "ok"
                ? handleAddSuggested
                : undefined
            }
          />

          {/* Input Bar */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void sendMessage(inputValue);
            }}
            className="border-t border-[#E2E8F0] bg-white p-3"
          >
            <p
              id={`${dialogId}-privacy`}
              className="mb-2 text-[11px] text-[#475569]"
            >
              Messages and relevant brief details may be sent to Google Gemini.
            </p>
            <div className="flex items-center gap-2">
              <input
                ref={inputRef}
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder="Ask about your records or visit..."
                aria-label="Message CareBrief Assistant"
                aria-describedby={`${dialogId}-privacy`}
                maxLength={3000}
                className="min-w-0 flex-1 rounded-full border border-[#CBD5E1] bg-[#F4F6F8] px-3.5 py-2 text-xs text-[#0F172A] placeholder:text-[#475569] focus:border-[#0E7490] focus:bg-white focus:outline-none"
              />
              <button
                type="submit"
                disabled={!inputValue.trim() || isSending}
                aria-label="Send message"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0D4F66] text-white transition-colors hover:bg-[#0891B2] disabled:cursor-not-allowed disabled:opacity-45"
              >
                <Send className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Floating Launcher Pill */}
      <button
        ref={launcherRef}
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        aria-expanded={isOpen}
        aria-controls={isOpen ? dialogId : undefined}
        aria-haspopup="dialog"
        className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 py-2.5 text-xs font-semibold text-white shadow-lg transition-transform hover:scale-[1.02] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
        style={{
          background: "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
        }}
      >
        {isOpen ? (
          <>
            <X className="h-4 w-4" aria-hidden="true" />
            Close Assistant
          </>
        ) : (
          <>
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            Ask CareBrief
          </>
        )}
      </button>
    </div>
  );
}
