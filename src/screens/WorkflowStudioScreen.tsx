import React, { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  Download,
  GitBranch,
  Play,
  RotateCcw,
  Save,
  ShieldCheck,
  Terminal,
  Upload,
  XCircle,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { executeFileConversion } from '../engines/converter';
import { validateUploadFile } from '../engines/fileValidator';
import { detectFileFormat, formatFileSize } from '../engines/formatDetector';
import { apiClient } from '../services/apiClient';
import { saveFileToDevice } from '../services/nativeBridge';
import { CloudWorkflowItem, FileFormat } from '../types';

interface PipelineStage {
  id: string;
  label: string;
  status: 'idle' | 'running' | 'completed' | 'error';
  detail?: string;
}

interface PresetWorkflow {
  id: string;
  name: string;
  description: string;
  stages: string[];
  converts: boolean;
  defaultTarget?: FileFormat;
}

const PRESETS: PresetWorkflow[] = [
  {
    id: 'audit-convert',
    name: 'Document Audit & Conversion',
    description: 'Detect format, validate integrity, compute SHA-256 fingerprint, convert, and issue receipt.',
    stages: ['Detect Format', 'Validate Integrity', 'SHA-256 Fingerprint', 'Convert Format', 'Issue Receipt'],
    converts: true,
    defaultTarget: 'pdf',
  },
  {
    id: 'compliance-hash',
    name: 'Compliance & Hash Verification',
    description: 'Inspect file signature, validate structure, and generate a cryptographic JSON receipt.',
    stages: ['Detect Format', 'Validate Integrity', 'SHA-256 Fingerprint', 'Issue Receipt'],
    converts: false,
  },
  {
    id: 'pdf-archive',
    name: 'Quick PDF Archive',
    description: 'Validate source document and convert to PDF with a verified checksum manifest.',
    stages: ['Detect Format', 'Validate Integrity', 'Convert to PDF', 'Issue Receipt'],
    converts: true,
    defaultTarget: 'pdf',
  },
];

async function sha256HexFromBuffer(buf: ArrayBuffer): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', buf);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

export const WorkflowStudioScreen: React.FC<{
  onToast: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ onToast }) => {
  const { isOnline } = useAuth();
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [presetId, setPresetId] = useState(PRESETS[0].id);
  const [file, setFile] = useState<File | null>(null);
  const [targetFormat, setTargetFormat] = useState<FileFormat>('pdf');
  const [stages, setStages] = useState<PipelineStage[]>(
    PRESETS[0].stages.map((label, idx) => ({ id: `st-${idx}`, label, status: 'idle' }))
  );
  const [logs, setLogs] = useState<string[]>([]);
  const [running, setRunning] = useState(false);
  const [outputBlob, setOutputBlob] = useState<{ blob: Blob; filename: string } | null>(null);
  const [receipt, setReceipt] = useState<Record<string, any> | null>(null);
  const [cloudWorkflows, setCloudWorkflows] = useState<CloudWorkflowItem[]>([]);

  const activePreset = PRESETS.find((p) => p.id === presetId) || PRESETS[0];

  useEffect(() => {
    if (!isOnline) return;
    apiClient
      .listWorkflows()
      .then((list) => setCloudWorkflows(list as CloudWorkflowItem[]))
      .catch(() => {});
  }, [isOnline]);

  const selectPreset = (id: string) => {
    const found = PRESETS.find((p) => p.id === id) || PRESETS[0];
    setPresetId(found.id);
    setStages(found.stages.map((label, idx) => ({ id: `st-${idx}`, label, status: 'idle' })));
    setLogs([]);
    setOutputBlob(null);
    setReceipt(null);
    if (found.defaultTarget) setTargetFormat(found.defaultTarget);
  };

  const setStage = (idx: number, patch: Partial<PipelineStage>) => {
    setStages((prev) => prev.map((s, i) => (i === idx ? { ...s, ...patch } : s)));
  };

  const addLog = (msg: string) => {
    setLogs((prev) => [...prev, `[${new Date().toLocaleTimeString()}] ${msg}`]);
  };

  const runPipeline = async () => {
    if (!file) {
      onToast('error', 'Choose a file before running the pipeline.');
      return;
    }
    setRunning(true);
    setLogs([]);
    setOutputBlob(null);
    setReceipt(null);
    setStages(activePreset.stages.map((label, idx) => ({ id: `st-${idx}`, label, status: 'idle' })));

    const startedAt = Date.now();
    let stageIdx = 0;

    try {
      // Stage 1: Detect Format
      setStage(stageIdx, { status: 'running' });
      const detected = await detectFileFormat(file);
      const sourceFormat: FileFormat = detected || 'txt';
      setStage(stageIdx, { status: 'completed', detail: sourceFormat.toUpperCase() });
      addLog(`Detected format: ${sourceFormat.toUpperCase()} (${formatFileSize(file.size)})`);
      stageIdx++;

      // Stage 2: Validate Integrity
      setStage(stageIdx, { status: 'running' });
      const validation = await validateUploadFile(file);
      if (!validation.valid) {
        throw new Error(validation.error || 'File validation failed');
      }
      setStage(stageIdx, { status: 'completed', detail: 'Valid' });
      addLog(`Integrity validated for ${file.name}.`);
      stageIdx++;

      // Optional Stage: SHA-256 Fingerprint
      let inputSha256 = '';
      if (activePreset.stages[stageIdx] === 'SHA-256 Fingerprint') {
        setStage(stageIdx, { status: 'running' });
        const buf = await file.arrayBuffer();
        inputSha256 = await sha256HexFromBuffer(buf);
        setStage(stageIdx, { status: 'completed', detail: `${inputSha256.slice(0, 12)}…` });
        addLog(`Input SHA-256: ${inputSha256}`);
        stageIdx++;
      } else {
        inputSha256 = await sha256HexFromBuffer(await file.arrayBuffer());
      }

      // Optional Stage: Convert
      let outputSha256: string | null = null;
      let outputName: string | null = null;
      if (activePreset.converts) {
        setStage(stageIdx, { status: 'running' });
        const effectiveTarget: FileFormat = activePreset.id === 'pdf-archive' ? 'pdf' : targetFormat;
        const conv = await executeFileConversion(file, sourceFormat, effectiveTarget);
        outputSha256 = await sha256HexFromBuffer(await conv.blob.arrayBuffer());
        outputName = conv.fileName;
        setOutputBlob({ blob: conv.blob, filename: conv.fileName });
        setStage(stageIdx, { status: 'completed', detail: conv.fileName });
        addLog(`Converted to ${conv.fileName} (${formatFileSize(conv.blob.size)})`);
        stageIdx++;
      }

      // Final Stage: Issue Receipt
      setStage(stageIdx, { status: 'running' });
      const generatedReceipt = {
        receiptId: `rcpt_${Date.now()}`,
        workflow: activePreset.name,
        executedAt: new Date().toISOString(),
        durationMs: Date.now() - startedAt,
        source: {
          filename: file.name,
          format: sourceFormat,
          sizeBytes: file.size,
          sha256: inputSha256,
        },
        output: outputName
          ? { filename: outputName, format: activePreset.id === 'pdf-archive' ? 'pdf' : targetFormat, sha256: outputSha256 }
          : null,
        verified: true,
      };
      setReceipt(generatedReceipt);
      setStage(stageIdx, { status: 'completed', detail: generatedReceipt.receiptId });
      addLog(`Receipt issued: ${generatedReceipt.receiptId} (${generatedReceipt.durationMs} ms)`);
      onToast('success', `Pipeline completed in ${generatedReceipt.durationMs} ms.`);
    } catch (err: any) {
      setStage(stageIdx, { status: 'error', detail: err?.message || 'Failed' });
      addLog(`ERROR: ${err?.message || 'Pipeline halted.'}`);
      onToast('error', err?.message || 'Workflow execution failed.');
    } finally {
      setRunning(false);
    }
  };

  const handleSaveCloudWorkflow = async () => {
    if (!isOnline) {
      onToast('error', 'Connect to the internet to save workflows to the cloud.');
      return;
    }
    try {
      await apiClient.saveWorkflow({
        name: `${activePreset.name} (${new Date().toLocaleDateString()})`,
        description: activePreset.description,
        steps: activePreset.stages.map((label, idx) => ({ order: idx + 1, label })),
      });
      const updated = await apiClient.listWorkflows().catch(() => cloudWorkflows);
      setCloudWorkflows(updated as CloudWorkflowItem[]);
      onToast('success', 'Workflow saved to cloud.');
    } catch (err: any) {
      onToast('error', err?.message || 'Failed to save workflow.');
    }
  };

  return (
    <div className="space-y-4 pb-6">
      <input
        ref={fileInputRef}
        type="file"
        className="hidden"
        onChange={(e) => {
          const picked = e.target.files?.[0] || null;
          setFile(picked);
          setOutputBlob(null);
          setReceipt(null);
        }}
      />

      <div className="glass-liquid rounded-2xl p-4 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-400 flex items-center gap-1.5">
              <GitBranch className="w-3.5 h-3.5" /> Workflow Pipelines
            </p>
            <h2 className="font-display text-base font-bold mt-0.5">Automated Processing Studio</h2>
          </div>
          {isOnline && (
            <button
              type="button"
              onClick={handleSaveCloudWorkflow}
              aria-label="Save workflow to cloud"
              className="h-9 px-3 rounded-xl glass-crystal text-[11px] font-semibold flex items-center gap-1"
            >
              <Save className="w-3.5 h-3.5" /> Save
            </button>
          )}
        </div>

        <select
          aria-label="Select workflow preset"
          value={presetId}
          onChange={(e) => selectPreset(e.target.value)}
          className="w-full h-10 px-3 rounded-xl glass-crystal text-xs"
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <p className="text-xs text-[var(--text-secondary)]">{activePreset.description}</p>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="flex-1 h-10 rounded-xl glass-crystal text-xs font-semibold flex items-center justify-center gap-1.5"
          >
            <Upload className="w-4 h-4 text-sky-400" />
            <span className="truncate">{file ? file.name : 'Select Input File'}</span>
          </button>
          {activePreset.id === 'audit-convert' && (
            <select
              aria-label="Target output format"
              value={targetFormat}
              onChange={(e) => setTargetFormat(e.target.value as FileFormat)}
              className="h-10 px-2.5 rounded-xl glass-crystal text-xs uppercase"
            >
              {(['pdf', 'txt', 'html', 'md', 'docx', 'csv'] as FileFormat[]).map((f) => (
                <option key={f} value={f}>
                  {f.toUpperCase()}
                </option>
              ))}
            </select>
          )}
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            disabled={running || !file}
            onClick={runPipeline}
            className="flex-1 h-10 rounded-xl glass-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5 disabled:opacity-50"
          >
            <Play className="w-4 h-4" /> {running ? 'Executing…' : 'Run Pipeline'}
          </button>
          <button
            type="button"
            disabled={running}
            onClick={() => selectPreset(presetId)}
            aria-label="Reset pipeline"
            className="w-10 h-10 rounded-xl glass-crystal flex items-center justify-center"
          >
            <RotateCcw className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Pipeline Stages */}
      <div className="space-y-2">
        {stages.map((s, idx) => (
          <div key={s.id} className="glass-card rounded-xl p-3 flex items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              {s.status === 'completed' ? (
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
              ) : s.status === 'error' ? (
                <XCircle className="w-4 h-4 text-rose-400 shrink-0" />
              ) : (
                <ShieldCheck
                  className={`w-4 h-4 shrink-0 ${s.status === 'running' ? 'text-sky-400 animate-pulse' : 'text-[var(--text-muted)]'}`}
                />
              )}
              <span className="font-semibold truncate">
                {idx + 1}. {s.label}
              </span>
            </div>
            <span className="text-[10px] font-mono text-[var(--text-secondary)] truncate max-w-[140px]">
              {s.detail || s.status}
            </span>
          </div>
        ))}
      </div>

      {/* Downloads */}
      {(outputBlob || receipt) && (
        <div className="flex gap-2">
          {outputBlob && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const saved = await saveFileToDevice(outputBlob.blob, outputBlob.filename);
                  onToast('success', `Saved to ${saved.path}`);
                } catch (err: any) {
                  onToast('error', err?.message || 'Save failed.');
                }
              }}
              className="flex-1 h-10 rounded-xl glass-btn-primary text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <Download className="w-4 h-4" /> Save Output
            </button>
          )}
          {receipt && (
            <button
              type="button"
              onClick={async () => {
                try {
                  const blob = new Blob([JSON.stringify(receipt, null, 2)], { type: 'application/json' });
                  const saved = await saveFileToDevice(blob, `${receipt.receiptId}.json`);
                  onToast('success', `Receipt saved to ${saved.path}`);
                } catch (err: any) {
                  onToast('error', err?.message || 'Receipt save failed.');
                }
              }}
              className="flex-1 h-10 rounded-xl glass-card text-xs font-semibold flex items-center justify-center gap-1.5"
            >
              <ShieldCheck className="w-4 h-4 text-emerald-400" /> Save Receipt
            </button>
          )}
        </div>
      )}

      {/* Execution Log */}
      {logs.length > 0 && (
        <div className="glass-card rounded-2xl p-3.5 space-y-1.5">
          <p className="text-[11px] font-semibold flex items-center gap-1.5 text-sky-400">
            <Terminal className="w-3.5 h-3.5" /> Execution Log
          </p>
          <div className="font-mono text-[10px] text-[var(--text-secondary)] space-y-1 max-h-40 overflow-y-auto">
            {logs.map((line, i) => (
              <div key={i} className="break-all">
                {line}
              </div>
            ))}
          </div>
        </div>
      )}

      {cloudWorkflows.length > 0 && (
        <div className="glass-card rounded-2xl p-3.5 space-y-2">
          <p className="text-xs font-semibold flex items-center gap-1.5">
            <Cloud className="w-4 h-4 text-sky-400" /> Saved Cloud Workflows ({cloudWorkflows.length})
          </p>
          {cloudWorkflows.slice(0, 5).map((wf, idx) => (
            <div key={wf.id || idx} className="p-2.5 rounded-xl glass-crystal text-xs">
              <p className="font-semibold">{wf.name}</p>
              {wf.description && <p className="text-[11px] text-[var(--text-secondary)]">{wf.description}</p>}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
