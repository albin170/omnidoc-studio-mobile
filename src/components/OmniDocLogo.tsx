import React from 'react';
import { AURON_BRAND } from '../services/brandConfig';
import { AuronEmblem, AuronWordmark } from './AuronBrand';

interface OmniDocLogoProps {
  size?: number;
  className?: string;
  showText?: boolean;
  subtitle?: string;
}

/**
 * Shared brand logo component — renders the official AURON emblem & wordmark.
 * Export name retained internally for import compatibility across mobile views.
 */
export const OmniDocLogo: React.FC<OmniDocLogoProps> = ({
  size = 34,
  className = '',
  showText = false,
  subtitle = AURON_BRAND.techCategory,
}) => {
  return (
    <div className={`flex items-center gap-2.5 select-none ${className}`}>
      <AuronEmblem size={size} className="transition-transform hover:scale-105 duration-200" />
      {showText && (
        <div className="flex flex-col leading-none gap-1">
          <AuronWordmark height={Math.max(13, Math.round(size * 0.42))} />
          <span className="text-[9px] font-medium tracking-[0.14em] uppercase text-[var(--text-muted)]">
            {subtitle}
          </span>
        </div>
      )}
    </div>
  );
};
