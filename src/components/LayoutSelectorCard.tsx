import React from 'react';
import { Check, LayoutTemplate } from 'lucide-react';
import {
  MOBILE_LAYOUT_OPTIONS,
  MobileLayoutVariant,
  setStoredLayoutVariant,
  useLayoutVariant,
} from '../theme/designTokens';

interface LayoutSelectorCardProps {
  onToast?: (type: 'info' | 'success' | 'error', message: string) => void;
}

const LayoutWireframe: React.FC<{ id: MobileLayoutVariant; active: boolean }> = ({ id, active }) => {
  const accent = active ? 'bg-sky-400' : 'bg-slate-400/50';
  const soft = active ? 'bg-sky-400/25' : 'bg-slate-500/20';

  if (id === 'minimal') {
    return (
      <div className="h-20 rounded-lg border border-white/10 bg-[#0C0F14] p-2 flex flex-col gap-1.5">
        <div className="h-1.5 w-12 rounded-full bg-slate-300/70" />
        <div className="flex gap-1.5 border-b border-white/10 pb-1">
          <div className={`h-1 w-5 rounded-full ${accent}`} />
          <div className="h-1 w-5 rounded-full bg-slate-500/30" />
          <div className="h-1 w-5 rounded-full bg-slate-500/30" />
        </div>
        <div className="space-y-1 flex-1 pt-0.5">
          <div className="h-2 w-full rounded bg-white/5" />
          <div className="h-2 w-5/6 rounded bg-white/5" />
          <div className="h-2 w-2/3 rounded bg-white/5" />
        </div>
      </div>
    );
  }

  if (id === 'professional') {
    return (
      <div className="h-20 rounded-lg border border-white/10 bg-[#0B1220] flex overflow-hidden">
        <div className="w-5 border-r border-white/10 bg-[#070C17] p-1 flex flex-col gap-1 items-center">
          <div className={`w-2.5 h-2.5 rounded ${accent}`} />
          <div className="w-2.5 h-2.5 rounded bg-slate-500/30" />
          <div className="w-2.5 h-2.5 rounded bg-slate-500/30" />
          <div className="w-2.5 h-2.5 rounded bg-slate-500/30" />
        </div>
        <div className="flex-1 p-1.5 flex flex-col gap-1">
          <div className="grid grid-cols-3 gap-1">
            <div className={`h-4 rounded ${soft}`} />
            <div className="h-4 rounded bg-white/5" />
            <div className="h-4 rounded bg-white/5" />
          </div>
          <div className="h-2.5 w-full rounded bg-white/5" />
          <div className="h-2.5 w-full rounded bg-white/5" />
          <div className="h-2.5 w-4/5 rounded bg-white/5" />
        </div>
      </div>
    );
  }

  if (id === 'creative') {
    return (
      <div className="h-20 rounded-lg border border-rose-400/25 bg-[#090616] p-1.5 flex flex-col gap-1 justify-between">
        <div className="grid grid-cols-2 gap-1 flex-1">
          <div className="rounded-md bg-gradient-to-br from-rose-500/40 to-amber-500/30" />
          <div className="flex flex-col gap-1">
            <div className="flex-1 rounded-md bg-sky-500/30" />
            <div className="flex-1 rounded-md bg-white/10" />
          </div>
        </div>
        <div className="h-3.5 rounded-md bg-white/10 flex items-center justify-around px-1 relative">
          <div className="w-1.5 h-1.5 rounded-full bg-slate-400/50" />
          <div className="w-1.5 h-1.5 rounded-full bg-slate-400/50" />
          <div className="w-4 h-4 -mt-2 rounded-full bg-gradient-to-r from-rose-500 via-amber-400 to-sky-400 border border-white/50" />
          <div className="w-1.5 h-1.5 rounded-full bg-slate-400/50" />
          <div className="w-1.5 h-1.5 rounded-full bg-slate-400/50" />
        </div>
      </div>
    );
  }

  // liquid_glass
  return (
    <div className="h-20 rounded-lg border border-sky-400/25 bg-[#080D18] p-1.5 flex flex-col gap-1 justify-between">
      <div className="h-6 rounded-md bg-gradient-to-r from-rose-500/25 via-slate-900/80 to-sky-400/25 border border-white/15" />
      <div className="grid grid-cols-2 gap-1 flex-1">
        <div className="rounded-md bg-white/10 border border-white/10" />
        <div className="rounded-md bg-white/10 border border-white/10" />
      </div>
      <div className="mx-1 h-3 rounded-full bg-white/15 border border-sky-400/35 flex items-center justify-around px-1">
        <div className={`w-3 h-1 rounded-full ${accent}`} />
        <div className="w-1.5 h-1 rounded-full bg-slate-400/40" />
        <div className="w-1.5 h-1 rounded-full bg-slate-400/40" />
        <div className="w-1.5 h-1 rounded-full bg-slate-400/40" />
      </div>
    </div>
  );
};

export const LayoutSelectorCard: React.FC<LayoutSelectorCardProps> = ({ onToast }) => {
  const activeLayout = useLayoutVariant();

  const handleSelect = (id: MobileLayoutVariant, name: string) => {
    setStoredLayoutVariant(id);
    onToast?.('success', `Switched mobile layout to ${name}.`);
  };

  return (
    <div className="glass-card rounded-2xl p-4 space-y-3 text-xs">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-xs font-semibold uppercase text-[var(--text-secondary)] flex items-center gap-1.5">
          <LayoutTemplate className="w-4 h-4 text-sky-400" /> Interface Layout (4 Designs)
        </h3>
        <span className="text-[10px] font-semibold text-sky-400 uppercase">Saved Automatically</span>
      </div>
      <p className="text-[11px] text-[var(--text-secondary)] leading-relaxed">
        Choose a structurally distinct mobile layout. Works with Light, Dark, and System themes and persists across restarts.
      </p>

      <div className="grid grid-cols-2 gap-2.5" role="radiogroup" aria-label="Mobile interface layout">
        {MOBILE_LAYOUT_OPTIONS.map((option) => {
          const active = activeLayout === option.id;
          return (
            <button
              key={option.id}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => handleSelect(option.id, option.name)}
              className={`text-left rounded-xl p-2.5 border space-y-2 transition-all ${
                active
                  ? 'border-sky-400 bg-sky-500/12 ring-1 ring-sky-400/40'
                  : 'border-white/10 bg-white/[0.02] hover:border-white/25'
              }`}
            >
              <LayoutWireframe id={option.id} active={active} />
              <div className="space-y-0.5">
                <div className="flex items-center justify-between gap-1">
                  <span className="font-display font-bold text-xs">{option.name}</span>
                  {active && (
                    <span className="w-4 h-4 rounded-full bg-sky-500 text-white flex items-center justify-center shrink-0">
                      <Check className="w-2.5 h-2.5" />
                    </span>
                  )}
                </div>
                <p className="text-[10px] text-sky-400 font-medium">{option.navigationStyle}</p>
                <p className="text-[10px] text-[var(--text-secondary)] leading-snug">{option.tagline}</p>
              </div>
            </button>
          );
        })}
      </div>
    </div>
  );
};
