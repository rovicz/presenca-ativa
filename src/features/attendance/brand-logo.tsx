import { useId } from "react";

export function BrandLogo({
  size = "md",
  className = "",
}: {
  size?: "sm" | "md";
  className?: string;
}) {
  const gradientId = useId();
  return (
    <svg
      className={`brand-logo brand-logo--${size} ${className}`.trim()}
      viewBox="0 0 156 34"
      fill="none"
      role="img"
      aria-label="PresençaAtiva"
      xmlns="http://www.w3.org/2000/svg"
    >
      <defs>
        <linearGradient
          id={gradientId}
          x1="92"
          y1="28.6"
          x2="142"
          y2="28.6"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="var(--primary)" />
          <stop offset="100%" stopColor="#4f75ff" />
        </linearGradient>
      </defs>
      <text
        x="1"
        y="23"
        fontFamily="var(--font-dm-sans), 'DM Sans', system-ui, sans-serif"
        fontSize="21.5"
        fontWeight="700"
        letterSpacing="-0.75"
        fill="var(--fg)"
      >
        Presença
        <tspan fill="var(--primary)">Ativa</tspan>
      </text>
      <path
        d="M93.5 28.6C109.5 27.6 125.5 27.6 142 28.6"
        stroke={`url(#${gradientId})`}
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <circle cx="147.2" cy="20.8" r="2.2" fill="var(--primary)" />
    </svg>
  );
}
