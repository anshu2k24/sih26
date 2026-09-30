// Frontend API client for ORIS Modular OCR, Telemetry & Grounded RAG Assistant
import { getServerUrl } from './serverConfig';

const getBackendUrl = () => {
  return (import.meta.env.VITE_API_BASE_URL || getServerUrl()).replace(/\/$/, '');
};
const BACKEND_URL = getBackendUrl();

export interface DocumentRecord {
  id: string;
  slNo?: number;
  wellId?: string;
  well_id?: string;
  well_name?: string;
  wellName?: string;
  location?: string;
  uploadedAt?: string;
  status?: string;
  remarks?: string;
  depth?: string;
  date?: string;
  solution?: string;
  fileType?: string;
  fileName?: string;
  fileSize?: string;
  fileUrl?: string;
  pageImages?: string[];
  confidence?: number;
  latitude?: number;
  longitude?: number;
  water_depth_m?: number;
  water_depth?: number;
  operator?: string;
  ocrData?: {
    rawText?: string;
    totalWords?: number;
    pages?: number;
    pageDetails?: any[];
    pageImages?: string[];
    parsed_fields?: Record<string, any>;
  };
}

export const fetchDocumentRecords = async (): Promise<DocumentRecord[]> => {
  const resp = await fetch(`${BACKEND_URL}/api/documents`);
  if (!resp.ok) throw new Error(`Backend error: ${resp.status}`);
  return await resp.json();
};

export const parseDocumentWithOcr = async (
  file: File,
  onProgress?: (p: { stage: string; progress: number; message: string }) => void,
  engineMode: 'auto' | 'model' | 'tesseract' = 'auto'
): Promise<DocumentRecord> => {
  if (onProgress) onProgress({ stage: 'uploading', progress: 15, message: 'Preprocessing document pages...' });

  const formData = new FormData();
  formData.append('file', file);
  formData.append('engine_mode', engineMode);

  // Smooth realistic progress ticker while waiting for backend
  let currentPct = 25;
  const progressTimer = setInterval(() => {
    currentPct = Math.min(92, currentPct + Math.floor(Math.random() * 8) + 4);
    if (onProgress) {
      const msg =
        currentPct < 45
          ? 'Rendering pages & contrast normalization...'
          : currentPct < 75
          ? `Extracting telemetry via ${engineMode === 'tesseract' ? 'Tesseract Engine' : engineMode === 'model' ? 'Vision-Language Model' : 'Dual Adaptive Engine'}...`
          : 'Parsing drilling schema & indexing metadata...';
      onProgress({ stage: 'ocr', progress: currentPct, message: msg });
    }
  }, 400);

  try {
    const resp = await fetch(`${BACKEND_URL}/api/ocr/parse`, {
      method: 'POST',
      body: formData,
    });

    clearInterval(progressTimer);

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.detail || `OCR failed (HTTP ${resp.status})`);
    }

    if (onProgress) onProgress({ stage: 'indexing', progress: 95, message: 'Indexing telemetry into ChromaDB vector store...' });
    const result = await resp.json();
    if (onProgress) onProgress({ stage: 'complete', progress: 100, message: 'Document parsed and indexed successfully!' });
    return result;
  } catch (err) {
    clearInterval(progressTimer);
    throw err;
  }
};

export const parseBulkZipOrFiles = async (
  filesOrZip: File[],
  onBatchProgress?: (p: { currentFile: string; index: number; total: number; percentage: number }) => void,
  engineMode: 'auto' | 'model' | 'tesseract' = 'auto'
): Promise<DocumentRecord[]> => {
  const formData = new FormData();
  Array.from(filesOrZip).forEach((f) => formData.append('files', f));
  formData.append('engine_mode', engineMode);

  if (onBatchProgress) {
    onBatchProgress({ currentFile: 'Splitting pages & scheduling batch queue...', index: 1, total: filesOrZip.length, percentage: 15 });
  }

  let pct = 20;
  const timer = setInterval(() => {
    pct = Math.min(90, pct + 7);
    if (onBatchProgress) {
      onBatchProgress({
        currentFile: `Processing batch documents (${engineMode.toUpperCase()})...`,
        index: Math.min(filesOrZip.length, Math.ceil((pct / 100) * filesOrZip.length)),
        total: filesOrZip.length,
        percentage: pct,
      });
    }
  }, 500);

  try {
    const resp = await fetch(`${BACKEND_URL}/api/ocr/parse-bulk`, {
      method: 'POST',
      body: formData,
    });

    clearInterval(timer);

    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.detail || `Bulk OCR failed (HTTP ${resp.status})`);
    }

    if (onBatchProgress) {
      onBatchProgress({ currentFile: 'Indexed into vector store', index: filesOrZip.length, total: filesOrZip.length, percentage: 100 });
    }
    return await resp.json();
  } catch (err) {
    clearInterval(timer);
    throw err;
  }
};

