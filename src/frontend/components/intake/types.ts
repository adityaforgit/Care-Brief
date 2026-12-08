import type {
  PdfCategory,
  PhotoCategory,
} from "@/shared/schemas/carebrief.schema";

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

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function formatTimer(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}
