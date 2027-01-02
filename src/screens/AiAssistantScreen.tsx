import React, { useEffect, useState } from 'react';
import { Bot, Clock, Cpu, FileText, Send, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { apiClient } from '../services/apiClient';
import { offlineStore } from '../services/offlineStore';
import { AgentHistoryItem, AgentInfoItem, AgentProviderInfo, BackendDocument, MobileSubView } from '../types';

export const AiAssistantScreen: React.FC<{
  onOpenSubView?: (view: MobileSubView) => void;
  onToast: (type: 'info' | 'success' | 'error', message: string) => void;
}> = ({ onOpenSubView, onToast }) => {
  const { isOnline } = useAuth();
  const [section, setSection] = useState<'chat' | 'agents' | 'history'>('chat');
  const [docs, setDocs] = useState<BackendDocument[]>([]);
  const [selectedDocId, setSelectedDocId] = useState('');
  const [mode, setMode] = useState<'rag' | 'single' | 'multi' | 'autonomous'>('rag');
  const [prompt, setPrompt] = useState('');
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<Array<{ role: 'user' | 'assistant'; text: string }>>([]);

  const [agents, setAgents] = useState<AgentInfoItem[]>([]);
  const [providers, setProviders] = useState<AgentProviderInfo[]>([]);
  const [providerConfigured, setProviderConfigured] = useState(false);
  const [history, setHistory] = useState<AgentHistoryItem[]>([]);

  useEffect(() => {
    offlineStore.getCachedDocuments().then((d) => {
      setDocs(d);
      if (d[0]) setSelectedDocId(d[0].id);
    });
    if (isOnline) {
      apiClient
        .listDocuments()
        .then((d) => {
          setDocs(d);
          if (d[0]) setSelectedDocId((prev) => prev || d[0].id);
        })
        .catch(() => {});
    }
  }, [isOnline]);

  useEffect(() => {
    if (!isOnline) return;
    if (section === 'agents') {
      apiClient.listAgents().then((r) => setAgents(r as AgentInfoItem[])).catch(() => {});
      apiClient
        .getAgentProviders()
        .then((res) => {
          setProviderConfigured(res.provider_configured);
          setProviders(res.providers as AgentProviderInfo[]);
        })
        .catch(() => {});
    } else if (section === 'history') {
      apiClient.getAgentHistory().then((r) => setHistory(r as AgentHistoryItem[])).catch(() => {});
    }
  }, [isOnline, section]);

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!prompt.trim()) return;
    if (!isOnline) {
      onToast('error', 'AI querying requires connectivity to the AURON backend.');
      return;
    }
    const q = prompt.trim();
    setPrompt('');
    setMessages((prev) => [...prev, { role: 'user', text: q }]);
    setBusy(true);
    try {
      if (mode === 'rag') {
        if (selectedDocId) {
          await apiClient.indexDocumentRag(selectedDocId).catch(() => {});
        }
        const res = await apiClient.queryRag(q, selectedDocId ? [selectedDocId] : []);
        const citationsText =
          Array.isArray(res.citations) && res.citations.length > 0
            ? `\n\nSources: ${res.citations.map((c: any) => c.filename || c.document_id).join(', ')}`
            : '';
        setMessages((prev) => [
          ...prev,
          { role: 'assistant', text: `${res.answer || 'No answer returned.'}${citationsText}` },
        ]);
      } else {
        const res = await apiClient.executeMultiAgentTask({
          prompt: q,
          mode,
          document_ids: selectedDocId ? [selectedDocId] : [],
        });
        const reply = res.summary || res.final_output || res.output || JSON.stringify(res, null, 2);
        setMessages((prev) => [...prev, { role: 'assistant', text: String(reply) }]);
      }
    } catch (err: any) {
      const msg = err?.message || 'AI request failed';
      onToast('error', msg);
      setMessages((prev) => [...prev, { role: 'assistant', text: `Error: ${msg}` }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-3 pb-4">
      <div className="grid grid-cols-3 gap-1 p-1 rounded-xl glass-card text-xs font-semibold">
        {(
          [
            ['chat', 'Chat'],
            ['agents', 'Agents'],
            ['history', 'History'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            onClick={() => setSection(id)}
            className={`py-2 rounded-lg ${section === id ? 'glass-btn-primary' : 'text-[var(--text-secondary)]'}`}
          >
            {label}
          </button>
        ))}
      </div>

      {onOpenSubView && (
        <button
          type="button"
          onClick={() => onOpenSubView('ai_pdf_studio')}
          className="w-full h-10 rounded-xl glass-crystal text-xs font-semibold text-sky-300 flex items-center justify-center gap-1.5"
        >
          <FileText className="w-4 h-4" /> Open AI PDF Studio (Generate &amp; Chat-Edit)
        </button>
      )}

      {section === 'chat' && (
        <>
          <div className="glass-card rounded-2xl p-3 space-y-2.5">
            <div className="grid grid-cols-4 gap-1 bg-black/25 p-1 rounded-xl text-[10px] font-semibold">
              {(
                [
                  ['rag', 'RAG Q&A'],
                  ['single', 'Single'],
                  ['multi', 'Multi'],
                  ['autonomous', 'Auto'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setMode(id)}
                  className={`py-2 rounded-lg ${mode === id ? 'bg-sky-600 text-white' : 'text-[var(--text-secondary)]'}`}
                >
                  {label}
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="ai-doc-select" className="sr-only">
                Target document
              </label>
              <select
                id="ai-doc-select"
                name="targetDocument"
                value={selectedDocId}
                onChange={(e) => setSelectedDocId(e.target.value)}
                className="w-full h-10 px-3 rounded-xl glass-crystal text-xs"
              >
                <option value="">All Vault Documents</option>
                {docs.map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.filename}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="space-y-2.5 min-h-[220px]">
            {messages.length === 0 ? (
              <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
                <Sparkles className="w-7 h-7 mx-auto mb-2 text-sky-400" />
                Ask a question about your uploaded documents or execute Single, Multi, or Autonomous AURON agents.
              </div>
            ) : (
              messages.map((m, idx) => (
                <div
                  key={idx}
                  className={`p-3 rounded-2xl text-xs whitespace-pre-wrap leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-sky-600 text-white ml-8'
                      : 'glass-card mr-4'
                  }`}
                >
                  {m.role === 'assistant' && <Bot className="w-3.5 h-3.5 text-sky-400 mb-1" />}
                  {m.text}
                </div>
              ))
            )}
          </div>

          <form onSubmit={handleSend} className="flex gap-2">
            <label htmlFor="ai-prompt-input" className="sr-only">
              Prompt
            </label>
            <input
              id="ai-prompt-input"
              name="prompt"
              type="text"
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder={mode === 'rag' ? 'Ask about this document...' : `Give ${mode} agent an objective...`}
              className="flex-1 h-11 px-3.5 rounded-xl glass-card text-sm focus:outline-none focus:ring-1 focus:ring-sky-500/60"
            />
            <button
              type="submit"
              disabled={busy || !prompt.trim()}
              aria-label="Send prompt"
              className="w-11 h-11 rounded-xl glass-btn-primary flex items-center justify-center disabled:opacity-50"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </>
      )}

      {section === 'agents' && (
        <div className="space-y-3">
          <div className="glass-card rounded-2xl p-3.5 space-y-2 text-xs">
            <p className="font-bold flex items-center gap-1.5 text-sky-400">
              <Cpu className="w-4 h-4" /> Configured AI Providers ({providerConfigured ? 'Active' : 'Fallback'})
            </p>
            {providers.length === 0 ? (
              <p className="text-[var(--text-secondary)]">No external providers reported.</p>
            ) : (
              providers.map((p, idx) => (
                <div key={p.id || idx} className="p-2.5 rounded-xl glass-crystal flex items-center justify-between">
                  <span className="font-semibold">{p.name || p.id}</span>
                  <span className={`text-[10px] font-bold ${p.configured ? 'text-emerald-400' : 'text-[var(--text-muted)]'}`}>
                    {p.configured ? 'Configured' : 'Unavailable'}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="space-y-2">
            {agents.length === 0 ? (
              <div className="glass-card rounded-2xl p-5 text-center text-xs text-[var(--text-secondary)]">
                No agents loaded yet.
              </div>
            ) : (
              agents.map((a) => (
                <div key={a.id} className="glass-card rounded-2xl p-3.5 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="font-bold">{a.name}</span>
                    <span className="text-[10px] uppercase text-sky-400">{a.role || 'Agent'}</span>
                  </div>
                  {a.description && <p className="text-[11px] text-[var(--text-secondary)]">{a.description}</p>}
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {section === 'history' && (
        <div className="space-y-2">
          {history.length === 0 ? (
            <div className="glass-card rounded-2xl p-6 text-center text-xs text-[var(--text-secondary)]">
              <Clock className="w-6 h-6 mx-auto mb-1.5 text-[var(--text-muted)]" />
              No agent run history yet.
            </div>
          ) : (
            history.map((h, idx) => (
              <div key={h.id || h.run_id || idx} className="glass-card rounded-2xl p-3.5 space-y-1 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold truncate">{h.prompt || 'Agent Task'}</span>
                  <span className="text-[10px] uppercase text-sky-400 shrink-0">{h.status || h.mode || 'done'}</span>
                </div>
                {h.summary && <p className="text-[11px] text-[var(--text-secondary)]">{h.summary}</p>}
              </div>
            ))
          )}
        </div>
      )}
    </div>
  );
};
