import React, { useMemo, useState } from 'react';
import { PDFDocument } from 'pdf-lib';
import {
  Code2,
  Copy,
  FileText,
  GitCompare,
  Hash,
  Sparkles,
  Table,
  Tag,
  Upload,
  Wrench,
} from 'lucide-react';

type ToolId = 'counter' | 'pdf-pages' | 'json' | 'csv' | 'diff' | 'hash' | 'rename' | 'nlp';

export function formatFilenameCase(name: string, mode: 'kebab' | 'snake' | 'camel' | 'title'): string {
  const dot = name.lastIndexOf('.');
  const base = dot > 0 ? name.slice(0, dot) : name;
  const ext = dot > 0 ? name.slice(dot).toLowerCase() : '';
  const words = base
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .replace(/[^a-zA-Z0-9]+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.toLowerCase());
  if (words.length === 0) return name;
  if (mode === 'kebab') return words.join('-') + ext;
  if (mode === 'snake') return words.join('_') + ext;
  if (mode === 'title') return words.map((w) => w[0].toUpperCase() + w.slice(1)).join(' ') + ext;
  return words.map((w, i) => (i === 0 ? w : w[0].toUpperCase() + w.slice(1))).join('') + ext;
}

export function parseCsvRows(csv: string): string[][] {
  return csv
    .replace(/\r\n/g, '\n')
    .split('\n')
    .filter((l) => l.trim().length > 0)
    .map((line) => line.split(',').map((c) => c.trim().replace(/^"|"$/g, '')));
}

export function computeLineDiff(a: string, b: string): Array<{ type: 'same' | 'add' | 'remove'; text: string }> {
  const aLines = a.split('\n');
  const bLines = b.split('\n');
  const maxLen = Math.max(aLines.length, bLines.length);
  const out: Array<{ type: 'same' | 'add' | 'remove'; text: string }> = [];
  for (let i = 0; i < maxLen; i++) {
    const la = aLines[i];
    const lb = bLines[i];
    if (la === lb) {
      if (la !== undefined) out.push({ type: 'same', text: la });
    } else {
      if (la !== undefined) out.push({ type: 'remove', text: la });
      if (lb !== undefined) out.push({ type: 'add', text: lb });
    }
  }
  return out;
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'that', 'this', 'with', 'are', 'from', 'your', 'will', 'have', 'not', 'but', 'all', 'can', 'was', 'into',
]);

function summarizeLocal(text: string): string {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);
  if (sentences.length <= 2) return sentences.join(' ');
  return sentences.slice(0, Math.max(1, Math.ceil(sentences.length * 0.5))).join(' ');
}

function extractKeywordsLocal(text: string): Array<{ word: string; count: number }> {
  const freq = new Map<string, number>();
  for (const w of text.toLowerCase().match(/[a-z]{4,}/g) || []) {
    if (!STOP_WORDS.has(w)) freq.set(w, (freq.get(w) || 0) + 1);
  }
  return Array.from(freq.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([word, count]) => ({ word, count }));
}

function classifyLocal(text: string): string {
  const lower = text.toLowerCase();
  if (/invoice|subtotal|tax|payment|amount due/.test(lower)) return 'Financial / Invoice';
  if (/agreement|clause|liability|hereby|confidential/.test(lower)) return 'Legal / Contract';
  if (/resume|experience|education|skills|university/.test(lower)) return 'Resume / CV';
  if (/api|deploy|architecture|database|endpoint/.test(lower)) return 'Technical Spec';
  return 'General Document';
}

