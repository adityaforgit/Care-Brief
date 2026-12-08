"use client";

import { CheckCircle2, Loader2, Sparkles } from "lucide-react";
import {
  VISIT_PURPOSES,
  type VisitPurpose,
} from "@/shared/schemas/carebrief.schema";

interface VisitSetupSidebarProps {
  visitPurpose: VisitPurpose;
  onSelectPurpose: (purpose: VisitPurpose) => void;
  pdfCount: number;
  photoCount: number;
  hasFamilyContext: boolean;
  voiceCaptureActive: boolean;
  consentChecked: boolean;
  onToggleConsent: (checked: boolean) => void;
  canPrepareBrief: boolean;
  isAnalyzing: boolean;
  onPrepareBrief: () => void;
  onResetAll: () => void;
}

export default function VisitSetupSidebar({
  visitPurpose,
  onSelectPurpose,
  pdfCount,
  photoCount,
  hasFamilyContext,
  voiceCaptureActive,
  consentChecked,
  onToggleConsent,
  canPrepareBrief,
  isAnalyzing,
  onPrepareBrief,
  onResetAll,
}: VisitSetupSidebarProps) {
  return (
    <aside
      aria-label="Visit brief setup"
      className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4 lg:self-start"
    >
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-bold text-[#0F172A]">
            Visit Brief Setup
          </h2>
          <span className="font-mono text-[11px] font-semibold text-[#0E7490]">
            1-Page A4
          </span>
        </div>

        <fieldset className="mt-4">
          <legend className="text-xs font-semibold text-[#334155]">
            Appointment Focus
          </legend>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {VISIT_PURPOSES.map((purpose) => {
              const active = visitPurpose === purpose;
              return (
                <button
                  key={purpose}
                  type="button"
                  aria-pressed={active}
                  onClick={() => onSelectPurpose(purpose)}
                  className={`min-h-[42px] rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-colors ${
                    active
                      ? "border-[#0D4F66] bg-[#E6F4F8] text-[#0D4F66]"
                      : "border-[#CBD5E1] bg-[#F4F6F8]/70 text-[#334155] hover:border-[#0E7490] hover:text-[#0D4F66]"
                  }`}
                >
                  {purpose}
                </button>
              );
            })}
          </div>
        </fieldset>

        <div className="mt-5 rounded-xl border border-[#CBD5E1] bg-[#F4F6F8]/80 p-3.5">
          <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
            Packet Readiness
          </p>
          <ul className="mt-2.5 flex flex-col gap-2 text-xs">
            <li className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                {pdfCount > 0 ? (
                  <CheckCircle2
                    className="h-4 w-4 text-[#0D4F66]"
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full border-2 border-[#64748B]"
                  />
                )}
                Medical PDFs
              </span>
              <span className="font-mono font-semibold text-[#0D4F66]">
                {pdfCount > 0 ? `${pdfCount} attached` : "Required"}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium text-[#334155]">
                {photoCount > 0 ? (
                  <CheckCircle2
                    className="h-4 w-4 text-[#0E7490]"
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full border border-dashed border-[#64748B]"
                  />
                )}
                Record Photos
              </span>
              <span className="font-mono text-[#475569]">
                {photoCount > 0 ? `${photoCount} attached` : "Optional"}
              </span>
            </li>
            <li className="flex items-center justify-between">
              <span className="flex items-center gap-2 font-medium text-[#334155]">
                {hasFamilyContext ? (
                  <CheckCircle2
                    className="h-4 w-4 text-[#0E7490]"
                    aria-hidden="true"
                  />
                ) : (
                  <span
                    aria-hidden="true"
                    className="h-4 w-4 rounded-full border border-dashed border-[#64748B]"
                  />
                )}
                Family Voice / Note
              </span>
              <span className="font-mono text-[#475569]">
                {hasFamilyContext ? "Tagged" : "Optional"}
              </span>
            </li>
          </ul>
        </div>

        <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#CBD5E1] bg-white p-3 text-xs leading-relaxed text-[#334155] hover:border-[#0E7490]">
          <input
            type="checkbox"
            checked={consentChecked}
            onChange={(e) => onToggleConsent(e.target.checked)}
            className="mt-0.5 h-4 w-4 rounded border-[#64748B] accent-[#0D4F66]"
          />
          <span>
            I confirm these records are mine or I have permission to organize
            them for this clinical consultation. I agree that submitted record
            content may be sent to Google Gemini for analysis.
          </span>
        </label>

        <button
          type="button"
          disabled={!canPrepareBrief || isAnalyzing}
          onClick={onPrepareBrief}
          className="mt-4 flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all disabled:cursor-not-allowed disabled:opacity-50"
          style={{
            background: "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
          }}
        >
          {isAnalyzing ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Analyzing records...
            </>
          ) : (
            <>
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              Prepare Visit Brief
            </>
          )}
        </button>

        {!canPrepareBrief && (
          <p className="mt-2 text-center text-[11px] text-[#475569]">
            {voiceCaptureActive
              ? "Finish or cancel the voice recording to continue."
              : pdfCount === 0
                ? "Attach at least 1 medical PDF to continue."
                : "Confirm permission above to prepare your brief."}
          </p>
        )}

        {(pdfCount > 0 ||
          photoCount > 0 ||
          hasFamilyContext ||
          voiceCaptureActive) && (
          <button
            type="button"
            onClick={onResetAll}
            className="mt-3 w-full py-1 text-center text-xs font-medium text-[#475569] hover:text-[#0D4F66]"
          >
            Clear all attached items
          </button>
        )}
      </div>
    </aside>
  );
}
