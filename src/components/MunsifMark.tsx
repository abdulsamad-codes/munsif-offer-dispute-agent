import React from 'react';

/**
 * Munsif brand mark: a simple balance-scale inside an eight-point star outline.
 */
export const MunsifLogoMark: React.FC<{ className?: string }> = ({ className = 'h-8 w-8' }) => (
  <svg
    viewBox="0 0 40 40"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    {/* Eight-point star outline (two rotated squares) */}
    <rect
      x="8"
      y="8"
      width="24"
      height="24"
      rx="2"
      stroke="currentColor"
      strokeWidth="1.5"
      className="text-[var(--color-accent)]"
    />
    <rect
      x="8"
      y="8"
      width="24"
      height="24"
      rx="2"
      transform="rotate(45 20 20)"
      stroke="currentColor"
      strokeWidth="1.5"
      className="text-[var(--color-primary)]"
    />
    {/* Simple balance scale */}
    <path
      d="M20 12V27M15.5 27H24.5M13 16.5H27M13 16.5L11 21.5C11 22.6 11.9 23.5 13 23.5C14.1 23.5 15 22.6 15 21.5L13 16.5ZM27 16.5L25 21.5C25 22.6 25.9 23.5 27 23.5C28.1 23.5 29 22.6 29 21.5L27 16.5Z"
      stroke="currentColor"
      strokeWidth="1.5"
      strokeLinecap="round"
      strokeLinejoin="round"
      className="text-[var(--text-ink)]"
    />
  </svg>
);

/**
 * Subtle geometric girih/jaali lattice (around 5% opacity) for header band and empty states only.
 */
export const GirihPatternOverlay: React.FC<{ id?: string; className?: string }> = ({
  id = 'girih-lattice',
  className = '',
}) => (
  <svg
    className={`pointer-events-none absolute inset-0 h-full w-full opacity-[0.05] ${className}`}
    aria-hidden="true"
  >
    <defs>
      <pattern id={id} width="48" height="48" patternUnits="userSpaceOnUse">
        <path
          d="M24 0L30 18L48 24L30 30L24 48L18 30L0 24L18 18Z"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
        />
        <circle cx="24" cy="24" r="4" fill="none" stroke="currentColor" strokeWidth="0.9" />
      </pattern>
    </defs>
    <rect width="100%" height="100%" fill={`url(#${id})`} />
  </svg>
);

/**
 * Circular confidence ring (0..100).
 */
export const ConfidenceRing: React.FC<{ score?: number; size?: number }> = ({
  score,
  size = 40,
}) => {
  const strokeWidth = 3.5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = typeof score === 'number' ? Math.max(0, Math.min(100, score)) : 0;
  const offset = circumference - (clamped / 100) * circumference;

  const colorClass =
    typeof score !== 'number'
      ? 'text-[var(--border-line)]'
      : score >= 70
      ? 'text-[var(--color-primary)]'
      : 'text-[var(--color-accent)]';

  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" aria-hidden="true">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--border-line)"
          strokeWidth={strokeWidth}
        />
        {typeof score === 'number' && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="currentColor"
            strokeWidth={strokeWidth}
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            strokeLinecap="round"
            className={colorClass}
          />
        )}
      </svg>
      <span className="absolute font-mono text-[10px] font-semibold tabular-nums text-[var(--text-ink)]">
        {typeof score === 'number' ? score : '—'}
      </span>
    </div>
  );
};
