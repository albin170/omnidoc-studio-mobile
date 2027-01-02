import { apiClient } from './apiClient';
import { saveFileToDevice } from './nativeBridge';

export interface DiagramNode {
  id: string;
  label: string;
  kind: 'start' | 'process' | 'decision' | 'store' | 'output';
}

export interface DiagramEdge {
  source: string;
  target: string;
  label: string;
}

export interface DiagramSpec {
  id: string;
  figure_number: number;
  title: string;
  diagram_type: string;
  caption: string;
  target_chapter_index: number;
  nodes: DiagramNode[];
  edges: DiagramEdge[];
  mermaid_source: string;
}

export interface ChapterSpec {
  index: number;
  title: string;
  summary: string;
  paragraphs: string[];
  examples: string[];
  key_points: string[];
  page_number: number;
}

export interface ComparisonTableSpec {
  title: string;
  headers: string[];
  rows: string[][];
}

export interface StructuredDocument {
  title: string;
  subtitle: string;
  topic: string;
  document_type: string;
  language: string;
  writing_style: string;
  target_audience: string;
  academic_level: string;
  abstract: string;
  introduction: string;
  chapters: ChapterSpec[];
  tables: ComparisonTableSpec[];
  diagrams: DiagramSpec[];
  advantages: string[];
  limitations: string[];
  applications: string[];
  conclusion: string;
  references: string[];
}

export interface AiPdfDocument {
  id: string;
  title: string;
  topic: string;
  document_type: string;
  language: string;
  writing_style: string;
  target_audience: string;
  academic_level: string;
  current_version: number;
  latest_page_count: number;
  status: string;
  structure: StructuredDocument;
  created_at: string;
  updated_at: string;
}

export interface ProposedChange {
  id: string;
  scope: string;
  change_type: string;
  title: string;
  original_text: string;
  proposed_text: string;
  rationale: string;
  is_factual_risk: boolean;
}

export interface AiPdfOperation {
  id: string;
  operation_type: string;
  prompt: string;
  status: string;
  provider: string;
  model: string;
  proposed_changes: ProposedChange[];
}

export interface CorrectionFinding {
  id: string;
  category: string;
  location: string;
  original_text: string;
  suggested_text: string;
  explanation: string;
  is_factual_caution: boolean;
}

export interface CorrectionScanResponse {
  operation_id: string;
  findings: CorrectionFinding[];
  quality_score: number;
  summary: string;
}

export interface AskDocumentResponse {
  question: string;
  grounded: boolean;
  answer: string;
  citations: Array<{
    page_number: number;
    chapter_title: string;
    excerpt: string;
    relevance_score: number;
  }>;
  provider: string;
  model: string;
}

export interface AiPdfVersion {
  id: string;
  version_number: number;
  change_summary: string;
  change_source: string;
  rendered_page_count: number;
  content_hash_sha256: string;
  created_at: string;
}

export interface AiPdfWorkflowRun {
  id: string;
  workflow_type: string;
  status: string;
  steps: Array<Record<string, any>>;
  output_document_ids: string[];
  error_message?: string | null;
  created_at: string;
}

function authHeaders(): Record<string, string> {
  const token = apiClient.getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

async function reqJson<T>(path: string, init: RequestInit = {}): Promise<T> {
  const base = apiClient.getBaseUrl();
  const res = await fetch(`${base}/ai-pdf${path}`, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...authHeaders(),
      ...(init.headers || {}),
    },
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
    const detail = typeof err.detail === 'string' ? err.detail : err.detail?.message || `HTTP ${res.status}`;
    throw new Error(detail);
  }
  return res.json();
}

