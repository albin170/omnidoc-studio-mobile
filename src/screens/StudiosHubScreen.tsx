import React from 'react';
import {
  Camera,
  ChevronRight,
  FileSpreadsheet,
  FileText,
  GitBranch,
  PenTool,
  Presentation,
  Repeat,
  ScanText,
  Sparkles,
  Users,
  Wrench,
} from 'lucide-react';
import { MobileSubView, MobileTab } from '../types';

interface StudiosHubScreenProps {
  onNavigateTab: (tab: MobileTab) => void;
  onOpenSubView: (view: MobileSubView) => void;
  onQuickCameraScan?: () => void;
}

export const StudiosHubScreen: React.FC<StudiosHubScreenProps> = ({
  onNavigateTab,
  onOpenSubView,
  onQuickCameraScan,
}) => {
  const studios: Array<{
    key: string;
    title: string;
    subtitle: string;
    badge: string;
    icon: React.ReactNode;
    accent: string;
    onOpen: () => void;
  }> = [
    {
      key: 'pdf_studio',
      title: 'PDF Studio',
      subtitle:
        'Zoomable viewer, interactive text editing, permanent content redaction, search, merge, split & signatures.',
      badge: 'Offline + Cloud',
      icon: <FileText className="w-6 h-6 text-rose-400" />,
      accent: 'border-rose-500/30 bg-rose-500/12',
      onOpen: () => onOpenSubView('pdf_studio'),
    },
    {
      key: 'conversion_studio',
      title: 'Batch Conversion Studio',
      subtitle:
        'Multi-file queue across 11 formats with compatibility validation, on-device engines & ZIP bundle export.',
      badge: '11 Formats',
      icon: <Repeat className="w-6 h-6 text-sky-400" />,
      accent: 'border-sky-500/30 bg-sky-500/12',
      onOpen: () => onOpenSubView('conversion_studio'),
    },
    {
      key: 'word_studio',
      title: 'Word Document Studio',
      subtitle:
        'Create & edit rich DOCX documents, formatting toolbar, find & replace, and DOCX/PDF/TXT/HTML export.',
      badge: 'DOCX Engine',
      icon: <PenTool className="w-6 h-6 text-blue-400" />,
      accent: 'border-blue-500/30 bg-blue-500/12',
      onOpen: () => onOpenSubView('word_studio'),
    },
    {
      key: 'slides_studio',
      title: 'PowerPoint Slides Studio',
      subtitle: 'Build decks with themes, reorder slides, touch Presentation Mode & export PPTX/PDF.',
      badge: 'PPTX Engine',
      icon: <Presentation className="w-6 h-6 text-amber-400" />,
      accent: 'border-amber-500/30 bg-amber-500/12',
      onOpen: () => onOpenSubView('slides_studio'),
    },
    {
      key: 'sheets_studio',
      title: 'Excel Sheets Studio',
      subtitle:
        'Multi-sheet spreadsheet with formulas (=SUM, =AVERAGE, =IF), sort, deduplicate & XLSX/CSV/PDF export.',
      badge: 'Formula Engine',
      icon: <FileSpreadsheet className="w-6 h-6 text-emerald-400" />,
      accent: 'border-emerald-500/30 bg-emerald-500/12',
      onOpen: () => onOpenSubView('sheets_studio'),
    },
    {
      key: 'ocr_studio',
      title: 'OCR & Image Studio',
      subtitle:
        'Multi-page camera scan, OCR text extraction, aspect-locked resize, compress, rotate & scan contrast boost.',
      badge: 'Scan + OCR + Image',
      icon: <ScanText className="w-6 h-6 text-cyan-300" />,
      accent: 'border-cyan-400/30 bg-cyan-500/12',
      onOpen: () => onOpenSubView('ocr_studio'),
    },
    {
      key: 'ai_pdf_studio',
      title: 'AI PDF Studio',
      subtitle: 'Generate multi-chapter PDFs, chat-edit with diff review, scan corrections, expand chapters & export.',
      badge: 'Cloud AI',
      icon: <Sparkles className="w-6 h-6 text-sky-300" />,
      accent: 'border-sky-400/30 bg-sky-500/12',
      onOpen: () => onOpenSubView('ai_pdf_studio'),
    },
    {
      key: 'templates_hub',
      title: 'Templates Gallery',
      subtitle: 'Starter & cloud templates for business proposals, pitch decks, QBRs, invoices & trackers.',
      badge: 'Starter + Cloud',
      icon: <FileText className="w-6 h-6 text-indigo-300" />,
      accent: 'border-indigo-400/30 bg-indigo-500/12',
      onOpen: () => onOpenSubView('templates_hub'),
    },
    {
      key: 'omni_tools',
      title: 'AURON Utility Tools',
      subtitle: 'Instant offline tools: Word counter, PDF page count, JSON, CSV, Diff, SHA-256 hash & naming.',
      badge: '8 Offline Tools',
      icon: <Wrench className="w-6 h-6 text-cyan-300" />,
      accent: 'border-cyan-400/30 bg-cyan-500/12',
      onOpen: () => onOpenSubView('omni_tools'),
    },
    {
      key: 'intelligence_hub',
      title: 'Intelligence & Labs',
      subtitle: 'Document health checks, quality scores, duplicate finder, smart search & formula library.',
      badge: 'Diagnostics',
      icon: <Sparkles className="w-6 h-6 text-emerald-300" />,
      accent: 'border-emerald-400/30 bg-emerald-500/12',
      onOpen: () => onOpenSubView('intelligence_hub'),
    },
    {
      key: 'workflow_studio',
      title: 'Workflow Pipelines',
      subtitle: 'Automated multi-stage audit, hash verification & conversion pipelines with JSON receipts.',
      badge: 'Automation',
      icon: <GitBranch className="w-6 h-6 text-amber-300" />,
      accent: 'border-amber-400/30 bg-amber-500/12',
      onOpen: () => onOpenSubView('workflow_studio'),
    },
    {
      key: 'ai_assistant',
      title: 'AI Document Assistant',
      subtitle: 'Ask grounded RAG questions across indexed vault documents or execute OmniCore agents.',
      badge: 'RAG + Agents',
      icon: <Sparkles className="w-6 h-6 text-blue-300" />,
      accent: 'border-blue-400/30 bg-blue-500/12',
      onOpen: () => onOpenSubView('ai_assistant'),
    },
    {
      key: 'workspace',
      title: 'Team Workspaces',
      subtitle: 'Shared team documents, member roles, invitations, and live workspace chat.',
      badge: 'Collaboration',
      icon: <Users className="w-6 h-6 text-sky-300" />,
      accent: 'border-sky-400/30 bg-sky-500/12',
      onOpen: () => onNavigateTab('workspace'),
    },
  ];

  return (
    <div className="space-y-4 pb-6">
      {/* Studio Overview Banner */}
      <div className="glass-liquid rounded-2xl p-4 flex items-center justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            OmniDoc Studio Suite
          </p>
          <h2 className="font-display text-base font-bold mt-0.5">All Document Studios &amp; Tools</h2>
          <p className="text-xs text-[var(--text-secondary)] mt-0.5">
            Native mobile studios synced with your enterprise cloud vault.
          </p>
        </div>
        {onQuickCameraScan && (
          <button
            type="button"
            onClick={onQuickCameraScan}
            className="min-h-[44px] px-3.5 rounded-xl glass-btn-primary text-xs flex items-center gap-1.5 shrink-0"
          >
            <Camera className="w-4 h-4" />
            <span>Scan</span>
          </button>
        )}
      </div>

      <div className="space-y-2.5">
        {studios.map((s) => (
          <button
            key={s.key}
            type="button"
            onClick={s.onOpen}
            className="w-full min-h-[72px] glass-card rounded-2xl p-4 flex items-center gap-3.5 text-left active:scale-[0.99] transition-transform"
          >
            <div className={`w-12 h-12 rounded-2xl border flex items-center justify-center shrink-0 ${s.accent}`}>
              {s.icon}
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-display text-sm font-bold">{s.title}</h3>
                <span className="text-[10px] px-2 py-0.5 rounded-full glass-pill font-semibold">
                  {s.badge}
                </span>
              </div>
              <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">{s.subtitle}</p>
            </div>
            <ChevronRight className="w-5 h-5 text-[var(--text-muted)] shrink-0" />
          </button>
        ))}
      </div>
    </div>
  );
};
