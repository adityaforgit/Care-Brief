"use client";

import { useState } from "react";
import { Camera, Image as ImageIcon, Trash2 } from "lucide-react";
import {
  PHOTO_CATEGORIES,
  type PhotoCategory,
} from "@/shared/schemas/carebrief.schema";
import type { AttachedPhoto } from "@/frontend/components/intake/types";

interface PhotoUploadCardProps {
  photos: AttachedPhoto[];
  onAddFiles: (files: FileList | null) => void;
  onRemovePhoto: (id: string) => void;
  onUpdateCategory: (id: string, category: PhotoCategory) => void;
}

export default function PhotoUploadCard({
  photos,
  onAddFiles,
  onRemovePhoto,
  onUpdateCategory,
}: PhotoUploadCardProps) {
  const [isDragging, setIsDragging] = useState(false);
  const inputId = "medical-photo-upload";

  return (
    <section
      aria-labelledby="photo-intake-heading"
      className="flex flex-col rounded-2xl border border-[#CBD5E1] bg-white p-5 shadow-xs"
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <div className="flex items-center gap-2">
            <span
              aria-hidden="true"
              className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E6F4F8] font-mono text-xs font-bold text-[#0D4F66]"
            >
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
        <span className="rounded-full border border-[#CBD5E1] bg-[#F4F6F8] px-2 py-0.5 text-[11px] font-medium text-[#475569]">
          Optional
        </span>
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
        className={`relative mt-4 flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed px-4 py-5 text-center transition-colors focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[#0D4F66] ${
          isDragging
            ? "border-[#0E7490] bg-[#E6F4F8]"
            : "border-[#CBD5E1] bg-[#F4F6F8]/70 hover:border-[#0E7490]"
        }`}
      >
        <input
          id={inputId}
          type="file"
          accept="image/jpeg,image/png,image/webp"
          multiple
          onChange={(e) => {
            onAddFiles(e.target.files);
            e.target.value = "";
          }}
          className="sr-only"
        />
        <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#D5EBF1] text-[#0D4F66]">
          <Camera className="h-5 w-5" aria-hidden="true" />
        </div>
        <span className="mt-2.5 text-xs font-semibold text-[#0F172A]">
          Drop JPG, PNG, or WebP photos
        </span>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full border border-[#CBD5E1] bg-white px-3.5 py-1.5 text-xs font-semibold text-[#0D4F66] transition-colors hover:border-[#0E7490] hover:bg-[#E6F4F8]">
          <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
          Add photos
        </span>
      </label>

      {photos.length > 0 && (
        <ul className="mt-3.5 flex flex-col gap-2" aria-label="Attached photos">
          {photos.map((photo) => (
            <li
              key={photo.id}
              className="flex items-center justify-between gap-2.5 rounded-xl border border-[#E2E8F0] bg-[#F4F6F8]/70 p-2"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={photo.previewUrl}
                  alt={`Preview of ${photo.name}`}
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
                      onUpdateCategory(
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
                onClick={() => onRemovePhoto(photo.id)}
                aria-label={`Remove photo ${photo.name}`}
                className="min-h-[36px] min-w-[36px] rounded-lg p-1.5 text-[#475569] hover:bg-rose-50 hover:text-rose-700"
              >
                <Trash2 className="mx-auto h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
