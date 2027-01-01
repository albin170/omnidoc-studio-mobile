import React, { useId } from 'react';
import { AURON_BRAND } from '../services/brandConfig';

export interface AuronEmblemProps {
  size?: number;
  className?: string;
  animated?: boolean;
  title?: string;
}

/**
 * Scalable AURON Emblem — stylized geometric "A" in cyan → electric-blue → violet,
 * enclosing a folded document glyph with orbital ring motion and 4-point star flare.
 */
export const AuronEmblem: React.FC<AuronEmblemProps> = ({
  size = 28,
  className = '',
  animated = false,
  title = 'AURON emblem',
}) => {
  const uid = useId().replace(/:/g, '');
  const aGrad = `auron-a-${uid}`;
  const orbitGrad = `auron-orb-${uid}`;
  const docGrad = `auron-doc-${uid}`;
  const sparkGrad = `auron-spk-${uid}`;

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 128 128"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={title}
      className={`shrink-0 ${className}`}
    >
      <defs>
        <linearGradient id={aGrad} x1="20" y1="16" x2="108" y2="106" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#67E8F9" />
          <stop offset="36%" stopColor="#3B82F6" />
          <stop offset="74%" stopColor="#A855F7" />
          <stop offset="100%" stopColor="#E879F9" />
        </linearGradient>
        <linearGradient id={orbitGrad} x1="12" y1="98" x2="114" y2="28" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#60A5FA" stopOpacity="0.28" />
          <stop offset="42%" stopColor="#67E8F9" />
          <stop offset="74%" stopColor="#3B82F6" />
          <stop offset="100%" stopColor="#C084FC" />
        </linearGradient>
        <linearGradient id={docGrad} x1="50" y1="54" x2="78" y2="80" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#E0F2FE" />
          <stop offset="100%" stopColor="#93C5FD" />
        </linearGradient>
        <linearGradient id={sparkGrad} x1="94" y1="16" x2="114" y2="36" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="52%" stopColor="#67E8F9" />
          <stop offset="100%" stopColor="#3B82F6" />
        </linearGradient>
      </defs>

      <path
        d="M19 88 C12 58 46 22 92 20 C100 19.5 106 21 108 24"
        stroke={`url(#${orbitGrad})`}
        strokeOpacity="0.45"
        strokeWidth="2.4"
        strokeLinecap="round"
        className={animated ? 'auron-orbit-arc' : undefined}
      />

      <path
        d="M54.5 23.5 C58.6 15.8 69.4 15.8 73.5 23.5 L103.5 96.5 C105.1 100.3 102.3 104.5 98.2 104.5 L81.8 104.5 C79.1 104.5 76.7 102.8 75.8 100.3 L68.8 81.5 L59.2 81.5 L52.2 100.3 C51.3 102.8 48.9 104.5 46.2 104.5 L29.8 104.5 C25.7 104.5 22.9 100.3 24.5 96.5 L54.5 23.5 Z"
        fill={`url(#${aGrad})`}
      />

      <path
        d="M64 41.5 L50.5 76.5 L77.5 76.5 Z"
        fill="var(--auron-cutout, #0B1222)"
      />

      <path
        d="M56 54 H67.5 L74 60.5 V76.5 C74 78 72.8 79.2 71.3 79.2 H56 C54.5 79.2 53.3 78 53.3 76.5 V56.7 C53.3 55.2 54.5 54 56 54 Z"
        fill={`url(#${docGrad})`}
      />
      <path d="M67.5 54 V59.5 C67.5 60.1 67.9 60.5 68.5 60.5 H74 Z" fill="#3B82F6" fillOpacity="0.72" />
      <rect x="57.2" y="62.2" width="12.2" height="2.4" rx="1.2" fill="#0B1222" fillOpacity="0.82" />
      <rect x="57.2" y="67.2" width="12.2" height="2.4" rx="1.2" fill="#0B1222" fillOpacity="0.72" />
      <rect x="57.2" y="72.2" width="8.5" height="2.4" rx="1.2" fill="#0B1222" fillOpacity="0.62" />

      <path
        d="M17 92 C40 90 88 73 102 45 C106 37 104.5 31 99 28.5 C108 30 112.5 38 107.5 48.5 C95 75.5 48 94.5 17 96 Z"
        fill={`url(#${orbitGrad})`}
      />

      <path
        d="M104 16 L106.4 23.6 L114 26 L106.4 28.4 L104 36 L101.6 28.4 L94 26 L101.6 23.6 Z"
        fill={`url(#${sparkGrad})`}
        className={animated ? 'auron-spark' : undefined}
      />
    </svg>
  );
};

