"use client";

import { useEffect, useId, useRef, useState, useSyncExternalStore } from "react";
import { FileText, HelpCircle, ShieldCheck, Stethoscope } from "lucide-react";

export type IntroStage = "orbit" | "collapse" | "merge" | "final";

interface IntroSplash3DProps {
  onComplete: () => void;
}

const ORBIT_END_MS = 1800;
const COLLAPSE_END_MS = 2250;
const MERGE_END_MS = 2650;
const FINAL_END_MS = 3350;
const ORBIT_RADIUS_PX = 72;

const ORBIT_BADGES = [
  { id: "records", label: "Records", Icon: FileText, baseAngle: -Math.PI / 2 },
  { id: "questions", label: "Questions", Icon: HelpCircle, baseAngle: 0 },
  { id: "clinical", label: "Clinical", Icon: Stethoscope, baseAngle: Math.PI / 2 },
  { id: "verified", label: "Verified", Icon: ShieldCheck, baseAngle: Math.PI },
] as const;

function easeInOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped < 0.5
    ? 4 * clamped * clamped * clamped
    : 1 - Math.pow(-2 * clamped + 2, 3) / 2;
}

function easeOutCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return 1 - Math.pow(1 - clamped, 3);
}

function easeInCubic(t: number): number {
  const clamped = Math.min(1, Math.max(0, t));
  return clamped * clamped * clamped;
}

function getStage(elapsedMs: number): IntroStage {
  if (elapsedMs < ORBIT_END_MS) return "orbit";
  if (elapsedMs < COLLAPSE_END_MS) return "collapse";
  if (elapsedMs < MERGE_END_MS) return "merge";
  return "final";
}