export const aiPdfService = {
  listDocuments: () => reqJson<AiPdfDocument[]>('/documents'),
  generate: (payload: {
    topic: string;
    instructions?: string;
    document_type?: string;
    target_audience?: string;
    language?: string;
    writing_style?: string;
    academic_level?: string;
    desired_pages?: number;
    chapter_count?: number;
    include_diagrams?: boolean;
    include_tables?: boolean;
    include_references?: boolean;
  }) => reqJson<AiPdfDocument>('/generate', { method: 'POST', body: JSON.stringify(payload) }),
  uploadPdf: async (file: File): Promise<AiPdfDocument> => {
    const form = new FormData();
    form.append('file', file);
    const res = await fetch(`${apiClient.getBaseUrl()}/ai-pdf/upload`, {
      method: 'POST',
      headers: authHeaders(),
      body: form,
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: `HTTP ${res.status}` }));
      throw new Error(err.detail || `Upload failed (${res.status})`);
    }
    return res.json();
  },
  regenerateChapter: (docId: string, chapterIndex: number, instructions = '') =>
    reqJson<AiPdfDocument>(`/documents/${encodeURIComponent(docId)}/regenerate-chapter`, {
      method: 'POST',
      body: JSON.stringify({ chapter_index: chapterIndex, instructions }),
    }),
  proposeChatEdit: (docId: string, instruction: string, targetChapterIndex?: number) =>
    reqJson<AiPdfOperation>(`/documents/${encodeURIComponent(docId)}/chat-edit`, {
      method: 'POST',
      body: JSON.stringify({ instruction, target_chapter_index: targetChapterIndex }),
    }),
  applyOperation: (docId: string, opId: string, acceptedIds: string[]) =>
    reqJson<AiPdfDocument>(`/documents/${encodeURIComponent(docId)}/operations/${encodeURIComponent(opId)}/apply`, {
      method: 'POST',
      body: JSON.stringify({ accepted_change_ids: acceptedIds }),
    }),
  scanCorrections: (docId: string) =>
    reqJson<CorrectionScanResponse>(`/documents/${encodeURIComponent(docId)}/correct`, { method: 'POST' }),
  expandSection: (docId: string, chapterIndex: number, topicFocus: string, includeDiagram: boolean) =>
    reqJson<AiPdfDocument>(`/documents/${encodeURIComponent(docId)}/expand`, {
      method: 'POST',
      body: JSON.stringify({
        chapter_index: chapterIndex,
        topic_focus: topicFocus,
        include_diagram: includeDiagram,
        include_examples: true,
        include_table: true,
      }),
    }),
  askQuestion: (docId: string, question: string) =>
    reqJson<AskDocumentResponse>(`/documents/${encodeURIComponent(docId)}/ask`, {
      method: 'POST',
      body: JSON.stringify({ question }),
    }),
  insertDiagram: (docId: string, topic: string, diagramType: string, targetChapterIndex: number) =>
    reqJson<AiPdfDocument>(`/documents/${encodeURIComponent(docId)}/diagrams`, {
      method: 'POST',
      body: JSON.stringify({
        topic,
        diagram_type: diagramType,
        target_chapter_index: targetChapterIndex,
      }),
    }),
  listVersions: (docId: string) => reqJson<AiPdfVersion[]>(`/documents/${encodeURIComponent(docId)}/versions`),
  restoreVersion: (docId: string, versionNumber: number) =>
    reqJson<AiPdfDocument>(`/documents/${encodeURIComponent(docId)}/versions/${versionNumber}/restore`, {
      method: 'POST',
    }),
  exportDocument: async (docId: string, format: 'pdf' | 'docx' | 'pptx', title: string) => {
    const res = await fetch(
      `${apiClient.getBaseUrl()}/ai-pdf/documents/${encodeURIComponent(docId)}/export?format=${format}`,
      { headers: authHeaders() }
    );
    if (!res.ok) {
      throw new Error(`Export failed (${res.status})`);
    }
    const blob = await res.blob();
    const safeName = title.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 60) || 'auron_ai_doc';
    return saveFileToDevice(blob, `${safeName}.${format}`);
  },
  runWorkflow: (payload: { workflow_type: string; topic?: string; document_ids?: string[]; instructions?: string }) =>
    reqJson<AiPdfWorkflowRun>('/workflows/run', { method: 'POST', body: JSON.stringify(payload) }),
  listWorkflows: () => reqJson<AiPdfWorkflowRun[]>('/workflows'),
};
