import type { Dispatch, SetStateAction } from "react";
import type { VerifiedSourceRef } from "@/shared/schemas/carebrief.schema";
import {
  CLINICIAN_CONFIRMATION,
  EMERGENCY_MESSAGE,
  type ReviewAction,
} from "@/frontend/data/review-actions";

interface ActionNowPanelProps {
  actions: ReviewAction[];
  checkedIds: ReadonlySet<string>;
  setCheckedIds: Dispatch<SetStateAction<Set<string>>>;
  onSelectSource: (source: VerifiedSourceRef) => void;
}

export default function ActionNowPanel({
  actions,
  checkedIds,
  setCheckedIds,
  onSelectSource,
}: ActionNowPanelProps) {
  return (
    <section
      aria-labelledby="action-now-heading"
      className="mb-6 rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs"
    >
      <h2
        id="action-now-heading"
        className="text-base font-bold text-[#0F172A]"
      >
        Action now
      </h2>
      <p className="mt-2 rounded-lg bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-900">
        {EMERGENCY_MESSAGE} <span className="font-normal">(India)</span>
      </p>
      {actions.length === 0 ? (
        <p className="mt-3 text-xs text-[#475569]">
          No actions flagged from these records.
        </p>
      ) : (
        <div className="mt-3 grid gap-3 md:grid-cols-2">
          {actions.map((action) => {
            const title = action.label
              ? `${action.label} · ${action.title}`
              : action.title;
            return (
              <article
                key={action.id}
                className="rounded-xl border border-amber-200 bg-amber-50/60 p-4"
              >
                <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold text-amber-900">
                  <span className="rounded-full bg-amber-100 px-2.5 py-0.5">
                    {action.priority} priority
                  </span>
                  <span>{CLINICIAN_CONFIRMATION}</span>
                </div>
                <h3 className="mt-2 text-sm font-bold text-[#0F172A]">
                  {title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-[#334155]">
                  {action.question}
                </p>
                <ul
                  className="mt-2 flex flex-wrap gap-2"
                  aria-label={
                    action.kind === "possible-duplicate"
                      ? "Medication citations"
                      : "Source citations"
                  }
                >
                  {action.citations.map(({ name, source }, index) => (
                    <li key={`${source.fileId}-${source.pageNumber}-${index}`}>
                      <button
                        type="button"
                        onClick={() => onSelectSource(source)}
                        className="min-h-[24px] rounded-lg border border-amber-200 bg-white px-2.5 py-1 text-left text-xs font-semibold text-[#0D4F66] hover:underline"
                      >
                        {name && `${name} · `}
                        {source.fileName} p.{source.pageNumber}
                      </button>
                    </li>
                  ))}
                </ul>
                <label className="mt-3 inline-flex min-h-[24px] items-center gap-2 text-xs font-medium text-[#0F172A]">
                  <input
                    type="checkbox"
                    checked={checkedIds.has(action.id)}
                    onChange={(event) => {
                      const checked = event.currentTarget.checked;
                      setCheckedIds((previous) => {
                        const next = new Set(previous);
                        if (checked) next.add(action.id);
                        else next.delete(action.id);
                        return next;
                      });
                    }}
                    aria-label={`Checked against source for ${title}`}
                    className="h-4 w-4 accent-[#0D4F66]"
                  />
                  Checked against source
                </label>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
