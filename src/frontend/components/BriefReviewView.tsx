"use client";

import { useState } from "react";
import {
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Download,
  FileText,
  FileWarning,
  HelpCircle,
  MessageSquareQuote,
  Pill,
  Plus,
  ShieldAlert,
  Sparkles,
  X,
} from "lucide-react";
import type {
  QuoteVerificationStatus,
  VerifiedBrief,
  VerifiedSourceRef,
} from "@/shared/schemas/carebrief.schema";
import { generateVisitBriefPdfBlob } from "@/frontend/services/a4-pdf-generator";

interface BriefReviewViewProps {
  brief: VerifiedBrief;
  onBriefChange: (updater: (prev: VerifiedBrief) => VerifiedBrief) => void;
  onBack: () => void;
  onReset: () => void;
  backLabel?: string;
}

function getVerificationBadge(status: QuoteVerificationStatus): {
  label: string;
  classes: string;
} {
  switch (status) {
    case "verified":
      return {
        label: "Source verified",
        classes: "border-teal-200 bg-teal-50 text-[#0D4F66]",
      };
    case "image_derived":
      return {
        label: "Scanned / image page",
        classes: "border-[#B8DCE6] bg-[#E6F4F8] text-[#0D4F66]",
      };
    case "family_reported":
      return {
        label: "Family reported",
        classes: "border-[#B8DCE6] bg-[#E0F2FE] text-[#0D4F66]",
      };
    case "source_needs_checking":
      return {
        label: "Source needs checking",
        classes: "border-amber-300 bg-amber-50 text-amber-900",
      };
  }
}

