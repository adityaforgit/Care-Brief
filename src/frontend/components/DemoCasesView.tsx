"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  FileText,
  HelpCircle,
  MessageSquareQuote,
} from "lucide-react";
import { CareBriefLogoMark } from "@/frontend/components/IntroSplash3D";
import CareBriefChatbot from "@/frontend/components/CareBriefChatbot";
import type { ChatBriefContext, VisitPurpose } from "@/shared/schemas/carebrief.schema";

type DemoCaseId = "A" | "B";

interface DemoFinding {
  id: string;
  severity: "conflict" | "missing" | "unreadable" | "family";
  badge: string;
  summary: string;
  citation: string;
  question: string;
}

interface DemoDocument {
  name: string;
  date: string;
  excerpt: string;
}

interface DemoCase {
  id: DemoCaseId;
  tabLabel: string;
  title: string;
  visitFocus: VisitPurpose;
  familyNote: string;
  documents: DemoDocument[];
  findings: DemoFinding[];
}

const DEMO_CASES: Record<DemoCaseId, DemoCase> = {
  A: {
    id: "A",
    tabLabel: "Case A · Allergy Conflict",
    title: "Penicillin Allergy Contradiction",
    visitFocus: "Medication Review",
    familyNote:
      "Dad broke out in hives after an antibiotic in 2021, though the new form says no allergies.",
    documents: [
      {
        name: "Discharge_Summary_2021.pdf",
        date: "Nov 2021",
        excerpt: "Allergies: Severe Penicillin allergy (hives observed on ward).",
      },
      {
        name: "Clinic_Admission_Form_2025.pdf",
        date: "Feb 2025",
        excerpt: "Known Drug Allergies: No known allergies.",
      },
    ],
    findings: [
      {
        id: "a-conflict",
        severity: "conflict",
        badge: "Conflict",
        summary:
          "2021 discharge summary lists severe Penicillin allergy, while 2025 form states no known allergies.",
        citation: "Discharge_Summary_2021.pdf p. 1 · Admission_Form_2025.pdf p. 1",
        question:
          "Should Penicillin remain flagged as an active severe allergy despite the 2025 intake entry?",
      },
      {
        id: "a-family",
        severity: "family",
        badge: "Family Note",
        summary:
          "Caregiver recalls past antibiotic hives and wants safe alternatives confirmed.",
        citation: "Caregiver note",
        question:
          "Which alternative antibiotic classes are safest to note in the chart?",
      },
    ],
  },
  B: {
    id: "B",
    tabLabel: "Case B · Missing & Unreadable",
    title: "Blank Intake Fields & Smudged Dose",
    visitFocus: "Specialist Follow-up",
    familyNote:
      "The evening blood pressure tablet strength is smudged on the handwritten prescription.",
    documents: [
      {
        name: "Outpatient_Rx_Smudged.pdf",
        date: "Jan 2025",
        excerpt: "Amlodipine [smudged mg] once daily in the evening.",
      },
      {
        name: "Intake_Checklist_2025.pdf",
        date: "Jan 2025",
        excerpt: "Drug Allergies: [Blank] · Current Medications: [Blank]",
      },
    ],
    findings: [
      {
        id: "b-missing",
        severity: "missing",
        badge: "Information missing",
        summary:
          "Allergy and medication fields were left blank on intake—flagged as missing rather than 'none'.",
        citation: "Intake_Checklist_2025.pdf p. 1",
        question:
          "Can we confirm drug allergies and daily medications today to complete the blank intake fields?",
      },
      {
        id: "b-unreadable",
        severity: "unreadable",
        badge: "Unreadable dose",
        summary:
          "Smudged Amlodipine strength cannot be read safely and is never guessed.",
        citation: "Outpatient_Rx_Smudged.pdf p. 1",
        question:
          "Is the prescribed evening Amlodipine strength 5 mg or 10 mg?",
      },
    ],
  },
};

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

