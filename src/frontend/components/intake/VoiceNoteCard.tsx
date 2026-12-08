"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  MessageSquarePlus,
  Mic,
  Pause,
  Play,
  Square,
  Trash2,
  Volume2,
} from "lucide-react";
import {
  formatTimer,
  type AttachedVoiceNote,
} from "@/frontend/components/intake/types";
import { MAX_ANALYSIS_REQUEST_BYTES } from "@/shared/limits";

const MAX_AUDIO_BYTES = Math.floor(MAX_ANALYSIS_REQUEST_BYTES / 4) * 3;

interface VoiceNoteCardProps {
  voiceNote: AttachedVoiceNote | null;
  familyTextNote: string;
  onFamilyTextChange: (value: string) => void;
  onSetVoiceNote: (updater: (prev: AttachedVoiceNote | null) => AttachedVoiceNote | null) => void;
  onRecordingActivityChange: (active: boolean) => void;
  disabled: boolean;
  registerUrl: (url: string) => string;
  revokeUrl: (url: string) => void;
}

export default function VoiceNoteCard({
  voiceNote,
  familyTextNote,
  onFamilyTextChange,
  onSetVoiceNote,
  onRecordingActivityChange,
  disabled,
  registerUrl,
  revokeUrl,
}: VoiceNoteCardProps) {
  const [isRecording, setIsRecording] = useState(false);
  const [isRequestingMicrophone, setIsRequestingMicrophone] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [isPlayingVoice, setIsPlayingVoice] = useState(false);
  const [waveformBars, setWaveformBars] = useState<number[]>([
    22, 38, 28, 46, 32, 42, 24, 36, 30, 44, 26, 34,
  ]);

  const audioInputRef = useRef<HTMLInputElement>(null);
  const audioElementRef = useRef<HTMLAudioElement | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const requestRef = useRef<AbortController | null>(null);
  const timerIntervalRef = useRef<number | null>(null);
  const analyserIntervalRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  const cleanupRecordingHandles = useCallback(() => {
    if (timerIntervalRef.current) {
      window.clearInterval(timerIntervalRef.current);
      timerIntervalRef.current = null;
    }
    if (analyserIntervalRef.current) {
      window.clearInterval(analyserIntervalRef.current);
      analyserIntervalRef.current = null;
    }
    const recorder = mediaRecorderRef.current;
    if (recorder) {
      recorder.ondataavailable = null;
      recorder.onstop = null;
      recorder.onerror = null;
      if (recorder.state !== "inactive") recorder.stop();
      mediaRecorderRef.current = null;
    }
    if (mediaStreamRef.current) {
      mediaStreamRef.current.getTracks().forEach((track) => track.stop());
      mediaStreamRef.current = null;
    }
    if (audioContextRef.current) {
      void audioContextRef.current.close().catch(() => {});
      audioContextRef.current = null;
    }
  }, []);

  useEffect(() => () => {
    requestRef.current?.abort();
    requestRef.current = null;
    cleanupRecordingHandles();
  }, [cleanupRecordingHandles]);

  const finishRecording = () => {
    requestRef.current?.abort();
    requestRef.current = null;
    cleanupRecordingHandles();
    setIsRequestingMicrophone(false);
    setIsRecording(false);
    setRecordingSeconds(0);
    onRecordingActivityChange(false);
  };

  const startRecording = async () => {
    if (disabled || requestRef.current) return;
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

    const controller = new AbortController();
    requestRef.current = controller;
    setIsRequestingMicrophone(true);
    onRecordingActivityChange(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (controller.signal.aborted) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      mediaStreamRef.current = stream;

      const recorder = new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      const audioChunks: Blob[] = [];
      let recordedBytes = 0;

      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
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
            setWaveformBars(
              Array.from({ length: 12 }, (_, idx) => {
                const raw = data[idx % data.length] ?? 40;
                return Math.max(16, Math.min(92, Math.round((raw / 255) * 90) + 14));
              }),
            );
          }, 120);
        } catch {
          // Recording can proceed without a level meter.
        }
      }
      const startedAt = Date.now();
      recorder.ondataavailable = (event) => {
        if (controller.signal.aborted || !event.data.size) return;
        recordedBytes += event.data.size;
        if (recordedBytes > MAX_AUDIO_BYTES) {
          finishRecording();
          setVoiceError("The recording reached the upload limit. Try a shorter voice note or type it below.");
          return;
        }
        audioChunks.push(event.data);
      };
      recorder.onerror = () => {
        finishRecording();
        setVoiceError("The microphone stopped recording. Try again, upload an audio clip, or type your note.");
      };
      recorder.onstop = () => {
        if (controller.signal.aborted) return;
        const elapsedSec = Math.max(1, Math.round((Date.now() - startedAt) / 1000));
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunks, { type: mimeType });
        finishRecording();
        if (!blob.size) {
          setVoiceError("No audio was captured. Try recording again or type your note.");
          return;
        }
        const extension = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
        const note: AttachedVoiceNote = {
          id: crypto.randomUUID(),
          name: `Family_Voice_Note_${formatTimer(elapsedSec).replace(":", "m")}s.${extension}`,
          durationSec: elapsedSec,
          audioUrl: registerUrl(URL.createObjectURL(blob)),
          source: "recorded",
          blob,
        };
        onSetVoiceNote(() => note);
      };

      recorder.start(500);
      setIsRequestingMicrophone(false);
      setIsRecording(true);
      timerIntervalRef.current = window.setInterval(() => {
        setRecordingSeconds(Math.floor((Date.now() - startedAt) / 1000));
      }, 250);
    } catch {
      if (controller.signal.aborted) return;
      finishRecording();
      setVoiceError(
        "Microphone permission was declined. You can upload an audio clip or type your note instead.",
      );
    }
  };

  const stopRecording = () => {
    if (mediaRecorderRef.current && mediaRecorderRef.current.state !== "inactive") {
      mediaRecorderRef.current.stop();
    }
  };

  const handleAudioUpload = (files: FileList | null) => {
    if (disabled || requestRef.current || !files || files.length === 0) return;
    setVoiceError(null);
    const file = files[0];
    if (!file.type.startsWith("audio/")) {
      setVoiceError("Please choose an audio file (MP3, WAV, M4A, or WebM).");
      return;
    }
    if (file.size > MAX_AUDIO_BYTES) {
      setVoiceError("This audio file exceeds the upload limit. Choose a shorter clip or type your note.");
      return;
    }

    const url = registerUrl(URL.createObjectURL(file));
    onSetVoiceNote((prev) => {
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
    onSetVoiceNote((prev) => {
      if (prev) revokeUrl(prev.audioUrl);
      return null;
    });
  };

  const togglePlayVoice = async () => {
    const audio = audioElementRef.current;
    if (!audio) return;
    if (isPlayingVoice) {
      audio.pause();
      return;
    }
    try {
      await audio.play();
    } catch {
      setIsPlayingVoice(false);
      setVoiceError("Unable to play this audio clip in the current browser.");
    }
  };

  return (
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
            <h2 id="voice-intake-heading" className="text-base font-bold text-[#0F172A]">
              Family Voice &amp; Note
            </h2>
          </div>
          <p className="mt-1 text-xs leading-relaxed text-[#475569]">
            Record caregiver context or past reactions not written on forms.
          </p>
        </div>
      </div>

      <div className="mt-4 rounded-xl border border-[#CBD5E1] bg-[#F4F6F8]/70 p-3.5">
        <p role="status" className="sr-only">
          {isRequestingMicrophone ? "Waiting for microphone permission." : isRecording ? "Recording voice note." : ""}
        </p>
        {isRequestingMicrophone && (
          <div className="text-center text-xs text-[#334155]">
            Waiting for microphone permission.
            <button type="button" onClick={finishRecording} className="ml-2 font-semibold text-[#0D4F66] underline">
              Cancel
            </button>
          </div>
        )}
        {!voiceNote && !isRecording && !isRequestingMicrophone && (
          <div className="flex flex-col items-center gap-2.5 text-center">
            <div className="flex flex-wrap items-center justify-center gap-2">
              <button
                type="button"
                onClick={startRecording}
                disabled={disabled}
                className="inline-flex items-center gap-1.5 rounded-full bg-[#0D4F66] px-4 py-2 text-xs font-semibold text-white shadow-2xs transition-colors hover:bg-[#0891B2] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
              >
                <Mic className="h-3.5 w-3.5" aria-hidden="true" />
                Record voice note
              </button>
              <button
                type="button"
                onClick={() => audioInputRef.current?.click()}
                disabled={disabled}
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
                <span className="h-2 w-2 rounded-full bg-rose-600 motion-safe:animate-pulse" />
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
              <p className="font-mono text-[11px] text-[#475569]">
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
                  onSetVoiceNote((prev) =>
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
            <p role="alert" className="mt-2.5 text-xs font-medium text-amber-800">{voiceError}</p>
        )}
      </div>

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
          onChange={(e) => onFamilyTextChange(e.target.value)}
          placeholder="e.g., Mom had hives after an antibiotic in 2021, or unsure if evening dose changed..."
          className="mt-1.5 w-full resize-none rounded-xl border border-[#CBD5E1] bg-[#F4F6F8]/50 px-3 py-2 text-xs leading-relaxed text-[#0F172A] placeholder:text-[#475569] focus:border-[#0E7490] focus:bg-white focus:outline-none"
        />
      </div>
    </section>
  );
}