export const getBatchJobStatus = async (jobId: string) => {
  const resp = await fetch(`${BACKEND_URL}/api/ingest/jobs/${jobId}`);
  if (!resp.ok) return null;
  return await resp.json();
};

export const searchTelemetry = async (
  query: string,
  { topK = 5, wellId = null, status = null, hybrid = true }: { topK?: number; wellId?: string | null; status?: string | null; hybrid?: boolean } = {}
) => {
  const params = new URLSearchParams({ q: query, top_k: String(topK), hybrid: String(hybrid) });
  if (wellId) params.append('well_id', wellId);
  if (status) params.append('status', status);

  const resp = await fetch(`${BACKEND_URL}/api/search?${params.toString()}`);
  if (!resp.ok) throw new Error(`Search failed: ${resp.status}`);
  return await resp.json();
};

export const updateDocumentRecord = async (id: string, updatedFields: Record<string, any>): Promise<DocumentRecord> => {
  const resp = await fetch(`${BACKEND_URL}/api/documents/${id}`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(updatedFields),
  });
  if (!resp.ok) throw new Error(`Update failed: ${resp.status}`);
  return await resp.json();
};

export const deleteDocumentRecord = async (id: string): Promise<boolean> => {
  const resp = await fetch(`${BACKEND_URL}/api/documents/${id}`, { method: 'DELETE' });
  return resp.ok;
};

export const rerunDocumentOcr = async (id: string): Promise<DocumentRecord> => {
  const resp = await fetch(`${BACKEND_URL}/api/documents/${id}/rerun-ocr`, {
    method: 'POST',
  });
  if (!resp.ok) {
    const err = await resp.json().catch(() => ({}));
    throw new Error(err.detail || `Re-run OCR failed: ${resp.status}`);
  }
  return await resp.json();
};

export interface RagResponse {
  answer: string;
  sources?: Array<{
    citation_id: string;
    doc_id: string;
    file_name: string;
    page_number: number;
    well_id?: string;
    similarity?: number;
    text_snippet?: string;
  }>;
}

export const queryRagAssistant = async (query: string, wellId: string | null = null): Promise<RagResponse> => {
  const payload: { query: string; wellId?: string } = { query };
  if (wellId) payload.wellId = wellId;

  const resp = await fetch(`${BACKEND_URL}/api/rag/query`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  if (!resp.ok) throw new Error(`RAG Query failed: ${resp.status}`);
  return await resp.json();
};

export const exportMlTrainingDataset = async (format = 'json', currentDocuments: DocumentRecord[] = []): Promise<Blob> => {
  const fmt = format.toLowerCase().trim();
  const resp = await fetch(`${BACKEND_URL}/api/ml/export?format=${fmt}`);
  if (!resp.ok) throw new Error(`Export failed: ${resp.status}`);

  const buffer = await resp.arrayBuffer();
  const mimeType = fmt === 'pdf' ? 'application/pdf' : fmt === 'csv' ? 'text/csv' : 'application/json';
  return new Blob([buffer], { type: mimeType });
};

export const getCloudConfig = async () => {
  try {
    const resp = await fetch(`${BACKEND_URL}/api/config`);
    if (resp.ok) {
      const data = await resp.json();
      return {
        supabaseUrl: data.supabase_url || '',
        isLive: data.supabase_connected || false,
        primaryModel: data.ocr_primary_model || 'nanonets/nanonets-ocr2-3b',
        escalationModel: data.ocr_escalation_model || 'stepfun-ai/GOT-OCR2_0',
        embeddingModel: data.embedding_model || 'all-MiniLM-L6-v2',
        llmProvider: data.llm_provider || 'local',
      };
    }
  } catch (e) {}
  return { supabaseUrl: '', isLive: false };
};

export const clearAllDatabaseRecords = async () => {
  const resp = await fetch(`${BACKEND_URL}/api/documents/clear`, {
    method: 'POST',
  });
  if (!resp.ok) throw new Error(`Failed to clear database: ${resp.status}`);
  return await resp.json();
};

export const sampleQuickPrompts = [
  'What is the measured depth and mud weight for Well W-402-A?',
  'List all wells currently under review or pending sign-off',
  'Summarize the latest formation remarks and mud properties',
  'Are there any gas kicks, lost circulation, or pressure anomalies reported?',
];