export default function BriefReviewView({
  brief,
  onBriefChange,
  onBack,
  onReset,
  backLabel = "Edit Files",
}: BriefReviewViewProps) {
  const [activeSource, setActiveSource] = useState<VerifiedSourceRef | null>(null);
  const [newQuestionText, setNewQuestionText] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);

  const toggleQuestion = (id: string) => {
    onBriefChange((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === id ? { ...q, selected: !q.selected } : q,
      ),
    }));
  };

  const updateQuestionText = (id: string, nextText: string) => {
    onBriefChange((prev) => ({
      ...prev,
      questions: prev.questions.map((q) =>
        q.id === id ? { ...q, question: nextText } : q,
      ),
    }));
  };

  const addCustomQuestion = () => {
    const trimmed = newQuestionText.trim();
    if (!trimmed) return;
    onBriefChange((prev) => ({
      ...prev,
      questions: [
        ...prev.questions,
        {
          id: `custom-${crypto.randomUUID()}`,
          question: trimmed,
          focusRelevance: prev.visitPurpose,
          priority: 2,
          reason: "Added by user during review.",
          selected: true,
          source: {
            fileId: "family",
            fileName: "User Added",
            pageNumber: 1,
            quote: trimmed,
            verificationStatus: "family_reported",
          },
        },
      ],
    }));
    setNewQuestionText("");
  };

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      const blob = await generateVisitBriefPdfBlob(brief);
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `CareBrief_${brief.visitPurpose.replace(/\s+/g, "_")}.pdf`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch {
      setExportError("Could not generate the A4 PDF. Please try again.");
    } finally {
      setIsExporting(false);
    }
  };

  // Blocking screens: all_non_medical or patient_id_mismatch
  if (brief.status !== "ok") {
    return (
      <div className="mx-auto max-w-3xl px-5 py-10 sm:px-8">
        <div className="rounded-2xl border border-amber-300 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex items-start gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-amber-100 text-amber-800">
              <ShieldAlert className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-mono text-xs font-semibold uppercase tracking-wider text-amber-800">
                {brief.status === "all_non_medical"
                  ? "Out-of-Topic Files Detected"
                  : "Patient Identifier Mismatch"}
              </p>
              <h2 className="mt-1 text-xl font-bold text-[#0F172A]">
                {brief.status === "all_non_medical"
                  ? "No clinical medical records found"
                  : "Records belong to different patients"}
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#475569]">
                {brief.blockingReason}
              </p>
            </div>
          </div>

          {brief.excludedDocuments.length > 0 && (
            <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] p-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Files Reviewed
              </p>
              <ul className="mt-2 flex flex-col gap-1.5 text-xs text-[#334155]">
                {brief.excludedDocuments.map((doc) => (
                  <li key={doc.fileId}>
                    <span className="font-semibold text-[#0F172A]">{doc.fileName}:</span>{" "}
                    {doc.reason}
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="mt-6 flex flex-wrap gap-3">
            <button
              type="button"
              onClick={onBack}
              className="inline-flex items-center gap-2 rounded-full bg-[#0D4F66] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0891B2]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Back to Edit Files
            </button>
            <button
              type="button"
              onClick={onReset}
              className="rounded-full border border-[#CBD5E1] bg-white px-4 py-2.5 text-xs font-semibold text-[#475569] hover:text-[#0F172A]"
            >
              Clear all
            </button>
          </div>
        </div>
      </div>
    );
  }

  const matchedSourcePage = activeSource
    ? brief.sourcePages.find(
        (p) =>
          p.fileId === activeSource.fileId &&
          p.pageNumber === activeSource.pageNumber,
      ) ?? brief.sourcePages.find((p) => p.fileId === activeSource.fileId)
    : null;

  const selectedCount = brief.questions.filter((q) => q.selected).length;

  return (
    <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
      {/* Top Action Bar */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-[#CBD5E1] bg-white p-4 shadow-xs sm:px-6">
        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-[#F4F6F8] px-3.5 py-1.5 text-xs font-semibold text-[#0D4F66] hover:border-[#0891B2] hover:bg-[#E6F4F8]"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            {backLabel}
          </button>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-lg font-bold text-[#0F172A]">
                Visit Brief Review
              </h1>
              <span className="rounded-full bg-[#E6F4F8] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-[#0D4F66]">
                {brief.visitPurpose}
              </span>
              <span
                className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${
                  brief.analysisMode === "gemini"
                    ? "border-teal-200 bg-teal-50 text-[#0D4F66]"
                    : "border-amber-200 bg-amber-50 text-amber-900"
                }`}
              >
                {brief.analysisMode === "gemini"
                  ? "Gemini"
                  : "Rule-based fallback"}
              </span>
            </div>
            {brief.fallbackReason && (
              <p className="mt-0.5 text-[11px] text-amber-800">
                {brief.fallbackReason}
              </p>
            )}
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownloadPdf}
          disabled={isExporting}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50"
          style={{
            background: "linear-gradient(135deg, #0D4F66 0%, #0891B2 100%)",
          }}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          {isExporting ? "Generating A4 PDF..." : "Download 1-Page A4 PDF"}
        </button>
      </div>

      {exportError && (
        <div
          role="alert"
          className="mb-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs font-medium text-rose-800"
        >
          {exportError}
        </div>
      )}

      {/* Excluded Non-Medical Files Banner */}
      {brief.excludedDocuments.length > 0 && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900">
          <FileWarning className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <span className="font-semibold">Excluded non-medical PDF(s):</span>{" "}
            {brief.excludedDocuments
              .map((d) => `${d.fileName} (${d.reason})`)
              .join(" · ")}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Main Review Column */}
        <div className="flex flex-col gap-6 lg:col-span-7">
          {/* Safety Conflicts, Missing & Unreadable */}
          {(brief.conflicts.length > 0 ||
            brief.missingFields.length > 0 ||
            brief.unreadableItems.length > 0) && (
            <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
              <h2 className="text-base font-bold text-[#0F172A]">
                Safety Flags &amp; Clarification Needed
              </h2>
              <div className="mt-3.5 flex flex-col gap-3">
                {brief.conflicts.map((conflict, idx) => (
                  <article
                    key={`${conflict.topic}-${idx}`}
                    className="rounded-xl border border-rose-200 bg-rose-50/60 p-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-semibold text-rose-800">
                        <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                        Cross-Record Conflict
                      </span>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          onClick={() => setActiveSource(conflict.sourceA)}
                          className="rounded-full border border-rose-200 bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D4F66] hover:border-[#0891B2]"
                        >
                          {conflict.sourceA.fileName} p.{conflict.sourceA.pageNumber}
                        </button>
                        <button
                          type="button"
                          onClick={() => setActiveSource(conflict.sourceB)}
                          className="rounded-full border border-rose-200 bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D4F66] hover:border-[#0891B2]"
                        >
                          {conflict.sourceB.fileName} p.{conflict.sourceB.pageNumber}
                        </button>
                      </div>
                    </div>
                    <p className="mt-2 text-sm font-bold text-[#0F172A]">
                      {conflict.topic}
                    </p>
                    <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                      {conflict.summary}
                    </p>
                  </article>
                ))}

                {brief.missingFields.map((item, idx) => {
                  const badge = getVerificationBadge(item.source.verificationStatus);
                  return (
                    <article
                      key={`${item.field}-${idx}`}
                      className="rounded-xl border border-amber-200 bg-amber-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                          {item.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveSource(item.source)}
                          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${badge.classes}`}
                        >
                          {item.source.fileName} p.{item.source.pageNumber} · {badge.label}
                        </button>
                      </div>
                      <p className="mt-2 text-xs font-bold text-[#0F172A]">
                        {item.field}
                      </p>
                      <p className="mt-0.5 text-xs text-[#475569]">{item.context}</p>
                    </article>
                  );
                })}

                {brief.unreadableItems.map((item, idx) => {
                  const badge = getVerificationBadge(item.source.verificationStatus);
                  return (
                    <article
                      key={`${item.item}-${idx}`}
                      className="rounded-xl border border-amber-300 bg-amber-50/60 p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                          {item.label}
                        </span>
                        <button
                          type="button"
                          onClick={() => setActiveSource(item.source)}
                          className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${badge.classes}`}
                        >
                          {item.source.fileName} p.{item.source.pageNumber} · {badge.label}
                        </button>
                      </div>
                      <p className="mt-2 text-xs font-bold text-[#0F172A]">
                        {item.item}
                      </p>
                      <p className="mt-0.5 text-xs text-[#475569]">{item.reason}</p>
                    </article>
                  );
                })}
              </div>
            </section>
          )}

          {/* Editable Questions List */}
          <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <HelpCircle className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
                <h2 className="text-base font-bold text-[#0F172A]">
                  Questions for Your Doctor
                </h2>
              </div>
              <span className="font-mono text-xs font-semibold text-[#0D4F66]">
                {selectedCount} included on A4 brief
              </span>
            </div>

            <div className="mt-4 flex flex-col gap-3">
              {brief.questions.map((q) => {
                const badge = getVerificationBadge(q.source.verificationStatus);
                return (
                  <div
                    key={q.id}
                    className={`rounded-xl border p-3.5 transition-colors ${
                      q.selected
                        ? "border-[#B8DCE6] bg-[#F4F6F8]/60"
                        : "border-[#E2E8F0] bg-white opacity-65"
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={q.selected}
                        onChange={() => toggleQuestion(q.id)}
                        aria-label="Include question in A4 PDF"
                        className="mt-1 h-4 w-4 rounded border-[#CBD5E1] accent-[#0D4F66]"
                      />
                      <div className="min-w-0 flex-1">
                        <textarea
                          rows={2}
                          value={q.question}
                          onChange={(e) => updateQuestionText(q.id, e.target.value)}
                          aria-label="Edit clinician question"
                          className="w-full resize-none rounded-lg border border-transparent bg-transparent px-1.5 py-1 text-xs font-semibold leading-relaxed text-[#0F172A] focus:border-[#0891B2] focus:bg-white focus:outline-none"
                        />
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] text-[#64748B]">
                            {q.reason}
                          </span>
                          <button
                            type="button"
                            onClick={() => setActiveSource(q.source)}
                            className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold transition-opacity hover:opacity-85 ${badge.classes}`}
                          >
                            {q.source.fileName} p.{q.source.pageNumber} · {badge.label}
                          </button>
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Add custom question without re-calling Gemini */}
            <div className="mt-4 flex gap-2">
              <input
                type="text"
                value={newQuestionText}
                onChange={(e) => setNewQuestionText(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCustomQuestion();
                  }
                }}
                placeholder="Add another question for your doctor..."
                className="flex-1 rounded-full border border-[#CBD5E1] bg-[#F4F6F8]/60 px-4 py-2 text-xs text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0891B2] focus:bg-white focus:outline-none"
              />
              <button
                type="button"
                onClick={addCustomQuestion}
                className="inline-flex items-center gap-1 rounded-full border border-[#0D4F66] bg-white px-3.5 py-2 text-xs font-semibold text-[#0D4F66] hover:bg-[#E6F4F8]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Add
              </button>
            </div>
          </section>

          {/* Allergies, Medications & Family Note */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2">
            <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
              <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                <Pill className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
                Medications &amp; Allergies
              </h3>
              <div className="mt-3 flex flex-col gap-2.5 text-xs">
                {brief.allergies.map((a, idx) => (
                  <div
                    key={`${a.substance}-${idx}`}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F8]/60 p-2.5"
                  >
                    <p className="font-semibold text-[#0F172A]">
                      Allergy: {a.displayLabel}
                    </p>
                    <button
                      type="button"
                      onClick={() => setActiveSource(a.source)}
                      className="mt-1 font-mono text-[10px] text-[#0891B2] hover:underline"
                    >
                      {a.source.fileName} p.{a.source.pageNumber}
                    </button>
                  </div>
                ))}
                {brief.medications.map((m, idx) => (
                  <div
                    key={`${m.name}-${idx}`}
                    className="rounded-lg border border-[#E2E8F0] bg-[#F4F6F8]/60 p-2.5"
                  >
                    <p className="font-semibold text-[#0F172A]">
                      {m.name} — {m.dose}
                    </p>
                    <p className="text-[11px] text-[#475569]">{m.frequency}</p>
                    <button
                      type="button"
                      onClick={() => setActiveSource(m.source)}
                      className="mt-1 font-mono text-[10px] text-[#0891B2] hover:underline"
                    >
                      {m.source.fileName} p.{m.source.pageNumber}
                    </button>
                  </div>
                ))}
                {brief.allergies.length === 0 && brief.medications.length === 0 && (
                  <p className="text-xs text-[#64748B]">
                    No medication or allergy lines extracted.
                  </p>
                )}
              </div>
            </section>

            <section className="rounded-2xl border border-[#B8DCE6] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                  <MessageSquareQuote className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
                  Caregiver Context
                </h3>
                <span className="rounded-full bg-[#E0F2FE] px-2 py-0.5 text-[10px] font-semibold text-[#0D4F66]">
                  Family reported
                </span>
              </div>
              <div className="mt-3 flex flex-col gap-2 text-xs text-[#475569]">
                {brief.familyReported.textNote && (
                  <p>&ldquo;{brief.familyReported.textNote}&rdquo;</p>
                )}
                {brief.familyReported.voiceSummary && (
                  <p>Voice summary: {brief.familyReported.voiceSummary}</p>
                )}
                {!brief.familyReported.textNote &&
                  !brief.familyReported.voiceSummary && (
                    <p className="text-[#64748B]">No family voice or written note attached.</p>
                  )}
              </div>
            </section>
          </div>
        </div>

        {/* Right Sticky Column: Side-by-Side Source Check */}
        <aside className="lg:sticky lg:top-24 lg:col-span-5 lg:self-start">
          <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
            <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
              <div className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-[#0D4F66]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#0F172A]">
                  Side-by-Side Source Check
                </h2>
              </div>
              {activeSource && (
                <button
                  type="button"
                  onClick={() => setActiveSource(null)}
                  aria-label="Clear selected source"
                  className="rounded-lg p-1 text-[#64748B] hover:bg-[#F4F6F8]"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>

            {!activeSource ? (
              <div className="py-10 text-center">
                <Sparkles className="mx-auto h-6 w-6 text-[#0891B2]" aria-hidden="true" />
                <p className="mt-2.5 text-xs font-semibold text-[#0F172A]">
                  Click any source citation badge to inspect the original page
                </p>
                <p className="mt-1 text-[11px] text-[#64748B]">
                  CareBrief anchors every question and flag to the extracted page text.
                </p>
              </div>
            ) : (
              <div className="mt-3.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-mono text-xs font-bold text-[#0D4F66]">
                    {activeSource.fileName} · Page {activeSource.pageNumber}
                  </p>
                  <span
                    className={`rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                      getVerificationBadge(activeSource.verificationStatus).classes
                    }`}
                  >
                    {getVerificationBadge(activeSource.verificationStatus).label}
                  </span>
                </div>

                <div className="mt-3 rounded-xl border border-[#B8DCE6] bg-[#E6F4F8]/60 p-3">
                  <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#0D4F66]">
                    Cited Quote
                  </p>
                  <p className="mt-1 font-mono text-xs text-[#0F172A]">
                    &ldquo;{activeSource.quote}&rdquo;
                  </p>
                </div>

                {matchedSourcePage?.imageDataUrl && (
                  <div className="mt-3 overflow-hidden rounded-xl border border-[#CBD5E1]">
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={matchedSourcePage.imageDataUrl}
                      alt={`${activeSource.fileName} page ${activeSource.pageNumber}`}
                      className="max-h-72 w-full object-contain bg-[#F4F6F8]"
                    />
                  </div>
                )}

                {matchedSourcePage?.text && (
                  <div className="mt-3">
                    <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                      Extracted Page Text
                    </p>
                    <pre className="mt-1.5 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] p-3 font-mono text-[11px] leading-relaxed text-[#334155]">
                      {matchedSourcePage.text}
                    </pre>
                  </div>
                )}

                {!matchedSourcePage && (
                  <p className="mt-3 text-xs text-[#64748B]">
                    Origin: {activeSource.fileName} (caregiver or user-added note).
                  </p>
                )}
              </div>
            )}

            <div className="mt-4 border-t border-[#E2E8F0] pt-3">
              <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#64748B]">
                Included Clinical Documents
              </p>
              <ul className="mt-2 flex flex-col gap-1.5 text-xs text-[#334155]">
                {brief.clinicalDocuments.map((doc) => (
                  <li key={doc.fileId} className="flex items-center gap-2">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-teal-600" aria-hidden="true" />
                    <span className="truncate font-medium">{doc.fileName}</span>
                    <span className="ml-auto shrink-0 font-mono text-[10px] text-[#64748B]">
                      {doc.documentType}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
