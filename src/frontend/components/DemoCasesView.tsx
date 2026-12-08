"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  FileText,
  HelpCircle,
  Loader2,
  MessageSquareQuote,
  Play,
} from "lucide-react";
import BriefReviewView from "@/frontend/components/BriefReviewView";
import CareBriefChatbot from "@/frontend/components/CareBriefChatbot";
import SiteHeader from "@/frontend/components/layout/SiteHeader";
import {
  buildDemoChatContext,
  DEMO_CASES,
  type DemoCaseId,
  type DemoFinding,
} from "@/frontend/data/demo-cases";
import type { VerifiedBrief } from "@/shared/schemas/carebrief.schema";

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
  const [isRunning, setIsRunning] = useState(false);
  const [runError, setRunError] = useState<string | null>(null);
  const [liveBrief, setLiveBrief] = useState<VerifiedBrief | null>(null);
  const requestRef = useRef<AbortController | null>(null);

  const current = DEMO_CASES[selectedCase];

  useEffect(() => () => requestRef.current?.abort(), []);

  const handleSelectCase = (id: DemoCaseId) => {
    if (id === selectedCase) return;
    requestRef.current?.abort();
    requestRef.current = null;
    setIsRunning(false);
    setSelectedCase(id);
    setLiveBrief(null);
    setRunError(null);
  };

  const handleRunSample = async () => {
    if (requestRef.current) return;
    const controller = new AbortController();
    requestRef.current = controller;
    setIsRunning(true);
    setRunError(null);

    try {
      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: controller.signal,
        body: JSON.stringify({
          visitPurpose: current.visitFocus,
          consentConfirmed: true,
          pages: current.samplePages,
          photos: [],
          familyTextNote: current.familyNote,
        }),
      });

      const payload = (await res.json()) as {
        brief?: VerifiedBrief;
        error?: string;
      };

      if (!res.ok || !payload.brief) {
        throw new Error(payload.error || "Sample analysis failed.");
      }

      controller.signal.throwIfAborted();
      setLiveBrief(payload.brief);
    } catch (err) {
      if (controller.signal.aborted) return;
      setRunError(
        err instanceof Error
          ? err.message
          : "Unable to analyze this sample right now.",
      );
    } finally {
      if (requestRef.current === controller) {
        requestRef.current = null;
        setIsRunning(false);
      }
    }
  };

  const handleAddChatQuestion = (questionText: string) => {
    setLiveBrief((prev) => {
      if (!prev || prev.status !== "ok") return prev;
      return {
        ...prev,
        questions: [
          ...prev.questions,
          {
            id: `chat-${crypto.randomUUID()}`,
            question: questionText,
            focusRelevance: prev.visitPurpose,
            priority: 2,
            reason: "Drafted with CareBrief Assistant.",
            selected: true,
            source: {
              fileId: "family",
              fileName: "CareBrief Assistant",
              pageNumber: 1,
              quote: questionText,
              verificationStatus: "family_reported",
            },
          },
        ],
      };
    });
  };

  return (
    <div className="min-h-screen w-full bg-[#F4F6F8] text-[#0F172A]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-64"
        style={{
          background:
            "radial-gradient(ellipse 75% 60% at 50% 0%, rgba(213, 235, 241, 0.6) 0%, rgba(244, 246, 248, 0) 100%)",
        }}
      />

      <SiteHeader
        rightSlot={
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
                background: "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
              }}
            >
              Get Started
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
          </div>
        }
      />

      {liveBrief ? (
        <main id="main-content" tabIndex={-1} className="relative z-10 outline-none">
          <BriefReviewView
            brief={liveBrief}
            onBriefChange={(updater) =>
              setLiveBrief((prev) => (prev ? updater(prev) : prev))
            }
            onBack={() => setLiveBrief(null)}
            onReset={() => setLiveBrief(null)}
            backLabel="Back to Demo Cases"
          />
        </main>
      ) : (
        <main
          id="main-content"
          tabIndex={-1}
          className="relative z-10 mx-auto max-w-6xl px-5 py-6 outline-none sm:px-8 sm:py-8"
        >
          <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
            <div>
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Demo Cases
              </h1>
              <p className="mt-1 text-sm text-[#475569]">
                Preview sample records or click <strong>Run this sample</strong> to
                test live analysis, source verification, and 1-page A4 export without
                uploading files.
              </p>
            </div>

            <div
              role="tablist"
              aria-label="Demo cases"
              className="inline-flex shrink-0 gap-1.5 rounded-full border border-[#CBD5E1] bg-white p-1"
            >
              {(["A", "B"] as const).map((id) => {
                const active = selectedCase === id;
                const otherId: DemoCaseId = id === "A" ? "B" : "A";
                return (
                  <button
                    key={id}
                    id={`demo-tab-${id}`}
                    role="tab"
                    aria-selected={active}
                    aria-controls={`demo-tabpanel-${id}`}
                    tabIndex={active ? 0 : -1}
                    type="button"
                    onClick={() => handleSelectCase(id)}
                    onKeyDown={(e) => {
                      if (
                        e.key === "ArrowLeft" ||
                        e.key === "ArrowRight" ||
                        e.key === "Home" ||
                        e.key === "End"
                      ) {
                        e.preventDefault();
                        const nextId =
                          e.key === "Home"
                            ? "A"
                            : e.key === "End"
                              ? "B"
                              : otherId;
                        handleSelectCase(nextId);
                        document.getElementById(`demo-tab-${nextId}`)?.focus();
                      }
                    }}
                    className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#0D4F66] text-white"
                        : "text-[#334155] hover:text-[#0D4F66]"
                    }`}
                  >
                    {DEMO_CASES[id].tabLabel}
                  </button>
                );
              })}
            </div>
          </div>

          {runError && (
            <div
              role="alert"
              className="mb-6 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
            >
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{runError}</span>
            </div>
          )}

          <div
            id={`demo-tabpanel-${selectedCase}`}
            role="tabpanel"
            aria-labelledby={`demo-tab-${selectedCase}`}
            className="grid grid-cols-1 gap-6 lg:grid-cols-12"
          >
            <section className="flex flex-col gap-4 lg:col-span-5">
              <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs">
                <div className="flex items-center justify-between gap-2">
                  <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#475569]">
                    Sample Inputs
                  </p>
                  <span className="rounded-full bg-[#E6F4F8] px-2.5 py-0.5 font-mono text-[10px] font-semibold text-[#0D4F66]">
                    {current.visitFocus}
                  </span>
                </div>

                <ul className="mt-3.5 flex flex-col gap-3">
                  {current.documents.map((doc) => (
                    <li
                      key={doc.name}
                      className="rounded-xl border border-[#E2E8F0] bg-[#F4F6F8]/65 p-3.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-xs font-bold text-[#0F172A]">
                          <FileText
                            className="h-3.5 w-3.5 shrink-0 text-[#0D4F66]"
                            aria-hidden="true"
                          />
                          {doc.name}
                        </span>
                        <span className="shrink-0 font-mono text-[10px] text-[#475569]">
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
                    <MessageSquareQuote
                      className="h-3.5 w-3.5 text-[#0891B2]"
                      aria-hidden="true"
                    />
                    Family Note
                  </p>
                  <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                    &ldquo;{current.familyNote}&rdquo;
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => void handleRunSample()}
                  disabled={isRunning}
                  className="mt-4 flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full px-5 py-2.5 text-xs font-semibold text-white shadow-sm transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66] disabled:opacity-60"
                  style={{
                    background: "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
                  }}
                >
                  {isRunning ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      Running sample analysis...
                    </>
                  ) : (
                    <>
                      <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                      Run this sample
                    </>
                  )}
                </button>
              </div>
            </section>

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
          </div>
        </main>
      )}

      <CareBriefChatbot
        key={liveBrief?.generatedAt ?? selectedCase}
        visitPurpose={liveBrief ? liveBrief.visitPurpose : current.visitFocus}
        brief={liveBrief}
        onAddQuestion={liveBrief ? handleAddChatQuestion : undefined}
        demoBriefContext={liveBrief ? null : buildDemoChatContext(current)}
      />
    </div>
  );
}
