"use client";

import { AlertTriangle } from "lucide-react";
import type {
  PossibleDuplicateIngredient,
  VerifiedConflict,
  VerifiedMissingField,
  VerifiedSourceRef,
  VerifiedUnreadableItem,
} from "@/shared/schemas/carebrief.schema";
import { getVerificationBadge } from "@/frontend/components/review/verification-badges";

interface SafetyFlagsSectionProps {
  conflicts: VerifiedConflict[];
  possibleDuplicates?: PossibleDuplicateIngredient[];
  missingFields: VerifiedMissingField[];
  unreadableItems: VerifiedUnreadableItem[];
  onSelectSource: (source: VerifiedSourceRef) => void;
}

export default function SafetyFlagsSection({
  conflicts,
  possibleDuplicates = [],
  missingFields,
  unreadableItems,
  onSelectSource,
}: SafetyFlagsSectionProps) {
  if (
    conflicts.length === 0 &&
    possibleDuplicates.length === 0 &&
    missingFields.length === 0 &&
    unreadableItems.length === 0
  ) {
    return null;
  }

  return (
    <section className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
      <h2 className="text-base font-bold text-[#0F172A]">
        Safety Flags &amp; Clarification Needed
      </h2>
      <div className="mt-3.5 flex flex-col gap-3">
        {possibleDuplicates.map(({ ingredient, entries, question }) => (
          <article
            key={ingredient}
            className="rounded-xl border border-amber-200 bg-amber-50/60 p-4"
          >
            <h3 className="text-sm font-bold text-amber-900">
              Possible duplicate · {ingredient}
            </h3>
            <p className="mt-1 text-xs text-[#334155]">{question}</p>
            <ul
              className="mt-2 flex flex-wrap gap-2"
              aria-label="Medication citations"
            >
              {entries.map(({ name, source }, index) => (
                <li key={`${source.fileId}-${source.pageNumber}-${index}`}>
                  <button
                    type="button"
                    onClick={() => onSelectSource(source)}
                    className="rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-left text-xs font-semibold text-[#0D4F66] hover:underline"
                  >
                    {name} · {source.fileName} p.{source.pageNumber}
                  </button>
                </li>
              ))}
            </ul>
          </article>
        ))}

        {conflicts.map((conflict, idx) => (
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
                {[conflict.sourceA, conflict.sourceB].map((src, sIdx) => (
                  <button
                    key={`${src.fileId}-${src.pageNumber}-${sIdx}`}
                    type="button"
                    onClick={() => onSelectSource(src)}
                    className="rounded-full border border-rose-200 bg-white px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D4F66] hover:border-[#0891B2]"
                  >
                    {src.fileName} p.{src.pageNumber}
                  </button>
                ))}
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

        {[
          ...missingFields.map((m) => ({
            title: m.field,
            label: m.label,
            detail: m.context,
            source: m.source,
            border: "border-amber-200",
          })),
          ...unreadableItems.map((u) => ({
            title: u.item,
            label: u.label,
            detail: u.reason,
            source: u.source,
            border: "border-amber-300",
          })),
        ].map((item, idx) => {
          const badge = getVerificationBadge(item.source.verificationStatus);
          return (
            <article
              key={`${item.title}-${idx}`}
              className={`rounded-xl border ${item.border} bg-amber-50/60 p-4`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900">
                  {item.label}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectSource(item.source)}
                  className={`rounded-full border px-2.5 py-0.5 font-mono text-[10px] font-semibold ${badge.classes}`}
                >
                  {item.source.fileName} p.{item.source.pageNumber} ·{" "}
                  {badge.label}
                </button>
              </div>
              <p className="mt-2 text-xs font-bold text-[#0F172A]">
                {item.title}
              </p>
              <p className="mt-0.5 text-xs text-[#475569]">{item.detail}</p>
            </article>
          );
        })}
      </div>
    </section>
  );
}
