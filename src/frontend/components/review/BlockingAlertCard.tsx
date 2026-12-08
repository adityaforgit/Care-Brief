"use client";

import { ArrowLeft, ShieldAlert } from "lucide-react";
import type { VerifiedBrief } from "@/shared/schemas/carebrief.schema";
import ReviewNotices from "@/frontend/components/review/ReviewNotices";

interface BlockingAlertCardProps {
  brief: VerifiedBrief;
  backLabel: string;
  onBack: () => void;
  onReset: () => void;
}

export default function BlockingAlertCard({
  brief,
  backLabel,
  onBack,
  onReset,
}: BlockingAlertCardProps) {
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
                  <span className="font-semibold text-[#0F172A]">
                    {doc.fileName}:
                  </span>{" "}
                  {doc.reason}
                </li>
              ))}
            </ul>
          </div>
        )}

        {Boolean(brief.reviewNotices?.length) && (
          <div className="mt-6">
            <ReviewNotices notices={brief.reviewNotices} />
          </div>
        )}
        <div className="mt-6 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 rounded-full bg-[#0D4F66] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0891B2]"
          >
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            {backLabel}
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
