"use client";

import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  ChevronRight,
  ShieldCheck,
  X,
} from "lucide-react";
import BriefReviewView from "@/frontend/components/BriefReviewView";
import CareBriefChatbot from "@/frontend/components/CareBriefChatbot";
import PdfUploadCard from "@/frontend/components/intake/PdfUploadCard";
import PhotoUploadCard from "@/frontend/components/intake/PhotoUploadCard";
import VisitSetupSidebar from "@/frontend/components/intake/VisitSetupSidebar";
import VoiceNoteCard from "@/frontend/components/intake/VoiceNoteCard";
import SiteFooter from "@/frontend/components/layout/SiteFooter";
import SiteHeader from "@/frontend/components/layout/SiteHeader";
import { useVisitIntake } from "@/frontend/components/intake/useVisitIntake";
import type {
  PdfCategory,
  PhotoCategory,
} from "@/shared/schemas/carebrief.schema";

export default function LandingPage() {
  const {
    pdfs,
    setPdfs,
    photos,
    setPhotos,
    voiceNote,
    setVoiceNote,
    voiceCaptureActive,
    setVoiceCaptureActive,
    voiceCaptureVersion,
    familyTextNote,
    setFamilyTextNote,
    visitPurpose,
    setVisitPurpose,
    consentChecked,
    setConsentChecked,
    uploadError,
    setUploadError,
    statusMessage,
    isAnalyzing,
    verifiedBrief,
    setVerifiedBrief,
    registerUrl,
    revokeUrl,
    addPdfFiles,
    addPhotoFiles,
    removePhoto,
    handleResetAll,
    handlePrepareBrief,
    hasFamilyContext,
    canPrepareBrief,
  } = useVisitIntake();

  const handleAddChatQuestion = (questionText: string) => {
    setVerifiedBrief((prev) => {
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

  const handleGetStarted = () => {
    document
      .getElementById("intake-workspace")
      ?.scrollIntoView({ behavior: "smooth", block: "start" });
  };

  return (
    <div className="min-h-screen w-full bg-[#F4F6F8] text-[#0F172A]">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72"
        style={{
          background:
            "radial-gradient(ellipse 75% 60% at 50% 0%, rgba(213, 235, 241, 0.65) 0%, rgba(244, 246, 248, 0) 100%)",
        }}
      />

      <SiteHeader
        rightSlot={
          <nav
            aria-label="Preparation stages"
            className="hidden items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F4F6F8] px-3 py-1 text-xs font-medium text-[#475569] md:flex"
          >
            <span
              className={
                verifiedBrief
                  ? "px-1 text-[#0D4F66]"
                  : "rounded-full bg-[#0D4F66] px-2 py-0.5 text-white"
              }
            >
              1. Intake
            </span>
            <ChevronRight
              className="h-3.5 w-3.5 text-[#94A3B8]"
              aria-hidden="true"
            />
            <span
              className={
                verifiedBrief
                  ? "rounded-full bg-[#0D4F66] px-2 py-0.5 text-white"
                  : ""
              }
            >
              2. Source Check
            </span>
            <ChevronRight
              className="h-3.5 w-3.5 text-[#94A3B8]"
              aria-hidden="true"
            />
            <span
              className={verifiedBrief ? "font-semibold text-[#0D4F66]" : ""}
            >
              3. A4 Visit Brief
            </span>
          </nav>
        }
      />

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {verifiedBrief ? (
        <main
          id="main-content"
          tabIndex={-1}
          className="relative z-10 outline-none"
        >
          <BriefReviewView
            brief={verifiedBrief}
            onBriefChange={(updater) =>
              setVerifiedBrief((prev) => (prev ? updater(prev) : prev))
            }
            onBack={() => setVerifiedBrief(null)}
            onReset={handleResetAll}
          />
        </main>
      ) : (
        <main
          id="main-content"
          tabIndex={-1}
          className="relative z-10 mx-auto max-w-6xl px-5 py-6 outline-none sm:px-8 sm:py-8"
        >
          <section className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
            <div className="max-w-2xl">
              <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
                Turn scattered medical papers into clear visit questions.
              </h1>
              <p className="mt-1.5 text-sm leading-relaxed text-[#475569] sm:text-base">
                Upload your PDFs with optional photos or a family voice note to
                prepare source-cited questions for your doctor.
              </p>
            </div>

            <div className="flex shrink-0 flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleGetStarted}
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
                style={{
                  background:
                    "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
                }}
              >
                Get Started
                <ArrowDown className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
              <Link
                href="/demo"
                className="inline-flex min-h-[40px] items-center gap-2 rounded-full border border-[#0D4F66] bg-white px-5 py-2 text-xs font-semibold text-[#0D4F66] transition-colors hover:bg-[#E6F4F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
              >
                Try Demo
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>
          </section>

          <div
            role="note"
            className="mb-6 flex items-center gap-2.5 rounded-xl border border-[#B8DCE6] bg-[#E6F4F8]/75 px-4 py-2.5 text-xs text-[#0D4F66] sm:text-sm"
          >
            <ShieldCheck
              className="h-4 w-4 shrink-0 text-[#0891B2]"
              aria-hidden="true"
            />
            <span>
              <strong>Visit preparation only:</strong> CareBrief never diagnoses
              or prescribes.
            </span>
          </div>

          {uploadError && (
            <div
              role="alert"
              className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              <div className="flex items-center gap-2">
                <AlertCircle
                  className="h-4 w-4 shrink-0 text-amber-700"
                  aria-hidden="true"
                />
                <span>{uploadError}</span>
              </div>
              <button
                type="button"
                onClick={() => setUploadError(null)}
                aria-label="Dismiss error"
                className="rounded-lg p-1 text-amber-700 hover:bg-amber-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          )}

          <div
            id="intake-workspace"
            className="grid grid-cols-1 gap-6 scroll-mt-24 lg:grid-cols-12"
          >
            <div className="flex flex-col gap-6 lg:col-span-8">
              <PdfUploadCard
                pdfs={pdfs}
                onAddFiles={addPdfFiles}
                onRemovePdf={(id) =>
                  setPdfs((prev) => prev.filter((item) => item.id !== id))
                }
                onUpdateCategory={(id, category: PdfCategory) =>
                  setPdfs((prev) =>
                    prev.map((item) =>
                      item.id === id ? { ...item, category } : item,
                    ),
                  )
                }
              />

              <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                <PhotoUploadCard
                  photos={photos}
                  onAddFiles={addPhotoFiles}
                  onRemovePhoto={removePhoto}
                  onUpdateCategory={(id, category: PhotoCategory) =>
                    setPhotos((prev) =>
                      prev.map((item) =>
                        item.id === id ? { ...item, category } : item,
                      ),
                    )
                  }
                />

                <VoiceNoteCard
                  key={voiceCaptureVersion}
                  voiceNote={voiceNote}
                  familyTextNote={familyTextNote}
                  onFamilyTextChange={setFamilyTextNote}
                  onSetVoiceNote={setVoiceNote}
                  onRecordingActivityChange={setVoiceCaptureActive}
                  disabled={isAnalyzing}
                  registerUrl={registerUrl}
                  revokeUrl={revokeUrl}
                />
              </div>
            </div>

            <VisitSetupSidebar
              visitPurpose={visitPurpose}
              onSelectPurpose={setVisitPurpose}
              pdfCount={pdfs.length}
              photoCount={photos.length}
              hasFamilyContext={hasFamilyContext}
              voiceCaptureActive={voiceCaptureActive}
              consentChecked={consentChecked}
              onToggleConsent={setConsentChecked}
              canPrepareBrief={canPrepareBrief}
              isAnalyzing={isAnalyzing}
              onPrepareBrief={() => void handlePrepareBrief()}
              onResetAll={handleResetAll}
            />
          </div>
        </main>
      )}

      <SiteFooter onGetStarted={handleGetStarted} />

      <CareBriefChatbot
        key={verifiedBrief?.generatedAt ?? "intake"}
        visitPurpose={visitPurpose}
        brief={verifiedBrief}
        onAddQuestion={handleAddChatQuestion}
      />
    </div>
  );
}