export interface AuronWordmarkProps {
  height?: number;
  variant?: 'auto' | 'dark' | 'light';
  className?: string;
}

/**
 * Geometric wide-tracked AURON wordmark (Λ U R O N) with subtle cyan star inside the O.
 */
export const AuronWordmark: React.FC<AuronWordmarkProps> = ({
  height = 24,
  variant = 'auto',
  className = '',
}) => {
  const strokeColor =
    variant === 'dark'
      ? '#F1F5F9'
      : variant === 'light'
      ? '#0F172A'
      : 'var(--text-primary)';

  const width = Math.round(height * 6.5);

  return (
    <svg
      width={width}
      height={height}
      viewBox="0 0 292 45"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      role="img"
      aria-label={AURON_BRAND.techName}
      className={`shrink-0 ${className}`}
    >
      <g
        stroke={strokeColor}
        strokeWidth="5.2"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      >
        <path d="M4 39 L23 6 L42 39" />
        <path d="M64 6 V25 C64 35 71 39 81 39 C91 39 98 35 98 25 V6" />
        <path d="M122 39 V6 H141 C151 6 156 11 156 18 C156 25 151 29 141 29 H122" />
        <path d="M139 29 L157 39" />
        <rect x="180" y="6" width="44" height="33" rx="16.5" />
        <path d="M248 39 V6 L285 39 V6" />
      </g>
      <path
        d="M202 15.5 L203.9 21 L209.5 22.5 L203.9 24 L202 29.5 L200.1 24 L194.5 22.5 L200.1 21 Z"
        fill="#38BDF8"
      />
    </svg>
  );
};

export interface SoulframeMarkProps {
  size?: number;
  showPrefix?: boolean;
  className?: string;
}

/**
 * soulframe.origin developer attribution mark with cyan→blue→violet infinity symbol.
 */
export const SoulframeMark: React.FC<SoulframeMarkProps> = ({
  size = 18,
  showPrefix = true,
  className = '',
}) => {
  const uid = useId().replace(/:/g, '');
  const gradId = `sf-inf-${uid}`;

  return (
    <span className={`inline-flex items-center gap-1.5 select-none ${className}`}>
      <svg
        width={Math.round(size * 1.65)}
        height={size}
        viewBox="0 0 40 24"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <defs>
          <linearGradient id={gradId} x1="2" y1="12" x2="38" y2="12" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#67E8F9" />
            <stop offset="48%" stopColor="#3B82F6" />
            <stop offset="100%" stopColor="#A855F7" />
          </linearGradient>
        </defs>
        <path
          d="M11 6 C6.5 6 3.5 8.7 3.5 12 C3.5 15.3 6.5 18 11 18 C15.2 18 17.5 14.5 20 12 C22.5 9.5 24.8 6 29 6 C33.5 6 36.5 8.7 36.5 12 C36.5 15.3 33.5 18 29 18 C24.8 18 22.5 14.5 20 12 C17.5 9.5 15.2 6 11 6 Z"
          stroke={`url(#${gradId})`}
          strokeWidth="3.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      <span className="inline-flex flex-col leading-none">
        {showPrefix && (
          <span
            className="text-[9px] uppercase tracking-[0.2em] font-medium"
            style={{ color: 'var(--text-muted)' }}
          >
            Developed by
          </span>
        )}
        <span
          className="text-[11px] font-semibold tracking-wide"
          style={{ color: 'var(--text-secondary)' }}
        >
          {AURON_BRAND.developer}
        </span>
      </span>
    </span>
  );
};

