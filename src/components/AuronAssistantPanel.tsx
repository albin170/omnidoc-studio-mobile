import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Copy,
  FileSearch,
  Loader2,
  Sparkles,
  Wand2,
  X,
} from 'lucide-react';
import {
  AuronStatusResponse,
  AuronTask,
  AuronTaskResponse,
  getAuronStatus,
  runAuronTask,
} from '../services/auronService';
import { AuronEmblem } from './AuronBrand';

export type AuronStudioKind = 'pdf' | 'word' | 'excel' | 'slides' | 'ocr';

interface StudioAction {
  id: string;
  label: string;
  task: AuronTask;
  prompt?: string;
  needsQuestion?: boolean;
}

const STUDIO_ACTIONS: Record<AuronStudioKind, StudioAction[]> = {
  pdf: [
    { id: 'ask', label: 'Ask PDF', task: 'ask-document', needsQuestion: true },
    { id: 'sum', label: 'Summarise', task: 'summarize' },
    { id: 'ext', label: 'Extract', task: 'extract' },
    { id: 'an', label: 'Analyse', task: 'analyze' },
    { id: 'cor', label: 'Suggest corrections', task: 'correct' },
  ],
  word: [
    { id: 'write', label: 'Writing assistance', task: 'chat', prompt: 'analyze structure and key points', needsQuestion: true },
    { id: 'gram', label: 'Grammar suggestions', task: 'correct' },
    { id: 'rewrite', label: 'Rewriting', task: 'correct' },
    { id: 'sum', label: 'Summarisation', task: 'summarize' },
  ],
  excel: [
    { id: 'exp', label: 'Explain data', task: 'summarize' },
    { id: 'form', label: 'Formula suggestions', task: 'chat', prompt: 'Suggest useful formulas and summarize totals for this table.' },
    { id: 'tbl', label: 'Table analysis', task: 'analyze' },
  ],
  slides: [
    { id: 'out', label: 'Presentation outline', task: 'summarize' },
    { id: 'cnt', label: 'Slide content assistance', task: 'correct' },
  ],
  ocr: [
    { id: 'ext', label: 'Intelligent extraction', task: 'extract' },
    { id: 'cls', label: 'Document classification', task: 'classify' },
  ],
};

type Stage =
  | 'idle'
  | 'Preparing document'
  | 'Extracting content'
  | 'Retrieving evidence'
  | 'Running AURON model'
  | 'Validating response'
  | 'Completed'
  | 'Model unavailable';

export interface AuronAssistantPanelProps {
  studio: AuronStudioKind;
  documentTitle: string;
  getDocumentText: () => string | Promise<string>;
  onApplyReviewedText?: (reviewedText: string) => void;
  isOpen: boolean;
  onClose: () => void;
}

