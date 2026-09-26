import React, { useState, useRef } from 'react';
import {
  X,
  UploadCloud,
  FileText,
  FileArchive,
  CheckCircle2,
  Loader2,
  Sparkles,
  AlertTriangle,
  Layers,
  ArrowRight,
  Cpu,
  Activity,
  Zap,
} from 'lucide-react';
import { parseDocumentWithOcr, parseBulkZipOrFiles, type DocumentRecord } from '../../services/ocrApi';

interface AddReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDocumentAdded: (doc: DocumentRecord) => void;
  onBulkDocumentsAdded: (docs: DocumentRecord[]) => void;
}

export const AddReportModal: React.FC<AddReportModalProps> = ({
  isOpen,
  onClose,
  onDocumentAdded,
  onBulkDocumentsAdded,
}) => {
  const [activeTab, setActiveTab] = useState<'single' | 'bulk'>('single');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [progressState, setProgressState] = useState({ stage: '', progress: 0, message: '' });
  const [parsedResult, setParsedResult] = useState<DocumentRecord | null>(null);
  const [batchStats, setBatchStats] = useState({
    pagesProcessed: 0,
    pagesEscalated: 0,
    pagesFailed: 0,
    queueDepth: 0,
  });
  const [engineMode, setEngineMode] = useState<'auto' | 'tesseract' | 'model'>('tesseract');
  const fileInputRef = useRef<HTMLInputElement>(null);

  if (!isOpen) return null;

  const handleDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFiles(e.dataTransfer.files);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFiles(e.target.files);
    }
  };

  const handleFiles = (fileList: FileList) => {
    const incoming = Array.from(fileList);
    if (activeTab === 'single') {
      setSelectedFiles([incoming[0]]);
    } else {
      setSelectedFiles((prev) => {
        const map = new Map<string, File>();
        for (const f of prev) map.set(f.name, f);
        for (const f of incoming) map.set(f.name, f);
        return Array.from(map.values());
      });
    }
    setParsedResult(null);
  };

  const handleStartParse = async () => {
    if (selectedFiles.length === 0) return;
    setIsProcessing(true);
    setBatchStats({ pagesProcessed: 0, pagesEscalated: 0, pagesFailed: 0, queueDepth: selectedFiles.length });

    try {
      if (activeTab === 'single') {
        const file = selectedFiles[0];
        const result = await parseDocumentWithOcr(
          file,
          (progress) => {
            setProgressState(progress);
          },
          engineMode
        );
        setParsedResult(result);
        const pagesCount = result.ocrData?.pages || 1;
        setBatchStats({
          pagesProcessed: pagesCount,
          pagesEscalated: result.ocrData?.pageDetails?.filter((p: any) => p.escalated)?.length || 0,
          pagesFailed: 0,
          queueDepth: 0,
        });
        onDocumentAdded(result);
      } else {
        // Bulk parsing
        const results = await parseBulkZipOrFiles(
          selectedFiles,
          (batchProgress) => {
            setProgressState({
              stage: 'bulk',
              progress: batchProgress.percentage,
              message: `Processed ${batchProgress.index}/${batchProgress.total} documents...`,
            });
          },
          engineMode
        );
        const totalPages = results.reduce((acc, d) => acc + (d.ocrData?.pages || 1), 0);
        setBatchStats({
          pagesProcessed: totalPages,
          pagesEscalated: 0,
          pagesFailed: 0,
          queueDepth: 0,
        });
        onBulkDocumentsAdded(results);
      }
    } catch (err: any) {
      console.error('Parse error:', err);
      setProgressState({
        stage: 'error',
        progress: 0,
        message: err.message || 'Error occurred during OCR document parsing',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleReset = () => {
    setSelectedFiles([]);
    setParsedResult(null);
    setProgressState({ stage: '', progress: 0, message: '' });
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog add-report-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div className="modal-header-title">
            <div className="modal-icon-badge upload">
              <UploadCloud size={18} />
            </div>
            <div>
              <h3>Add Daily Drilling Reports (DDR)</h3>
              <p className="modal-subtitle">Direct intake to Supabase Storage &amp; Adaptive OCR Pipeline</p>
            </div>
          </div>
          <button type="button" className="modal-close-btn" onClick={onClose}>
            <X size={16} />
          </button>
        </div>

        {/* Tab switcher: Single vs Bulk */}
        <div className="upload-tab-switcher">
          <button
            type="button"
            className={`tab-btn ${activeTab === 'single' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('single');
              handleReset();
            }}
          >
            <FileText size={15} />
            <span>Single Document Intake</span>
          </button>
          <button
            type="button"
            className={`tab-btn ${activeTab === 'bulk' ? 'active' : ''}`}
            onClick={() => {
              setActiveTab('bulk');
              handleReset();
            }}
          >
            <FileArchive size={15} />
            <span>Bulk ZIP / Multi-File Ingestion</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="modal-body">
          {/* Engine Selector */}
          <div className="mb-4 bg-zinc-50 border border-zinc-200 rounded-lg p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold text-zinc-700 flex items-center gap-1.5">
                <Cpu size={14} className="text-blue-600" />
                OCR Engine Mode
              </span>
              <span className="text-[11px] text-zinc-500 font-medium">Automatic backup failover enabled</span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                className={`flex flex-col items-center justify-center p-2 rounded-md border text-xs transition cursor-pointer ${
                  engineMode === 'tesseract'
                    ? 'border-blue-600 bg-blue-50/70 text-blue-900 font-semibold shadow-xs'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100'
                }`}
                onClick={() => setEngineMode('tesseract')}
              >
                <div className="flex items-center gap-1 font-medium">
                  <Zap size={13} className={engineMode === 'tesseract' ? 'text-blue-600' : 'text-zinc-400'} />
                  <span>Tesseract (Fast)</span>
                </div>
                <span className="text-[10px] text-zinc-500 mt-0.5">High Speed · Model backup</span>
              </button>

              <button
                type="button"
                className={`flex flex-col items-center justify-center p-2 rounded-md border text-xs transition cursor-pointer ${
                  engineMode === 'model'
                    ? 'border-blue-600 bg-blue-50/70 text-blue-900 font-semibold shadow-xs'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100'
                }`}
                onClick={() => setEngineMode('model')}
              >
                <div className="flex items-center gap-1 font-medium">
                  <Sparkles size={13} className={engineMode === 'model' ? 'text-blue-600' : 'text-zinc-400'} />
                  <span>Vision Model</span>
                </div>
                <span className="text-[10px] text-zinc-500 mt-0.5">Neural VLM · Tesseract backup</span>
              </button>

              <button
                type="button"
                className={`flex flex-col items-center justify-center p-2 rounded-md border text-xs transition cursor-pointer ${
                  engineMode === 'auto'
                    ? 'border-blue-600 bg-blue-50/70 text-blue-900 font-semibold shadow-xs'
                    : 'border-zinc-200 bg-white text-zinc-600 hover:bg-zinc-100'
                }`}
                onClick={() => setEngineMode('auto')}
              >
                <div className="flex items-center gap-1 font-medium">
                  <Activity size={13} className={engineMode === 'auto' ? 'text-blue-600' : 'text-zinc-400'} />
                  <span>Auto Adaptive</span>
                </div>
                <span className="text-[10px] text-zinc-500 mt-0.5">Dual-Engine Dynamic</span>
              </button>
            </div>
          </div>
          {/* Dropzone */}
          <div
            className={`dropzone-container ${isDragging ? 'dragging' : ''} ${selectedFiles.length > 0 ? 'has-files' : ''}`}
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              type="file"
              ref={fileInputRef}
              onChange={handleFileInputChange}
              multiple={activeTab === 'bulk'}
              accept=".pdf,.jpg,.jpeg,.png,.tiff,.tif,.zip"
              style={{ display: 'none' }}
            />
            <div className="dropzone-inner">
              <div className="dropzone-icon-circle">
                {activeTab === 'single' ? <FileText size={24} /> : <FileArchive size={24} />}
              </div>
              <p className="dropzone-main-text">
                {activeTab === 'single'
                  ? 'Drag & drop a Daily Drilling Report (PDF, JPEG, PNG, TIFF)'
                  : 'Drag & drop a ZIP archive or multiple PDF/image reports'}
              </p>
              <p className="dropzone-sub-text">Direct Supabase Cloud Storage · No offline disk storage</p>
              <button
                type="button"
                className="btn-browse-files"
                onClick={(e) => {
                  e.stopPropagation();
                  fileInputRef.current?.click();
                }}
              >
                Browse Files
              </button>
            </div>
          </div>

          {/* Selected File(s) list */}
          {selectedFiles.length > 0 && (
            <div className="selected-files-list">
              <div className="files-list-header">
                <span>Selected Files ({selectedFiles.length})</span>
                {!isProcessing && (
                  <button type="button" className="btn-clear-files" onClick={handleReset}>
                    Clear All
                  </button>
                )}
              </div>
              <div className="files-chips-wrap">
                {selectedFiles.map((f, i) => (
                  <div key={i} className="file-chip">
                    <FileText size={13} />
                    <span className="file-chip-name">{f.name}</span>
                    <span className="file-chip-size">({(f.size / (1024 * 1024)).toFixed(2)} MB)</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Progress / Status feedback */}
          {isProcessing && (
            <div className="processing-progress-card">
              <div className="progress-top-row">
                <div className="flex items-center gap-2">
                  <Loader2 size={16} className="animate-spin text-red-500" />
                  <span className="progress-status-msg">{progressState.message}</span>
                </div>
                <span className="progress-pct">{progressState.progress}%</span>
              </div>
              <div className="progress-track">
                <div className="progress-fill" style={{ width: `${progressState.progress}%` }}></div>
              </div>
            </div>
          )}

          {/* Parsed Result Highlights */}
          {parsedResult && !isProcessing && (
            <div className="parsed-result-summary-card">
              <div className="result-header">
                <div className="flex items-center gap-2">
                  <CheckCircle2 size={18} className="text-emerald-500" />
                  <span className="result-title">Ingestion &amp; Vector Indexing Succeeded!</span>
                </div>
                <span className="result-badge-confidence">
                  {(Number(parsedResult.confidence || 0.95) * 100).toFixed(0)}% Confidence
                </span>
              </div>

              <div className="result-fields-grid">
                <div className="result-field">
                  <span className="field-key">Well-ID:</span>
                  <span className="field-val highlight">{parsedResult.wellId}</span>
                </div>
                <div className="result-field">
                  <span className="field-key">Depth:</span>
                  <span className="field-val">{parsedResult.depth}</span>
                </div>
                <div className="result-field">
                  <span className="field-key">Location:</span>
                  <span className="field-val">{parsedResult.location}</span>
                </div>
                <div className="result-field">
                  <span className="field-key">Status:</span>
                  <span className="field-val">{parsedResult.status}</span>
                </div>
                <div className="result-field full-width">
                  <span className="field-key">Remarks:</span>
                  <span className="field-val">{parsedResult.remarks}</span>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>
            {parsedResult ? 'Done' : 'Cancel'}
          </button>
          {!parsedResult && (
            <button
              type="button"
              className="btn-primary"
              onClick={handleStartParse}
              disabled={selectedFiles.length === 0 || isProcessing}
            >
              {isProcessing ? (
                <>
                  <Loader2 size={15} className="animate-spin" />
                  <span>Processing OCR...</span>
                </>
              ) : (
                <>
                  <Zap size={15} />
                  <span>Parse &amp; Ingest {activeTab === 'single' ? 'Document' : 'Batch'}</span>
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
};
