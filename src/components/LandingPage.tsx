"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  ArrowDown,
  ArrowRight,
  Camera,
  CheckCircle2,
  ChevronRight,
  FileCheck2,
  FileText,
  Image as ImageIcon,
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  ShieldCheck,
  Sparkles,
  Square,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import { CareBriefLogoMark } from "@/components/IntroSplash3D";

export type PdfCategory =
  | "Discharge Summary"
  | "Prescription"
  | "Lab Report"
  | "Admission Form"
  | "Other";

export type PhotoCategory =
  | "Handwritten Rx"
  | "Pill Bottle"
  | "Report Photo"
  | "Other";

export type VisitPurpose =
  | "General Consultation"
  | "Specialist Follow-up"
  | "Medication Review"
  | "Pre-Op Intake";

export interface AttachedPdf {
  id: string;
  name: string;
  sizeBytes: number;
  category: PdfCategory;
  file?: File;
}

export interface AttachedPhoto {
  id: string;
  name: string;
  sizeBytes: number;
  category: PhotoCategory;
  previewUrl: string;
  file?: File;
}

export interface AttachedVoiceNote {
  id: string;
  name: string;
  durationSec: number;
  audioUrl: string;
  source: "recorded" | "uploaded";
  blob?: Blob;
}

const PDF_CATEGORIES: PdfCategory[] = [
  "Discharge Summary",
  "Prescription",
  "Lab Report",
  "Admission Form",
  "Other",
];

const PHOTO_CATEGORIES: PhotoCategory[] = [
  "Handwritten Rx",
  "Pill Bottle",
  "Report Photo",
  "Other",
];

