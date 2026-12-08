import React from 'react';

/**
 * Original vector illustration of three studio teammates collaborating at laptops.
 */
export const WelcomeIllustration = ({ className = 'w-52 h-32' }) => {
  return (
    <svg
      className={className}
      viewBox="0 0 280 150"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label="Three team members working at laptops"
    >
      <defs>
        <linearGradient id="illBgGlow" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#6366f1" stopOpacity="0.22" />
          <stop offset="100%" stopColor="#14b8a6" stopOpacity="0.14" />
        </linearGradient>
        <linearGradient id="illDesk" x1="0%" y1="0%" x2="100%" y2="0%">
          <stop offset="0%" stopColor="#334155" />
          <stop offset="100%" stopColor="#1e293b" />
        </linearGradient>
      </defs>

      {/* Soft ambient backdrop */}
      <ellipse cx="145" cy="82" rx="118" ry="52" fill="url(#illBgGlow)" />

      {/* Left person (Teal top, laptop) */}
      <g>
        <circle cx="62" cy="48" r="12" fill="#f59e0b" />
        <path d="M50 45c0-8 6-13 12-13s12 5 12 13c-3-4-8-5-12-5s-9 1-12 5z" fill="#1e293b" />
        <path d="M40 94c0-13 10-22 22-22s22 9 22 22H40z" fill="#0d9488" />
        {/* Laptop */}
        <path d="M44 76h36l4 20H40l4-20z" fill="#94a3b8" />
        <rect x="47" y="79" width="30" height="14" rx="2" fill="#e2e8f0" />
        <rect x="34" y="96" width="54" height="4" rx="2" fill="#64748b" />
      </g>

      {/* Center person (Indigo top, laptop) */}
      <g>
        <circle cx="140" cy="40" r="13.5" fill="#fbbf24" />
        <path d="M126 38c0-9 6-15 14-15s14 6 14 15c-4-4-9-6-14-6s-10 2-14 6z" fill="#0f172a" />
        <path d="M114 96c0-16 12-26 26-26s26 10 26 26h-52z" fill="#6366f1" />
        {/* Laptop */}
        <path d="M119 74h42l5 22h-52l5-22z" fill="#cbd5e1" />
        <rect x="123" y="77" width="34" height="16" rx="2" fill="#f8fafc" />
        <circle cx="140" cy="85" r="3" fill="#6366f1" />
        <rect x="108" y="96" width="64" height="4" rx="2" fill="#475569" />
      </g>

      {/* Right person (Orange/Coral top, laptop) */}
      <g>
        <circle cx="218" cy="49" r="12" fill="#fdba74" />
        <path d="M206 46c1-8 6-13 12-13s11 5 12 13c-3-3-7-5-12-5s-9 2-12 5z" fill="#312e81" />
        <path d="M196 94c0-13 10-22 22-22s22 9 22 22h-44z" fill="#f97316" />
        {/* Laptop */}
        <path d="M200 76h36l4 20h-44l4-20z" fill="#94a3b8" />
        <rect x="203" y="79" width="30" height="14" rx="2" fill="#e2e8f0" />
        <rect x="192" y="96" width="54" height="4" rx="2" fill="#64748b" />
      </g>

      {/* Studio Desk Line */}
      <rect x="20" y="100" width="240" height="8" rx="4" fill="url(#illDesk)" />
      <rect x="38" y="108" width="12" height="24" rx="3" fill="#334155" opacity="0.6" />
      <rect x="230" y="108" width="12" height="24" rx="3" fill="#334155" opacity="0.6" />
    </svg>
  );
};

export default WelcomeIllustration;
