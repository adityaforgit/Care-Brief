import { useEffect, useRef, useState } from "react";
import type {
  AttachedPdf,
  AttachedPhoto,
  AttachedVoiceNote,
} from "@/frontend/components/intake/types";
import {
  blobToDataUrl,
  extractPagesFromPdf,
} from "@/frontend/services/pdf-extractor";
import type {
  ExtractedPage,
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

export function useVisitIntake() {
  const [pdfs, setPdfs] = useState<AttachedPdf[]>([]);
  const [photos, setPhotos] = useState<AttachedPhoto[]>([]);
  const [voiceNote, setVoiceNote] = useState<AttachedVoiceNote | null>(null);
  const [voiceCaptureActive, setVoiceCaptureActive] = useState(false);
  const [voiceCaptureVersion, setVoiceCaptureVersion] = useState(0);
  const [familyTextNote, setFamilyTextNote] = useState("");
  const [visitPurpose, setVisitPurpose] = useState<VisitPurpose>(
    "General Consultation",
  );
  const [consentChecked, setConsentChecked] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [statusMessage, setStatusMessage] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [verifiedBrief, setVerifiedBrief] = useState<VerifiedBrief | null>(
    null,
  );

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
        file.type === "application/pdf" ||
        file.name.toLowerCase().endsWith(".pdf");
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
      if (
        !/^image\/(?:jpeg|png|webp)$/i.test(file.type) ||
        photos.length + next.length >= MAX_ANALYSIS_PHOTOS
      ) {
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
        `Add up to ${MAX_ANALYSIS_PHOTOS} JPG, PNG, or WebP photos. Skipped: ${rejected.join(", ")}.`,
      );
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
      const attachmentBytes = photos.reduce(
        (total, photo) => total + photo.sizeBytes,
        voiceNote?.blob?.size ?? 0,
      );
      if (Math.ceil(attachmentBytes / 3) * 4 > MAX_ANALYSIS_REQUEST_BYTES) {
        throw new Error(
          "The photos and audio exceed the upload limit. Try fewer photos or a shorter audio clip.",
        );
      }

      const extractedPages: ExtractedPage[] = [];
      for (const doc of pdfs) {
        const docPages = await extractPagesFromPdf(
          doc,
          MAX_ANALYSIS_PAGES - extractedPages.length,
          controller.signal,
        );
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
        throw new Error(
          "This batch exceeds 4 MB after processing. Try fewer pages or attachments.",
        );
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

  const hasFamilyContext = Boolean(
    voiceNote || familyTextNote.trim().length > 0,
  );
  const canPrepareBrief =
    pdfs.length > 0 && consentChecked && !voiceCaptureActive;

  return {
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
  };
}
