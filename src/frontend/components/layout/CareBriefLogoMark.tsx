import { useId } from "react";

export function CareBriefLogoMark({
  className = "h-36 w-36",
}: {
  className?: string;
}) {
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
        <polygon
          points="50,44 32,68 58,76"
          fill="#B8DCE6"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />
        <polygon
          points="50,44 58,76 80,62"
          fill="#8EC6D6"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />
        <polygon
          points="32,68 80,122 58,76"
          fill="#8EC6D6"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />
        <polygon
          points="58,76 80,122 80,62"
          fill="#B8DCE6"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />

        {/* Right half */}
        <polygon
          points="110,44 128,68 102,76"
          fill="#8EC6D6"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />
        <polygon
          points="110,44 102,76 80,62"
          fill="#B8DCE6"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />
        <polygon
          points="128,68 80,122 102,76"
          fill="#B8DCE6"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />
        <polygon
          points="102,76 80,122 80,62"
          fill="#8EC6D6"
          strokeWidth="1.25"
          strokeOpacity="0.55"
        />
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
