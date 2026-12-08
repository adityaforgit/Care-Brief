"use client";

import type { ReactNode } from "react";
import Link from "next/link";
import { CareBriefLogoMark } from "@/frontend/components/IntroSplash3D";

interface SiteHeaderProps {
  rightSlot?: ReactNode;
}

export default function SiteHeader({ rightSlot }: SiteHeaderProps) {
  return (
    <>
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-full focus:bg-[#0D4F66] focus:px-4 focus:py-2 focus:text-xs focus:font-semibold focus:text-white focus:shadow-md"
      >
        Skip to main content
      </a>
      <header className="sticky top-0 z-30 border-b border-[#CBD5E1]/80 bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-3.5 sm:px-8">
          <Link
            href="/?skipIntro=1"
            className="flex items-center gap-3 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D4F66]"
          >
            <CareBriefLogoMark className="h-10 w-10 shrink-0" />
            <div>
              <span className="text-lg font-bold tracking-tight text-[#0D4F66]">
                CareBrief
              </span>
              <p className="text-xs font-medium text-[#475569]">
                Bring your records. Know what to ask.
              </p>
            </div>
          </Link>

          {rightSlot}
        </div>
      </header>
    </>
  );
}
