import React, { useState, useEffect, useMemo } from 'react';
import { useLocation } from 'react-router-dom';
import {
  Search,
  SlidersHorizontal,
  Plus,
  Eye,
  FileText,
  Download,
  AlertCircle,
  Clock,
  CheckCircle2,
  HelpCircle,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Database,
  RefreshCw,
  ShieldCheck,
  Zap,
  MapPin,
} from 'lucide-react';
import {
  fetchDocumentRecords,
  exportMlTrainingDataset,
  type DocumentRecord,
} from '../services/ocrApi';
import { useActiveWell } from '../context/ActiveWellContext';
import { AddReportModal } from '../components/documents/AddReportModal';
import { SortFilterModal, type SortConfig, type FilterConfig } from '../components/documents/SortFilterModal';
import { DocumentViewerModal } from '../components/documents/DocumentViewerModal';
import '../styles/ocr-components.css';

const ITEMS_PER_PAGE = 25;

export const DocumentsPage: React.FC = () => {
  const { refreshWells } = useActiveWell();
  const [documents, setDocuments] = useState<DocumentRecord[]>([]);
  const [isLoading, setIsLoading] = useState<boolean>(true);

  // Search & Filter state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortConfig, setSortConfig] = useState<SortConfig>({ field: 'slNo', direction: 'asc' });
  const [filterConfig, setFilterConfig] = useState<FilterConfig>({
    statuses: [],
    fileTypes: [],
    location: '',
  });

  // Modal states
  const [isAddModalOpen, setIsAddModalOpen] = useState<boolean>(false);
  const [isViewerModalOpen, setIsViewerModalOpen] = useState<boolean>(false);
  const [selectedDocument, setSelectedDocument] = useState<DocumentRecord | null>(null);
  const [isSortFilterOpen, setIsSortFilterOpen] = useState<boolean>(false);
  const [exportDropdownOpen, setExportDropdownOpen] = useState<boolean>(false);
  const [currentPage, setCurrentPage] = useState<number>(1);

  const location = useLocation();

  // Handle opening document from citation navigation
  useEffect(() => {
    const state = location.state as { openDocId?: string } | null;
    if (state?.openDocId && documents.length > 0) {
      const doc = documents.find((d) => d.id === state.openDocId);
      if (doc) {
        setSelectedDocument(doc);
        setIsViewerModalOpen(true);
      }
    }
  }, [location.state, documents]);

  // Initial load from backend
  useEffect(() => {
    loadDocuments();
  }, []);

  const loadDocuments = async () => {
    setIsLoading(true);
    try {
      const records = await fetchDocumentRecords();
      setDocuments(records || []);
    } catch (err) {
      console.error('Failed to load document records:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const handleDocumentAdded = (newDoc: DocumentRecord) => {
    if (!newDoc) return;
    setDocuments((prev) => [
      newDoc,
      ...prev.filter((d) => d.id !== newDoc.id && d.fileName !== newDoc.fileName),
    ]);
    refreshWells();
  };

  const handleBulkDocumentsAdded = (newDocs: DocumentRecord[]) => {
    if (!newDocs || newDocs.length === 0) return;
    setDocuments((prev) => {
      const incomingNames = new Set(newDocs.map((d) => d.fileName));
      const incomingIds = new Set(newDocs.map((d) => d.id));
      const filtered = prev.filter(
        (d) => !incomingNames.has(d.fileName) && !incomingIds.has(d.id)
      );
      return [...newDocs, ...filtered];
    });
    refreshWells();
  };

  const handleRecordUpdated = (updatedDoc: DocumentRecord) => {
    setDocuments((prev) => prev.map((d) => (d.id === updatedDoc.id ? updatedDoc : d)));
    setSelectedDocument(updatedDoc);
    refreshWells();
  };

  const handleOpenViewer = (doc: DocumentRecord) => {
    setSelectedDocument(doc);
    setIsViewerModalOpen(true);
  };

  const handleOpenViewerFromCitation = (docId: string) => {
    const target = documents.find((d) => d.id === docId);
    if (target) {
      setSelectedDocument(target);
      setIsViewerModalOpen(true);
    }
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSortConfig({ field: 'slNo', direction: 'asc' });
    setFilterConfig({ statuses: [], fileTypes: [], location: '' });
  };

  const handleExportDataset = async (format = 'json') => {
    setExportDropdownOpen(false);
    try {
      const blob = await exportMlTrainingDataset(format, filteredAndSortedDocs);
      const url = window.URL.createObjectURL(blob);
      const a = window.document.createElement('a');
      a.href = url;
      const ext = format.toLowerCase() === 'pdf' ? 'pdf' : format.toLowerCase() === 'csv' ? 'csv' : 'json';
      a.download = `ORIS_Telemetry_Report_${new Date().toISOString().split('T')[0]}.${ext}`;
      a.click();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export error:', err);
    }
  };

  // Distinct locations for filter dropdown
  const availableLocations = useMemo(() => {
    const locs = new Set(documents.map((d) => d.location).filter(Boolean) as string[]);
    return Array.from(locs);
  }, [documents]);

  // Active filter count badge
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filterConfig.statuses.length > 0) count += filterConfig.statuses.length;
    if (filterConfig.fileTypes.length > 0) count += filterConfig.fileTypes.length;
    if (filterConfig.location) count += 1;
    if (sortConfig.field !== 'slNo') count += 1;
    return count;
  }, [filterConfig, sortConfig]);

  // Filter and Sort Pipeline
  const filteredAndSortedDocs = useMemo(() => {
    let result = [...documents];

    // 1. Text Search across Well-ID, Location, Remarks, Solution, FileName
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      result = result.filter(
        (d) =>
          d.wellId?.toLowerCase().includes(q) ||
          d.location?.toLowerCase().includes(q) ||
          d.remarks?.toLowerCase().includes(q) ||
          d.status?.toLowerCase().includes(q) ||
          d.solution?.toLowerCase().includes(q) ||
          d.fileName?.toLowerCase().includes(q)
      );
    }

    // 2. Filter by Statuses
    if (filterConfig.statuses.length > 0) {
      result = result.filter((d) => d.status && filterConfig.statuses.includes(d.status));
    }

    // 3. Filter by File Types
    if (filterConfig.fileTypes.length > 0) {
      result = result.filter((d) => filterConfig.fileTypes.includes((d.fileType || '').toUpperCase()));
    }

    // 4. Filter by Location
    if (filterConfig.location) {
      result = result.filter((d) => d.location === filterConfig.location);
    }

    // 5. Sort Pipeline
    result.sort((a, b) => {
      let valA: any = a[sortConfig.field as keyof DocumentRecord];
      let valB: any = b[sortConfig.field as keyof DocumentRecord];

      if (sortConfig.field === 'slNo') {
        valA = Number(valA) || 0;
        valB = Number(valB) || 0;
      } else if (sortConfig.field === 'depth') {
        valA = parseFloat(String(valA || '').replace(/[^0-9.]/g, '')) || 0;
        valB = parseFloat(String(valB || '').replace(/[^0-9.]/g, '')) || 0;
      } else if (typeof valA === 'string') {
        valA = valA.toLowerCase();
        valB = String(valB || '').toLowerCase();
      }

      if (valA < valB) return sortConfig.direction === 'asc' ? -1 : 1;
      if (valA > valB) return sortConfig.direction === 'asc' ? 1 : -1;
      return 0;
    });

    return result;
  }, [documents, searchQuery, filterConfig, sortConfig]);

  // Calculate pagination
  const totalPages = Math.max(1, Math.ceil(filteredAndSortedDocs.length / ITEMS_PER_PAGE));
  const validCurrentPage = Math.min(currentPage, totalPages);
  if (validCurrentPage !== currentPage && validCurrentPage > 0) {
    setCurrentPage(validCurrentPage);
  }

  const paginatedDocuments = useMemo(() => {
    const startIndex = (validCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredAndSortedDocs.slice(startIndex, startIndex + ITEMS_PER_PAGE);
  }, [filteredAndSortedDocs, validCurrentPage]);

  const startIndex = filteredAndSortedDocs.length === 0 ? 0 : (validCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const endIndex = Math.min(validCurrentPage * ITEMS_PER_PAGE, filteredAndSortedDocs.length);

  const formatDepth = (depth?: string) => {
    if (!depth || depth === 'N/A') return '0 m';
    const noComma = String(depth).replace(/,/g, '').trim();
    const match = noComma.match(/(\d[\d./]*\s*(?:m|ft|meters|feet)?)/i);
    if (match && match[1]) {
      let clean = match[1].trim();
      if (!clean.toLowerCase().endsWith('m') && !clean.toLowerCase().endsWith('ft')) {
        clean += ' m';
      }
      return clean.replace(/,/g, '');
    }
    const firstLine = noComma.split('\n')[0].trim();
    return firstLine.slice(0, 14).replace(/,/g, '') || '0 m';
  };

  const formatLocation = (loc?: string) => {
    if (!loc || loc === 'N/A') return 'Offshore Basin';
    const clean = loc.replace(/^[_:,\s\-]+/, '').replace(/[_]+$/, '').trim();
    const firstLine = clean.split('\n')[0].trim();
    return firstLine.slice(0, 26) || 'Offshore Basin';
  };

  const formatWellId = (wellId?: string, doc?: DocumentRecord) => {
    let candidate = wellId;
    if (!candidate || candidate === 'N/A' || candidate.toLowerCase() === 'unknown' || candidate.toLowerCase() === 'unknown well') {
      candidate =
        (doc as any)?.well_name ||
        (doc as any)?.wellName ||
        doc?.ocrData?.parsed_fields?.well_name ||
        doc?.ocrData?.parsed_fields?.well_id ||
        '';
      if (!candidate && doc?.fileName) {
        candidate = doc.fileName.replace(/\.[^/.]+$/, '').replace(/[-_]/g, ' ').toUpperCase();
      }
    }
    if (!candidate || candidate === 'N/A') return 'UNKNOWN';
    const clean = candidate.replace(/^[_:,\s\-]+/, '').replace(/[_]+$/, '').trim();
    const firstLine = clean.split('\n')[0].trim();
    return firstLine.slice(0, 24) || 'UNKNOWN';
  };

  const formatStatus = (st?: string) => {
    if (!st || st === 'N/A') return 'Pending';
    const firstLine = st.split('\n')[0].replace(/^[_:,\s\-]+/, '').trim();
    const lower = firstLine.toLowerCase();
    if (lower.includes('approved') || lower.includes('normal') || lower.includes('bop tested') || lower.includes('productive')) return 'Approved';
    if (lower.includes('pending') || lower.includes('standby')) return 'Pending';
    if (lower.includes('review') || lower.includes('hse') || lower.includes('environment')) return 'Under Review';
    if (lower.includes('flag') || lower.includes('alert') || lower.includes('kick')) return 'Flagged';
    return firstLine.slice(0, 14);
  };

  const getStatusBadge = (status?: string) => {
    switch (status?.toLowerCase()) {
      case 'approved':
        return (
          <span className="status-badge approved">
            <CheckCircle2 size={12} /> Approved
          </span>
        );
      case 'pending':
        return (
          <span className="status-badge pending">
            <Clock size={12} /> Pending
          </span>
        );
      case 'under review':
        return (
          <span className="status-badge review">
            <HelpCircle size={12} /> Review
          </span>
        );
      case 'flagged':
        return (
          <span className="status-badge flagged">
            <AlertCircle size={12} /> Flagged
          </span>
        );
      default:
        return <span className="status-badge default">{status || 'Unknown'}</span>;
    }
  };

  const getFileTypeBadge = (type?: string) => {
    const ext = type?.toUpperCase() || 'PDF';
    let colorClass = 'type-pdf';
    if (ext === 'JPG' || ext === 'PNG' || ext === 'JPEG') colorClass = 'type-img';
    if (ext === 'DOCX' || ext === 'DOC') colorClass = 'type-doc';
    return <span className={`file-badge ${colorClass}`}>{ext}</span>;
  };

  const verifiedCount = documents.filter((d) => (d.status || '').toLowerCase() === 'approved').length;

  return (
    <div className="digital-docs-container">
      {/* Title and stats bar */}
      <div className="docs-title-header flex flex-col md:flex-row md:items-center md:justify-between gap-3">
        <div>
          <h1 className="docs-main-title">Digital Documentation &amp; Knowledge Repository</h1>
          <p className="text-[13px] text-zinc-500 mt-1">
            Modular VLM OCR (Nanonets &amp; GOT-OCR 2.0), Supabase Cloud Storage, ChromaDB Hybrid RAG &amp; Verified Telemetry Records.
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 px-3 py-1.5 bg-zinc-50 border border-zinc-200 rounded-md text-xs font-mono text-zinc-600">
            <Database size={13} className="text-zinc-500" />
            <span>Total: <strong>{documents.length}</strong></span>
            <span className="text-zinc-300">|</span>
            <span className="text-emerald-600 font-semibold">Verified: <strong>{verifiedCount}</strong></span>
          </div>

          <button
            type="button"
            className="action-btn"
            onClick={loadDocuments}
            title="Refresh documents list"
          >
            <RefreshCw size={13} className={isLoading ? 'animate-spin' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Action bar: Sort/Filter -> Search -> Export CSV/PDF/JSON -> + ADD REPORT */}
      <div className="docs-action-bar-below">
        {/* 1. Sort/Filter Button */}
        <button
          type="button"
          className={`action-btn filter-btn ${activeFilterCount > 0 ? 'has-filters' : ''}`}
          onClick={() => setIsSortFilterOpen(true)}
          title="Open Sort & Filter Options"
        >
          <SlidersHorizontal size={15} />
          <span>Sort &amp; Filter</span>
          {activeFilterCount > 0 && <span className="filter-count-badge">{activeFilterCount}</span>}
        </button>

        {/* 2. Text Search Input */}
        <div className="search-input-wrap">
          <Search size={15} className="text-zinc-400" />
          <input
            type="text"
            placeholder="Search by Well-ID, location, depth, remarks, status..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />
          {searchQuery && (
            <button
              type="button"
              className="text-xs text-zinc-400 hover:text-zinc-600 cursor-pointer"
              onClick={() => setSearchQuery('')}
            >
              ✕
            </button>
          )}
        </div>

        {/* 3. Export Dropdown */}
        <div className="relative">
          <button
            type="button"
            className="action-btn"
            onClick={() => setExportDropdownOpen((v) => !v)}
          >
            <Download size={14} />
            <span>Export Dataset</span>
            <ChevronDown size={13} />
          </button>

          {exportDropdownOpen && (
            <div className="absolute left-0 mt-1 w-44 bg-white border border-zinc-200 rounded-md shadow-lg z-30 py-1 text-xs">
              <button
                type="button"
                className="w-full text-left px-3 py-2 hover:bg-zinc-50 flex items-center gap-2 text-zinc-700 cursor-pointer"
                onClick={() => handleExportDataset('pdf')}
              >
                <span>Export as PDF Report</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-2 hover:bg-zinc-50 flex items-center gap-2 text-zinc-700 cursor-pointer"
                onClick={() => handleExportDataset('csv')}
              >
                <span>Export as CSV Spreadsheet</span>
              </button>
              <button
                type="button"
                className="w-full text-left px-3 py-2 hover:bg-zinc-50 flex items-center gap-2 text-zinc-700 cursor-pointer"
                onClick={() => handleExportDataset('json')}
              >
                <span>Export as ML JSON Dataset</span>
              </button>
            </div>
          )}
        </div>

        {/* 4. + ADD REPORT Button */}
        <button
          type="button"
          className="action-btn add-report-btn ml-auto cursor-pointer"
          onClick={() => setIsAddModalOpen(true)}
        >
          <Plus size={15} />
          <span> ADD REPORT</span>
        </button>
      </div>

      {/* Main Table */}
      <div className="docs-table-wrapper">
        <table className="oris-table">
          <thead>
            <tr>
              <th style={{ width: 55 }}>Sl.No</th>
              <th style={{ width: 125 }}>Well-ID</th>
              <th style={{ width: 65 }}>Type</th>
              <th style={{ width: 180 }}>Document Name</th>
              <th style={{ width: 125 }}>Uploaded At</th>
              <th style={{ width: 85 }}>Depth</th>
              <th style={{ width: 140 }}>Basin / Field</th>
              <th style={{ width: 110 }}>Status</th>
              <th>Remarks &amp; Program</th>
              <th style={{ width: 95, textAlign: 'center' }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {paginatedDocuments.length > 0 ? (
              paginatedDocuments.map((doc, idx) => (
                <tr key={doc.id || idx}>
                  <td className="font-mono text-zinc-500">#{doc.slNo || startIndex + idx}</td>
                  <td>
                    <span className="font-bold text-[#0f2a4a] block truncate" title={formatWellId(doc.wellId, doc)}>
                      {formatWellId(doc.wellId, doc)}
                    </span>
                  </td>
                  <td>{getFileTypeBadge(doc.fileType)}</td>
                  <td>
                    <div className="flex items-center gap-1.5 font-medium text-zinc-800">
                      <FileText size={13} className="text-zinc-400 shrink-0" />
                      <span className="truncate block" title={doc.fileName}>
                        {doc.fileName || 'Report.pdf'}
                      </span>
                    </div>
                  </td>
                  <td className="text-zinc-500 font-mono text-[11.5px] truncate">
                    {doc.uploadedAt || doc.date || 'N/A'}
                  </td>
                  <td className="font-bold text-blue-600 font-mono truncate">
                    {formatDepth(doc.depth)}
                  </td>
                  <td className="text-zinc-600" title={formatLocation(doc.location)}>
                    <div className="font-medium text-zinc-800 truncate">{formatLocation(doc.location)}</div>
                    {doc.latitude !== undefined && doc.latitude !== null && doc.longitude !== undefined && doc.longitude !== null ? (
                      <div className="text-[10px] font-mono text-blue-700 flex items-center gap-1 mt-0.5 whitespace-nowrap">
                        <MapPin size={10} className="shrink-0 text-blue-500" />
                        <span>{doc.latitude.toFixed(4)}°N, {doc.longitude.toFixed(4)}°E</span>
                      </div>
                    ) : null}
                  </td>
                  <td>{getStatusBadge(formatStatus(doc.status))}</td>
                  <td className="text-zinc-600">
                    <p className="truncate block" title={doc.remarks}>
                      {doc.remarks ? doc.remarks.replace(/\s+/g, ' ').trim() : 'Normal operations'}
                    </p>
                  </td>
                  <td className="td-action" style={{ textAlign: 'center' }}>
                    <button
                      type="button"
                      className="btn-view-doc"
                      onClick={() => handleOpenViewer(doc)}
                      title="Inspect & Verify Document Details"
                    >
                      <Eye size={13} />
                      <span>View</span>
                    </button>
                  </td>
                </tr>
              ))
            ) : (
              <tr>
                <td colSpan={10} className="text-center py-12 text-zinc-500">
                  <div className="flex flex-col items-center justify-center gap-2">
                    <FileText size={36} className="text-zinc-300" />
                    <p className="font-medium">
                      {searchQuery || activeFilterCount > 0
                        ? 'No documents matched the applied filter criteria.'
                        : 'No daily drilling reports indexed yet.'}
                    </p>
                    <p className="text-xs text-zinc-400">
                      {searchQuery || activeFilterCount > 0
                        ? 'Try clearing the search query or resetting filters.'
                        : 'Click "+ ADD REPORT" above to parse single or bulk document packages.'}
                    </p>
                    {(searchQuery || activeFilterCount > 0) && (
                      <button
                        type="button"
                        className="mt-2 text-xs text-blue-600 underline cursor-pointer"
                        onClick={handleResetFilters}
                      >
                        Reset All Filters
                      </button>
                    )}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Pagination Bar */}
        <div className="docs-pagination-bar">
          <div>
            Showing <strong>{startIndex}</strong> to <strong>{endIndex}</strong> of{' '}
            <strong>{filteredAndSortedDocs.length}</strong> indexed documents
          </div>

          <div className="pagination-controls">
            <button
              type="button"
              className="page-arrow-btn"
              disabled={validCurrentPage <= 1}
              onClick={() => setCurrentPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={14} />
            </button>
            <span>
              Page <strong>{validCurrentPage}</strong> of <strong>{totalPages}</strong>
            </span>
            <button
              type="button"
              className="page-arrow-btn"
              disabled={validCurrentPage >= totalPages}
              onClick={() => setCurrentPage((p) => Math.min(totalPages, p + 1))}
            >
              <ChevronRight size={14} />
            </button>
          </div>
        </div>
      </div>

      {/* Modal 1: Add Report (Single & Bulk OCR Intake) */}
      <AddReportModal
        isOpen={isAddModalOpen}
        onClose={() => setIsAddModalOpen(false)}
        onDocumentAdded={handleDocumentAdded}
        onBulkDocumentsAdded={handleBulkDocumentsAdded}
      />

      {/* Modal 2: Document & Extracted Telemetry Viewer with Detail Edit & Verification */}
      <DocumentViewerModal
        isOpen={isViewerModalOpen}
        document={selectedDocument}
        onClose={() => setIsViewerModalOpen(false)}
        onRecordUpdated={handleRecordUpdated}
      />

      {/* Modal 4: Sort & Filter Popup */}
      <SortFilterModal
        isOpen={isSortFilterOpen}
        onClose={() => setIsSortFilterOpen(false)}
        sortConfig={sortConfig}
        setSortConfig={setSortConfig}
        filterConfig={filterConfig}
        setFilterConfig={setFilterConfig}
        onResetFilters={handleResetFilters}
        availableLocations={availableLocations}
      />
    </div>
  );
};
