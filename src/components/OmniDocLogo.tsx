import React, { useId } from 'react';

interface OmniDocLogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
  subtitle?: string;
}

export const OmniDocLogo: React.FC<OmniDocLogoProps> = ({
  size = 34,
  className = '',
  showText = false,
  subtitle = 'Studio',
}) => {
  const uid = useId().replace(/:/g, '');
  const blueId = `omniBlue-${uid}`;
  const redId = `omniRed-${uid}`;
  const edgeId = `omniEdge-${uid}`;
  const glowId = `omniGlow-${uid}`;

  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <svg
        width={size}
        height={size}
        viewBox="0 0 48 48"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className="shrink-0"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={blueId} x1="4" y1="6" x2="40" y2="38" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#3B82F6" />
            <stop offset="50%" stopColor="#2563EB" />
            <stop offset="100%" stopColor="#1D4ED8" />
          </linearGradient>

          <linearGradient id={redId} x1="12" y1="14" x2="44" y2="40" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FF4D6D" />
            <stop offset="55%" stopColor="#EF4444" />
            <stop offset="100%" stopColor="#B91C1C" />
          </linearGradient>

          <linearGradient id={edgeId} x1="10" y1="8" x2="36" y2="36" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.65" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0.05" />
          </linearGradient>

          <filter id={glowId} x="-25%" y="-25%" width="150%" height="150%">
            <feGaussianBlur stdDeviation="3.2" result="blur" />
            <feComposite in="SourceGraphic" in2="blur" operator="over" />
          </filter>
        </defs>

        <circle cx="19" cy="22" r="14" fill="#2563EB" opacity="0.22" filter={`url(#${glowId})`} />
        <circle cx="29" cy="26" r="12" fill="#EF4444" opacity="0.22" filter={`url(#${glowId})`} />

        <path
          d="M11 9.5C11 7.1 13.7 5.7 15.7 7L39.5 22.2C41.4 23.4 41.4 26.2 39.5 27.4L15.7 41.2C13.7 42.4 11 41 11 38.6V9.5Z"
          fill={`url(#${blueId})`}
          stroke={`url(#${edgeId})`}
          strokeWidth="1"
        />

        <path
          d="M17.5 14.8C17.5 12.9 19.7 11.7 21.3 12.8L39.8 24.4C41.3 25.3 41.2 27.5 39.6 28.4L21.3 38.8C19.6 39.8 17.5 38.6 17.5 36.7V14.8Z"
          fill={`url(#${redId})`}
          stroke="rgba(255,255,255,0.35)"
          strokeWidth="0.9"
        />

        <path
          d="M22.5 19.5L32.8 25.8L22.5 32.1V19.5Z"
          fill="rgba(255,255,255,0.22)"
        />
      </svg>

      {showText && (
        <div className="flex flex-col leading-none">
          <div className="text-base font-extrabold tracking-tight font-display text-[var(--text-primary)]">
            OmniDoc
          </div>
          <span className="text-[11px] font-medium tracking-wide text-[var(--text-secondary)] mt-0.5">
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
};
