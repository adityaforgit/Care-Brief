"use client";

import { useState } from "react";
import { FileCheck2, FileText, Trash2, Upload } from "lucide-react";
import {
  PDF_CATEGORIES,
  type PdfCategory,
} from "@/shared/schemas/carebrief.schema";
import {
  formatFileSize,
  type AttachedPdf,
} from "@/frontend/components/intake/types";

interface PdfUploadCardProps {
  pdfs: AttachedPdf[];
  onAddFiles: (files: FileList | null) => void;
  onRemovePdf: (id: string) => void;
  onUpdateCategory: (id: string, category: PdfCategory) => void;
}

export default function PdfUploadCard({
  pdfs,
  onAddFiles,
  onRemovePdf,
  onUpdateCategory,
}: PdfUploadCardProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputId = "medical-pdf-upload";

  return (
    <section
      aria-labelledby="pdf-intake-heading"
      className="rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-[#0D4F66] font-mono text-xs font-bold text-white"
            >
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
            <FileCheck2
              className="h-3.5 w-3.5 text-[#0E7490]"
              aria-hidden="true"
            />
            {pdfs.length} {pdfs.length === 1 ? "PDF ready" : "PDFs ready"}
          </span>
        )}
      </div>

      <label
        htmlFor={inputId}
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={(e) => {
          e.preventDefault();
          setIsDragging(false);
          onAddFiles(e.dataTransfer.files);
        }}
        className={`relative mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-7 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#0D4F66] ${
          isDragging
            ? "border-[#0E7490] bg-[#E6F4F8]"
            : "border-[#CBD5E1] bg-[#F4F6F8]/70 hover:border-[#0E7490] hover:bg-[#E6F4F8]/40"
        }`}
      >
        <input
          id={inputId}
          type="file"
          accept="application/pdf,.pdf"
          multiple
          onChange={(e) => {
            onAddFiles(e.target.files);
            e.target.value = "";
          }}
          className="sr-only"
          aria-describedby="pdf-dropzone-hint"
        />
        <div
          className="flex h-12 w-12 items-center justify-center rounded-full text-white shadow-sm"
          style={{
            background: "linear-gradient(135deg, #0D4F66 0%, #0E7490 100%)",
          }}
        >
          <Upload className="h-5 w-5" aria-hidden="true" />
        </div>
        <span className="mt-3 text-sm font-semibold text-[#0F172A]">
          Drag and drop medical PDFs here
        </span>
        <span id="pdf-dropzone-hint" className="mt-1 text-xs text-[#475569]">
          Multiple PDFs supported
        </span>
        <span className="mt-4 inline-flex items-center gap-2 rounded-full border border-[#0D4F66] bg-white px-4 py-2 text-xs font-semibold text-[#0D4F66] transition-colors hover:bg-[#0D4F66] hover:text-white">
          <FileText className="h-3.5 w-3.5" aria-hidden="true" />
          Browse PDF files
        </span>
      </label>

      {pdfs.length > 0 && (
        <ul
          className="mt-4 flex flex-col gap-2.5"
          aria-label="Attached PDF records"
        >
          {pdfs.map((doc) => (
            <li
              key={doc.id}
              className="flex flex-col justify-between gap-3 rounded-xl border border-[#E2E8F0] bg-[#F4F6F8]/70 px-3.5 py-3 sm:flex-row sm:items-center"
            >
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#D5EBF1] text-[#0D4F66]">
                  <FileText className="h-4 w-4" aria-hidden="true" />
                </div>
                <div className="min-w-0">
                  <p className="truncate text-sm font-semibold text-[#0F172A]">
                    {doc.name}
                  </p>
                  <p className="font-mono text-xs text-[#475569]">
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
                    onUpdateCategory(doc.id, e.target.value as PdfCategory)
                  }
                  className="min-h-[36px] rounded-lg border border-[#CBD5E1] bg-white px-2.5 py-1.5 text-xs font-medium text-[#0D4F66] focus:border-[#0E7490]"
                >
                  {PDF_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={() => onRemovePdf(doc.id)}
                  aria-label={`Remove ${doc.name}`}
                  className="min-h-[36px] min-w-[36px] rounded-lg p-1.5 text-[#475569] transition-colors hover:bg-rose-50 hover:text-rose-700"
                >
                  <Trash2 className="mx-auto h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
