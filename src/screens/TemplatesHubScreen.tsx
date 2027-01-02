import React, { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Cloud, FileSpreadsheet, FileText, Presentation, Search, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import { STARTER_TEMPLATES } from '../services/templatesData';
import { StarterTemplateItem } from '../types';

export interface TemplatesHubScreenProps {
  onSelectTemplate: (template: StarterTemplateItem) => void;
  onToast?: (type: 'info' | 'success' | 'error', message: string) => void;
}

const CATEGORIES = ['All', 'Documents', 'Presentations', 'Spreadsheets', 'Cloud Templates'] as const;

export const TemplatesHubScreen: React.FC<TemplatesHubScreenProps> = ({
  onSelectTemplate,
  onToast,
}) => {
  const { isOnline } = useAuth();
  const [selectedCategory, setSelectedCategory] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [cloudTemplates, setCloudTemplates] = useState<StarterTemplateItem[]>([]);
  const [loadingCloud, setLoadingCloud] = useState(false);

  useEffect(() => {
    if (!isOnline) return;
    let active = true;
    setLoadingCloud(true);
    apiClient
      .listTemplates({ scope: 'all' })
      .then((rows) => {
        if (!active) return;
        const mapped: StarterTemplateItem[] = [];
        for (const r of rows) {
          let parsed: any = {};
          try {
            parsed = typeof r.content_json === 'string' ? JSON.parse(r.content_json) : r.content_json || {};
          } catch {
            parsed = {};
          }
          const catRaw = String(r.category || '').toLowerCase();
          const isSheet = catRaw.includes('sheet') || Array.isArray(parsed.data);
          const isDoc = catRaw.includes('doc') || catRaw.includes('word') || typeof parsed.content === 'string';
          const targetWorkspace: StarterTemplateItem['targetWorkspace'] = isSheet
            ? 'sheets'
            : isDoc
              ? 'docx'
              : 'slides';
          mapped.push({
            id: String(r.id || `cloud-${mapped.length}`),
            title: String(r.name || 'Cloud Template'),
            category: 'Cloud Templates',
            description: String(r.description || 'Published workspace template synced from cloud.'),
            targetWorkspace,
            badge: r.owner_type === 'admin' ? 'Official Cloud' : 'Cloud Template',
            previewGradient:
              targetWorkspace === 'sheets'
                ? 'from-emerald-600 to-teal-900'
                : targetWorkspace === 'docx'
                  ? 'from-sky-600 to-indigo-900'
                  : 'from-amber-600 to-rose-800',
            source: 'cloud',
            payload: {
              title: String(r.name || 'Template'),
              content: typeof parsed.content === 'string' ? parsed.content : undefined,
              slides: Array.isArray(parsed.slides) ? parsed.slides : undefined,
              data: Array.isArray(parsed.data) ? parsed.data : undefined,
            },
          });
        }
        setCloudTemplates(mapped);
      })
      .catch(() => {
        // Non-blocking: starter templates always remain available offline
      })
      .finally(() => {
        if (active) setLoadingCloud(false);
      });
    return () => {
      active = false;
    };
  }, [isOnline]);

  const allTemplates = useMemo(
    () => [...STARTER_TEMPLATES, ...cloudTemplates],
    [cloudTemplates]
  );

  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return allTemplates.filter((tpl) => {
      const matchesCat = selectedCategory === 'All' || tpl.category === selectedCategory;
      const matchesQuery =
        !q ||
        tpl.title.toLowerCase().includes(q) ||
        tpl.description.toLowerCase().includes(q) ||
        tpl.badge.toLowerCase().includes(q);
      return matchesCat && matchesQuery;
    });
  }, [allTemplates, selectedCategory, searchQuery]);

  const renderIcon = (workspace: StarterTemplateItem['targetWorkspace']) => {
    if (workspace === 'sheets') return <FileSpreadsheet className="w-4 h-4 text-emerald-300" />;
    if (workspace === 'slides') return <Presentation className="w-4 h-4 text-amber-300" />;
    return <FileText className="w-4 h-4 text-sky-300" />;
  };

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-liquid rounded-2xl p-4 space-y-3">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> Templates Gallery
            </p>
            <h2 className="font-display text-base font-bold mt-0.5">Starter &amp; Cloud Templates</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-0.5">
              Launch Word documents, Slides decks, or Excel sheets with pre-structured layouts.
            </p>
          </div>
          {loadingCloud && (
            <span className="text-[10px] px-2 py-0.5 rounded-full glass-pill text-sky-300 shrink-0">
              Syncing…
            </span>
          )}
        </div>

        <div className="relative">
          <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="search"
            aria-label="Search templates"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search proposals, pitch decks, budgets..."
            className="w-full h-10 pl-9 pr-3 rounded-xl glass-crystal text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:ring-1 focus:ring-sky-500/60"
          />
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap transition-all ${
                selectedCategory === cat
                  ? 'glass-btn-primary'
                  : 'glass-crystal text-[var(--text-secondary)]'
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {filteredTemplates.length === 0 ? (
        <div className="glass-card rounded-2xl p-8 text-center text-xs text-[var(--text-secondary)]">
          No templates matched your search.
        </div>
      ) : (
        <div className="space-y-3">
          {filteredTemplates.map((tpl) => (
            <button
              key={tpl.id}
              type="button"
              onClick={() => {
                onSelectTemplate(tpl);
                onToast?.('success', `Loaded "${tpl.title}" template.`);
              }}
              className="w-full glass-card rounded-2xl overflow-hidden text-left active:scale-[0.99] transition-transform"
            >
              <div className={`h-16 bg-gradient-to-tr ${tpl.previewGradient} px-4 flex items-center justify-between`}>
                <span className="px-2.5 py-1 rounded-lg bg-black/45 backdrop-blur-md text-[10px] font-bold text-white border border-white/20 flex items-center gap-1.5">
                  {renderIcon(tpl.targetWorkspace)}
                  <span>{tpl.badge}</span>
                </span>
                {tpl.source === 'cloud' && (
                  <span className="px-2 py-0.5 rounded-full bg-white/15 text-white text-[10px] font-semibold flex items-center gap-1">
                    <Cloud className="w-3 h-3" /> Cloud
                  </span>
                )}
              </div>
              <div className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-sky-400">
                    {tpl.category}
                  </p>
                  <h3 className="font-display text-sm font-bold mt-0.5 truncate">{tpl.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)] mt-0.5 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>
                <ArrowRight className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
