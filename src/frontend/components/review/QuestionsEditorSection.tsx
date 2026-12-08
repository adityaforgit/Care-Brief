"use client";

import { useState } from "react";
import { HelpCircle, Plus } from "lucide-react";
import { MAX_A4_QUESTIONS } from "@/shared/limits";
import type {
  VerifiedQuestion,
  VerifiedSourceRef,
} from "@/shared/schemas/carebrief.schema";
import { getVerificationBadge } from "@/frontend/components/review/verification-badges";

interface QuestionsEditorSectionProps {
  questions: VerifiedQuestion[];
  onToggleQuestion: (id: string) => void;
  onUpdateQuestionText: (id: string, nextText: string) => void;
  onAddCustomQuestion: (questionText: string) => void;
  onSelectSource: (source: VerifiedSourceRef) => void;
}

export default function QuestionsEditorSection({
  questions,
  onToggleQuestion,
  onUpdateQuestionText,
  onAddCustomQuestion,
  onSelectSource,
}: QuestionsEditorSectionProps) {
  const [newQuestionText, setNewQuestionText] = useState("");
  const selectedCount = questions.filter(
    (q) => q.selected && q.question.trim(),
  ).length;

  const handleAdd = () => {
    const trimmed = newQuestionText.trim();
    if (!trimmed) return;
    onAddCustomQuestion(trimmed);
    setNewQuestionText("");
  };

  return (
    <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HelpCircle className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
          <h2 className="text-base font-bold text-[#0F172A]">
            Questions for Your Doctor
          </h2>
        </div>
        <span
          aria-live="polite"
          className="font-mono text-xs font-semibold text-[#0D4F66]"
        >
          {Math.min(MAX_A4_QUESTIONS, selectedCount)} included on A4 brief
        </span>
      </div>
      {selectedCount > MAX_A4_QUESTIONS && (
        <p className="mt-2 text-xs text-[#475569]">
          Only the first {MAX_A4_QUESTIONS} selected questions fit. Deselect an
          earlier question to include a later one.
        </p>
      )}

      <div className="mt-4 flex flex-col gap-3">
        {questions.map((q, idx) => {
          const badge = getVerificationBadge(q.source.verificationStatus);
          return (
            <div
              key={q.id}
              className={`rounded-xl border p-3.5 transition-colors ${
                q.selected
                  ? "border-[#B8DCE6] bg-[#F4F6F8]/70"
                  : "border-[#E2E8F0] bg-white"
              }`}
            >
              <div className="flex items-start gap-3">
                <input
                  type="checkbox"
                  checked={q.selected}
                  onChange={() => onToggleQuestion(q.id)}
                  aria-label={`Include question ${idx + 1} in A4 PDF`}
                  className="mt-1 h-4 w-4 rounded border-[#64748B] accent-[#0D4F66]"
                />
                <div className="min-w-0 flex-1">
                  <textarea
                    rows={2}
                    value={q.question}
                    onChange={(e) => onUpdateQuestionText(q.id, e.target.value)}
                    aria-label={`Edit clinician question ${idx + 1}`}
                    className="w-full resize-none rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold leading-relaxed text-[#0F172A] focus:border-[#0E7490] focus:bg-white focus:outline-none"
                  />
                  <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] text-[#475569]">
                      {q.reason}
                    </span>
                    <button
                      type="button"
                      onClick={() => onSelectSource(q.source)}
                      className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold transition-opacity hover:opacity-85 ${badge.classes}`}
                    >
                      {q.source.fileName} p.{q.source.pageNumber} ·{" "}
                      {badge.label}
                    </button>
                  </div>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      <div className="mt-4 flex gap-2">
        <input
          type="text"
          value={newQuestionText}
          onChange={(e) => setNewQuestionText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              handleAdd();
            }
          }}
          aria-label="Add another question for your doctor"
          placeholder="Add another question for your doctor..."
          className="flex-1 rounded-full border border-[#CBD5E1] bg-[#F4F6F8]/70 px-4 py-2 text-xs text-[#0F172A] placeholder:text-[#475569] focus:border-[#0E7490] focus:bg-white focus:outline-none"
        />
        <button
          type="button"
          onClick={handleAdd}
          className="inline-flex items-center gap-1 rounded-full border border-[#0D4F66] bg-white px-3.5 py-2 text-xs font-semibold text-[#0D4F66] hover:bg-[#E6F4F8]"
        >
          <Plus className="h-3.5 w-3.5" aria-hidden="true" />
          Add
        </button>
      </div>
    </section>
  );
}
