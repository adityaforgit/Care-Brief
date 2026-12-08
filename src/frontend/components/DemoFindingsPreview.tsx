import { AlertTriangle, HelpCircle } from "lucide-react";
import type { DemoCase, DemoFinding } from "@/frontend/data/demo-cases";

function getBadgeStyle(severity: DemoFinding["severity"]): string {
  switch (severity) {
    case "conflict":
      return "border-rose-200 bg-rose-50 text-rose-700";
    case "missing":
    case "unreadable":
      return "border-amber-200 bg-amber-50 text-amber-800";
    case "family":
      return "border-[#B8DCE6] bg-[#E6F4F8] text-[#0D4F66]";
  }
}

export default function DemoFindingsPreview({
  current,
}: {
  current: DemoCase;
}) {
  return (
    <section className="lg:col-span-7">
      <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0E7490]">
              {current.visitFocus} · Sample Preview
            </p>
            <h2 className="mt-0.5 text-lg font-bold text-[#0F172A]">
              {current.title}
            </h2>
          </div>
          <span className="rounded-full bg-[#E6F4F8] px-3 py-1 font-mono text-xs font-semibold text-[#0D4F66]">
            {current.findings.length} Questions
          </span>
        </div>

        <div className="mt-4 flex flex-col gap-4">
          {current.findings.map((finding) => (
            <article
              key={finding.id}
              className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F8]/50 p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getBadgeStyle(
                    finding.severity,
                  )}`}
                >
                  <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  {finding.badge}
                </span>
                <span className="font-mono text-[10px] text-[#475569]">
                  {finding.citation}
                </span>
              </div>

              <p className="mt-2.5 text-xs leading-relaxed text-[#475569]">
                {finding.summary}
              </p>

              <div className="mt-3 rounded-lg border border-[#B8DCE6] bg-[#E6F4F8]/70 px-3.5 py-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#0D4F66]">
                  <HelpCircle
                    className="h-3.5 w-3.5 text-[#0891B2]"
                    aria-hidden="true"
                  />
                  Ask Doctor
                </p>
                <p className="mt-1 text-xs font-semibold leading-relaxed text-[#0F172A]">
                  {finding.question}
                </p>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  );
}
