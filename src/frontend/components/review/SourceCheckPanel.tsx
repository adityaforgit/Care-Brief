"use client";

import { useEffect, useRef } from "react";
import { CheckCircle2, FileText, Sparkles, X } from "lucide-react";
import type {
  ExtractedPage,
  VerifiedBrief,
  VerifiedSourceRef,
} from "@/shared/schemas/carebrief.schema";
import { getVerificationBadge } from "@/frontend/components/review/verification-badges";

interface SourceCheckPanelProps {
  activeSource: VerifiedSourceRef | null;
  matchedSourcePage: ExtractedPage | null;
  clinicalDocuments: VerifiedBrief["clinicalDocuments"];
  onClearSource: () => void;
}

export default function SourceCheckPanel({
  activeSource,
  matchedSourcePage,
  clinicalDocuments,
  onClearSource,
}: SourceCheckPanelProps) {
  const headingRef = useRef<HTMLHeadingElement>(null);
  const triggerRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (activeSource) {
      if (
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== headingRef.current
      ) {
        triggerRef.current = document.activeElement;
      }
      headingRef.current?.focus();
    }
  }, [activeSource]);

  return (
    <aside
      aria-label="Side-by-side source verification"
      className="lg:sticky lg:top-24 lg:col-span-5 lg:self-start"
    >
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
        <div className="flex items-center justify-between gap-2 border-b border-[#E2E8F0] pb-3">
          <div className="flex items-center gap-2">
            <FileText className="h-4 w-4 text-[#0D4F66]" aria-hidden="true" />
            <h2
              ref={headingRef}
              tabIndex={-1}
              className="scroll-mt-24 text-sm font-bold text-[#0F172A]"
            >
              Side-by-Side Source Check
            </h2>
          </div>
          {activeSource && (
            <button
              type="button"
              onClick={() => {
                onClearSource();
                triggerRef.current?.focus();
              }}
              aria-label="Clear selected source"
              className="rounded-lg p-1 text-[#64748B] hover:bg-[#F4F6F8]"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {!activeSource ? (
          <div className="py-10 text-center">
            <Sparkles
              className="mx-auto h-6 w-6 text-[#0891B2]"
              aria-hidden="true"
            />
            <p className="mt-2.5 text-xs font-semibold text-[#0F172A]">
              Click any source citation badge to inspect the original page
            </p>
            <p className="mt-1 text-[11px] text-[#475569]">
              CareBrief anchors every question and flag to the extracted page
              text.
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
                  className="max-h-72 w-full bg-[#F4F6F8] object-contain"
                />
              </div>
            )}

            {matchedSourcePage?.text && (
              <div className="mt-3">
                <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
                  Extracted Page Text
                </p>
                <pre className="mt-1.5 max-h-72 overflow-y-auto whitespace-pre-wrap rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] p-3 font-mono text-[11px] leading-relaxed text-[#334155]">
                  {matchedSourcePage.text}
                </pre>
              </div>
            )}

            {!matchedSourcePage && (
              <p className="mt-3 text-xs text-[#475569]">
                {activeSource.verificationStatus === "family_reported"
                  ? `Origin: ${activeSource.fileName}.`
                  : "The cited page is unavailable. Check the original record before relying on this finding."}
              </p>
            )}
            {matchedSourcePage &&
              !matchedSourcePage.text &&
              !matchedSourcePage.imageDataUrl && (
                <p className="mt-3 text-xs text-[#475569]">
                  This page has no text or preview in the brief. Check the
                  original PDF.
                </p>
              )}
          </div>
        )}

        <div className="mt-4 border-t border-[#E2E8F0] pt-3">
          <p className="font-mono text-[10px] font-semibold uppercase tracking-wider text-[#475569]">
            Included Clinical Documents
          </p>
          <ul className="mt-2 flex flex-col gap-1.5 text-xs text-[#334155]">
            {clinicalDocuments.map((doc) => (
              <li key={doc.fileId} className="flex items-center gap-2">
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-[#0D4F66]"
                  aria-hidden="true"
                />
                <span className="truncate font-medium">{doc.fileName}</span>
                <span className="ml-auto shrink-0 font-mono text-[10px] text-[#475569]">
                  {doc.documentType}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </aside>
  );
}
