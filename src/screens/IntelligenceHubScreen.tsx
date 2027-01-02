import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Calculator,
  CheckCircle2,
  Copy,
  FileText,
  GitBranch,
  Layers,
  Search,
  Sparkles,
  Trash2,
  Wrench,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { formatFileSize } from '../engines/formatDetector';
import { apiClient } from '../services/apiClient';
import { offlineStore } from '../services/offlineStore';
import { BackendDocument, CloudProjectSummary, MobileSubView } from '../types';

const FORMULA_REFERENCE = [
  { name: 'SUM', syntax: '=SUM(A1:A10)', desc: 'Adds all numeric cells in a range.' },
  { name: 'AVERAGE', syntax: '=AVERAGE(B2:B20)', desc: 'Computes the arithmetic mean of numeric cells.' },
  { name: 'IF', syntax: '=IF(C2>100, "High", "Normal")', desc: 'Evaluates a condition and returns one of two values.' },
  { name: 'COUNT', syntax: '=COUNT(A1:D10)', desc: 'Counts numeric cells inside the specified range.' },
  { name: 'MIN / MAX', syntax: '=MAX(B2:B50)', desc: 'Returns the smallest or largest value in a column.' },
  { name: 'ROUND', syntax: '=ROUND(A1, 2)', desc: 'Rounds a numeric value to a chosen decimal precision.' },
  { name: 'CONCAT', syntax: '=CONCAT(A1, " ", B1)', desc: 'Joins multiple cell values into one string.' },
];

function computeQualityScore(project: CloudProjectSummary): { score: number; grade: string; tips: string[] } {
  let score = 60;
  const tips: string[] = [];
  if (project.title && project.title.trim().length >= 5) score += 15;
  else tips.push('Use a more descriptive document title (5+ characters).');
  if (project.tags && project.tags.length > 0) score += 10;
  else tips.push('Add tags for faster search and grouping.');
  if (project.size_bytes > 0 && project.size_bytes <= 10 * 1024 * 1024) score += 15;
  else if (project.size_bytes === 0) tips.push('Document payload is empty (0 bytes).');
  else tips.push('File exceeds 10 MB — consider optimizing.');
  const grade = score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 60 ? 'C' : 'D';
  return { score: Math.min(100, score), grade, tips };
}

