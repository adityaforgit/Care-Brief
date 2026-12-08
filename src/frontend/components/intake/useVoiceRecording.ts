import { useCallback, useEffect, useRef, useState } from "react";
import { formatTimer, type AttachedVoiceNote } from "./types";
import { MAX_ANALYSIS_REQUEST_BYTES } from "@/shared/limits";

export const MAX_AUDIO_BYTES = Math.floor(MAX_ANALYSIS_REQUEST_BYTES / 4) * 3;

interface VoiceRecordingOptions {
  disabled: boolean;
  onRecordingActivityChange: (active: boolean) => void;
  onRecordingSaved: (note: AttachedVoiceNote) => void;
  registerUrl: (url: string) => string;
}

export function useVoiceRecording({
  disabled,
  onRecordingActivityChange,
  onRecordingSaved,
  registerUrl,
}: VoiceRecordingOptions) {
  const [isRecording, setIsRecording] = useState(false);
  const [isRequestingMicrophone, setIsRequestingMicrophone] = useState(false);
  const [recordingSeconds, setRecordingSeconds] = useState(0);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [waveformBars, setWaveformBars] = useState<number[]>([
    22, 38, 28, 46, 32, 42, 24, 36, 30, 44, 26, 34,
  ]);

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

  useEffect(
    () => () => {
      requestRef.current?.abort();
      requestRef.current = null;
      cleanupRecordingHandles();
    },
    [cleanupRecordingHandles],
  );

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
                return Math.max(
                  16,
                  Math.min(92, Math.round((raw / 255) * 90) + 14),
                );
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
          setVoiceError(
            "The recording reached the upload limit. Try a shorter voice note or type it below.",
          );
          return;
        }
        audioChunks.push(event.data);
      };
      recorder.onerror = () => {
        finishRecording();
        setVoiceError(
          "The microphone stopped recording. Try again, upload an audio clip, or type your note.",
        );
      };
      recorder.onstop = () => {
        if (controller.signal.aborted) return;
        const elapsedSec = Math.max(
          1,
          Math.round((Date.now() - startedAt) / 1000),
        );
        const mimeType = recorder.mimeType || "audio/webm";
        const blob = new Blob(audioChunks, { type: mimeType });
        finishRecording();
        if (!blob.size) {
          setVoiceError(
            "No audio was captured. Try recording again or type your note.",
          );
          return;
        }
        const extension = mimeType.includes("mp4")
          ? "m4a"
          : mimeType.includes("ogg")
            ? "ogg"
            : "webm";
        const note: AttachedVoiceNote = {
          id: crypto.randomUUID(),
          name: `Family_Voice_Note_${formatTimer(elapsedSec).replace(":", "m")}s.${extension}`,
          durationSec: elapsedSec,
          audioUrl: registerUrl(URL.createObjectURL(blob)),
          source: "recorded",
          blob,
        };
        onRecordingSaved(note);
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
    if (
      mediaRecorderRef.current &&
      mediaRecorderRef.current.state !== "inactive"
    ) {
      mediaRecorderRef.current.stop();
    }
  };

  return {
    isRecording,
    isRequestingMicrophone,
    recordingSeconds,
    voiceError,
    setVoiceError,
    waveformBars,
    startRecording,
    stopRecording,
    finishRecording,
  };
}