const VISIT_PURPOSES: VisitPurpose[] = [
  "General Consultation",
  "Specialist Follow-up",
  "Medication Review",
  "Pre-Op Intake",
];

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function LandingPage() {
  const [pdfs, setPdfs] = useState<AttachedPdf[]>([]);
  const [photos, setPhotos] = useState<AttachedPhoto[]>([]);
  const [voiceNote, setVoiceNote] = useState<AttachedVoiceNote | null>(null);
  const [familyTextNote, setFamilyTextNote] = useState("");
  const [visitPurpose, setVisitPurpose] = useState<VisitPurpose>("General Consultation");
  const [consentChecked, setConsentChecked] = useState(false);

  const [isPdfDragging, setIsPdfDragging] = useState(false);
  const [isPhotoDragging, setIsPhotoDragging] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);

  // Voice recording & playback state
  const [isRecording, setIsRecording] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [waveformBars, setWaveformBars] = useState<number[]>([22, 38, 28, 46, 32, 42, 24, 36, 30, 44, 26, 34]);

  // Submission preview state
  const [submittedPacket, setSubmittedPacket] = useState(false);

  const pdfInputRef = useRef<HTMLInputElement>(null);
  const photoInputRef = useRef<HTMLInputElement>(null);
  const audioInputRef = useRef<HTMLInputElement>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);

  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const audioChunksRef = useRef<Blob[]>([]);
  const recordingStartRef = useRef<number>(0);
  const timerIntervalRef = useRef<number | null>(null);
  const analyserIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const createdUrlsRef = useRef<Set<string>>(new Set());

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
      if (timerIntervalRef.current) window.clearInterval(timerIntervalRef.current);
      if (analyserIntervalRef.current) window.clearInterval(analyserIntervalRef.current);
      if (mediaStreamRef.current) {
        mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      }
      if (audioContextRef.current) {
        void audioContextRef.current.close();
      }
      urls.forEach((url) => URL.revokeObjectURL(url));
      urls.clear();
    };
  }, []);

  useEffect(() => {
    if (!submittedPacket) return;
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setSubmittedPacket(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [submittedPacket]);

  const addPdfFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);

    const next: AttachedPdf[] = [];
    const rejected: string[] = [];

    Array.from(files).forEach((file) => {
      const isPdf =
        file.type === "application/pdf" || file.name.toLowerCase().endsWith(".pdf");
      if (!isPdf) {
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
        `Only PDF files can be added to Medical Records (${rejected.join(", ")} skipped). Use Optional Photos for images.`,
      );
    }
    if (next.length > 0) {
      setPdfs((prev) => [...prev, ...next]);
    }
  };

  const addPhotoFiles = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setUploadError(null);

    const next: AttachedPhoto[] = [];
    const rejected: string[] = [];

    Array.from(files).forEach((file) => {
      if (!file.type.startsWith("image/")) {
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
      setUploadError(
        `Unsupported image format skipped: ${rejected.join(", ")}.`,
      );
    }
    if (next.length > 0) {
      setPhotos((prev) => [...prev, ...next]);
    }
  };

  const removePdf = (id: string) => {
    setPdfs((prev) => prev.filter((item) => item.id !== id));
  };

  const updatePdfCategory = (id: string, category: PdfCategory) => {
    setPdfs((prev) =>
      prev.map((item) => (item.id === id ? { ...item, category } : item)),
    );
  };

  const removePhoto = (id: string) => {
    setPhotos((prev) => {
      const target = prev.find((item) => item.id === id);
      if (target) revokeUrl(target.previewUrl);
      return prev.filter((item) => item.id !== id);
    });
  };

  const updatePhotoCategory = (id: string, category: PhotoCategory) => {
    setPhotos((prev) =>
      prev.map((item) => (item.id === id ? { ...item, category } : item)),
    );
  };

  const cleanupRecordingHandles = () => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (analyserIntervalRef.current) {
      window.clearInterval(analyserIntervalRef.current);
      analyserIntervalRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close();
      audioContextRef.current = null;
    }
  };

  const startRecording = async () => {
    setVoiceError(null);

    if (
      typeof navigator === "undefined" ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined"
    ) {
      setVoiceError(
        "Live microphone recording is unavailable in this browser. Upload an audio file or type your note below.",
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      mediaStreamRef.current = stream;
      audioChunksRef.current = [];

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

      // Optional live frequency bars for clinical recorder feedback
      try {
        const audioCtx = new AudioContext();
        audioContextRef.current = audioCtx;
        const source = audioCtx.createMediaStreamSource(stream);
        const analyser = audioCtx.createAnalyser();
        analyser.fftSize = 32;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);

        analyserIntervalRef.current = window.setInterval(() => {
          analyser.getByteFrequencyData(data);
          const bars = Array.from({ length: 12 }, (_, idx) => {
            const raw = data[idx % data.length] ?? 40;
            return Math.max(16, Math.min(92, Math.round((raw / 255) * 90) + 14));
          });
          setWaveformBars(bars);
        }, 120);
      } catch {
        analyserIntervalRef.current = window.setInterval(() => {
          setWaveformBars((prev) =>
            prev.map((_, idx) => 24 + ((Date.now() / 120 + idx * 17) % 58)),
          );
        }, 140);
      }

      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) {
          audioChunksRef.current.push(event.data);
        }
      };

      recorder.onstop = () => {
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - recordingStartRef.current) / 1000),
        );
        const blob = new Blob(audioChunksRef.current, {
          type: recorder.mimeType || "audio/webm",
        });
        const url = registerUrl(URL.createObjectURL(blob));

        setVoiceNote((prev) => {
          if (prev) revokeUrl(prev.audioUrl);
          return {
            id: crypto.randomUUID(),
            name: `Family_Voice_Note_${formatTimer(elapsedSec).replace(":", "m")}s.webm`,
            durationSec: elapsedSec,
            audioUrl: url,
            source: "recorded",
            blob,
          };
        });
        setIsRecording(false);
        setRecordingSeconds(0);
        cleanupRecordingHandles();
      };

      recordingStartRef.current = Date.now();
      setRecordingSeconds(0);
      setIsRecording(true);
      recorder.start();

      timerIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds(
          Math.floor((Date.now() - recordingStartRef.current) / 1000),
        );
      }, 250);
    } catch {
      cleanupRecordingHandles();
      setIsRecording(false);
      setVoiceError(
        "Microphone permission was declined. You can upload an audio clip or type your note instead.",
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    } else {
      cleanupRecordingHandles();
      setIsRecording(false);
    }
  };

  const handleAudioUpload = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setVoiceError(null);
    const file = files[0];
    if (!file.type.startsWith("audio/")) {
      setVoiceError("Please choose an audio file (MP3, WAV, M4A, or WebM).");
      return;
    }

    const url = registerUrl(URL.createObjectURL(file));
    setVoiceNote((prev) => {
      if (prev) revokeUrl(prev.audioUrl);
      return {
        id: crypto.randomUUID(),
        name: file.name,
        durationSec: 0,
        audioUrl: url,
        source: "uploaded",
        blob: file,
      };
    });
  };

  const removeVoiceNote = () => {
    if (audioElementRef.current) {
      audioElementRef.current.pause();
    }
    setIsPlayingVoice(false);
    setVoiceNote((prev) => {
      if (prev) revokeUrl(prev.audioUrl);
      return null;
    });
  };

  const togglePlayVoice = async () => {
    const audio = audioElementRef.current;
    if (!audio) return;
    if (isPlayingVoice) {
      audio.pause();
    } else {
      try {
        await audio.play();
      } catch {
        setIsPlayingVoice(false);
        setVoiceError("Unable to play this audio clip in the current browser.");
      }
    }
  };

  const handleResetAll = () => {
    photos.forEach((item) => revokeUrl(item.previewUrl));
    if (voiceNote) revokeUrl(voiceNote.audioUrl);
    setPdfs([]);
    setPhotos([]);
    setVoiceNote(null);
    setFamilyTextNote("");
    setConsentChecked(false);
    setSubmittedPacket(false);
    setUploadError(null);
    setVoiceError(null);
  };

  const handleGetStarted = () => {
    const el = document.getElementById("intake-workspace");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const hasFamilyContext = Boolean(voiceNote || familyTextNote.trim().length > 0);
  const canPrepareBrief = pdfs.length > 0 && consentChecked;

  return (
    <div className="min-h-screen w-full bg-[#F4F6F8] text-[#0F172A]">
      {/* Subtle clinical top wash linking visually to the final splash halo */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-x-0 top-0 h-72"
        style={{
          background:
            "radial-gradient(ellipse 75% 60% at 50% 0%, rgba(213, 235, 241, 0.65) 0%, rgba(244, 246, 248, 0) 100%)",
        }}
      />

      {/* Top Clinical Navigation Bar */}
      <header className="sticky top-0 z-30 border-b border-[#CBD5E1]/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <div className="flex items-center gap-3">
            <CareBriefLogoMark className="h-10 w-10 shrink-0" />
            <div>
              <span className="text-lg font-bold tracking-tight text-[#0D4F66]">
                CareBrief
              </span>
              <p className="text-xs font-medium text-[#475569]">
                Bring your records. Know what to ask.
              </p>
            </div>
          </div>

          {/* Step progress indicator */}
          <div className="flex items-center gap-3">
            <nav
              aria-label="Preparation stages"
              className="hidden items-center gap-1.5 rounded-full border border-[#E2E8F0] bg-[#F4F6F8] px-3 py-1 text-xs font-medium text-[#64748B] md:flex"
            >
              <span className="rounded-full bg-[#0D4F66] px-2 py-0.5 text-white">
                1. Intake
              </span>
              <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
              <span>2. Source Check</span>
              <ChevronRight className="h-3.5 w-3.5 text-[#94A3B8]" aria-hidden="true" />
              <span>3. A4 Visit Brief</span>
            </nav>
          </div>
        </div>
      </header>

      <main className="relative z-10 mx-auto max-w-6xl px-5 py-6 sm:px-8 sm:py-8">
        {/* Hero Header */}
        <section className="mb-5 flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="max-w-2xl">
            <h1 className="text-2xl font-bold tracking-tight text-[#0F172A] sm:text-3xl">
              Turn scattered medical papers into clear visit questions.
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-[#475569] sm:text-base">
              Upload your PDFs with optional photos or a family voice note to prepare
              source-cited questions for your doctor.
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={handleGetStarted}
              className="inline-flex min-h-[40px] items-center gap-2 rounded-full px-5 py-2 text-xs font-semibold text-white shadow-xs transition-opacity hover:opacity-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
              style={{
                background: "linear-gradient(135deg, #0D4F66 0%, #0891B2 100%)",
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

        {/* Non-Diagnostic Safety Strip */}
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

        {/* Inline Error Notice */}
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

        {/* Main 2-Column Clinical Workspace */}
        <div id="intake-workspace" className="grid grid-cols-1 gap-6 scroll-mt-24 lg:grid-cols-12">
          {/* Left Column: PDF Intake + Optional Photos + Optional Voice/Family Note */}
          <div className="flex flex-col gap-6 lg:col-span-8">
            {/* 1. Medical PDFs Dropzone Card */}
            <section
              aria-labelledby="pdf-intake-heading"
              className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs sm:p-6"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0D4F66] font-mono text-xs font-bold text-white">
                      1
                    </span>
                    <h2
                      id="pdf-intake-heading"
                      className="text-lg font-bold text-[#0F172A]"
                    >
                      Medical Records (PDF)
                    </h2>
                  </div>
                  <p className="mt-1 text-sm text-[#475569]">
                    Discharge summaries, outpatient prescriptions, lab reports, or
                    admission forms.
                  </p>
                </div>

                {pdfs.length > 0 && (
                  <span className="inline-flex items-center gap-1 rounded-full bg-teal-50 px-2.5 py-1 font-mono text-xs font-semibold text-[#0D4F66]">
                    <FileCheck2 className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
                    {pdfs.length} {pdfs.length === 1 ? "PDF ready" : "PDFs ready"}
                  </span>
                )}
              </div>

              {/* Dropzone */}
              <div
                onClick={() => pdfInputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setIsPdfDragging(true);
                }}
                onDragLeave={() => setIsPdfDragging(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setIsPdfDragging(false);
                  addPdfFiles(e.dataTransfer.files);
                }}
                className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors ${
                  isPdfDragging
                    ? "border-[#0891B2] bg-[#E6F4F8]"
                    : "border-[#CBD5E1] bg-[#F4F6F8]/70 hover:border-[#0891B2]/70 hover:bg-[#E6F4F8]/40"
                }`}
              >
                <div
                  className="flex h-12 w-12 items-center justify-center rounded-full text-white shadow-sm"
                  style={{
                    background: "linear-gradient(135deg, #0D4F66 0%, #0891B2 100%)",
                  }}
                >
                  <Upload className="h-5 w-5" aria-hidden="true" />
                </div>
                <p className="mt-3 text-sm font-semibold text-[#0F172A]">
                  Drag and drop medical PDFs here
                </p>
                <p className="mt-1 text-xs text-[#64748B]">
                  Multiple PDFs supported
                </p>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    pdfInputRef.current?.click();
                  }}
                  className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#0D4F66] bg-white px-4 py-2 text-xs font-semibold text-[#0D4F66] transition-colors hover:bg-[#0D4F66] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  Browse PDF files
                </button>
                <input
                  ref={pdfInputRef}
                  type="file"
                  accept="application/pdf,.pdf"
                  multiple
                  onChange={(e) => {
                    addPdfFiles(e.target.files);
                    e.target.value = "";
                  }}
                  className="sr-only"
                  aria-label="Upload medical PDF records"
                />
              </div>

              {/* Attached PDF List */}
              {pdfs.length > 0 && (
                <ul className="mt-4 flex flex-col gap-2.5" aria-label="Attached PDF records">
                  {pdfs.map((doc) => (
                    <li
                      key={doc.id}
                      className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F4F6F8]/60 px-3.5 py-3 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D5EBF1] text-[#0D4F66]">
                          <FileText className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-sm font-semibold text-[#0F172A]">
                            {doc.name}
                          </p>
                          <p className="font-mono text-xs text-[#64748B]">
                            {formatFileSize(doc.sizeBytes)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-end gap-2">
                        <label className="sr-only" htmlFor={`pdf-cat-${doc.id}`}>
                          Document type for {doc.name}
                        </label>
                        <select
                          id={`pdf-cat-${doc.id}`}
                          value={doc.category}
                          onChange={(e) =>
                            updatePdfCategory(doc.id, e.target.value as PdfCategory)
                          }
                          className="rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0D4F66] focus:border-[#0891B2] focus:outline-none"
                        >
                          {PDF_CATEGORIES.map((cat) => (
                            <option key={cat} value={cat}>
                              {cat}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => removePdf(doc.id)}
                          aria-label={`Remove ${doc.name}`}
                          className="rounded-lg p-1.5 text-[#64748B] transition-colors hover:bg-rose-50 hover:text-rose-600 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
                        >
                          <Trash2 className="h-4 w-4" aria-hidden="true" />
                        </button>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            {/* 2. Optional Photos & 3. Optional Family Voice/Text Note */}
            <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
              {/* Optional Photos Card */}
              <section
                aria-labelledby="photo-intake-heading"
                className="flex flex-col rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E6F4F8] font-mono text-xs font-bold text-[#0D4F66]">
                        2
                      </span>
                      <h2
                        id="photo-intake-heading"
                        className="text-base font-bold text-[#0F172A]"
                      >
                        Record Photos
                      </h2>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                      Snap pill bottles, handwritten prescriptions, or paper slips.
                    </p>
                  </div>
                  <span className="rounded-full border border-[#E2E8F0] bg-[#F4F6F8] px-2 py-0.5 text-[11px] font-medium text-[#64748B]">
                    Optional
                  </span>
                </div>

                {/* Photo Dropzone */}
                <div
                  onClick={() => photoInputRef.current?.click()}
                  onDragOver={(e) => {
                    e.preventDefault();
                    setIsPhotoDragging(true);
                  }}
                  onDragLeave={() => setIsPhotoDragging(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setIsPhotoDragging(false);
                    addPhotoFiles(e.dataTransfer.files);
                  }}
                  className={`mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors ${
                    isPhotoDragging
                      ? "border-[#0891B2] bg-[#E6F4F8]"
                      : "border-[#CBD5E1] bg-[#F4F6F8]/60 hover:border-[#0891B2]/70"
                  }`}
                >
                  <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D5EBF1] text-[#0D4F66]">
                    <Camera className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <p className="mt-2.5 text-xs font-semibold text-[#0F172A]">
                    Drop JPG, PNG, or WebP photos
                  </p>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      photoInputRef.current?.click();
                    }}
                    className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0D4F66] transition-colors hover:border-[#0891B2] hover:bg-[#E6F4F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
                  >
                    <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
                    Add photos
                  </button>
                  <input
                    ref={photoInputRef}
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    multiple
                    onChange={(e) => {
                      addPhotoFiles(e.target.files);
                      e.target.value = "";
                    }}
                    className="sr-only"
                    aria-label="Upload optional medical photos"
                  />
                </div>

                {/* Attached Photo Thumbnails */}
                {photos.length > 0 && (
                  <ul className="mt-3.5 flex flex-col gap-2" aria-label="Attached photos">
                    {photos.map((photo) => (
                      <li
                        key={photo.id}
                        className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6F8]/60 p-2"
                      >
                        <div className="flex min-w-0 items-center gap-2.5">
                          {/* eslint-disable-next-line @next/next/no-img-element */}
                          <img
                            src={photo.previewUrl}
                            alt={photo.name}
                            className="h-11 w-11 shrink-0 rounded-lg border border-[#CBD5E1] object-cover"
                          />
                          <div className="min-w-0">
                            <p className="truncate text-xs font-semibold text-[#0F172A]">
                              {photo.name}
                            </p>
                            <select
                              aria-label={`Photo category for ${photo.name}`}
                              value={photo.category}
                              onChange={(e) =>
                                updatePhotoCategory(
                                  photo.id,
                                  e.target.value as PhotoCategory,
                                )
                              }
                              className="mt-1 rounded border border-[#CBD5E1] bg-white px-1.5 py-0.5 text-[11px] font-medium text-[#0D4F66]"
                            >
                              {PHOTO_CATEGORIES.map((cat) => (
                                <option key={cat} value={cat}>
                                  {cat}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <button
                          type="button"
                          onClick={() => removePhoto(photo.id)}
                          aria-label={`Remove photo ${photo.name}`}
                          className="rounded-lg p-1.5 text-[#64748B] hover:bg-rose-50 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </li>
                    ))}
                  </ul>
                )}
              </section>

              {/* Optional Family Voice Note & Typed Note Card */}
              <section
                aria-labelledby="voice-intake-heading"
                className="flex flex-col rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E6F4F8] font-mono text-xs font-bold text-[#0D4F66]">
                        3
                      </span>
                      <h2
                        id="voice-intake-heading"
                        className="text-base font-bold text-[#0F172A]"
                      >
                        Family Voice &amp; Note
                      </h2>
                    </div>
                    <p className="mt-1 text-xs leading-relaxed text-[#475569]">
                      Record caregiver context or past reactions not written on forms.
                    </p>
                  </div>
                </div>

                {/* Voice Recorder Box */}
                <div className="mt-4 rounded-xl border border-[#CBD5E1] bg-[#F4F6F8]/70 p-3.5">
                  {!voiceNote && !isRecording && (
                    <div className="flex flex-col items-center gap-2.5 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <button
                          type="button"
                          onClick={startRecording}
                          className="inline-flex items-center gap-1.5 rounded-full bg-[#0D4F66] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#0891B2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
                        >
                          <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                          Record voice note
                        </button>
                        <button
                          type="button"
                          onClick={() => audioInputRef.current?.click()}
                          className="inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 py-2 text-xs font-semibold text-[#0D4F66] transition-colors hover:border-[#0891B2] hover:bg-[#E6F4F8]"
                        >
                          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
                          Upload audio
                        </button>
                      </div>
                      <input
                        ref={audioInputRef}
                        type="file"
                        accept="audio/*"
                        onChange={(e) => {
                          handleAudioUpload(e.target.files);
                          e.target.value = "";
                        }}
                        className="sr-only"
                        aria-label="Upload optional family voice note"
                      />
                    </div>
                  )}

                  {isRecording && (
                    <div className="flex flex-col items-center gap-3">
                      <div className="flex w-full items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-600">
                          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-600" />
                          Recording
                        </span>
                        <span className="font-mono text-xs font-bold tabular-nums text-[#0D4F66]">
                          {formatTimer(recordingSeconds)}
                        </span>
                      </div>
                      <div
                        aria-hidden="true"
                        className="flex h-10 w-full items-center justify-center gap-1.5"
                      >
                        {waveformBars.map((height, idx) => (
                          <span
                            key={idx}
                            className="w-1.5 rounded-full bg-[#0891B2] transition-all duration-100"
                            style={{ height: `${height}%` }}
                          />
                        ))}
                      </div>
                      <button
                        type="button"
                        onClick={stopRecording}
                        className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-rose-700"
                      >
                        <Square className="h-3 w-3 fill-current" aria-hidden="true" />
                        Stop recording
                      </button>
                    </div>
                  )}

                  {voiceNote && !isRecording && (
                    <div className="flex items-center justify-between gap-2.5">
                      <button
                        type="button"
                        onClick={togglePlayVoice}
                        aria-label={isPlayingVoice ? "Pause voice note" : "Play voice note"}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#0D4F66] text-white transition-colors hover:bg-[#0891B2]"
                      >
                        {isPlayingVoice ? (
                          <Pause className="h-4 w-4" aria-hidden="true" />
                        ) : (
                          <Play className="h-4 w-4 translate-x-0.5" aria-hidden="true" />
                        )}
                      </button>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-xs font-semibold text-[#0F172A]">
                          {voiceNote.name}
                        </p>
                        <p className="font-mono text-[11px] text-[#64748B]">
                          {voiceNote.source === "recorded"
                            ? `Recorded · ${formatTimer(voiceNote.durationSec)}`
                            : voiceNote.durationSec > 0
                              ? `Uploaded · ${formatTimer(voiceNote.durationSec)}`
                              : "Uploaded audio"}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={removeVoiceNote}
                        aria-label="Remove voice note"
                        className="rounded-lg p-1.5 text-[#64748B] hover:bg-rose-50 hover:text-rose-600"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                      <audio
                        ref={audioElementRef}
                        src={voiceNote.audioUrl}
                        onPlay={() => setIsPlayingVoice(true)}
                        onPause={() => setIsPlayingVoice(false)}
                        onEnded={() => setIsPlayingVoice(false)}
                        onLoadedMetadata={(e) => {
                          const dur = e.currentTarget.duration;
                          if (Number.isFinite(dur) && dur > 0) {
                            setVoiceNote((prev) =>
                              prev && prev.durationSec === 0
                                ? { ...prev, durationSec: Math.round(dur) }
                                : prev,
                            );
                          }
                        }}
                        className="hidden"
                      />
                    </div>
                  )}

                  {voiceError && (
                    <p className="mt-2.5 text-xs font-medium text-amber-800">
                      {voiceError}
                    </p>
                  )}
                </div>

                {/* Typed Caregiver Note */}
                <div className="mt-3.5 flex-1">
                  <label
                    htmlFor="family-text-note"
                    className="flex items-center gap-1.5 text-xs font-semibold text-[#0D4F66]"
                  >
                    <MessageSquarePlus className="h-3.5 w-3.5 text-[#0891B2]" aria-hidden="true" />
                    Written family note (optional)
                  </label>
                  <textarea
                    id="family-text-note"
                    rows={3}
                    value={familyTextNote}
                    onChange={(e) => setFamilyTextNote(e.target.value)}
                    placeholder="e.g., Mom had hives after an antibiotic in 2021, or unsure if evening dose changed..."
                    className="mt-1.5 w-full resize-none rounded-xl border border-[#CBD5E1] bg-[#F4F6F8]/50 px-3 py-2 text-xs leading-relaxed text-[#0F172A] placeholder:text-[#94A3B8] focus:border-[#0891B2] focus:bg-white focus:outline-none"
                  />
                </div>
              </section>
            </div>
          </div>

          {/* Right Column: Interactive Visit Focus & Readiness Panel */}
          <aside className="flex flex-col gap-5 lg:sticky lg:top-24 lg:col-span-4 lg:self-start">
            <div className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs sm:p-6">
              <div className="flex items-center justify-between">
                <h2 className="text-base font-bold text-[#0F172A]">
                  Visit Brief Setup
                </h2>
                <span className="font-mono text-[11px] font-semibold text-[#0891B2]">
                  1-Page A4
                </span>
              </div>

              {/* Visit Purpose Selector */}
              <div className="mt-4">
                <p className="text-xs font-semibold text-[#475569]">
                  Appointment Focus
                </p>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {VISIT_PURPOSES.map((purpose) => {
                    const active = visitPurpose === purpose;
                    return (
                      <button
                        key={purpose}
                        type="button"
                        onClick={() => setVisitPurpose(purpose)}
                        className={`min-h-[42px] rounded-xl border px-2.5 py-2 text-left text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66] ${
                          active
                            ? "border-[#0D4F66] bg-[#E6F4F8] text-[#0D4F66]"
                            : "border-[#E2E8F0] bg-[#F4F6F8]/60 text-[#475569] hover:border-[#B8DCE6] hover:text-[#0D4F66]"
                        }`}
                      >
                        {purpose}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Live Packet Readiness Checklist */}
              <div className="mt-5 rounded-xl border border-[#E2E8F0] bg-[#F4F6F8]/70 p-3.5">
                <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#64748B]">
                  Packet Readiness
                </p>
                <ul className="mt-2.5 flex flex-col gap-2 text-xs">
                  <li className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-medium text-[#0F172A]">
                      {pdfs.length > 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-teal-600" aria-hidden="true" />
                      ) : (
                        <span className="h-4 w-4 rounded-full border-2 border-[#CBD5E1]" />
                      )}
                      Medical PDFs
                    </span>
                    <span className="font-mono font-semibold text-[#0D4F66]">
                      {pdfs.length > 0 ? `${pdfs.length} attached` : "Required"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-medium text-[#475569]">
                      {photos.length > 0 ? (
                        <CheckCircle2 className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
                      ) : (
                        <span className="h-4 w-4 rounded-full border border-dashed border-[#94A3B8]" />
                      )}
                      Record Photos
                    </span>
                    <span className="font-mono text-[#64748B]">
                      {photos.length > 0 ? `${photos.length} attached` : "Optional"}
                    </span>
                  </li>
                  <li className="flex items-center justify-between">
                    <span className="flex items-center gap-2 font-medium text-[#475569]">
                      {hasFamilyContext ? (
                        <CheckCircle2 className="h-4 w-4 text-[#0891B2]" aria-hidden="true" />
                      ) : (
                        <span className="h-4 w-4 rounded-full border border-dashed border-[#94A3B8]" />
                      )}
                      Family Voice / Note
                    </span>
                    <span className="font-mono text-[#64748B]">
                      {hasFamilyContext ? "Tagged" : "Optional"}
                    </span>
                  </li>
                </ul>
              </div>

              {/* Consent Gate */}
              <label className="mt-4 flex cursor-pointer items-start gap-2.5 rounded-xl border border-[#E2E8F0] bg-white p-3 text-xs leading-relaxed text-[#475569] hover:border-[#B8DCE6]">
                <input
                  type="checkbox"
                  checked={consentChecked}
                  onChange={(e) => setConsentChecked(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#CBD5E1] accent-[#0D4F66]"
                />
                <span>
                  I confirm these records are mine or I have permission to organize them
                  for this clinical consultation.
                </span>
              </label>

              {/* Primary CTA */}
              <button
                type="button"
                disabled={!canPrepareBrief}
                onClick={() => setSubmittedPacket(true)}
                className="mt-4 flex w-full items-center justify-center gap-2 rounded-full px-5 py-3 text-sm font-semibold text-white shadow-sm transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66] disabled:cursor-not-allowed disabled:opacity-45"
                style={{
                  background: "linear-gradient(135deg, #0D4F66 0%, #0891B2 100%)",
                }}
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                Prepare Visit Brief
              </button>

              {!canPrepareBrief && (
                <p className="mt-2 text-center text-[11px] text-[#64748B]">
                  {pdfs.length === 0
                    ? "Attach at least 1 medical PDF to continue."
                    : "Confirm permission above to prepare your brief."}
                </p>
              )}

              {(pdfs.length > 0 || photos.length > 0 || hasFamilyContext) && (
                <button
                  type="button"
                  onClick={handleResetAll}
                  className="mt-3 w-full text-center text-xs font-medium text-[#64748B] hover:text-[#0D4F66]"
                >
                  Clear all attached items
                </button>
              )}
            </div>
          </aside>
        </div>
      </main>

      {/* Website Footer / Outro */}
      <footer className="relative z-10 mt-8 border-t border-[#CBD5E1]/80 bg-white/85 backdrop-blur-sm">
        <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
          <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
            {/* Brand & Mission */}
            <div className="md:col-span-5">
              <div className="flex items-center gap-3">
                <CareBriefLogoMark className="h-9 w-9 shrink-0" />
                <div>
                  <p className="text-base font-bold tracking-tight text-[#0D4F66]">
                    CareBrief
                  </p>
                  <p className="text-xs font-medium text-[#475569]">
                    Bring your records. Know what to ask.
                  </p>
                </div>
              </div>
              <p className="mt-3.5 max-w-sm text-xs leading-relaxed text-[#64748B]">
                Helping patients and caregivers organize discharge summaries,
                prescriptions, and family recollections into clear, source-anchored
                questions before every medical consultation.
              </p>
            </div>

            {/* Quick Navigation */}
            <div className="md:col-span-3">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0D4F66]">
                Navigate
              </p>
              <ul className="mt-3 flex flex-col gap-2 text-xs font-medium text-[#475569]">
                <li>
                  <button
                    type="button"
                    onClick={handleGetStarted}
                    className="transition-colors hover:text-[#0891B2]"
                  >
                    Get Started
                  </button>
                </li>
                <li>
                  <Link
                    href="/demo"
                    className="transition-colors hover:text-[#0891B2]"
                  >
                    Try Demo
                  </Link>
                </li>
              </ul>
            </div>

            {/* Event & Author */}
            <div className="md:col-span-4">
              <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0D4F66]">
                Project Credits
              </p>
              <p className="mt-3 text-xs font-semibold text-[#0F172A]">
                PromptWars × Hoollow 1.0 (Hack2Skill)
              </p>
              <p className="mt-1 text-xs text-[#475569]">
                Societal Benefit Track 
                · Built by Aditya Thakur
              </p>
            </div>
          </div>

          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5 text-[11px] text-[#64748B]">
            <span>CareBrief — Pre-visit preparation only; never diagnoses or prescribes.</span>
          </div>
        </div>
      </footer>

      {/* Interactive Submission Packet Preview Modal */}
      {submittedPacket && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="packet-ready-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) {
              setSubmittedPacket(false);
            }
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-[#0F172A]/45 p-4 backdrop-blur-xs"
        >
          <div className="w-full max-w-lg rounded-2xl border border-[#CBD5E1] bg-white p-6 shadow-xl">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D5EBF1] text-[#0D4F66]">
                  <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
                </div>
                <div>
                  <h3
                    id="packet-ready-title"
                    className="text-lg font-bold text-[#0F172A]"
                  >
                    Visit Packet Ready for Analysis
                  </h3>
                  <p className="font-mono text-xs text-[#0891B2]">
                    {visitPurpose} · Custom Medical Packet
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSubmittedPacket(false)}
                aria-label="Close packet preview"
                className="rounded-lg p-1 text-[#64748B] hover:bg-[#F4F6F8] hover:text-[#0F172A]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-4 rounded-xl border border-[#E2E8F0] bg-[#F4F6F8] p-4 text-xs text-[#475569]">
              <div className="flex justify-between py-1">
                <span className="font-semibold text-[#0F172A]">Medical PDFs</span>
                <span className="font-mono text-[#0D4F66]">
                  {pdfs.length} {pdfs.length === 1 ? "document" : "documents"}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E2E8F0] py-1">
                <span className="font-semibold text-[#0F172A]">Record Photos</span>
                <span className="font-mono text-[#0D4F66]">
                  {photos.length} {photos.length === 1 ? "photo" : "photos"}
                </span>
              </div>
              <div className="flex justify-between border-t border-[#E2E8F0] py-1">
                <span className="font-semibold text-[#0F172A]">
                  Family Voice / Note
                </span>
                <span className="font-mono text-[#0D4F66]">
                  {voiceNote ? "Voice + " : ""}
                  {familyTextNote.trim() ? "Written note" : voiceNote ? "Audio" : "None"}
                </span>
              </div>
            </div>

            <p className="mt-3 text-xs leading-relaxed text-[#64748B]">
              Next step in the CareBrief flow: PDF.js text extraction, Gemini Flash-Lite
              structured entity extraction, deterministic quote verification, and the
              printable one-page A4 visit brief.
            </p>

            <div className="mt-5 flex flex-wrap justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setSubmittedPacket(false)}
                className="rounded-full border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0D4F66] hover:bg-[#F4F6F8]"
              >
                Edit attachments
              </button>
              <button
                type="button"
                onClick={handleResetAll}
                className="rounded-full bg-[#0D4F66] px-4 py-2 text-xs font-semibold text-white hover:bg-[#0891B2]"
              >
                Start new packet
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