export default function DemoCasesView() {
  const [selectedCase, setSelectedCase] = useState<DemoCaseId>("A");
  const current = DEMO_CASES[selectedCase];

  return (
    <div className="min-h-screen w-full bg-[#F4F6F8] text-[#0F172A]">
      {/* Subtle clinical top wash */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-64"
        style={{
          background:
            "radial-gradient(ellipse 75% 60% at 50% 0%, rgba(213, 235, 241, 0.6) 0%, rgba(244, 246, 248, 0) 100%)",
        }}
      />

      {/* Top Bar */}
      <header className="sticky top-0 z-30 border-b border-[#CBD5E1]/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link
            href="/?skipIntro=1"
            className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
          >
            <CareBriefLogoMark className="h-10 w-10 shrink-0" />
            <div>
              <span className="text-lg font-bold tracking-tight text-[#0D4F66]">
                CareBrief
              </span>
              <p className="text-xs font-medium text-[#475569]">
                Bring your records. Know what to ask.
              </p>
            </div>
          </Link>

          <div className="flex items-center gap-2.5">
            <Link
              href="/?skipIntro=1"
              className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0D4F66] transition-colors hover:border-[#0891B2] hover:bg-[#E6F4F8]"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back
            </Link>
            <Link
              href="/?skipIntro=1#intake-workspace"
              className="inline-flex items-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-semibold text-white shadow-2xs transition-opacity hover:opacity-95"
              style={{
                background: "linear-gradient(135deg, #0D4F66 0%, #0891B2 100%)",
              }}
            >
              Get Started
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
        {/* Title + Case Toggle */}
        <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              Demo Cases
            </h1>
            <p className="mt-1 text-sm text-[#475569]">
              Compare sample inputs and the visit questions CareBrief generates.
            </p>
          </div>

          <div
            role="tablist"
            aria-label="Demo cases"
            className="inline-flex gap-1.5 rounded-full border border-[#CBD5E1] bg-white p-1"
          >
            {(["A", "B"] as const).map((id) => {
              const active = selectedCase === id;
              return (
                <button
                  key={id}
                  role="tab"
                  aria-selected={active}
                  type="button"
                  onClick={() => setSelectedCase(id)}
                  className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? "bg-[#0D4F66] text-white"
                      : "text-[#475569] hover:text-[#0D4F66]"
                  }`}
                >
                  {DEMO_CASES[id].tabLabel}
                </button>
              );
            })}
          </div>
        </div>

        {/* Clean 2-Column Inputs -> Brief Layout */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          {/* Left: Sample Inputs */}
          <section className="flex flex-col gap-4 lg:col-span-5">
            <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                Sample Inputs
              </p>

              <ul className="mt-3.5 flex flex-col gap-3">
                {current.documents.map((doc) => (
                  <li
                    key={doc.name}
                    className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F8]/65 p-3.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                        <FileText className="h-3.5 w-3.5 shrink-0 text-[#0D4F66]" aria-hidden="true" />
                        {doc.name}
                      </span>
                      <span className="shrink-0 font-mono text-[10px] text-[#64748B]">
                        {doc.date}
                      </span>
                    </div>
                    <p className="mt-2 font-mono text-[11px] leading-relaxed text-[#475569]">
                      &ldquo;{doc.excerpt}&rdquo;
                    </p>
                  </li>
                ))}
              </ul>

              <div className="mt-3.5 rounded-xl border border-[#B8DCE6] bg-[#E6F4F8]/50 p-3.5">
                <p className="flex items-center gap-1.5 text-xs font-bold text-[#0D4F66]">
                  <MessageSquareQuote className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
                  Family Note
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                  &ldquo;{current.familyNote}&rdquo;
                </p>
              </div>
            </div>
          </section>

          {/* Right: Visit Brief Output */}
          <section className="lg:col-span-7">
            <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E2E8F0] pb-4">
                <div>
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0891B2]">
                    {current.visitFocus}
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
                      <span className="font-mono text-[10px] text-[#64748B]">
                        {finding.citation}
                      </span>
                    </div>

                    <p className="mt-2.5 text-xs leading-relaxed text-[#475569]">
                      {finding.summary}
                    </p>

                    <div className="mt-3 rounded-lg border border-[#B8DCE6] bg-[#E6F4F8]/70 px-3.5 py-2.5">
                      <p className="flex items-center gap-1.5 text-[11px] font-bold text-[#0D4F66]">
                        <HelpCircle className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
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
        </div>
      </main>

      <CareBriefChatbot
        visitPurpose={current.visitFocus}
        demoBriefContext={
          {
            visitPurpose: current.visitFocus,
            documentNames: current.documents.map((d) => d.name),
            excludedNames: [],
            allergies: [],
            medications: [],
            conflicts: current.findings
              .filter((f) => f.severity === "conflict")
              .map((f) => ({
                topic: current.title,
                summary: f.summary,
                citation: f.citation,
              })),
            missingFields: current.findings
              .filter((f) => f.severity === "missing")
              .map((f) => ({
                field: f.badge,
                citation: f.citation,
              })),
            unreadableItems: current.findings
              .filter((f) => f.severity === "unreadable")
              .map((f) => ({
                item: f.badge,
                citation: f.citation,
              })),
            familyNote: current.familyNote,
            questions: current.findings.map((f) => f.question),
          } satisfies ChatBriefContext
        }
      />
    </div>
  );
}