export const OmniToolsScreen: React.FC<{
  onToast?: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ onToast }) => {
  const [tool, setTool] = useState<ToolId>('counter');
  const [textInput, setTextInput] = useState('AURON makes document work fast, private, and reliable.');
  const [diffB, setDiffB] = useState('AURON makes document work fast, secure, and effortless.');
  const [jsonInput, setJsonInput] = useState(
    '{"product":"AURON","features":["PDF","Word","Excel","Slides"]}'
  );
  const [csvInput, setCsvInput] = useState('Name,Role,Plan\nAlice,Architect,Pro\nBob,Analyst,Free');
  const [fileNameInput, setFileNameInput] = useState('My Final Report 2027 (v2).pdf');
  const [pdfPageCount, setPdfPageCount] = useState<number | null>(null);
  const [pdfFileName, setPdfFileName] = useState('');
  const [hashResult, setHashResult] = useState<{ sha256: string; sha1: string; size: number; name: string } | null>(null);
  const [errorMsg, setErrorMsg] = useState('');

  const textStats = useMemo(() => {
    const words = textInput.trim() ? textInput.trim().split(/\s+/).length : 0;
    const chars = textInput.length;
    const charsNoSpaces = textInput.replace(/\s/g, '').length;
    const lines = textInput ? textInput.split('\n').length : 0;
    const readMin = Math.max(1, Math.ceil(words / 225));
    return { words, chars, charsNoSpaces, lines, readMin };
  }, [textInput]);

  const jsonCheck = useMemo(() => {
    try {
      const parsed = JSON.parse(jsonInput);
      return { valid: true, formatted: JSON.stringify(parsed, null, 2), error: '' };
    } catch (e: any) {
      return { valid: false, formatted: '', error: e?.message || 'Invalid JSON' };
    }
  }, [jsonInput]);

  const csvRows = useMemo(() => parseCsvRows(csvInput), [csvInput]);
  const diffRows = useMemo(() => computeLineDiff(textInput, diffB), [textInput, diffB]);
  const localSummary = useMemo(() => summarizeLocal(textInput), [textInput]);
  const localKeywords = useMemo(() => extractKeywordsLocal(textInput), [textInput]);
  const localCategory = useMemo(() => classifyLocal(textInput), [textInput]);

  const copyValue = async (val: string, label: string) => {
    try {
      await navigator.clipboard.writeText(val);
      onToast?.('success', `${label} copied.`);
    } catch {
      onToast?.('error', 'Clipboard copy unavailable.');
    }
  };

  const handlePdfFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const doc = await PDFDocument.load(await file.arrayBuffer());
      setPdfPageCount(doc.getPageCount());
      setPdfFileName(file.name);
    } catch (err: any) {
      setPdfPageCount(null);
      setErrorMsg(err?.message || 'Could not read PDF file.');
    }
  };

  const handleHashFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setErrorMsg('');
    try {
      const buf = await file.arrayBuffer();
      const [h256, h1] = await Promise.all([
        crypto.subtle.digest('SHA-256', buf),
        crypto.subtle.digest('SHA-1', buf),
      ]);
      const hex = (b: ArrayBuffer) =>
        Array.from(new Uint8Array(b)).map((x) => x.toString(16).padStart(2, '0')).join('');
      setHashResult({ sha256: hex(h256), sha1: hex(h1), size: file.size, name: file.name });
    } catch (err: any) {
      setErrorMsg(err?.message || 'Hashing failed.');
    }
  };

  const nav: Array<{ id: ToolId; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'counter', label: 'Counter', icon: FileText },
    { id: 'pdf-pages', label: 'PDF Pages', icon: Upload },
    { id: 'json', label: 'JSON', icon: Code2 },
    { id: 'csv', label: 'CSV', icon: Table },
    { id: 'diff', label: 'Compare', icon: GitCompare },
    { id: 'hash', label: 'SHA-256', icon: Hash },
    { id: 'rename', label: 'Naming', icon: Tag },
    { id: 'nlp', label: 'Text Assist', icon: Sparkles },
  ];

  return (
    <div className="space-y-4 pb-6">
      <div className="glass-liquid rounded-2xl p-4 space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
          <Wrench className="w-3.5 h-3.5" /> AURON Utility Tools
        </p>
        <p className="text-xs text-[var(--text-secondary)]">
          Instant client-side document utilities — private, offline-ready, and zero server uploads.
        </p>
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 pb-0.5">
          {nav.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTool(item.id);
                  setErrorMsg('');
                }}
                className={`px-3 py-1.5 rounded-xl text-[11px] font-semibold whitespace-nowrap flex items-center gap-1.5 ${
                  tool === item.id ? 'glass-btn-primary' : 'glass-crystal text-[var(--text-secondary)]'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {errorMsg && (
        <div className="p-3 rounded-xl bg-rose-500/15 border border-rose-500/35 text-xs text-rose-300">
          {errorMsg}
        </div>
      )}

      {tool === 'counter' && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2">
            {[
              ['Words', textStats.words],
              ['Chars', textStats.chars],
              ['Read', `${textStats.readMin}m`],
            ].map(([label, val]) => (
              <div key={String(label)} className="glass-card rounded-2xl p-3 text-center">
                <p className="text-lg font-bold font-mono text-sky-400">{val}</p>
                <p className="text-[10px] text-[var(--text-secondary)]">{label}</p>
              </div>
            ))}
          </div>
          <textarea
            aria-label="Text to count"
            rows={7}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            className="w-full p-3.5 rounded-2xl glass-card text-xs leading-relaxed"
          />
        </div>
      )}

      {tool === 'pdf-pages' && (
        <div className="glass-card rounded-2xl p-4 space-y-3">
          <h3 className="text-xs font-bold">PDF Page Counter</h3>
          <input type="file" accept=".pdf,application/pdf" onChange={handlePdfFile} className="text-xs" />
          {pdfPageCount !== null && (
            <div className="p-3 rounded-xl glass-crystal flex items-center justify-between text-xs">
              <span className="truncate">{pdfFileName}</span>
              <span className="font-bold font-mono text-sky-400 shrink-0">{pdfPageCount} page(s)</span>
            </div>
          )}
        </div>
      )}

      {tool === 'json' && (
        <div className="space-y-3">
          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={() => jsonCheck.valid && setJsonInput(jsonCheck.formatted)}
              className="px-3 py-1.5 rounded-xl glass-btn-primary text-xs"
            >
              Format
            </button>
            <button
              type="button"
              onClick={() => jsonCheck.valid && setJsonInput(JSON.stringify(JSON.parse(jsonInput)))}
              className="px-3 py-1.5 rounded-xl glass-crystal text-xs font-semibold"
            >
              Minify
            </button>
            <button
              type="button"
              onClick={() => copyValue(jsonInput, 'JSON')}
              className="px-3 py-1.5 rounded-xl glass-crystal text-xs font-semibold flex items-center gap-1"
            >
              <Copy className="w-3.5 h-3.5" /> Copy
            </button>
            <span className={`text-[11px] font-semibold ${jsonCheck.valid ? 'text-emerald-400' : 'text-rose-400'}`}>
              {jsonCheck.valid ? 'Valid JSON' : jsonCheck.error}
            </span>
          </div>
          <textarea
            aria-label="JSON editor"
            rows={10}
            value={jsonInput}
            onChange={(e) => setJsonInput(e.target.value)}
            className="w-full p-3.5 rounded-2xl glass-card font-mono text-xs"
          />
        </div>
      )}

      {tool === 'csv' && (
        <div className="space-y-3">
          <textarea
            aria-label="CSV input"
            rows={5}
            value={csvInput}
            onChange={(e) => setCsvInput(e.target.value)}
            className="w-full p-3.5 rounded-2xl glass-card font-mono text-xs"
          />
          {csvRows.length > 0 && (
            <div className="glass-card rounded-2xl overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="border-b border-[var(--glass-border)]">
                  <tr>
                    {csvRows[0].map((h, i) => (
                      <th key={i} className="px-3 py-2 font-bold text-sky-400 whitespace-nowrap">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {csvRows.slice(1).map((row, ri) => (
                    <tr key={ri} className="border-b border-[var(--glass-border)]/50">
                      {row.map((c, ci) => (
                        <td key={ci} className="px-3 py-2 whitespace-nowrap">
                          {c}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {tool === 'diff' && (
        <div className="space-y-3">
          <textarea
            aria-label="Original text"
            rows={4}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            className="w-full p-3 rounded-2xl glass-card font-mono text-xs"
            placeholder="Original text"
          />
          <textarea
            aria-label="Modified text"
            rows={4}
            value={diffB}
            onChange={(e) => setDiffB(e.target.value)}
            className="w-full p-3 rounded-2xl glass-card font-mono text-xs"
            placeholder="Modified text"
          />
          <div className="glass-card rounded-2xl p-3 space-y-1 font-mono text-xs">
            {diffRows.map((d, i) => (
              <div
                key={i}
                className={
                  d.type === 'add'
                    ? 'bg-emerald-500/15 text-emerald-300 px-2 py-0.5 rounded'
                    : d.type === 'remove'
                      ? 'bg-rose-500/15 text-rose-300 px-2 py-0.5 rounded'
                      : 'px-2 py-0.5'
                }
              >
                {d.type === 'add' ? '+ ' : d.type === 'remove' ? '- ' : '  '}
                {d.text}
              </div>
            ))}
          </div>
        </div>
      )}

      {tool === 'hash' && (
        <div className="glass-card rounded-2xl p-4 space-y-3 text-xs">
          <h3 className="font-bold">Local File Hash Calculator</h3>
          <input type="file" onChange={handleHashFile} className="text-xs" />
          {hashResult && (
            <div className="space-y-2 font-mono">
              <p>
                <strong>{hashResult.name}</strong> ({hashResult.size.toLocaleString()} bytes)
              </p>
              <div className="p-2.5 rounded-xl glass-crystal break-all">
                <span className="text-sky-400 font-bold block mb-1">SHA-256</span>
                {hashResult.sha256}
              </div>
              <div className="p-2.5 rounded-xl glass-crystal break-all">
                <span className="text-sky-400 font-bold block mb-1">SHA-1</span>
                {hashResult.sha1}
              </div>
              <button
                type="button"
                onClick={() => copyValue(hashResult.sha256, 'SHA-256')}
                className="px-3 py-1.5 rounded-xl glass-btn-primary text-xs"
              >
                Copy SHA-256
              </button>
            </div>
          )}
        </div>
      )}

      {tool === 'rename' && (
        <div className="glass-card rounded-2xl p-4 space-y-3">
          <input
            aria-label="Filename to transform"
            value={fileNameInput}
            onChange={(e) => setFileNameInput(e.target.value)}
            className="w-full h-10 px-3 rounded-xl glass-crystal text-xs"
          />
          <div className="space-y-2 font-mono text-xs">
            {(['kebab', 'snake', 'camel', 'title'] as const).map((m) => {
              const out = formatFilenameCase(fileNameInput, m);
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => copyValue(out, `${m}-case`)}
                  className="w-full p-3 rounded-xl glass-crystal text-left flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="text-[10px] uppercase text-[var(--text-secondary)] block">{m}-case</span>
                    <span className="text-sky-400 break-all">{out}</span>
                  </div>
                  <Copy className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                </button>
              );
            })}
          </div>
        </div>
      )}

      {tool === 'nlp' && (
        <div className="space-y-3">
          <div className="p-2.5 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-amber-300">
            Local heuristic analysis runs completely on your device without sending text to external servers.
          </div>
          <textarea
            aria-label="Text for local NLP assist"
            rows={5}
            value={textInput}
            onChange={(e) => setTextInput(e.target.value)}
            className="w-full p-3 rounded-2xl glass-card text-xs"
          />
          <button
            type="button"
            onClick={() => setTextInput((t) => t.replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim())}
            className="px-3 py-1.5 rounded-xl glass-crystal text-xs font-semibold"
          >
            Clean OCR Whitespace
          </button>
          <div className="glass-card rounded-2xl p-4 space-y-2 text-xs">
            <p className="font-bold">Extractive Summary</p>
            <p className="text-[var(--text-secondary)] leading-relaxed">
              {localSummary || 'Enter text to summarize.'}
            </p>
          </div>
          <div className="glass-card rounded-2xl p-4 space-y-2 text-xs">
            <p className="font-bold">
              Classification: <span className="text-sky-400">{localCategory}</span>
            </p>
            <div className="flex flex-wrap gap-1.5">
              {localKeywords.map((k) => (
                <span key={k.word} className="px-2 py-0.5 rounded-full glass-pill text-[11px]">
                  {k.word} ({k.count})
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