export const AuronAssistantPanel: React.FC<AuronAssistantPanelProps> = ({
  studio,
  documentTitle,
  getDocumentText,
  onApplyReviewedText,
  isOpen,
  onClose,
}) => {
  const [status, setStatus] = useState<AuronStatusResponse | null>(null);
  const [stage, setStage] = useState<Stage>('idle');
  const [question, setQuestion] = useState('');
  const [response, setResponse] = useState<AuronTaskResponse | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    const ctrl = new AbortController();
    getAuronStatus(ctrl.signal)
      .then(setStatus)
      .catch(() => setStatus(null));
    return () => ctrl.abort();
  }, [isOpen]);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

  if (!isOpen) return null;

  const actions = STUDIO_ACTIONS[studio];

  const handleAction = async (action: StudioAction) => {
    abortRef.current?.abort();
    const ctrl = new AbortController();
    abortRef.current = ctrl;

    setErrorMsg(null);
    setResponse(null);
    setStage('Preparing document');

    let text = '';
    try {
      setStage('Extracting content');
      text = ((await getDocumentText()) || '').trim();
    } catch (err: unknown) {
      if (ctrl.signal.aborted) return;
      setStage('idle');
      setErrorMsg(err instanceof Error ? err.message : 'Unable to read document content.');
      return;
    }

    if (!text) {
      setStage('idle');
      setErrorMsg('No extractable text found in the active document yet.');
      return;
    }

    const q = question.trim() || action.prompt || '';
    if (action.needsQuestion && !q) {
      setStage('idle');
      setErrorMsg('Enter a question or instruction above before running this action.');
      return;
    }

    try {
      setStage('Retrieving evidence');
      setStage('Running AURON model');

      const res = await runAuronTask(
        action.task,
        {
          text: text.slice(0, 120000),
          question: action.task === 'ask-document' ? q : undefined,
          prompt: action.task === 'chat' ? q : undefined,
          language: 'en',
        },
        ctrl.signal
      );

      setStage('Validating response');
      setResponse(res);
      setStage('Completed');
    } catch (err: unknown) {
      if (ctrl.signal.aborted) return;
      const msg = err instanceof Error ? err.message : 'Model unavailable.';
      setErrorMsg(msg);
      setStage('Model unavailable');
    }
  };

  const reviewedCandidate =
    typeof response?.result?.corrected_text === 'string'
      ? (response.result.corrected_text as string)
      : null;

  const handleCopy = () => {
    if (!response) return;
    navigator.clipboard
      ?.writeText(JSON.stringify(response.result, null, 2))
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 1500);
      })
      .catch(() => {});
  };

  const isRunning =
    stage === 'Preparing document' ||
    stage === 'Extracting content' ||
    stage === 'Retrieving evidence' ||
    stage === 'Running AURON model' ||
    stage === 'Validating response';

  const availabilityLabel = !status
    ? 'Status unavailable'
    : status.availability === 'ready'
    ? 'AURON Core · Ready'
    : status.availability === 'sleeping'
    ? 'Remote sleeping · Fallback active'
    : 'AURON Engine · Local Fallback';

  return (
    <aside
      aria-label="AURON Document Assistant"
      className="fixed inset-0 sm:inset-auto sm:right-0 sm:top-0 sm:bottom-0 z-50 sm:w-[400px] max-w-full flex flex-col border-l border-white/15 bg-slate-950/95 backdrop-blur-xl text-slate-100 shadow-2xl pt-safe pb-safe"
    >
      <div className="flex items-center justify-between px-4 py-3 border-b border-white/10">
        <div className="flex items-center gap-2.5 min-w-0">
          <AuronEmblem size={24} />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold tracking-wide truncate">AURON Document Assistant</h2>
            <p className="text-[11px] text-slate-400 truncate">
              {documentTitle || 'Active Document'} · {availabilityLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="min-w-[40px] min-h-[40px] rounded-xl flex items-center justify-center text-slate-400 hover:text-white hover:bg-white/10"
          aria-label="Close AURON Assistant"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="p-4 space-y-3 overflow-y-auto flex-1">
        <div className="space-y-1.5">
          <label htmlFor="auron-question-input" className="text-[11px] uppercase tracking-wider text-slate-400">
            Ask or instruct AURON
          </label>
          <textarea
            id="auron-question-input"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            rows={2}
            placeholder="e.g. What is the due date or total amount?"
            className="w-full rounded-xl bg-white/5 border border-white/10 px-3 py-2 text-xs text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-1 focus:ring-sky-400"
          />
        </div>

        <div className="flex flex-wrap gap-1.5">
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              disabled={isRunning}
              onClick={() => void handleAction(action)}
              className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-xl text-[11px] font-medium bg-sky-500/15 hover:bg-sky-500/25 border border-sky-400/25 text-sky-100 disabled:opacity-50 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{action.label}</span>
            </button>
          ))}
        </div>

        {stage !== 'idle' && (
          <div
            className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs border ${
              stage === 'Model unavailable'
                ? 'bg-rose-500/10 border-rose-400/30 text-rose-200'
                : stage === 'Completed'
                ? 'bg-emerald-500/10 border-emerald-400/30 text-emerald-200'
                : 'bg-sky-500/10 border-sky-400/30 text-sky-200'
            }`}
          >
            {isRunning && <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />}
            {stage === 'Completed' && <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />}
            {stage === 'Model unavailable' && <AlertCircle className="w-3.5 h-3.5 shrink-0" />}
            <span>{stage}</span>
          </div>
        )}

        {errorMsg && (
          <div role="alert" className="rounded-xl border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {errorMsg}
          </div>
        )}

        {response && (
          <div className="space-y-3 rounded-xl border border-white/10 bg-white/5 p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[11px] text-slate-300 flex items-center gap-1.5">
                <FileSearch className="w-3.5 h-3.5 text-sky-300" />
                <span>
                  {response.model} ({response.availability})
                </span>
              </div>
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1 text-[11px] text-slate-300 hover:text-white"
              >
                <Copy className="w-3 h-3" />
                {copied ? 'Copied' : 'Copy'}
              </button>
            </div>

            {response.warnings.length > 0 && (
              <div className="rounded-md bg-amber-500/10 border border-amber-400/30 px-2.5 py-1.5 text-[11px] text-amber-200">
                {response.warnings.join(' ')}
              </div>
            )}

            <pre className="whitespace-pre-wrap break-words text-[11px] leading-relaxed text-slate-100 bg-black/30 rounded-lg p-2.5 max-h-72 overflow-y-auto">
              {JSON.stringify(response.result, null, 2)}
            </pre>

            {response.sources.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] uppercase tracking-wider text-slate-400">
                  Cited Evidence Sources
                </div>
                <div className="flex flex-wrap gap-1">
                  {response.sources.map((src, i) => (
                    <span
                      key={`${src.page}-${i}`}
                      className="text-[10px] px-2 py-0.5 rounded bg-white/10 text-slate-200"
                    >
                      p.{src.page} · {src.section}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {reviewedCandidate && onApplyReviewedText && (
              <button
                type="button"
                onClick={() => {
                  onApplyReviewedText(reviewedCandidate);
                  setStage('Completed');
                }}
                className="w-full inline-flex items-center justify-center gap-1.5 min-h-[42px] px-3 py-2 rounded-xl text-xs font-semibold bg-emerald-500/20 hover:bg-emerald-500/30 border border-emerald-400/35 text-emerald-100"
              >
                <Wand2 className="w-3.5 h-3.5" />
                Review &amp; Apply Suggested Version
              </button>
            )}
          </div>
        )}
      </div>

      <div className="px-4 py-2.5 border-t border-white/10 text-[10px] text-slate-400">
        Powered by AURON · Private documents are never used for training.
      </div>
    </aside>
  );
};
