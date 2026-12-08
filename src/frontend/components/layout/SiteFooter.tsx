"use client";

import Link from "next/link";
import { CareBriefLogoMark } from "@/frontend/components/IntroSplash3D";

interface SiteFooterProps {
  onGetStarted: () => void;
}

export default function SiteFooter({ onGetStarted }: SiteFooterProps) {
  return (
    <footer className="relative z-10 mt-8 border-t border-[#CBD5E1]/80 bg-white/90 backdrop-blur-sm">
      <div className="mx-auto max-w-6xl px-5 py-10 sm:px-8">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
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
            <p className="mt-3.5 max-w-sm text-xs leading-relaxed text-[#475569]">
              Helping patients and caregivers organize discharge summaries,
              prescriptions, and family recollections into clear, source-anchored
              questions before every medical consultation.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="md:col-span-3">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0D4F66]">
              Navigate
            </p>
            <ul className="mt-3 flex flex-col gap-2 text-xs font-medium text-[#334155]">
              <li>
                <button
                  type="button"
                  onClick={onGetStarted}
                  className="rounded py-0.5 transition-colors hover:text-[#0D4F66]"
                >
                  Get Started
                </button>
              </li>
              <li>
                <Link
                  href="/demo"
                  className="inline-block rounded py-0.5 transition-colors hover:text-[#0D4F66]"
                >
                  Try Demo
                </Link>
              </li>
            </ul>
          </nav>

          <div className="md:col-span-4">
            <p className="font-mono text-[11px] font-semibold uppercase tracking-wider text-[#0D4F66]">
              Project Credits
            </p>
            <p className="mt-3 text-xs font-semibold text-[#0F172A]">
              PromptWars × Hoollow 1.0 (Hack2Skill)
            </p>
            <p className="mt-1 text-xs text-[#475569]">
              Societal Benefit Track · Built by Aditya Thakur
            </p>
          </div>
        </div>

        <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8F0] pt-5 text-[11px] text-[#475569]">
          <span>
            CareBrief — Pre-visit preparation only; never diagnoses or prescribes.
          </span>
        </div>
      </div>
    </footer>
  );
}
