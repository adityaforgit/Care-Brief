"use client";

import { useEffect, useRef, useState } from "react";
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
import type {
  AttachedPdf,
  AttachedPhoto,
  AttachedVoiceNote,
} from "@/frontend/components/intake/types";
import SiteFooter from "@/frontend/components/layout/SiteFooter";
import SiteHeader from "@/frontend/components/layout/SiteHeader";
import {
  blobToDataUrl,
  extractPagesFromPdf,
} from "@/frontend/services/pdf-extractor";
import type {
  ExtractedPage,
  PdfCategory,
  PhotoCategory,
  PhotoPayload,
  VerifiedBrief,
  VisitPurpose,
} from "@/shared/schemas/carebrief.schema";
import {
  MAX_ANALYSIS_PAGES,
  MAX_ANALYSIS_PHOTOS,
  MAX_ANALYSIS_REQUEST_BYTES,
  MAX_PDF_FILE_BYTES,
} from "@/shared/limits";

export default function LandingPage() {
  const [pdfs, setPdfs] = useState<AttachedPdf[]>([]);
  const [photos, setPhotos] = useState<AttachedPhoto[]>([]);
  const [voiceNote, setVoiceNote] = useState<AttachedVoiceNote | null>(null);
  const [voiceCaptureActive, setVoiceCaptureActive] = useState(false);
  const [voiceCaptureVersion, setVoiceCaptureVersion] = useState(0);
  const [familyTextNote, setFamilyTextNote] = useState("");
  const [visitPurpose, setVisitPurpose] =
    useState<VisitPurpose>("General Consultation");
  const [consentChecked, setConsentChecked] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [verifiedBrief, setVerifiedBrief] = useState<VerifiedBrief | null>(null);

  const createdUrlsRef = useRef<Set<string>>(new Set());
  const analysisRef = useRef<AbortController | null>(null);

  const registerUrl = (url: string) => {
    createdUrlsRef.current.add(url);
    return url;
  };

  const revokeUrl = (url: string) => {
    if (createdUrlsRef.current.has(url)) {
      URL.revokeObjectURL(url);
      createdUrlsRef.current.delete(url);
    }
  };

  useEffect(() => {
    const urls = createdUrlsRef.current;
    return () => {
      analysisRef.current?.abort();
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  const addPdfFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);

    const next: AttachedPdf[] = [];
    const rejected: string[] = [];

    Array.from(files).forEach((file) => {
      const isPdf =
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf || file.size > MAX_PDF_FILE_BYTES) {
        rejected.push(file.name);
        return;
      }
      next.push({
        id: crypto.randomUUID(),
        name: file.name,
        sizeBytes: file.size,
        category: "Discharge Summary",
        file,
      });
    });

    if (rejected.length > 0) {
      setUploadError(
        `Medical Records accepts PDFs up to 25 MB each. Skipped: ${rejected.join(", ")}.`,
      );
    }
    if (next.length > 0) {
      setPdfs((prev) => [...prev, ...next]);
      setStatusMessage(`${next.length} PDF file(s) attached.`);
    }
  };

  const addPhotoFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);

    const next: AttachedPhoto[] = [];
    const rejected: string[] = [];

    Array.from(files).forEach((file) => {
      if (!/^image\/(?:jpeg|png|webp)$/i.test(file.type) || photos.length + next.length >= MAX_ANALYSIS_PHOTOS) {
        rejected.push(file.name);
        return;
      }
      next.push({
        id: crypto.randomUUID(),
        name: file.name,
        sizeBytes: file.size,
        category: "Handwritten Rx",
        previewUrl: registerUrl(URL.createObjectURL(file)),
        file,
      });
    });

    if (rejected.length > 0) {
      setUploadError(`Add up to ${MAX_ANALYSIS_PHOTOS} JPG, PNG, or WebP photos. Skipped: ${rejected.join(", ")}.`);
    }
    if (next.length > 0) {
      setPhotos((prev) => [...prev, ...next]);
      setStatusMessage(`${next.length} photo(s) attached.`);
    }
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) revokeUrl(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const handleResetAll = () => {
    analysisRef.current?.abort();
    analysisRef.current = null;
    setIsAnalyzing(false);
    photos.forEach((item) => revokeUrl(item.previewUrl));
    if (voiceNote) revokeUrl(voiceNote.audioUrl);
    setPdfs([]);
    setPhotos([]);
    setVoiceNote(null);
    setVoiceCaptureActive(false);
    setVoiceCaptureVersion((version) => version + 1);
    setFamilyTextNote("");
    setConsentChecked(false);
    setVerifiedBrief(null);
    setUploadError(null);
    setStatusMessage("Attachments cleared.");
  };

  const handlePrepareBrief = async () => {
    if (!canPrepareBrief || analysisRef.current) return;
    const controller = new AbortController();
    analysisRef.current = controller;
    setIsAnalyzing(true);
    setUploadError(null);
    setStatusMessage("Extracting records and preparing your visit brief.");

    try {
      const attachmentBytes = photos.reduce((total, photo) => total + photo.sizeBytes, voiceNote?.blob?.size ?? 0);
      if (Math.ceil(attachmentBytes / 3) * 4 > MAX_ANALYSIS_REQUEST_BYTES) {
        throw new Error("The photos and audio exceed the upload limit. Try fewer photos or a shorter audio clip.");
      }

      const extractedPages: ExtractedPage[] = [];
      for (const doc of pdfs) {
        const docPages = await extractPagesFromPdf(doc, MAX_ANALYSIS_PAGES - extractedPages.length, controller.signal);
        extractedPages.push(...docPages);
      }

      if (extractedPages.length === 0) {
        throw new Error("Could not read any pages from the attached PDFs.");
      }

      const photoPayloads: PhotoPayload[] = [];
      for (const photo of photos) {
        if (photo.file) {
          photoPayloads.push({
            id: photo.id,
            name: photo.name,
            category: photo.category,
            dataUrl: await blobToDataUrl(photo.file),
          });
        }
      }

      const voiceAudioDataUrl = voiceNote?.blob
        ? await blobToDataUrl(voiceNote.blob)
        : undefined;

      controller.signal.throwIfAborted();
      const body = JSON.stringify({
        visitPurpose,
        consentConfirmed: consentChecked,
        pages: extractedPages,
        photos: photoPayloads,
        familyTextNote,
        voiceAudioDataUrl,
      });
      if (new Blob([body]).size > MAX_ANALYSIS_REQUEST_BYTES) {
        throw new Error("This batch exceeds 4 MB after processing. Try fewer pages or attachments.");
      }

      const res = await fetch("/api/analyze", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body,
        signal: controller.signal,
      });

      const payload = (await res.json()) as {
        brief?: VerifiedBrief;
        error?: string;
      };

      if (!res.ok || !payload.brief) {
        throw new Error(payload.error || "Analysis failed. Please try again.");
      }

      controller.signal.throwIfAborted();
      setVerifiedBrief(payload.brief);
      setStatusMessage("Visit brief is ready for review.");
    } catch (err) {
      if (controller.signal.aborted) return;
      setUploadError(
        err instanceof Error
          ? err.message
          : "Unable to process these files right now.",
      );
    } finally {
      if (analysisRef.current === controller) {
        analysisRef.current = null;
        setIsAnalyzing(false);
      }
    }
  };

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

  const hasFamilyContext = Boolean(voiceNote || familyTextNote.trim().length > 0);
  const canPrepareBrief = pdfs.length > 0 && consentChecked && !voiceCaptureActive;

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
            <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
            <span
              className={
                verifiedBrief
                  ? "rounded-full bg-[#0D4F66] px-2 py-0.5 text-white"
                  : ""
              }
            >
              2. Source Check
            </span>
            <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
            <span className={verifiedBrief ? "font-semibold text-[#0D4F66]" : ""}>
              3. A4 Visit Brief
            </span>
          </nav>
        }
      />

      <div className="sr-only" aria-live="polite" aria-atomic="true">
        {statusMessage}
      </div>

      {verifiedBrief ? (
        <main id="main-content" tabIndex={-1} className="relative z-10 outline-none">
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
                  background: "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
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
            <ShieldCheck className="h-4 w-4 shrink-0 text-[#0891B2]" aria-hidden="true" />
            <span>
              <strong>Visit preparation only:</strong> CareBrief never diagnoses or
              prescribes.
            </span>
          </div>

          {uploadError && (
            <div
              role="alert"
              className="mb-6 flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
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
