import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Bell,
  Clock,
  CreditCard,
  FileSpreadsheet,
  FileText,
  FolderOpen,
  GitBranch,
  Layers,
  LayoutDashboard,
  PenTool,
  Presentation,
  Repeat,
  ScanText,
  Search,
  Settings,
  ShieldAlert,
  Sparkles,
  Users,
  Wrench,
  X,
} from 'lucide-react';
import { offlineStore } from '../services/offlineStore';
import { BackendDocument, MobileSubView, MobileTab } from '../types';

export interface CommandPaletteModalProps {
  open: boolean;
  isAdmin: boolean;
  onClose: () => void;
  onNavigateTab: (tab: MobileTab) => void;
  onOpenSubView: (view: MobileSubView) => void;
}

interface CommandItem {
  id: string;
  label: string;
  category: string;
  icon: React.ComponentType<{ className?: string }>;
  action: () => void;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  isAdmin,
  onClose,
  onNavigateTab,
  onOpenSubView,
}) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState('');
  const [docs, setDocs] = useState<BackendDocument[]>([]);

  useEffect(() => {
    if (!open) return;
    setQuery('');
    setTimeout(() => inputRef.current?.focus(), 40);
    offlineStore.getCachedDocuments().then(setDocs).catch(() => {});
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const commands = useMemo<CommandItem[]>(() => {
    const items: CommandItem[] = [
      { id: 'tab-dashboard', label: 'Dashboard', category: 'Navigate', icon: LayoutDashboard, action: () => onNavigateTab('dashboard') },
      { id: 'tab-docs', label: 'Documents & Projects Vault', category: 'Navigate', icon: FolderOpen, action: () => onNavigateTab('documents') },
      { id: 'tab-tools', label: 'All Studios Hub', category: 'Navigate', icon: Layers, action: () => onNavigateTab('tools') },
      { id: 'tab-workspace', label: 'Team Workspaces', category: 'Navigate', icon: Users, action: () => onNavigateTab('workspace') },
      { id: 'sv-pdf', label: 'PDF Studio', category: 'Studios', icon: FileText, action: () => onOpenSubView('pdf_studio') },
      { id: 'sv-aipdf', label: 'AI PDF Studio', category: 'Studios', icon: Sparkles, action: () => onOpenSubView('ai_pdf_studio') },
      { id: 'sv-word', label: 'Word Studio (DOCX)', category: 'Studios', icon: PenTool, action: () => onOpenSubView('word_studio') },
      { id: 'sv-slides', label: 'Slides Studio (PPTX)', category: 'Studios', icon: Presentation, action: () => onOpenSubView('slides_studio') },
      { id: 'sv-sheets', label: 'Sheets Studio (XLSX)', category: 'Studios', icon: FileSpreadsheet, action: () => onOpenSubView('sheets_studio') },
      { id: 'sv-convert', label: 'Batch Conversion Studio', category: 'Studios', icon: Repeat, action: () => onOpenSubView('conversion_studio') },
      { id: 'sv-ocr', label: 'OCR & Image Studio', category: 'Studios', icon: ScanText, action: () => onOpenSubView('ocr_studio') },
      { id: 'sv-templates', label: 'Templates Gallery', category: 'Tools', icon: Sparkles, action: () => onOpenSubView('templates_hub') },
      { id: 'sv-omnitools', label: 'AURON Utility Tools', category: 'Tools', icon: Wrench, action: () => onOpenSubView('omni_tools') },
      { id: 'sv-intel', label: 'Intelligence & Labs', category: 'Tools', icon: Sparkles, action: () => onOpenSubView('intelligence_hub') },
      { id: 'sv-workflow', label: 'Workflow Pipelines', category: 'Tools', icon: GitBranch, action: () => onOpenSubView('workflow_studio') },
      { id: 'sv-ai', label: 'AURON AI Assistant', category: 'Tools', icon: Sparkles, action: () => onOpenSubView('ai_assistant') },
      { id: 'sv-history', label: 'Document History & Jobs', category: 'Account', icon: Clock, action: () => onOpenSubView('history') },
      { id: 'sv-notifs', label: 'Notifications & Inbox', category: 'Account', icon: Bell, action: () => onOpenSubView('notifications') },
      { id: 'sv-plans', label: 'Plans & Quotas', category: 'Account', icon: CreditCard, action: () => onOpenSubView('plans') },
      { id: 'sv-settings', label: 'Settings & Layouts', category: 'Account', icon: Settings, action: () => onOpenSubView('settings') },
    ];
    if (isAdmin) {
      items.push({
        id: 'sv-admin',
        label: 'Admin Console',
        category: 'Admin',
        icon: ShieldAlert,
        action: () => onOpenSubView('admin'),
      });
    }
    for (const d of docs.slice(0, 6)) {
      items.push({
        id: `doc-${d.id}`,
        label: d.filename,
        category: 'Cached Document',
        icon: FileText,
        action: () => onNavigateTab('documents'),
      });
    }
    return items;
  }, [docs, isAdmin, onNavigateTab, onOpenSubView]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((c) => `${c.label} ${c.category}`.toLowerCase().includes(q));
  }, [commands, query]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[100] bg-black/65 backdrop-blur-sm flex items-start justify-center p-4 pt-16"
      role="dialog"
      aria-modal="true"
      aria-label="Quick search and command palette"
      onClick={onClose}
    >
      <div
        className="w-full max-w-md glass-liquid rounded-2xl overflow-hidden border border-[var(--glass-border-strong)] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 px-3.5 h-12 border-b border-[var(--glass-border)]">
          <Search className="w-4 h-4 text-sky-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Jump to studio, tool, or file..."
            className="flex-1 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button type="button" onClick={onClose} aria-label="Close search" className="p-1 text-[var(--text-muted)]">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-80 overflow-y-auto p-2 space-y-1">
          {filtered.length === 0 ? (
            <p className="text-center text-xs text-[var(--text-secondary)] py-6">No matching commands.</p>
          ) : (
            filtered.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => {
                    item.action();
                    onClose();
                  }}
                  className="w-full px-3 py-2.5 rounded-xl hover:bg-[var(--glass-highlight)] flex items-center justify-between gap-2 text-left text-xs"
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="w-4 h-4 text-sky-400 shrink-0" />
                    <span className="font-medium truncate">{item.label}</span>
                  </div>
                  <span className="text-[10px] text-[var(--text-muted)] shrink-0">{item.category}</span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