export function CareBriefLogoMark({ className = "h-36 w-36" }: { className?: string }) {
  const gradId = useId();
  return (
    <svg
      viewBox="0 0 160 160"
      className={className}
      role="img"
      aria-label="CareBrief folded-paper origami heart logo"
    >
      <defs>
        <linearGradient id={gradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#0D4F66" />
          <stop offset="100%" stopColor="#0891B2" />
        </linearGradient>
      </defs>

      {/* Soft clinical halo */}
      <circle cx="80" cy="80" r="72" fill="#D5EBF1" fillOpacity="0.55" />
      <circle cx="80" cy="80" r="62" fill="#D5EBF1" />

      {/* Folded-paper origami heart facets */}
      <g stroke="#0D4F66" strokeLinejoin="round">
        {/* Left half */}
        <polygon points="50,44 32,68 58,76" fill="#B8DCE6" strokeWidth="1.25" strokeOpacity="0.55" />
        <polygon points="50,44 58,76 80,62" fill="#8EC6D6" strokeWidth="1.25" strokeOpacity="0.55" />
        <polygon points="32,68 80,122 58,76" fill="#8EC6D6" strokeWidth="1.25" strokeOpacity="0.55" />
        <polygon points="58,76 80,122 80,62" fill="#B8DCE6" strokeWidth="1.25" strokeOpacity="0.55" />

        {/* Right half */}
        <polygon points="110,44 128,68 102,76" fill="#8EC6D6" strokeWidth="1.25" strokeOpacity="0.55" />
        <polygon points="110,44 102,76 80,62" fill="#B8DCE6" strokeWidth="1.25" strokeOpacity="0.55" />
        <polygon points="128,68 80,122 102,76" fill="#B8DCE6" strokeWidth="1.25" strokeOpacity="0.55" />
        <polygon points="102,76 80,122 80,62" fill="#8EC6D6" strokeWidth="1.25" strokeOpacity="0.55" />
      </g>

      {/* Crisp origami perimeter & center fold creases */}
      <path
        d="M50 44 L32 68 L80 122 L128 68 L110 44 L80 62 Z"
        fill="none"
        stroke="#0D4F66"
        strokeWidth="2"
        strokeLinejoin="round"
      />
      <path
        d="M80 62 L80 122"
        fill="none"
        stroke="#0D4F66"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <path
        d="M50 44 L58 76 L80 122 M110 44 L102 76 L80 122"
        fill="none"
        stroke="#0D4F66"
        strokeWidth="1.5"
        strokeOpacity="0.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Medical cross badge */}
      <circle
        cx="114"
        cy="108"
        r="19"
        fill={`url(#${gradId})`}
        stroke="#F4F6F8"
        strokeWidth="3.5"
      />
      <path
        d="M114 99.5 V116.5 M105.5 108 H122.5"
        stroke="#FFFFFF"
        strokeWidth="3.5"
        strokeLinecap="round"
      />
    </svg>
  );
}

const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

function subscribeReducedMotion(callback: () => void): () => void {
  const mediaQuery = window.matchMedia(REDUCED_MOTION_QUERY);
  mediaQuery.addEventListener("change", callback);
  return () => mediaQuery.removeEventListener("change", callback);
}

function getReducedMotionSnapshot(): boolean {
  return window.matchMedia(REDUCED_MOTION_QUERY).matches;
}

function getReducedMotionServerSnapshot(): boolean {
  return false;
}

export default function IntroSplash3D({ onComplete }: IntroSplash3DProps) {
  const [elapsedMs, setElapsedMs] = useState(0);
  const reducedMotion = useSyncExternalStore(
    subscribeReducedMotion,
    getReducedMotionSnapshot,
    getReducedMotionServerSnapshot,
  );
  const [isExiting, setIsExiting] = useState(false);
  const completedRef = useRef(false);
  const onCompleteRef = useRef(onComplete);

  useEffect(() => {
    onCompleteRef.current = onComplete;
  }, [onComplete]);

  useEffect(() => {
    const finishIntro = () => {
      if (completedRef.current) return;
      completedRef.current = true;
      setIsExiting(true);
      window.setTimeout(() => {
        onCompleteRef.current();
      }, 220);
    };

    if (reducedMotion) {
      const timer = window.setTimeout(finishIntro, FINAL_END_MS - MERGE_END_MS);
      return () => window.clearTimeout(timer);
    }

    let frameId = 0;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      setElapsedMs(Math.min(elapsed, FINAL_END_MS));

      if (elapsed >= FINAL_END_MS) {
        finishIntro();
        return;
      }

      frameId = window.requestAnimationFrame(tick);
    };

    frameId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(frameId);
  }, [reducedMotion]);

  const handleSkip = () => {
    if (completedRef.current) return;
    completedRef.current = true;
    onCompleteRef.current();
  };

  const stage = reducedMotion ? "final" : getStage(elapsedMs);

  // Stage-specific progress values
  const orbitProgress = Math.min(1, elapsedMs / ORBIT_END_MS);
  const collapseProgress = Math.min(
    1,
    Math.max(0, (elapsedMs - ORBIT_END_MS) / (COLLAPSE_END_MS - ORBIT_END_MS)),
  );
  const mergeProgress = Math.min(
    1,
    Math.max(0, (elapsedMs - COLLAPSE_END_MS) / (MERGE_END_MS - COLLAPSE_END_MS)),
  );
  const finalProgress = reducedMotion
    ? 1
    : Math.min(1, Math.max(0, (elapsedMs - MERGE_END_MS) / (FINAL_END_MS - MERGE_END_MS)));

  // Orbit angle advances smoothly across orbit + collapse
  const orbitAngleOffset =
    orbitProgress * Math.PI * 1.25 + easeInCubic(collapseProgress) * Math.PI * 0.45;

  const currentRadius =
    stage === "orbit"
      ? ORBIT_RADIUS_PX
      : stage === "collapse"
        ? ORBIT_RADIUS_PX * (1 - easeInOutCubic(collapseProgress))
        : 0;

  const badgeOpacity =
    stage === "orbit"
      ? Math.min(1, elapsedMs / 240)
      : stage === "collapse"
        ? Math.max(0, 1 - easeInCubic(collapseProgress))
        : 0;

  const badgeScale =
    stage === "collapse" ? 1 - 0.45 * easeInCubic(collapseProgress) : 1;

  const ringOpacity =
    stage === "orbit"
      ? 0.9
      : stage === "collapse"
        ? Math.max(0, 0.9 * (1 - collapseProgress))
        : 0;

  // Radial teal/cyan merge glow
  const glowScale =
    stage === "collapse"
      ? 0.4 + 0.35 * collapseProgress
      : stage === "merge"
        ? 0.75 + 0.55 * Math.sin(mergeProgress * Math.PI)
        : stage === "final"
          ? 1.15 - 0.15 * easeOutCubic(finalProgress)
          : 0;

  const glowOpacity =
    stage === "collapse"
      ? 0.35 * collapseProgress
      : stage === "merge"
        ? 0.45 + 0.5 * Math.sin(mergeProgress * Math.PI)
        : stage === "final"
          ? Math.max(0, 0.55 * (1 - easeOutCubic(finalProgress)))
          : 0;

  // Final origami heart logo stabilization
  const logoOpacity = stage === "final" ? (reducedMotion ? 1 : easeOutCubic(Math.min(1, finalProgress * 1.8))) : 0;
  const logoScale = stage === "final" ? (reducedMotion ? 1 : 0.86 + 0.14 * easeOutCubic(Math.min(1, finalProgress * 1.5))) : 0.86;

  return (
    <main
      className={`relative flex min-h-screen w-full flex-col items-center justify-center bg-[#F4F6F8] px-6 py-10 text-[#0F172A] transition-opacity duration-200 ${
        isExiting ? "opacity-0" : "opacity-100"
      }`}
      aria-label="CareBrief introduction"
    >
      {/* Top-right Skip intro pill */}
      <div className="absolute right-6 top-6">
        <button
          type="button"
          onClick={handleSkip}
          aria-label="Skip intro"
          className="rounded-full border border-[#CBD5E1] bg-white/90 px-4 py-1.5 text-sm font-medium text-[#0D4F66] shadow-xs transition-colors hover:border-[#0891B2] hover:bg-[#E6F4F8] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
        >
          Skip intro
        </button>
      </div>

      {/* Centered animation stage + spaced title block */}
      <div className="flex flex-col items-center">
        {/* 256px (h-64) orbital stage container */}
        <div
          className="relative flex h-64 w-64 items-center justify-center"
          style={{ perspective: "800px" }}
          data-stage={stage}
        >
          {/* 72px-radius orbital ring (144px diameter) */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute h-[144px] w-[144px] rounded-full border border-dashed border-[#0D4F66]/25"
            style={{ opacity: ringOpacity }}
          />

          {/* Soft radial teal/cyan glow pulse during collapse -> merge */}
          <div
            aria-hidden="true"
            className="pointer-events-none absolute h-40 w-40 rounded-full"
            style={{
              opacity: glowOpacity,
              transform: `scale(${glowScale})`,
              background:
                "radial-gradient(circle, rgba(8,145,178,0.42) 0%, rgba(13,79,102,0.2) 45%, rgba(213,235,241,0) 72%)",
            }}
          />

          {/* Four revolving orbital badges */}
          {badgeOpacity > 0.01 &&
            ORBIT_BADGES.map(({ id, label, Icon, baseAngle }) => {
              const angle = baseAngle + orbitAngleOffset;
              const x = Math.cos(angle) * currentRadius;
              const y = Math.sin(angle) * currentRadius;
              const depthFactor = 0.94 + 0.08 * Math.sin(angle);

              return (
                <div
                  key={id}
                  className="pointer-events-none absolute flex flex-col items-center gap-1"
                  style={{
                    opacity: badgeOpacity,
                    transform: `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${(
                      badgeScale * depthFactor
                    ).toFixed(3)})`,
                  }}
                >
                  <div
                    className="flex h-11 w-11 items-center justify-center rounded-full text-white shadow-md ring-2 ring-white/80"
                    style={{
                      background: "linear-gradient(135deg, #0D4F66 0%, #0891B2 100%)",
                    }}
                  >
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <span className="rounded-full bg-[#F4F6F8]/95 px-2 py-0.5 text-[11px] font-semibold tracking-wide text-[#0D4F66]">
                    {label}
                  </span>
                </div>
              );
            })}

          {/* Final stage: CareBrief folded-paper origami heart SVG logo */}
          <div
            className="flex items-center justify-center"
            style={{
              opacity: logoOpacity,
              transform: `scale(${logoScale.toFixed(3)})`,
            }}
          >
            <CareBriefLogoMark className="h-40 w-40" />
          </div>
        </div>

        {/* Title & tagline placed mt-6 below the 256px orbit container */}
        <div className="mt-6 flex flex-col items-center text-center">
          <h1 className="text-3xl font-bold tracking-tight text-[#0D4F66] sm:text-4xl">
            CareBrief
          </h1>
          <p className="mt-2 text-base font-medium text-[#475569] sm:text-lg">
            Bring your records. Know what to ask.
          </p>
        </div>
      </div>
    </main>
  );
}
