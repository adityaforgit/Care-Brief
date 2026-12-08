"use client";

import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Download,
  FileWarning,
  MessageSquareQuote,
  Pill,
} from "lucide-react";
import ActionNowPanel from "@/frontend/components/review/ActionNowPanel";
import BlockingAlertCard from "@/frontend/components/review/BlockingAlertCard";
import QuestionsEditorSection from "@/frontend/components/review/QuestionsEditorSection";
import ReviewNotices from "@/frontend/components/review/ReviewNotices";
import SafetyFlagsSection from "@/frontend/components/review/SafetyFlagsSection";
import SourceCheckPanel from "@/frontend/components/review/SourceCheckPanel";
import { getVerificationBadge } from "@/frontend/components/review/verification-badges";
import { buildReviewActions } from "@/frontend/data/review-actions";
import { generateVisitBriefPdfBlob } from "@/frontend/services/a4-pdf-generator";
import type {
  VerifiedBrief,
  VerifiedSourceRef,
} from "@/shared/schemas/carebrief.schema";

interface BriefReviewViewProps {
  brief: VerifiedBrief;
  onBriefChange: (updater: (prev: VerifiedBrief) => VerifiedBrief) => void;
  onBack: () => void;
  onReset: () => void;
  backLabel?: string;
}

export default function BriefReviewView({
  brief,
  onBriefChange,
  onBack,
  onReset,
  backLabel = "Edit Files",
}: BriefReviewViewProps) {
  const [activeSource, setActiveSource] = useState<VerifiedSourceRef | null>(
    null,
  );
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [checkedActionIds, setCheckedActionIds] = useState(
    () => new Set<string>(),
  );
  const headingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const handleDownloadPdf = async () => {
    setIsExporting(true);
    setExportError(null);
    try {
      const blob = await generateVisitBriefPdfBlob(brief, checkedActionIds);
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

  if (brief.status !== "ok") {
    return (
      <BlockingAlertCard
        brief={brief}
        backLabel={backLabel}
        onBack={onBack}
        onReset={onReset}
      />
    );
  }

  const { actions, remainingFlags } = buildReviewActions(brief);
  const matchedSourcePage = activeSource
    ? (brief.sourcePages.find(
        (p) =>
          p.fileId === activeSource.fileId &&
          p.pageNumber === activeSource.pageNumber,
      ) ?? null)
    : null;

  return (
    <div className="mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {isExporting
          ? "Generating one-page A4 PDF."
          : activeSource
            ? `Inspecting source ${activeSource.fileName} page ${activeSource.pageNumber}.`
            : ""}
      </div>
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
              <h1
                ref={headingRef}
                tabIndex={-1}
                className="scroll-mt-24 text-lg font-bold text-[#0F172A]"
              >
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
          onClick={() => void handleDownloadPdf()}
          disabled={isExporting}
          className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 disabled:opacity-50"
          style={{
            background: "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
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

      <ActionNowPanel
        actions={actions}
        checkedIds={checkedActionIds}
        setCheckedIds={setCheckedActionIds}
        onSelectSource={setActiveSource}
      />

      <ReviewNotices notices={brief.reviewNotices} />

      {brief.excludedDocuments.length > 0 && (
        <div className="mb-6 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-900">
          <FileWarning
            className="mt-0.5 h-4 w-4 shrink-0 text-amber-700"
            aria-hidden="true"
          />
          <div>
            <span className="font-semibold">Excluded non-medical PDF(s):</span>{" "}
            {brief.excludedDocuments
              .map((d) => `${d.fileName} (${d.reason})`)
              .join(" · ")}
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="flex flex-col gap-6 lg:col-span-7">
          <SafetyFlagsSection
            {...remainingFlags}
            onSelectSource={setActiveSource}
          />

          <QuestionsEditorSection
            questions={brief.questions}
            onToggleQuestion={(id) =>
              onBriefChange((prev) => ({
                ...prev,
                questions: prev.questions.map((q) =>
                  q.id === id ? { ...q, selected: !q.selected } : q,
                ),
              }))
            }
            onUpdateQuestionText={(id, nextText) =>
              onBriefChange((prev) => ({
                ...prev,
                questions: prev.questions.map((q) =>
                  q.id === id ? { ...q, question: nextText } : q,
                ),
              }))
            }
            onAddCustomQuestion={(questionText) =>
              onBriefChange((prev) => ({
                ...prev,
                questions: [
                  ...prev.questions,
                  {
                    id: `custom-${crypto.randomUUID()}`,
                    question: questionText,
                    focusRelevance: prev.visitPurpose,
                    priority: 2,
                    reason: "Added by user during review.",
                    selected: true,
                    source: {
                      fileId: "family",
                      fileName: "User Added",
                      pageNumber: 1,
                      quote: questionText,
                      verificationStatus: "family_reported",
                    },
                  },
                ],
              }))
            }
            onSelectSource={setActiveSource}
          />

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
                      className="mt-1 font-mono text-[10px] font-semibold text-[#0E7490] hover:underline"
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
                      className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-left font-mono text-xs font-semibold text-[#0E7490] hover:underline"
                    >
                      <span>
                        {m.source.fileName} p.{m.source.pageNumber}
                      </span>
                      {m.status === "rule_based_candidate" ? (
                        <span className="rounded bg-amber-100 px-1.5 py-0.5 font-sans text-amber-900">
                          Rule-based candidate · Confirm with clinician
                        </span>
                      ) : (
                        <span>
                          {
                            getVerificationBadge(m.source.verificationStatus)
                              .label
                          }
                        </span>
                      )}
                    </button>
                  </div>
                ))}
                {brief.allergies.length === 0 &&
                  brief.medications.length === 0 && (
                    <p className="text-xs text-[#475569]">
                      No medication or allergy lines extracted.
                    </p>
                  )}
              </div>
            </section>

            <section className="rounded-2xl border border-[#B8DCE6] bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-sm font-bold text-[#0F172A]">
                  <MessageSquareQuote
                    className="h-4 w-4 text-[#0891B2]"
                    aria-hidden="true"
                  />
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
                    <p className="text-[#475569]">
                      No family voice or written note attached.
                    </p>
                  )}
              </div>
            </section>
          </div>
        </div>

        <SourceCheckPanel
          activeSource={activeSource}
          matchedSourcePage={matchedSourcePage}
          clinicalDocuments={brief.clinicalDocuments}
          onClearSource={() => setActiveSource(null)}
        />
      </div>
    </div>
  );
}
