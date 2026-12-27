import type { SVGProps } from "react";

const base: SVGProps<SVGSVGElement> = {
  width: 28,
  height: 28,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
};

export const IconChevronLeft = () => (
  <svg {...base}>
    <path d="M15 5l-7 7 7 7" />
  </svg>
);

export const IconChevronRight = () => (
  <svg {...base}>
    <path d="M9 5l7 7-7 7" />
  </svg>
);

export const IconDrift = () => (
  <svg {...base}>
    <path d="M5 19c6.5 0 3.5-11 10-11" />
    <path d="M12 4l4 4-5 2.5" />
  </svg>
);

export const IconNitro = () => (
  <svg {...base}>
    <path d="M13 2L5 14h6l-1 8 9-13h-6l1-7z" />
  </svg>
);

export const IconBrake = () => (
  <svg {...base}>
    <rect x="5" y="5" width="14" height="14" rx="4" />
    <path d="M8.5 12h7" />
  </svg>
);

export const IconRestart = () => (
  <svg {...base} width={22} height={22}>
    <path d="M4 12a8 8 0 1 0 2.6-5.9" />
    <path d="M4 4v5h5" />
  </svg>
);

export const IconSoundOn = () => (
  <svg {...base} width={22} height={22}>
    <path d="M4 9v6h4l5 4V5L8 9H4z" />
    <path d="M17 9a4 4 0 0 1 0 6" />
  </svg>
);

export const IconSoundOff = () => (
  <svg {...base} width={22} height={22}>
    <path d="M4 9v6h4l5 4V5L8 9H4z" />
    <path d="M17 9.5l4 5M21 9.5l-4 5" />
  </svg>
);

export const IconFlag = () => (
  <svg {...base} width={26} height={26}>
    <path d="M5 21V4" />
    <path d="M5 4h12l-2.5 4L17 12H5" />
  </svg>
);

export const IconTrophy = () => (
  <svg {...base} width={16} height={16}>
    <path d="M8 4h8v5a4 4 0 0 1-8 0V4z" />
    <path d="M8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4" />
    <path d="M12 13v4M8 20h8" />
  </svg>
);

export const IconRotate = () => (
  <svg {...base} width={48} height={48}>
    <rect x="7" y="3" width="10" height="18" rx="2" />
  </svg>
);
