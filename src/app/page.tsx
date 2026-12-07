"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import IntroSplash3D from "@/frontend/components/IntroSplash3D";
import LandingPage from "@/frontend/components/LandingPage";

function HomeContent() {
  const searchParams = useSearchParams();
  const skipIntroParam = searchParams.get("skipIntro") === "1";

  const [introDismissed, setIntroDismissed] = useState(false);

  const showIntro = !skipIntroParam && !introDismissed;

  if (showIntro) {
    return (
      <IntroSplash3D onComplete={() => setIntroDismissed(true)} />
    );
  }

  return <LandingPage />;
}

export default function Home() {
  return (
    <Suspense
      fallback={<div className="min-h-screen w-full bg-[#F4F6F8]" />}
    >
      <HomeContent />
    </Suspense>
  );
}