export const IntelligenceHubScreen: React.FC<{
  onOpenSubView: (view: MobileSubView) => void;
  onToast: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ onOpenSubView, onToast }) => {
  const { isOnline } = useAuth();
  const [projects, setProjects] = useState<CloudProjectSummary[]>([]);
  const [docs, setDocs] = useState<BackendDocument[]>([]);
  const [activeLab, setActiveLab] = useState<'overview' | 'health' | 'quality' | 'duplicates' | 'search' | 'formulas'>(
    'overview'
  );
  const [query, setQuery] = useState('');

  const loadData = useCallback(async () => {
    const cachedDocs = await offlineStore.getCachedDocuments().catch(() => []);
    setDocs(cachedDocs);
    if (!isOnline) return;
    const [pList, dList] = await Promise.all([
      apiClient.listProjects().catch(() => []),
      apiClient.listDocuments().catch(() => cachedDocs),
    ]);
    setProjects(pList);
    setDocs(dList);
  }, [isOnline]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const healthFindings = useMemo(() => {
    const items = [
      ...projects.map((p) => ({ id: `p-${p.id}`, title: p.title, kind: p.project_type.toUpperCase(), size: p.size_bytes })),
      ...docs.map((d) => ({ id: `d-${d.id}`, title: d.filename, kind: (d.format_type || 'FILE').toUpperCase(), size: d.file_size })),
    ];
    return items.map((item) => {
      const issues: string[] = [];
      if (!item.title || item.title.trim().length < 2) issues.push('Very short title');
      if (item.size === 0) issues.push('Empty file (0 bytes)');
      if (item.size > 10 * 1024 * 1024) issues.push('Large file (>10 MB) — consider compressing');
      return { ...item, issues, healthy: issues.length === 0 };
    });
  }, [projects, docs]);

  const qualityReports = useMemo(
    () => projects.map((p) => ({ project: p, ...computeQualityScore(p) })),
    [projects]
  );

  const avgQuality = useMemo(() => {
    if (qualityReports.length === 0) return 0;
    return Math.round(qualityReports.reduce((acc, r) => acc + r.score, 0) / qualityReports.length);
  }, [qualityReports]);

  const duplicateGroups = useMemo(() => {
    const groups = new Map<string, CloudProjectSummary[]>();
    for (const p of projects) {
      const fp = `${(p.title || '').trim().toLowerCase()}|${p.project_type}|${p.size_bytes}`;
      groups.set(fp, [...(groups.get(fp) || []), p]);
    }
    return Array.from(groups.values()).filter((g) => g.length > 1);
  }, [projects]);

  const searchResults = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = [
      ...projects.map((p) => ({ id: `p-${p.id}`, title: p.title, type: p.project_type, size: p.size_bytes, source: 'Project' })),
      ...docs.map((d) => ({ id: `d-${d.id}`, title: d.filename, type: d.format_type, size: d.file_size, source: 'Vault' })),
    ];
    if (!q) return all.slice(0, 12);
    return all.filter((x) => `${x.title} ${x.type} ${x.source}`.toLowerCase().includes(q));
  }, [projects, docs, query]);

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-liquid rounded-2xl p-4 space-y-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400">
            Intelligence &amp; Labs
          </p>
          <h2 className="font-display text-base font-bold mt-0.5">Document Health &amp; Insights</h2>
          <p className="text-xs text-[var(--text-secondary)]">
            Real diagnostics across your {projects.length} project(s) and {docs.length} vault file(s).
          </p>
        </div>
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {[
            ['overview', 'All Tools'],
            ['health', 'Health Check'],
            ['quality', `Quality (${qualityReports.length ? `${avgQuality}%` : '—'})`],
            ['duplicates', `Duplicates (${duplicateGroups.length})`],
            ['search', 'Smart Search'],
            ['formulas', 'Formulas'],
          ].map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setActiveLab(id as any)}
              className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap ${
                activeLab === id ? 'glass-btn-primary' : 'glass-crystal text-[var(--text-secondary)]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {activeLab === 'overview' && (
        <div className="grid grid-cols-2 gap-2.5">
          {[
            { label: 'AI Assistant', desc: 'RAG Q&A & Agents', icon: Sparkles, view: 'ai_assistant' as MobileSubView },
            { label: 'AI PDF Studio', desc: 'Generate & chat-edit', icon: FileText, view: 'ai_pdf_studio' as MobileSubView },
            { label: 'Utility Tools', desc: 'Diff, SHA-256, JSON', icon: Wrench, view: 'omni_tools' as MobileSubView },
            { label: 'Batch Convert', desc: 'Multi-file queue', icon: Layers, view: 'conversion_studio' as MobileSubView },
            { label: 'Workflows', desc: 'Automated pipelines', icon: GitBranch, view: 'workflow_studio' as MobileSubView },
            { label: 'Formulas', desc: 'Sheets syntax guide', icon: Calculator, view: null },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                type="button"
                onClick={() => (item.view ? onOpenSubView(item.view) : setActiveLab('formulas'))}
                className="glass-card rounded-2xl p-3.5 text-left space-y-2 active:scale-[0.98] transition-transform"
              >
                <div className="flex items-center justify-between">
                  <Icon className="w-5 h-5 text-sky-400" />
                  <ArrowRight className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                </div>
                <div>
                  <p className="text-xs font-bold">{item.label}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">{item.desc}</p>
                </div>
              </button>
            );
          })}
        </div>
      )}

      {activeLab === 'health' && (
        <div className="space-y-2">
          {healthFindings.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              No workspace files to scan yet.
            </div>
          ) : (
            healthFindings.map((item) => (
              <div key={item.id} className="glass-card rounded-2xl p-3.5 flex items-center gap-2.5 text-xs">
                {item.healthy ? (
                  <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                ) : (
                  <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0" />
                )}
                <div className="min-w-0">
                  <p className="font-semibold truncate">{item.title}</p>
                  <p className="text-[11px] text-[var(--text-secondary)]">
                    {item.kind} · {item.healthy ? 'Healthy payload' : item.issues.join(' · ')}
                  </p>
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {activeLab === 'quality' && (
        <div className="space-y-2.5">
          {qualityReports.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              Save a cloud project to compute structure quality scores.
            </div>
          ) : (
            qualityReports.map((r) => (
              <div key={r.project.id} className="glass-card rounded-2xl p-3.5 space-y-1.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{r.project.title}</span>
                  <span className="px-2 py-0.5 rounded-lg font-mono text-[11px] font-bold bg-sky-500/20 text-sky-300 shrink-0">
                    {r.grade} · {r.score}
                  </span>
                </div>
                {r.tips.length > 0 && (
                  <p className="text-[11px] text-[var(--text-secondary)]">{r.tips.join(' ')}</p>
                )}
              </div>
            ))
          )}
        </div>
      )}

      {activeLab === 'duplicates' && (
        <div className="space-y-2.5">
          {duplicateGroups.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              No duplicate projects detected across {projects.length} project(s).
            </div>
          ) : (
            duplicateGroups.map((group, idx) => (
              <div key={idx} className="glass-card rounded-2xl p-3.5 space-y-2 text-xs border border-rose-500/35">
                <p className="font-bold text-rose-300 flex items-center gap-1.5">
                  <Copy className="w-3.5 h-3.5" /> {group[0].title} ({group.length} copies · {formatFileSize(group[0].size_bytes)})
                </p>
                {group.map((p) => (
                  <div key={p.id} className="flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">{new Date(p.updated_at).toLocaleString()}</span>
                    <button
                      type="button"
                      onClick={async () => {
                        try {
                          await apiClient.deleteProject(p.id);
                          onToast('success', `Deleted duplicate "${p.title}".`);
                          await loadData();
                        } catch (err: any) {
                          onToast('error', err?.message || 'Delete failed.');
                        }
                      }}
                      className="px-2 py-1 rounded-lg bg-rose-500/15 text-rose-300 flex items-center gap-1"
                    >
                      <Trash2 className="w-3 h-3" /> Delete
                    </button>
                  </div>
                ))}
              </div>
            ))
          )}
        </div>
      )}

      {activeLab === 'search' && (
        <div className="space-y-3">
          <div className="relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search titles, formats, or source..."
              className="w-full h-10 pl-9 pr-3 rounded-xl glass-crystal text-xs"
            />
          </div>
          <div className="space-y-2">
            {searchResults.map((x) => (
              <div key={x.id} className="glass-card rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
                <div className="min-w-0">
                  <p className="font-semibold truncate">{x.title}</p>
                  <p className="text-[10px] text-[var(--text-secondary)]">
                    {x.source} · {(x.type || 'file').toUpperCase()} · {formatFileSize(x.size)}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {activeLab === 'formulas' && (
        <div className="space-y-2">
          {FORMULA_REFERENCE.map((f) => (
            <div key={f.name} className="glass-card rounded-2xl p-3.5 space-y-1 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-bold text-sky-400">{f.name}</span>
                <code className="px-2 py-0.5 rounded bg-black/30 font-mono text-[10px]">{f.syntax}</code>
              </div>
              <p className="text-[11px] text-[var(--text-secondary)]">{f.desc}</p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
