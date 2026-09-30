import React, { useState, useEffect } from 'react';
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Maximize2,
  CheckCircle2,
  Save,
  Download,
  Sparkles,
  FileText,
  Layers,
  Clock,
  Sliders,
  Database,
  ExternalLink,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertCircle,
  Copy,
  Check,
  MapPin,
} from 'lucide-react';
import { updateDocumentRecord, rerunDocumentOcr, type DocumentRecord } from '../../services/ocrApi';
import { useActiveWell } from '../../context/ActiveWellContext';
import { getServerUrl } from '../../services/serverConfig';

interface DocumentViewerModalProps {
  isOpen: boolean;
  document: DocumentRecord | null;
  onClose: () => void;
  onRecordUpdated: (updatedDoc: DocumentRecord) => void;
}

export const DocumentViewerModal: React.FC<DocumentViewerModalProps> = ({
  isOpen,
  document,
  onClose,
  onRecordUpdated,
}) => {
  if (!isOpen || !document) return null;

  const { refreshWells } = useActiveWell();
  const [zoomLevel, setZoomLevel] = useState(100);
  const [currentPage, setCurrentPage] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [viewMode, setViewMode] = useState<'image' | 'pdf'>('image');
  const [activeTab, setActiveTab] = useState<'metadata' | 'raw_ocr' | 'ml_json'>('metadata');
  const [isSaving, setIsSaving] = useState(false);
  const [saveSuccess, setSaveSuccess] = useState<string | null>(null);
  const [copiedText, setCopiedText] = useState(false);
  const [isRerunning, setIsRerunning] = useState(false);
  const [rerunSuccess, setRerunSuccess] = useState<string | null>(null);
  const [rerunError, setRerunError] = useState<string | null>(null);

  // Editable fields for verification and detail edit
  const initialWellId =
    document.wellId ||
    (document as any).well_name ||
    (document as any).wellName ||
    document.ocrData?.parsed_fields?.well_name ||
    document.ocrData?.parsed_fields?.well_id ||
    '';

  const [formData, setFormData] = useState({
    wellId: initialWellId,
    date: document.date || '',
    depth: document.depth || '',
    status: document.status || 'Approved',
    remarks: document.remarks || '',
    solution: document.solution || '',
    location: document.location || '',
    latitude: document.latitude !== undefined && document.latitude !== null ? String(document.latitude) : '',
    longitude: document.longitude !== undefined && document.longitude !== null ? String(document.longitude) : '',
    waterDepth: document.water_depth_m !== undefined && document.water_depth_m !== null
      ? String(document.water_depth_m)
      : (document.water_depth !== undefined && document.water_depth !== null
        ? String(document.water_depth)
        : (document.ocrData?.parsed_fields?.water_depth !== undefined
          ? String(document.ocrData.parsed_fields.water_depth)
          : '')),
    operator: document.operator || document.ocrData?.parsed_fields?.operator || '',
  });

  useEffect(() => {
    if (document) {
      const activeWellId =
        document.wellId ||
        (document as any).well_name ||
        (document as any).wellName ||
        document.ocrData?.parsed_fields?.well_name ||
        document.ocrData?.parsed_fields?.well_id ||
        '';

      setFormData({
        wellId: activeWellId,
        date: document.date || '',
        depth: document.depth || '',
        status: document.status || 'Approved',
        remarks: document.remarks || '',
        solution: document.solution || '',
        location: document.location || '',
        latitude: document.latitude !== undefined && document.latitude !== null ? String(document.latitude) : '',
        longitude: document.longitude !== undefined && document.longitude !== null ? String(document.longitude) : '',
        waterDepth: document.water_depth_m !== undefined && document.water_depth_m !== null
          ? String(document.water_depth_m)
          : (document.water_depth !== undefined && document.water_depth !== null
            ? String(document.water_depth)
            : (document.ocrData?.parsed_fields?.water_depth !== undefined
              ? String(document.ocrData.parsed_fields.water_depth)
              : '')),
        operator: document.operator || document.ocrData?.parsed_fields?.operator || '',
      });
      setCurrentPage(1);
      setRotation(0);
      setZoomLevel(100);
    }
  }, [document]);

  const totalPages =
    document.ocrData?.pages ||
    (document.ocrData?.pageImages ? document.ocrData.pageImages.length : 1) ||
    1;

  const BACKEND_URL = (import.meta.env.VITE_API_BASE_URL || getServerUrl()).replace(/\/$/, '');
  const getFullUrl = (url?: string) => {
    if (!url) return '';
    if (url.startsWith('http://') || url.startsWith('https://')) return url;
    return `${BACKEND_URL}${url.startsWith('/') ? '' : '/'}${url}`;
  };

  const pageImages = document.ocrData?.pageImages || document.pageImages || [];
  const currentImgUrl = pageImages[currentPage - 1]
    ? getFullUrl(pageImages[currentPage - 1])
    : document.fileUrl
      ? getFullUrl(document.fileUrl)
      : '';
  const originalFileUrl = document.fileUrl ? getFullUrl(document.fileUrl) : '';
  const isPdf =
    (document.fileType || '').toUpperCase() === 'PDF' ||
    (document.fileName || '').toLowerCase().endsWith('.pdf');

  const handleSaveChanges = async (verifiedStatus?: string) => {
    setIsSaving(true);
    try {
      const payload: any = { ...formData };
      delete payload.waterDepth;
      if (!payload.wellId || payload.wellId === 'N/A' || payload.wellId.toLowerCase() === 'unknown' || payload.wellId.toLowerCase() === 'unknown well') {
        payload.wellId =
          (document as any).well_name ||
          (document as any).wellName ||
          document.ocrData?.parsed_fields?.well_name ||
          document.ocrData?.parsed_fields?.well_id ||
          payload.wellId;
      }
      if (formData.latitude !== '') {
        const parsed = parseFloat(formData.latitude);
        payload.latitude = !isNaN(parsed) ? parsed : null;
      } else {
        payload.latitude = null;
      }
      if (formData.longitude !== '') {
        const parsed = parseFloat(formData.longitude);
        payload.longitude = !isNaN(parsed) ? parsed : null;
      } else {
        payload.longitude = null;
      }
      if (formData.waterDepth !== '') {
        const parsedWd = parseFloat(formData.waterDepth);
        payload.water_depth_m = !isNaN(parsedWd) ? parsedWd : null;
      } else {
        payload.water_depth_m = null;
      }
      if (formData.operator) {
        payload.operator = formData.operator;
      }
      if (verifiedStatus) {
        payload.status = verifiedStatus;
        setFormData((prev) => ({ ...prev, status: verifiedStatus }));
      }
      const updated = await updateDocumentRecord(document.id, payload);
      if (onRecordUpdated && updated) {
        onRecordUpdated(updated);
      }
      await refreshWells();
      setSaveSuccess(verifiedStatus ? 'Document verified & approved!' : 'Changes saved successfully!');
      setTimeout(() => setSaveSuccess(null), 2500);
    } catch (err) {
      console.error('Failed to update record:', err);
    } finally {
      setIsSaving(false);
    }
  };

  const handleRerunOcr = async () => {
    if (!document || isRerunning) return;
    setIsRerunning(true);
    setRerunError(null);
    setRerunSuccess(null);
    try {
      const updated = await rerunDocumentOcr(document.id);
      if (updated) {
        const rerunWellId =
          updated.wellId ||
          (updated as any).well_name ||
          (updated as any).wellName ||
          updated.ocrData?.parsed_fields?.well_name ||
          updated.ocrData?.parsed_fields?.well_id ||
          '';

        const updatedWd =
          (updated as any).water_depth_m !== undefined && (updated as any).water_depth_m !== null
            ? String((updated as any).water_depth_m)
            : (updated as any).water_depth !== undefined && (updated as any).water_depth !== null
              ? String((updated as any).water_depth)
              : updated.ocrData?.parsed_fields?.water_depth !== undefined
                ? String(updated.ocrData.parsed_fields.water_depth)
                : '';
        const updatedOperator = (updated as any).operator || updated.ocrData?.parsed_fields?.operator || '';

        setFormData({
          wellId: rerunWellId,
          date: updated.date || '',
          depth: updated.depth || '',
          status: updated.status || 'Approved',
          remarks: updated.remarks || '',
          solution: updated.solution || '',
          location: updated.location || '',
          latitude: updated.latitude !== undefined && updated.latitude !== null ? String(updated.latitude) : '',
          longitude: updated.longitude !== undefined && updated.longitude !== null ? String(updated.longitude) : '',
          waterDepth: updatedWd,
          operator: updatedOperator,
        });
        if (onRecordUpdated) {
          onRecordUpdated(updated);
        }
        await refreshWells();
        setRerunSuccess('OCR re-run completed! Details & RAG chunks refreshed.');
        setTimeout(() => setRerunSuccess(null), 3500);
      }
    } catch (err: any) {
      console.error('Failed to re-run OCR:', err);
      setRerunError(err.message || 'Failed to re-run OCR');
      setTimeout(() => setRerunError(null), 4000);
    } finally {
      setIsRerunning(false);
    }
  };

  const handleDownloadSingleMlSample = () => {
    const mlSample = {
      document_id: document.id,
      file_name: document.fileName,
      file_url: document.fileUrl,
      annotations: {
        well_id: formData.wellId,
        location: formData.location,
        depth: formData.depth,
        status: formData.status,
        date: formData.date,
        latitude: formData.latitude,
        longitude: formData.longitude,
        remarks: formData.remarks,
        solution: formData.solution,
      },
      ocr_extraction: document.ocrData,
      ml_task: 'telemetry_entity_extraction_and_classification',
    };

    const blob = new Blob([JSON.stringify(mlSample, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement('a');
    a.href = url;
    a.download = `ML_GroundTruth_${document.wellId || 'DOC'}_${document.id}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleCopyOcrText = () => {
    const text = document.ocrData?.rawText || '';
    navigator.clipboard.writeText(text);
    setCopiedText(true);
    setTimeout(() => setCopiedText(false), 2000);
  };

  const isVerified = (formData.status || '').toLowerCase() === 'approved';

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog document-viewer-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div className="modal-header-title">
            <div className="modal-icon-badge viewer">
              <FileText size={18} />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3>{document.fileName || 'Telemetry Document'}</h3>
                {isVerified ? (
                  <span className="status-badge approved text-[11px] px-2 py-0.5">
                    <ShieldCheck size={12} /> Verified &amp; Approved
                  </span>
                ) : (
                  <span className="status-badge pending text-[11px] px-2 py-0.5">
                    <Clock size={12} /> Verification Pending
                  </span>
                )}
              </div>
              <p className="modal-subtitle">
                ID: {document.id} · Sl.No: #{document.slNo || 1} · Uploaded: {document.uploadedAt}
              </p>
            </div>
          </div>

          <div className="header-actions-group">
            <button
              type="button"
              className="btn-download-raw"
              onClick={handleRerunOcr}
              disabled={isRerunning}
              title="Re-run dual-engine OCR to update extracted details and RAG index without modifying existing files or images"
              style={{
                color: isRerunning ? '#94a3b8' : '#2563eb',
                borderColor: isRerunning ? '#cbd5e1' : '#bfdbfe',
                background: isRerunning ? '#f8fafc' : '#eff6ff',
                cursor: isRerunning ? 'wait' : 'pointer',
              }}
            >
              <RotateCw size={13} className={isRerunning ? 'animate-spin' : ''} />
              <span>{isRerunning ? 'Re-running OCR...' : 'Re-run OCR'}</span>
            </button>
            {originalFileUrl && (
              <a
                href={originalFileUrl}
                target="_blank"
                rel="noreferrer"
                className="btn-download-raw"
                title="Open original file in new tab"
              >
                <ExternalLink size={13} />
                <span>Original File</span>
              </a>
            )}
            <button
              type="button"
              className="btn-download-raw"
              onClick={handleDownloadSingleMlSample}
              title="Export verified sample as ML JSON"
            >
              <Download size={13} />
              <span>Export ML Sample</span>
            </button>
            <button type="button" className="modal-close-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Body (Split screen: Left Document Previewer, Right Detail Editor & Verification) */}
        <div className="modal-body viewer-split-body">
          {/* Left Column: Visual Document Previewer */}
          <div className="viewer-left-col">
            {/* Viewer Toolbar */}
            <div className="viewer-toolbar">
              <div className="toolbar-left">
                {isPdf && (
                  <div className="view-mode-toggle">
                    <button
                      type="button"
                      className={`mode-btn ${viewMode === 'image' ? 'active' : ''}`}
                      onClick={() => setViewMode('image')}
                    >
                      Image Preview
                    </button>
                    <button
                      type="button"
                      className={`mode-btn ${viewMode === 'pdf' ? 'active' : ''}`}
                      onClick={() => setViewMode('pdf')}
                    >
                      Native PDF
                    </button>
                  </div>
                )}
              </div>

              {viewMode === 'image' && (
                <div className="toolbar-center">
                  <button
                    type="button"
                    className="tb-btn"
                    onClick={() => setZoomLevel((z) => Math.max(50, z - 15))}
                    title="Zoom Out"
                  >
                    <ZoomOut size={14} />
                  </button>
                  <span className="zoom-text">{zoomLevel}%</span>
                  <button
                    type="button"
                    className="tb-btn"
                    onClick={() => setZoomLevel((z) => Math.min(250, z + 15))}
                    title="Zoom In"
                  >
                    <ZoomIn size={14} />
                  </button>
                  <div className="tb-divider"></div>
                  <button
                    type="button"
                    className="tb-btn"
                    onClick={() => setRotation((r) => (r + 90) % 360)}
                    title="Rotate Clockwise"
                  >
                    <RotateCw size={14} />
                  </button>
                  <button
                    type="button"
                    className="tb-btn"
                    onClick={() => {
                      setZoomLevel(100);
                      setRotation(0);
                    }}
                    title="Reset Zoom & Rotation"
                  >
                    <Maximize2 size={14} />
                  </button>
                </div>
              )}

              {totalPages > 1 && viewMode === 'image' && (
                <div className="toolbar-right">
                  <button
                    type="button"
                    className="tb-btn"
                    disabled={currentPage <= 1}
                    onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <span className="page-num-text">
                    Page {currentPage} of {totalPages}
                  </span>
                  <button
                    type="button"
                    className="tb-btn"
                    disabled={currentPage >= totalPages}
                    onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              )}
            </div>

            {/* Document Canvas Display */}
            <div className="viewer-canvas-wrap">
              {viewMode === 'pdf' && originalFileUrl ? (
                <iframe
                  src={originalFileUrl}
                  title="PDF Preview"
                  className="pdf-native-frame"
                />
              ) : currentImgUrl ? (
                <div
                  className="image-transform-container"
                  style={{
                    transform: `scale(${zoomLevel / 100}) rotate(${rotation}deg)`,
                    transformOrigin: 'center center',
                    transition: 'transform 0.15s ease-out',
                  }}
                >
                  <img
                    src={currentImgUrl}
                    alt={`Page ${currentPage}`}
                    className="rendered-page-image"
                    onError={(e) => {
                      // If image failed to load, fall back to PDF iframe if available
                      if (isPdf) setViewMode('pdf');
                    }}
                  />
                </div>
              ) : (
                <div className="no-image-fallback">
                  <FileText size={48} className="text-zinc-400 mb-2" />
                  <p className="font-semibold text-zinc-700">Digital Document Text Rendered</p>
                  <p className="text-xs text-zinc-400">View extracted content in the Raw OCR or Metadata tabs.</p>
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Detail Editor & Verification Panel */}
          <div className="viewer-right-col">
            {/* Tab navigation */}
            <div className="panel-tab-strip">
              <button
                type="button"
                className={`panel-tab ${activeTab === 'metadata' ? 'active' : ''}`}
                onClick={() => setActiveTab('metadata')}
              >
                <Sliders size={13} />
                <span>Telemetry &amp; Verification</span>
              </button>
              <button
                type="button"
                className={`panel-tab ${activeTab === 'raw_ocr' ? 'active' : ''}`}
                onClick={() => setActiveTab('raw_ocr')}
              >
                <FileText size={13} />
                <span>Raw OCR Text</span>
              </button>
              <button
                type="button"
                className={`panel-tab ${activeTab === 'ml_json' ? 'active' : ''}`}
                onClick={() => setActiveTab('ml_json')}
              >
                <Database size={13} />
                <span>ML Ground Truth</span>
              </button>
            </div>

            {/* Tab 1: Editable Telemetry & Verification Form */}
            {activeTab === 'metadata' && (
              <div className="metadata-form-panel">
                <div className="verification-banner-strip">
                  <div className="flex items-center gap-2">
                    <ShieldCheck size={16} className={isVerified ? 'text-emerald-500' : 'text-amber-500'} />
                    <span className="text-[12.5px] font-semibold text-zinc-800">
                      {isVerified ? 'Verified Operational Record' : 'Requires Engineer Verification'}
                    </span>
                  </div>
                  <span className="text-[11px] text-zinc-500 font-mono">
                    Score: {Math.round(Number(document.confidence || 0.95) * 100)}%
                  </span>
                </div>

                {saveSuccess && (
                  <div className="save-success-alert flex items-center gap-2 p-2 bg-emerald-50 border border-emerald-200 text-emerald-700 rounded text-xs font-semibold">
                    <CheckCircle2 size={14} />
                    <span>{saveSuccess}</span>
                  </div>
                )}

                {rerunSuccess && (
                  <div className="save-success-alert flex items-center gap-2 p-2 bg-blue-50 border border-blue-200 text-blue-700 rounded text-xs font-semibold">
                    <CheckCircle2 size={14} />
                    <span>{rerunSuccess}</span>
                  </div>
                )}

                {rerunError && (
                  <div className="save-success-alert flex items-center gap-2 p-2 bg-red-50 border border-red-200 text-red-700 rounded text-xs font-semibold">
                    <AlertCircle size={14} />
                    <span>{rerunError}</span>
                  </div>
                )}

                <div className="form-grid-two-col">
                  <div className="field-group">
                    <label className="field-label">Well-ID Identifier</label>
                    <input
                      type="text"
                      className="field-input"
                      value={formData.wellId}
                      onChange={(e) => setFormData({ ...formData, wellId: e.target.value })}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label">Report Date</label>
                    <input
                      type="text"
                      className="field-input"
                      value={formData.date}
                      onChange={(e) => setFormData({ ...formData, date: e.target.value })}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label">Measured Depth (MD)</label>
                    <input
                      type="text"
                      className="field-input font-bold"
                      value={formData.depth}
                      onChange={(e) => setFormData({ ...formData, depth: e.target.value })}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label">Verification Status</label>
                    <select
                      className="field-input select"
                      value={formData.status}
                      onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                    >
                      <option value="Approved">Approved (Verified)</option>
                      <option value="Pending">Pending Review</option>
                      <option value="Under Review">Under Review</option>
                      <option value="Flagged">Flagged / Anomaly</option>
                    </select>
                  </div>

                  <div className="field-group full-width">
                    <label className="field-label">Geological Basin / Field Location</label>
                    <input
                      type="text"
                      className="field-input"
                      value={formData.location}
                      onChange={(e) => setFormData({ ...formData, location: e.target.value })}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label flex items-center gap-1">
                      <MapPin size={11} className="text-blue-500" />
                      <span>Surface Latitude (°N)</span>
                    </label>
                    <input
                      type="text"
                      className="field-input font-mono"
                      placeholder="e.g. 27.4850"
                      value={formData.latitude}
                      onChange={(e) => setFormData({ ...formData, latitude: e.target.value })}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label flex items-center gap-1">
                      <MapPin size={11} className="text-blue-500" />
                      <span>Surface Longitude (°E)</span>
                    </label>
                    <input
                      type="text"
                      className="field-input font-mono"
                      placeholder="e.g. 94.9200"
                      value={formData.longitude}
                      onChange={(e) => setFormData({ ...formData, longitude: e.target.value })}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label">Water Depth (m)</label>
                    <input
                      type="text"
                      className="field-input font-mono"
                      placeholder="e.g. 112.00 (or 0 for Onshore)"
                      value={formData.waterDepth}
                      onChange={(e) => setFormData({ ...formData, waterDepth: e.target.value })}
                    />
                  </div>

                  <div className="field-group">
                    <label className="field-label">Operator / Drilling Co.</label>
                    <input
                      type="text"
                      className="field-input"
                      placeholder="e.g. Oil and Natural Gas Corporation Ltd."
                      value={formData.operator}
                      onChange={(e) => setFormData({ ...formData, operator: e.target.value })}
                    />
                  </div>

                  <div className="field-group full-width">
                    <label className="field-label">Operations Remarks / Formation Lithology</label>
                    <textarea
                      className="field-textarea"
                      rows={3}
                      value={formData.remarks}
                      onChange={(e) => setFormData({ ...formData, remarks: e.target.value })}
                    />
                  </div>

                  <div className="field-group full-width">
                    <label className="field-label">Supervisor Mitigation / Program Solution</label>
                    <textarea
                      className="field-textarea"
                      rows={3}
                      value={formData.solution}
                      onChange={(e) => setFormData({ ...formData, solution: e.target.value })}
                    />
                  </div>
                </div>

                {/* Verification & Save Action Buttons */}
                <div className="form-action-bar flex items-center justify-between pt-3 border-t border-zinc-200">
                  <button
                    type="button"
                    className="btn-verify-approve flex items-center gap-1.5 px-4 py-2 rounded-md bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition-colors cursor-pointer"
                    onClick={() => handleSaveChanges('Approved')}
                    disabled={isSaving}
                  >
                    <ShieldCheck size={14} />
                    <span>Verify &amp; Approve Record</span>
                  </button>

                  <button
                    type="button"
                    className="btn-save-draft flex items-center gap-1.5 px-4 py-2 rounded-md bg-zinc-900 hover:bg-zinc-800 text-white text-xs font-bold transition-colors cursor-pointer"
                    onClick={() => handleSaveChanges()}
                    disabled={isSaving}
                  >
                    <Save size={14} />
                    <span>{isSaving ? 'Saving...' : 'Save Changes'}</span>
                  </button>
                </div>
              </div>
            )}

            {/* Tab 2: Raw OCR Output */}
            {activeTab === 'raw_ocr' && (
              <div className="raw-ocr-panel">
                <div className="raw-ocr-header flex items-center justify-between pb-2 mb-2 border-b border-zinc-200">
                  <span className="text-xs text-zinc-500 font-mono">
                    Total Words: {document.ocrData?.totalWords || document.ocrData?.rawText?.split(/\s+/).length || 0}
                  </span>
                  <button
                    type="button"
                    className="btn-copy-ocr flex items-center gap-1 text-xs text-zinc-600 hover:text-zinc-900"
                    onClick={handleCopyOcrText}
                  >
                    {copiedText ? <Check size={12} className="text-emerald-500" /> : <Copy size={12} />}
                    <span>{copiedText ? 'Copied!' : 'Copy Text'}</span>
                  </button>
                </div>
                <pre className="raw-ocr-code whitespace-pre-wrap font-mono text-xs text-zinc-800 bg-zinc-50 p-3 rounded border border-zinc-200 overflow-y-auto max-h-[460px]">
                  {document.ocrData?.rawText || 'No raw OCR text available for this document.'}
                </pre>
              </div>
            )}

            {/* Tab 3: ML Ground Truth JSON */}
            {activeTab === 'ml_json' && (
              <div className="ml-json-panel">
                <div className="flex items-center justify-between pb-2 mb-2 border-b border-zinc-200">
                  <span className="text-xs text-zinc-500 font-mono">Structured ML Training Payload</span>
                  <button
                    type="button"
                    className="btn-download-raw text-xs flex items-center gap-1"
                    onClick={handleDownloadSingleMlSample}
                  >
                    <Download size={12} />
                    <span>Download JSON</span>
                  </button>
                </div>
                <pre className="ml-json-code font-mono text-xs text-emerald-800 bg-zinc-900 p-3 rounded text-zinc-200 overflow-y-auto max-h-[460px]">
                  {JSON.stringify(
                    {
                      document_id: document.id,
                      file_name: document.fileName,
                      annotations: {
                        well_id: formData.wellId,
                        location: formData.location,
                        depth: formData.depth,
                        status: formData.status,
                        date: formData.date,
                        remarks: formData.remarks,
                        solution: formData.solution,
                      },
                      ocr_extraction: document.ocrData,
                      ml_task: 'telemetry_entity_extraction_and_classification',
                    },
                    null,
                    2
                  )}
                </pre>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
