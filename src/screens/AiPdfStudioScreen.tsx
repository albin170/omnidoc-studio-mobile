import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Download,
  FileText,
  GitBranch,
  History,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Sparkles,
  Upload,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import {
  AiPdfDocument,
  AiPdfOperation,
  aiPdfService,
  AiPdfVersion,
  AskDocumentResponse,
  CorrectionScanResponse,
} from '../services/aiPdfService';

const QUICK_COMMANDS = [
  'Correct all spelling and grammar mistakes',
  'Rewrite the introduction more professionally',
  'Expand chapter 1 with practical examples',
  'Add a comparison table and conclusion',
];

export const AiPdfStudioScreen: React.FC<{
  onToast: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ onToast }) => {
  const { isOnline } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [docs, setDocs] = useState<AiPdfDocument[]>([]);
  const [activeDoc, setActiveDoc] = useState<AiPdfDocument | null>(null);
  const [versions, setVersions] = useState<AiPdfVersion[]>([]);
  const [tab, setTab] = useState<'preview' | 'chat' | 'correct' | 'expand' | 'qa' | 'versions'>('preview');
  const [showCreateForm, setShowCreateForm] = useState(false);

  const [genTopic, setGenTopic] = useState('');
  const [genDocType, setGenDocType] = useState('Technical Report');
  const [genAudience, setGenAudience] = useState('Engineers & Decision Makers');
  const [genChapters, setGenChapters] = useState(3);
  const [genPages, setGenPages] = useState(4);
  const [genInstructions, setGenInstructions] = useState('');

  const [chatInput, setChatInput] = useState('');
  const [selectedChapterIdx, setSelectedChapterIdx] = useState(0);
  const [pendingOp, setPendingOp] = useState<AiPdfOperation | null>(null);
  const [acceptedIds, setAcceptedIds] = useState<Record<string, boolean>>({});
  const [correctionReport, setCorrectionReport] = useState<CorrectionScanResponse | null>(null);
  const [expandFocus, setExpandFocus] = useState('');
  const [diagramTopic, setDiagramTopic] = useState('');
  const [diagramType, setDiagramType] = useState('architecture');
  const [qaInput, setQaInput] = useState('');
  const [qaResult, setQaResult] = useState<AskDocumentResponse | null>(null);

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDocs = useCallback(async () => {
    if (!isOnline) return;
    setBusy(true);
    try {
      const list = await aiPdfService.listDocuments();
      setDocs(list);
      setActiveDoc((prev) => (prev ? list.find((d) => d.id === prev.id) || list[0] || null : list[0] || null));
      setErrorMsg(null);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Unable to load AI PDF Studio documents.');
    } finally {
      setBusy(false);
    }
  }, [isOnline]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs]);

  useEffect(() => {
    if (!activeDoc || !isOnline) return;
    aiPdfService
      .listVersions(activeDoc.id)
      .then(setVersions)
      .catch(() => setVersions([]));
  }, [activeDoc, isOnline]);

  const updateDoc = (doc: AiPdfDocument) => {
    setActiveDoc(doc);
    setDocs((prev) => [doc, ...prev.filter((d) => d.id !== doc.id)]);
  };

  if (!isOnline) {
    return (
      <div className="glass-card rounded-2xl p-6 text-center space-y-2">
        <Bot className="w-8 h-8 mx-auto text-sky-400" />
        <p className="text-sm font-semibold">AI PDF Studio Requires Connectivity</p>
        <p className="text-xs text-[var(--text-secondary)]">
          Connect to the internet to generate, chat-edit, scan, or export cloud AI PDF documents.
        </p>
      </div>
    );
  }

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!genTopic.trim()) return;
    setBusy(true);
    setErrorMsg(null);
    try {
      const created = await aiPdfService.generate({
        topic: genTopic.trim(),
        instructions: genInstructions.trim(),
        document_type: genDocType,
        target_audience: genAudience,
        language: 'English',
        desired_pages: genPages,
        chapter_count: genChapters,
        include_diagrams: true,
        include_tables: true,
        include_references: true,
      });
      updateDoc(created);
      setGenTopic('');
      setGenInstructions('');
      setShowCreateForm(false);
      setTab('preview');
      onToast('success', `Generated "${created.title}" (v${created.current_version}).`);
    } catch (err: any) {
      setErrorMsg(err?.message || 'Generation failed.');
      onToast('error', err?.message || 'Generation failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    try {
      const doc = await aiPdfService.uploadPdf(file);
      updateDoc(doc);
      setTab('preview');
      onToast('success', `Imported "${doc.title}" (${doc.latest_page_count} pages).`);
    } catch (err: any) {
      onToast('error', err?.message || 'PDF import failed.');
    } finally {
      setBusy(false);
      e.target.value = '';
    }
  };

  const handleProposeEdit = async (instruction: string) => {
    if (!activeDoc || !instruction.trim()) return;
    setBusy(true);
    try {
      const op = await aiPdfService.proposeChatEdit(activeDoc.id, instruction.trim(), selectedChapterIdx);
      setPendingOp(op);
      const defaults: Record<string, boolean> = {};
      for (const ch of op.proposed_changes || []) defaults[ch.id] = true;
      setAcceptedIds(defaults);
      setChatInput('');
      onToast('info', `Proposed ${op.proposed_changes?.length || 0} change(s) for review.`);
    } catch (err: any) {
      onToast('error', err?.message || 'Chat edit proposal failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleApplyOp = async () => {
    if (!activeDoc || !pendingOp) return;
    const ids = Object.entries(acceptedIds)
      .filter(([, checked]) => checked)
      .map(([id]) => id);
    if (ids.length === 0) {
      onToast('info', 'Select at least one proposed change to apply.');
      return;
    }
    setBusy(true);
    try {
      const updated = await aiPdfService.applyOperation(activeDoc.id, pendingOp.id, ids);
      updateDoc(updated);
      setPendingOp(null);
      onToast('success', `Applied ${ids.length} edit(s) -> v${updated.current_version}.`);
    } catch (err: any) {
      onToast('error', err?.message || 'Failed to apply edits.');
    } finally {
      setBusy(false);
    }
  };

  const handleExport = async (fmt: 'pdf' | 'docx' | 'pptx') => {
    if (!activeDoc) return;
    setBusy(true);
    try {
      const saved = await aiPdfService.exportDocument(activeDoc.id, fmt, activeDoc.title);
      onToast('success', `Exported ${fmt.toUpperCase()} to ${saved.path}`);
    } catch (err: any) {
      onToast('error', err?.message || 'Export failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <input ref={fileInputRef} type="file" accept=".pdf,application/pdf" className="hidden" onChange={handleUpload} />

      <div className="glass-liquid rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" /> AURON AI PDF Studio
            </p>
            <h2 className="font-display text-sm font-bold truncate mt-0.5">
              {activeDoc ? activeDoc.title : 'Generate or Import Structured PDFs'}
            </h2>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setShowCreateForm((v) => !v)}
              className="h-9 px-3 rounded-xl glass-btn-primary text-[11px] flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> New
            </button>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              aria-label="Upload PDF to AI PDF Studio"
              className="h-9 px-2.5 rounded-xl glass-crystal text-[11px] flex items-center gap-1"
            >
              <Upload className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={loadDocs}
              aria-label="Refresh AI PDF documents"
              className="w-9 h-9 rounded-xl glass-crystal flex items-center justify-center"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${busy ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {docs.length > 0 && (
          <select
            aria-label="Active AI PDF document"
            value={activeDoc?.id || ''}
            onChange={(e) => {
              const found = docs.find((d) => d.id === e.target.value) || null;
              setActiveDoc(found);
              setPendingOp(null);
              setCorrectionReport(null);
              setQaResult(null);
            }}
            className="w-full h-10 px-3 rounded-xl glass-crystal text-xs text-[var(--text-primary)]"
          >
            {docs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.title} (v{d.current_version} · {d.latest_page_count}p)
              </option>
            ))}
          </select>
        )}

        {errorMsg && (
          <div className="p-2.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
            {errorMsg}
          </div>
        )}
      </div>

      {showCreateForm && (
        <form onSubmit={handleGenerate} className="glass-card rounded-2xl p-4 space-y-2.5">
          <h3 className="text-xs font-bold uppercase tracking-wider text-sky-400">Generate New AI PDF</h3>
          <input
            type="text"
            required
            value={genTopic}
            onChange={(e) => setGenTopic(e.target.value)}
            placeholder="Document topic (e.g. Zero-Trust Cloud Security)"
            className="w-full h-10 px-3 rounded-xl glass-crystal text-xs"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="text"
              value={genDocType}
              onChange={(e) => setGenDocType(e.target.value)}
              placeholder="Type (e.g. Report)"
              className="h-9 px-3 rounded-xl glass-crystal text-xs"
            />
            <input
              type="text"
              value={genAudience}
              onChange={(e) => setGenAudience(e.target.value)}
              placeholder="Audience"
              className="h-9 px-3 rounded-xl glass-crystal text-xs"
            />
          </div>
          <div className="grid grid-cols-2 gap-2 text-xs">
            <label className="flex items-center justify-between glass-crystal rounded-xl px-3 h-9">
              <span>Chapters</span>
              <input
                type="number"
                min={1}
                max={8}
                value={genChapters}
                onChange={(e) => setGenChapters(Number(e.target.value) || 3)}
                className="w-12 text-right bg-transparent outline-none"
              />
            </label>
            <label className="flex items-center justify-between glass-crystal rounded-xl px-3 h-9">
              <span>Pages</span>
              <input
                type="number"
                min={1}
                max={20}
                value={genPages}
                onChange={(e) => setGenPages(Number(e.target.value) || 4)}
                className="w-12 text-right bg-transparent outline-none"
              />
            </label>
          </div>
          <textarea
            rows={2}
            value={genInstructions}
            onChange={(e) => setGenInstructions(e.target.value)}
            placeholder="Optional formatting or content instructions..."
            className="w-full p-3 rounded-xl glass-crystal text-xs"
          />
          <button
            type="submit"
            disabled={busy || !genTopic.trim()}
            className="w-full h-10 rounded-xl glass-btn-primary text-xs font-semibold disabled:opacity-50"
          >
            {busy ? 'Generating…' : 'Generate AI PDF'}
          </button>
        </form>
      )}

      {!activeDoc ? (
        <div className="glass-card rounded-2xl p-8 text-center space-y-2">
          <FileText className="w-8 h-8 mx-auto text-sky-400" />
          <p className="text-sm font-semibold">No AI PDF Documents Yet</p>
          <p className="text-xs text-[var(--text-secondary)]">
            Tap <strong>New</strong> to generate a multi-chapter document or upload an existing PDF.
          </p>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            {(
              [
                ['preview', 'Preview', FileText],
                ['chat', 'Chat Edit', MessageSquare],
                ['correct', 'Correct', ShieldCheck],
                ['expand', 'Expand', GitBranch],
                ['qa', 'Ask Q&A', Bot],
                ['versions', 'Versions', History],
              ] as const
            ).map(([id, label, Icon]) => (
              <button
                key={id}
                type="button"
                onClick={() => setTab(id)}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap flex items-center gap-1.5 ${
                  tab === id ? 'glass-btn-primary' : 'glass-crystal text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2">
            {(['pdf', 'docx', 'pptx'] as const).map((fmt) => (
              <button
                key={fmt}
                type="button"
                disabled={busy}
                onClick={() => handleExport(fmt)}
                className="flex-1 h-9 rounded-xl glass-card text-[11px] font-semibold flex items-center justify-center gap-1"
              >
                <Download className="w-3.5 h-3.5 text-sky-400" /> {fmt.toUpperCase()}
              </button>
            ))}
          </div>

          {tab === 'preview' && (
            <div className="space-y-3">
              <div className="glass-card rounded-2xl p-4 space-y-1.5">
                <p className="text-[10px] font-mono uppercase text-sky-400">
                  v{activeDoc.current_version} · {activeDoc.latest_page_count} page(s) · {activeDoc.document_type}
                </p>
                <h3 className="font-display text-sm font-bold">{activeDoc.structure?.title || activeDoc.title}</h3>
                {activeDoc.structure?.abstract && (
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{activeDoc.structure.abstract}</p>
                )}
              </div>
              {(activeDoc.structure?.chapters || []).map((ch) => (
                <div key={ch.index} className="glass-card rounded-2xl p-4 space-y-1.5">
                  <p className="text-[10px] font-semibold text-sky-400 uppercase">
                    Chapter {ch.index + 1} · p.{ch.page_number}
                  </p>
                  <h4 className="text-xs font-bold">{ch.title}</h4>
                  <p className="text-xs text-[var(--text-secondary)] leading-relaxed">{ch.summary}</p>
                </div>
              ))}
            </div>
          )}

          {tab === 'chat' && (
            <div className="space-y-3">
              <div className="flex flex-wrap gap-1.5">
                {QUICK_COMMANDS.map((cmd) => (
                  <button
                    key={cmd}
                    type="button"
                    disabled={busy}
                    onClick={() => handleProposeEdit(cmd)}
                    className="px-2.5 py-1.5 rounded-lg glass-crystal text-[10px] text-left"
                  >
                    {cmd}
                  </button>
                ))}
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Describe edit to propose..."
                  className="flex-1 h-10 px-3 rounded-xl glass-crystal text-xs"
                />
                <button
                  type="button"
                  disabled={busy || !chatInput.trim()}
                  onClick={() => handleProposeEdit(chatInput)}
                  aria-label="Send chat edit instruction"
                  className="w-10 h-10 rounded-xl glass-btn-primary flex items-center justify-center disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              {pendingOp && (
                <div className="glass-card rounded-2xl p-3.5 space-y-2.5 border border-sky-500/40">
                  <p className="text-xs font-bold text-sky-300">
                    Review Proposed Changes ({pendingOp.proposed_changes?.length || 0})
                  </p>
                  {(pendingOp.proposed_changes || []).map((c) => (
                    <label key={c.id} className="block p-2.5 rounded-xl glass-crystal space-y-1 text-[11px]">
                      <div className="flex items-center gap-2 font-semibold">
                        <input
                          type="checkbox"
                          checked={Boolean(acceptedIds[c.id])}
                          onChange={(e) => setAcceptedIds((prev) => ({ ...prev, [c.id]: e.target.checked }))}
                        />
                        <span>{c.title}</span>
                      </div>
                      <p className="text-[var(--text-secondary)]">{c.rationale}</p>
                    </label>
                  ))}
                  <button
                    type="button"
                    disabled={busy}
                    onClick={handleApplyOp}
                    className="w-full h-9 rounded-xl glass-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-4 h-4" /> Apply Selected Changes
                  </button>
                </div>
              )}
            </div>
          )}

          {tab === 'correct' && (
            <div className="space-y-3">
              <button
                type="button"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    const report = await aiPdfService.scanCorrections(activeDoc.id);
                    setCorrectionReport(report);
                    onToast('success', `Quality score: ${report.quality_score}/100`);
                  } catch (err: any) {
                    onToast('error', err?.message || 'Scan failed.');
                  } finally {
                    setBusy(false);
                  }
                }}
                className="w-full h-10 rounded-xl glass-btn-primary text-xs font-semibold"
              >
                {busy ? 'Scanning…' : 'Scan Spelling, Grammar & Clarity'}
              </button>
              {correctionReport && (
                <div className="glass-card rounded-2xl p-4 space-y-2 text-xs">
                  <p className="font-bold text-emerald-400">Score: {correctionReport.quality_score}/100</p>
                  <p className="text-[var(--text-secondary)]">{correctionReport.summary}</p>
                  {correctionReport.findings.map((f) => (
                    <div key={f.id} className="p-2.5 rounded-xl glass-crystal space-y-1 text-[11px]">
                      <p className="font-semibold text-amber-300">{f.category} · {f.location}</p>
                      <p className="line-through text-rose-300">{f.original_text}</p>
                      <p className="text-emerald-300">{f.suggested_text}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {tab === 'expand' && (
            <div className="glass-card rounded-2xl p-4 space-y-3 text-xs">
              <select
                value={selectedChapterIdx}
                onChange={(e) => setSelectedChapterIdx(Number(e.target.value))}
                className="w-full h-9 px-3 rounded-xl glass-crystal text-xs"
              >
                {(activeDoc.structure?.chapters || []).map((c) => (
                  <option key={c.index} value={c.index}>
                    Chapter {c.index + 1}: {c.title}
                  </option>
                ))}
              </select>
              <input
                type="text"
                value={expandFocus}
                onChange={(e) => setExpandFocus(e.target.value)}
                placeholder="Expansion focus topic..."
                className="w-full h-9 px-3 rounded-xl glass-crystal text-xs"
              />
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const updated = await aiPdfService.expandSection(
                        activeDoc.id,
                        selectedChapterIdx,
                        expandFocus.trim() || 'Practical examples',
                        true
                      );
                      updateDoc(updated);
                      onToast('success', 'Chapter expanded.');
                    } catch (err: any) {
                      onToast('error', err?.message || 'Expand failed.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="h-9 rounded-xl glass-btn-primary text-xs font-semibold"
                >
                  Expand Chapter
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const updated = await aiPdfService.regenerateChapter(
                        activeDoc.id,
                        selectedChapterIdx,
                        expandFocus.trim()
                      );
                      updateDoc(updated);
                      onToast('success', 'Chapter regenerated.');
                    } catch (err: any) {
                      onToast('error', err?.message || 'Regenerate failed.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  className="h-9 rounded-xl glass-crystal text-xs font-semibold"
                >
                  Regenerate
                </button>
              </div>
              <div className="pt-2 border-t border-[var(--glass-border)] space-y-2">
                <input
                  type="text"
                  value={diagramTopic}
                  onChange={(e) => setDiagramTopic(e.target.value)}
                  placeholder="Diagram topic..."
                  className="w-full h-9 px-3 rounded-xl glass-crystal text-xs"
                />
                <div className="flex gap-2">
                  <select
                    value={diagramType}
                    onChange={(e) => setDiagramType(e.target.value)}
                    className="h-9 px-2.5 rounded-xl glass-crystal text-xs"
                  >
                    <option value="architecture">Architecture</option>
                    <option value="flowchart">Flowchart</option>
                    <option value="sequence">Sequence</option>
                  </select>
                  <button
                    type="button"
                    disabled={busy || !diagramTopic.trim()}
                    onClick={async () => {
                      setBusy(true);
                      try {
                        const updated = await aiPdfService.insertDiagram(
                          activeDoc.id,
                          diagramTopic.trim(),
                          diagramType,
                          selectedChapterIdx
                        );
                        updateDoc(updated);
                        setDiagramTopic('');
                        onToast('success', 'Diagram inserted.');
                      } catch (err: any) {
                        onToast('error', err?.message || 'Diagram insert failed.');
                      } finally {
                        setBusy(false);
                      }
                    }}
                    className="flex-1 h-9 rounded-xl glass-btn-primary text-xs font-semibold disabled:opacity-50"
                  >
                    Insert Diagram
                  </button>
                </div>
              </div>
            </div>
          )}

          {tab === 'qa' && (
            <div className="space-y-3">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={qaInput}
                  onChange={(e) => setQaInput(e.target.value)}
                  placeholder="Ask a grounded question..."
                  className="flex-1 h-10 px-3 rounded-xl glass-crystal text-xs"
                />
                <button
                  type="button"
                  disabled={busy || !qaInput.trim()}
                  onClick={async () => {
                    setBusy(true);
                    try {
                      const res = await aiPdfService.askQuestion(activeDoc.id, qaInput.trim());
                      setQaResult(res);
                    } catch (err: any) {
                      onToast('error', err?.message || 'Q&A failed.');
                    } finally {
                      setBusy(false);
                    }
                  }}
                  aria-label="Ask AI PDF question"
                  className="w-10 h-10 rounded-xl glass-btn-primary flex items-center justify-center disabled:opacity-50"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
              {qaResult && (
                <div className="glass-card rounded-2xl p-4 space-y-2 text-xs">
                  <p className="leading-relaxed whitespace-pre-wrap">{qaResult.answer}</p>
                  {qaResult.citations?.length > 0 && (
                    <div className="pt-2 border-t border-[var(--glass-border)] space-y-1 text-[11px] text-[var(--text-secondary)]">
                      {qaResult.citations.map((c, idx) => (
                        <p key={idx}>
                          p.{c.page_number} · <strong>{c.chapter_title}</strong>: {c.excerpt}
                        </p>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}

          {tab === 'versions' && (
            <div className="space-y-2">
              {versions.length === 0 ? (
                <div className="glass-card rounded-2xl p-5 text-center text-xs text-[var(--text-secondary)]">
                  No version snapshots recorded yet.
                </div>
              ) : (
                versions.map((v) => (
                  <div key={v.id} className="glass-card rounded-2xl p-3.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <p className="font-bold">
                        v{v.version_number} · {v.rendered_page_count}p
                      </p>
                      <p className="text-[11px] text-[var(--text-secondary)] truncate">{v.change_summary}</p>
                      <p className="text-[10px] text-[var(--text-muted)]">
                        {new Date(v.created_at).toLocaleString()}
                      </p>
                    </div>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={async () => {
                        setBusy(true);
                        try {
                          const restored = await aiPdfService.restoreVersion(activeDoc.id, v.version_number);
                          updateDoc(restored);
                          onToast('success', `Restored v${v.version_number}.`);
                        } catch (err: any) {
                          onToast('error', err?.message || 'Restore failed.');
                        } finally {
                          setBusy(false);
                        }
                      }}
                      className="px-2.5 py-1.5 rounded-lg glass-crystal text-[11px] font-semibold flex items-center gap-1 shrink-0"
                    >
                      <RotateCcw className="w-3 h-3" /> Restore
                    </button>
                  </div>
                ))
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
};