export interface AuronBadgeProps {
  label?: string;
  compact?: boolean;
  className?: string;
}

export const AuronBadge: React.FC<AuronBadgeProps> = ({
  label = AURON_BRAND.engineName,
  compact = false,
  className = '',
}) => (
  <span
    className={`auron-badge inline-flex items-center gap-1.5 rounded-full border select-none whitespace-nowrap ${
      compact ? 'px-2 py-0.5 text-[10px]' : 'px-2.5 py-1 text-[11px]'
    } font-medium ${className}`}
    title={`${AURON_BRAND.techName} — ${AURON_BRAND.techCategory}`}
  >
    <AuronEmblem size={compact ? 13 : 15} />
    <span className="tracking-wide">{label}</span>
  </span>
);

export interface AuronIntroSectionProps {
  variant?: 'hero' | 'compact';
  className?: string;
}

export const AuronIntroSection: React.FC<AuronIntroSectionProps> = ({
  variant = 'hero',
  className = '',
}) => {
  if (variant === 'compact') {
    return (
      <section
        aria-label="AURON Intelligent Document Technology"
        className={`auron-surface relative overflow-hidden rounded-2xl border p-3.5 ${className}`}
      >
        <div className="auron-glow-blue" aria-hidden="true" />
        <div className="auron-glow-violet" aria-hidden="true" />

        <div className="relative z-10 flex flex-col gap-2.5">
          <div className="flex items-center gap-3 min-w-0">
            <AuronEmblem size={36} animated />
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-sm font-bold tracking-tight font-display" style={{ color: 'var(--text-primary)' }}>
                  {AURON_BRAND.techName}
                </span>
                <span className="text-[9px] uppercase tracking-[0.16em] font-semibold auron-accent-text">
                  {AURON_BRAND.techCategory}
                </span>
              </div>
              <p className="text-[11px] m-0 leading-snug" style={{ color: 'var(--text-secondary)' }}>
                {AURON_BRAND.tagline}
              </p>
            </div>
          </div>
          <div className="flex items-center justify-between gap-2 pt-2 border-t border-white/10">
            <span className="auron-tagline-pill px-2.5 py-0.5 rounded-full text-[10px] font-medium whitespace-nowrap">
              {AURON_BRAND.engineName}
            </span>
            <SoulframeMark size={12} showPrefix={false} />
          </div>
        </div>
      </section>
    );
  }

  return (
    <section
      aria-label="AURON Intelligent Document Technology"
      className={`auron-surface relative overflow-hidden rounded-3xl border p-5 ${className}`}
    >
      <div className="auron-glow-blue" aria-hidden="true" />
      <div className="auron-glow-violet" aria-hidden="true" />
      <div className="auron-orbital-bg" aria-hidden="true" />

      <div className="relative z-10 space-y-4">
        <div className="flex items-center gap-3">
          <AuronEmblem size={48} animated />
          <div className="space-y-1 min-w-0">
            <AuronWordmark height={20} />
            <div className="text-[9.5px] font-semibold uppercase tracking-[0.2em] auron-accent-text">
              {AURON_BRAND.techCategory}
            </div>
          </div>
        </div>
        <div className="space-y-1.5">
          <h2 className="text-xl font-bold font-display tracking-tight m-0" style={{ color: 'var(--text-primary)' }}>
            {AURON_BRAND.tagline}
          </h2>
          <p className="text-xs leading-relaxed m-0" style={{ color: 'var(--text-secondary)' }}>
            {AURON_BRAND.introDescription}
          </p>
        </div>
        <div className="pt-3 border-t border-white/10 flex items-center justify-between gap-2">
          <SoulframeMark size={14} showPrefix />
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {AURON_BRAND.engineName}
          </span>
        </div>
      </div>
    </section>
  );
};
