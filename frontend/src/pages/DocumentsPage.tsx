import React, { useState, useEffect, useMemo } from "react";
import { useActiveWell } from "../context/ActiveWellContext";
import {
  uploadDocumentApi,
  fetchDocumentsApi,
  fetchDocumentDetailsApi,
  fetchDocumentContentBlobApi,
  fetchNoteImageBlobApi,
  verifyExtractedEventApi,
  rejectExtractedEventApi,
  API_BASE_URL,
} from "../services/api";
import {
  fetchNotesApi,
  fetchNoteDetailApi,
  uploadNoteOcrApi,
  verifyNoteApi,
  rejectNoteApi,
  deleteNoteApi,
} from "../services/notesApi";
import {
  ragQuery,
  indexNote,
  type SourceCitation,
} from "../services/ragApi";
import type { HandwrittenNote } from "../types/notes";
import {
  FileText,
  UploadCloud,
  CheckCircle2,
  XCircle,
  AlertTriangle,
  RefreshCw,
  Eye,
  Sparkles,
  Search,
  Bot,
  Send,
  Plus,
  X,
  FileCode,
  ShieldCheck,
  Clock,
  Trash2,
  Layers,
  Image as ImageIcon,
  Check,
  Edit3,
  ScanText,
  Minus,
  Maximize,
  RotateCcw,
  MoreVertical,
  Info,
  ChevronRight,
} from "lucide-react";

// Unified item type representing either a Standard Digital Document or a Handwritten OCR Note
interface UnifiedDocumentItem {
  id: string;
  sourceType: "DIGITAL_DOC" | "HANDWRITTEN_OCR";
  title: string;
  filename: string;
  wellId?: string;
  fileType: string;
  verificationStatus: "VERIFIED" | "YET_TO_BE_VERIFIED" | "REJECTED";
  createdAt: string;
  checksum?: string;
  eventsCount?: number;
  confidenceLevel?: string;
  rawDoc?: any;
  rawNote?: HandwrittenNote;
}

interface ChatMessage {
  id: string;
  sender: "user" | "gemini";
  text: string;
  sources?: SourceCitation[];
  timestamp: string;
  llmUsed?: boolean;
}

export const DocumentsPage: React.FC = () => {
  const { selectedWell } = useActiveWell();

  // Data states
  const [digitalDocs, setDigitalDocs] = useState<any[]>([]);
  const [ocrNotes, setOcrNotes] = useState<HandwrittenNote[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [statusFilter, setStatusFilter] = useState<"ALL" | "YET_TO_BE_VERIFIED" | "VERIFIED">("ALL");

  // Upload modal state
  const [showUploadModal, setShowUploadModal] = useState<boolean>(false);
  const [uploadTab, setUploadTab] = useState<"DIGITAL" | "OCR">("DIGITAL");
  const [uploading, setUploading] = useState<boolean>(false);
  const [uploadMsg, setUploadMsg] = useState<{ type: "success" | "error" | "duplicate"; text: string } | null>(null);

  // Note OCR Upload Form states
  const [ocrFile, setOcrFile] = useState<File | null>(null);
  const [ocrTitle, setOcrTitle] = useState<string>("");
  const [ocrModel, setOcrModel] = useState<string>("mistral-ocr-latest");

  // Gemini RAG Chat Assistant drawer state
  const [showChatDrawer, setShowChatDrawer] = useState<boolean>(false);
  const [chatInput, setChatInput] = useState<string>("");
  const [chatLoading, setChatLoading] = useState<boolean>(false);
  const [chatMessages, setChatMessages] = useState<ChatMessage[]>([
    {
      id: "welcome-1",
      sender: "gemini",
      text: "Hello! I am your AI Technical Assistant powered by Grounded RAG. Ask me anything about your uploaded drilling reports, logbooks, or handwritten notes.",
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    },
  ]);

  // Selected item modal (Inspection & Verification)
  const [activeItem, setActiveItem] = useState<UnifiedDocumentItem | null>(null);
  const [itemDetailLoading, setItemDetailLoading] = useState<boolean>(false);
  const [digitalDocDetails, setDigitalDocDetails] = useState<{ document: any; extracted_events: any[] } | null>(null);
  const [noteDetails, setNoteDetails] = useState<HandwrittenNote | null>(null);
  const [editableVerifiedText, setEditableVerifiedText] = useState<string>("");
  const [verifyingAction, setVerifyingAction] = useState<boolean>(false);

  // Load all items (Digital docs + OCR notes)
  const loadAllData = async () => {
    setLoading(true);
    try {
      const [docsRes, notesRes] = await Promise.all([
        fetchDocumentsApi(),
        fetchNotesApi(),
      ]);

      if (docsRes && docsRes.documents) {
        setDigitalDocs(docsRes.documents);
      }
      if (notesRes && notesRes.notes) {
        setOcrNotes(notesRes.notes);
      }
    } catch (err) {
      console.error("Failed to load documents data:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAllData();
  }, []);

  // Merge & normalize both sources into unified list
  const unifiedItems: UnifiedDocumentItem[] = useMemo(() => {
    const list: UnifiedDocumentItem[] = [];

    // 1. Digital Documents — AUTOMATICALLY VERIFIED
    digitalDocs.forEach((doc) => {
      list.push({
        id: doc.id,
        sourceType: "DIGITAL_DOC",
        title: doc.filename,
        filename: doc.filename,
        wellId: doc.source_metadata?.well_id || doc.well_id,
        fileType: doc.document_type || doc.doc_type || "PDF",
        verificationStatus: "VERIFIED", // Automatically VERIFIED!
        createdAt: doc.created_at || new Date().toISOString(),
        checksum: doc.checksum,
        eventsCount: doc.extracted_events_count || 0,
        rawDoc: doc,
      });
    });

    // 2. Handwritten OCR Notes — REQUIRES HUMAN VERIFICATION
    ocrNotes.forEach((note: any) => {
      const vStatus: "VERIFIED" | "YET_TO_BE_VERIFIED" | "REJECTED" =
        note.verification_status === "VERIFIED"
          ? "VERIFIED"
          : note.verification_status === "REJECTED"
          ? "REJECTED"
          : "YET_TO_BE_VERIFIED";

      const noteFilename = note.original_filename || note.title || "Handwritten Note";

      list.push({
        id: note.id,
        sourceType: "HANDWRITTEN_OCR",
        title: note.title || noteFilename,
        filename: noteFilename,
        fileType: "OCR IMAGE",
        verificationStatus: vStatus,
        createdAt: note.created_at || new Date().toISOString(),
        confidenceLevel: note.confidence_level,
        rawNote: note,
      });
    });

    // Sort by creation date descending
    return list.sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [digitalDocs, ocrNotes]);

  // Filtered documents based on status tab and search query
  const filteredItems = useMemo(() => {
    return unifiedItems.filter((item) => {
      // Status filter
      if (statusFilter !== "ALL" && item.verificationStatus !== statusFilter) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchTitle = item.title.toLowerCase().includes(q);
        const matchFilename = item.filename.toLowerCase().includes(q);
        const matchId = item.id.toLowerCase().includes(q);
        const matchWell = item.wellId?.toLowerCase().includes(q) || false;
        
        let matchMetadata = false;
        if (item.sourceType === "DIGITAL_DOC" && item.rawDoc?.source_metadata) {
          const meta = item.rawDoc.source_metadata;
          const summary = meta.summary || "";
          const tags = (meta.tags || []).join(" ");
          matchMetadata = summary.toLowerCase().includes(q) || tags.toLowerCase().includes(q);
        } else if (item.sourceType === "HANDWRITTEN_OCR" && item.rawNote?.structured_data) {
          const struct = item.rawNote.structured_data;
          const summary = struct.summary || "";
          const tags = (struct.tags || []).join(" ");
          matchMetadata = summary.toLowerCase().includes(q) || tags.toLowerCase().includes(q);
        }
        
        return matchTitle || matchFilename || matchId || matchWell || matchMetadata;
      }
      return true;
    });
  }, [unifiedItems, statusFilter, searchQuery]);

  // Handle Digital Document Upload
  const handleDigitalFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setUploadMsg(null);

    const res = await uploadDocumentApi(file, selectedWell);
    setUploading(false);

    if (!res) {
      setUploadMsg({ type: "error", text: "Upload failed. Check backend connection." });
      return;
    }

    if (res.status === "DUPLICATE") {
      setUploadMsg({
        type: "duplicate",
        text: `Duplicate file detected via SHA-256 checksum (${res.document?.checksum?.slice(0, 12)}...).`,
      });
    } else {
      setUploadMsg({
        type: "success",
        text: `Document '${file.name}' ingested and verified (${res.extracted_events_count || 0} events extracted).`,
      });
    }

    loadAllData();
  };

  // Handle Handwritten OCR Note Upload
  const handleOcrSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ocrFile) return;

    setUploading(true);
    setUploadMsg(null);

    const res = await uploadNoteOcrApi(ocrFile, ocrTitle.trim() || undefined, ocrModel);
    setUploading(false);

    if (!res) {
      setUploadMsg({ type: "error", text: "OCR processing failed. Check server logs." });
      return;
    }

    if (res.is_duplicate) {
      setUploadMsg({
        type: "duplicate",
        text: `Duplicate image detected. Note ID: ${res.note?.id}`,
      });
    } else {
      setUploadMsg({
        type: "success",
        text: `Handwritten note transcribed successfully via OCR! Ready for verification.`,
      });
      setOcrFile(null);
      setOcrTitle("");
    }

    loadAllData();
  };

  // Open item inspection & review
  const [docContentBlobUrl, setDocContentBlobUrl] = useState<string | null>(null);
  const [noteImageBlobUrl, setNoteImageBlobUrl] = useState<string | null>(null);

  const openItemDetails = async (item: UnifiedDocumentItem) => {
    setActiveItem(item);
    setItemDetailLoading(true);
    setDigitalDocDetails(null);
    setNoteDetails(null);
    setDocContentBlobUrl(null);
    setNoteImageBlobUrl(null);

    try {
      if (item.sourceType === "DIGITAL_DOC") {
        const [data, blobUrl] = await Promise.all([
          fetchDocumentDetailsApi(item.id),
          fetchDocumentContentBlobApi(item.id),
        ]);
        if (data) {
          setDigitalDocDetails(data);
        }
        if (blobUrl) {
          setDocContentBlobUrl(blobUrl);
        }
      } else {
        const data = await fetchNoteDetailApi(item.id);
        const resolvedNote = data?.note || item.rawNote;
        if (resolvedNote) {
          setNoteDetails(resolvedNote);
          setEditableVerifiedText(resolvedNote.verified_text || resolvedNote.raw_ocr_text || "");

          const filenameToFetch =
            (resolvedNote.metadata?.storage as any)?.stored_filename ||
            resolvedNote.storage_path?.split("/").pop() ||
            resolvedNote.public_url?.split("/").pop() ||
            (resolvedNote.metadata?.storage as any)?.filename ||
            item.filename ||
            resolvedNote.id;

          const imgBlob = await fetchNoteImageBlobApi(filenameToFetch);
          if (imgBlob) {
            setNoteImageBlobUrl(imgBlob);
          }
        }
      }
    } catch (err) {
      console.error("Failed to load item details:", err);
    } finally {
      setItemDetailLoading(false);
    }
  };

  const [verifyingNoteId, setVerifyingNoteId] = useState<string | null>(null);

  // Handle One-Click Direct Note Verification from Table Row
  const handleDirectVerifyNote = async (item: UnifiedDocumentItem, e: React.MouseEvent) => {
    e.stopPropagation();
    setVerifyingNoteId(item.id);
    try {
      let textToVerify =
        item.rawNote?.verified_text ||
        item.rawNote?.raw_ocr_text;

      // If the list summary didn't include full OCR text, fetch detail from backend
      if (!textToVerify || !textToVerify.trim()) {
        const detail = await fetchNoteDetailApi(item.id);
        if (detail && detail.note) {
          textToVerify = detail.note.verified_text || detail.note.raw_ocr_text;
        }
      }

      textToVerify = (textToVerify && textToVerify.trim()) ? textToVerify : (item.title || "Verified handwritten document");

      const res = await verifyNoteApi(item.id, textToVerify, item.title);
      if (res) {
        // Optimistically update list in state
        setOcrNotes((prev) =>
          prev.map((n) =>
            n.id === item.id
              ? { ...n, verification_status: "VERIFIED", verified_text: textToVerify }
              : n
          )
        );
        try {
          await indexNote({ note_id: item.id, force_reindex: true });
        } catch (ragErr) {
          console.warn("RAG indexing notice:", ragErr);
        }
        await loadAllData();
      }
    } catch (err) {
      console.error("Direct note verification failed:", err);
    } finally {
      setVerifyingNoteId(null);
    }
  };

  // Handle Note OCR Human Verification from Modal
  const handleVerifyNote = async () => {
    if (!activeItem) return;
    setVerifyingAction(true);
    try {
      const text =
        editableVerifiedText.trim() ||
        noteDetails?.raw_ocr_text ||
        noteDetails?.verified_text ||
        activeItem.title ||
        "Verified text";
      const res = await verifyNoteApi(activeItem.id, text, activeItem.title);
      if (res) {
        setNoteDetails(res);
        try {
          await indexNote({ note_id: activeItem.id, force_reindex: true });
        } catch (ragErr) {
          console.warn("RAG indexing notice:", ragErr);
        }
        await loadAllData();
        setActiveItem(null);
      }
    } catch (err) {
      console.error("Verification failed:", err);
    } finally {
      setVerifyingAction(false);
    }
  };

  // Handle Note OCR Human Rejection from Modal
  const handleRejectNote = async () => {
    if (!activeItem) return;
    setVerifyingAction(true);
    try {
      const res = await rejectNoteApi(activeItem.id);
      if (res) {
        setNoteDetails(res);
        await loadAllData();
        setActiveItem(null);
      }
    } catch (err) {
      console.error("Rejection failed:", err);
    } finally {
      setVerifyingAction(false);
    }
  };

  // Handle Digital Event Verification
  const handleVerifyEvent = async (docId: string, eventId: string) => {
    const res = await verifyExtractedEventApi(docId, eventId);
    if (res && digitalDocDetails) {
      setDigitalDocDetails({
        ...digitalDocDetails,
        extracted_events: digitalDocDetails.extracted_events.map((e) =>
          e.id === eventId ? { ...e, verification_status: "VERIFIED" } : e
        ),
      });
      loadAllData();
    }
  };

  // Handle Digital Event Rejection
  const handleRejectEvent = async (docId: string, eventId: string) => {
    const res = await rejectExtractedEventApi(docId, eventId);
    if (res && digitalDocDetails) {
      setDigitalDocDetails({
        ...digitalDocDetails,
        extracted_events: digitalDocDetails.extracted_events.map((e) =>
          e.id === eventId ? { ...e, verification_status: "REJECTED" } : e
        ),
      });
      loadAllData();
    }
  };

  // Delete note handler
  const handleDeleteNote = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm("Are you sure you want to delete this handwritten note?")) {
      const ok = await deleteNoteApi(id);
      if (ok) {
        loadAllData();
        if (activeItem?.id === id) setActiveItem(null);
      }
    }
  };

  // Handle Gemini RAG Chat submit
  const handleChatSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const query = chatInput.trim();
    if (!query || chatLoading) return;

    const userMsg: ChatMessage = {
      id: `user-${Date.now()}`,
      sender: "user",
      text: query,
      timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    };

    setChatMessages((prev) => [...prev, userMsg]);
    setChatInput("");
    setChatLoading(true);

    try {
      const res = await ragQuery({ question: query });
      const geminiMsg: ChatMessage = {
        id: `gemini-${Date.now()}`,
        sender: "gemini",
        text: res.answer || "I could not retrieve an answer for that question.",
        sources: res.sources || [],
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
        llmUsed: res.llm_used,
      };
      setChatMessages((prev) => [...prev, geminiMsg]);
    } catch (err: any) {
      const errorMsg: ChatMessage = {
        id: `err-${Date.now()}`,
        sender: "gemini",
        text: `Error contacting RAG assistant: ${err.message || "Request failed"}`,
        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
      };
      setChatMessages((prev) => [...prev, errorMsg]);
    } finally {
      setChatLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-12">
      <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-6">
        {/* Top Header Bar */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[var(--border)]">
          <div>
            <div className="flex items-center gap-2 mb-1">
              <span className="px-2.5 py-0.5 rounded-full text-[10px] font-bold tracking-wider text-[var(--blue)] bg-blue-50 border border-blue-200">
                eRTMAC DOCUMENT &amp; KNOWLEDGE HUB
              </span>
              <span className="text-xs text-[var(--text-muted)]">• Unified OCR, Ingestion &amp; RAG</span>
            </div>
            <h1 className="text-[22px] font-bold text-[var(--navy)] tracking-tight flex items-center gap-2.5">
              DOCUMENTS REPOSITORY
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={loadAllData}
              className="p-2.5 rounded-lg bg-white border border-[var(--border)] text-[var(--text-muted)] hover:text-[var(--blue)] hover:bg-[var(--surface-2)] transition-colors shadow-sm cursor-pointer"
              title="Refresh documents list"
            >
              <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin text-[var(--blue)]" : ""}`} />
            </button>

            <button
              onClick={() => {
                setUploadMsg(null);
                setShowUploadModal(true);
              }}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg font-semibold text-xs text-white bg-[var(--blue)] hover:bg-[#165bc6] transition-colors shadow-sm cursor-pointer"
            >
              <Plus className="w-4 h-4" /> UPLOAD DOCUMENT / OCR NOTE
            </button>
          </div>
        </div>

      {/* Search Bar & Ask AI Button Row */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
        {/* Search Bar */}
        <div className="relative flex-1 group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--text-muted)] group-focus-within:text-[var(--blue)] transition-colors" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search documents by filename, note title, well ID, or keywords..."
            className="w-full bg-white border border-[var(--border)] rounded-xl pl-11 pr-10 py-3 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--blue)] shadow-sm transition-all"
          />
          {searchQuery && (
            <button
              onClick={() => setSearchQuery("")}
              className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* ChatBot Button */}
        <button
          onClick={() => setShowChatDrawer(true)}
          className="flex items-center justify-center gap-2 px-5 py-3 rounded-xl font-bold text-xs text-[var(--blue)] bg-white border border-[var(--border)] hover:bg-[var(--surface-2)] transition-colors shadow-sm shrink-0 cursor-pointer"
        >
          <Sparkles className="w-4 h-4 text-[var(--blue)]" />
          <span>ChatBot</span>
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
        </button>
      </div>

      {/* Status Segmented Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-[var(--border)] pb-2">
        <button
          onClick={() => setStatusFilter("ALL")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            statusFilter === "ALL"
              ? "bg-[var(--blue)] text-white shadow-sm"
              : "bg-white border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          <span>ALL DOCUMENTS</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusFilter === "ALL" ? "bg-white/20 text-white" : "bg-slate-100 text-slate-600"}`}>
            {unifiedItems.length}
          </span>
        </button>

        <button
          onClick={() => setStatusFilter("YET_TO_BE_VERIFIED")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            statusFilter === "YET_TO_BE_VERIFIED"
              ? "bg-[var(--blue)] text-white shadow-sm"
              : "bg-white border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
          }`}
        >
          <Clock className="w-3.5 h-3.5" />
          <span>YET TO BE VERIFIED</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusFilter === "YET_TO_BE_VERIFIED" ? "bg-white/20 text-white" : "bg-amber-100 text-amber-800"}`}>
            {unifiedItems.filter((i) => i.verificationStatus === "YET_TO_BE_VERIFIED").length}
          </span>
        </button>

        <button
          onClick={() => setStatusFilter("VERIFIED")}
          className={`px-4 py-2 rounded-xl text-xs font-bold transition-all flex items-center gap-2 cursor-pointer ${
            statusFilter === "VERIFIED"
              ? "bg-[var(--blue)] text-white shadow-sm"
              : "bg-white border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
          }`}
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>VERIFIED</span>
          <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${statusFilter === "VERIFIED" ? "bg-white/20 text-white" : "bg-emerald-100 text-emerald-800"}`}>
            {unifiedItems.filter((i) => i.verificationStatus === "VERIFIED").length}
          </span>
        </button>
      </div>

      {/* Unified Documents Table List */}
      <div className="bg-white border border-[var(--border)] rounded-xl shadow-sm overflow-hidden">
        <div className="p-4 flex items-center justify-between text-xs font-bold text-[var(--navy)] bg-[var(--surface-2)] border-b border-[var(--border)]">
          <span className="flex items-center gap-2"><FileText className="w-4 h-4 text-[var(--blue)]" /> Documents &amp; OCR Ingestions ({filteredItems.length} records)</span>
          <span className="text-[11px] text-[var(--text-muted)]">Associated Active Well: <strong className="text-[var(--blue)]">{selectedWell}</strong></span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse min-w-[900px]">
            <thead>
              <tr className="bg-slate-50 border-b border-[var(--border)] text-[var(--text-muted)] font-mono font-bold tracking-wider">
                <th className="p-3.5 text-[11px]">SOURCE / TYPE</th>
                <th className="p-3.5 text-[11px]">DOCUMENT TITLE / FILENAME</th>
                <th className="p-3.5 text-[11px]">UPLOADED AT</th>
                <th className="p-3.5 text-[11px]">STATUS</th>
                <th className="p-3.5 text-[11px]">ENTITIES / EVENTS</th>
                <th className="p-3.5 text-right text-[11px]">ACTIONS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border)] text-[12.5px]">
              {filteredItems.length === 0 && !loading && (
                <tr>
                  <td colSpan={6} className="p-12 text-center text-[var(--text-muted)]">
                    <FileText className="w-8 h-8 mx-auto text-slate-400 mb-2" />
                    <p className="font-semibold text-sm text-[var(--text)]">No documents found matching this filter.</p>
                    <p className="text-xs text-[var(--text-muted)] mt-1">Click "UPLOAD DOCUMENT / OCR NOTE" to ingest reports or handwritten field notes.</p>
                  </td>
                </tr>
              )}

              {filteredItems.map((item) => (
                <tr
                  key={item.id}
                  onClick={() => openItemDetails(item)}
                  className="hover:bg-[var(--surface-2)] cursor-pointer transition-colors"
                >
                  {/* Source Type Badge */}
                  <td className="p-3.5">
                    {item.sourceType === "DIGITAL_DOC" ? (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold bg-blue-50 text-blue-700 border border-blue-200">
                        <FileCode className="w-3 h-3 text-blue-600" />
                        DIGITAL {item.fileType}
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[10px] font-bold bg-purple-50 text-purple-700 border border-purple-200">
                        <ImageIcon className="w-3 h-3 text-purple-600" />
                        HANDWRITTEN OCR
                      </span>
                    )}
                  </td>

                  {/* Document Title / Filename */}
                  <td className="p-3.5">
                    <div className="font-bold text-[var(--navy)] truncate max-w-xs sm:max-w-md">
                      {item.title}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)] font-mono mt-0.5 flex items-center gap-2">
                      <span>ID: {item.id.slice(0, 16)}...</span>
                      {item.wellId && <span>• Well: {item.wellId}</span>}
                    </div>
                  </td>

                  {/* Upload Date */}
                  <td className="p-3.5 text-[var(--text-muted)] text-[11.5px] font-mono whitespace-nowrap">
                    {new Date(item.createdAt).toLocaleDateString()} {new Date(item.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </td>

                  {/* Verification Status */}
                  <td className="p-3.5">
                    {item.verificationStatus === "VERIFIED" && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                        <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                        VERIFIED
                      </span>
                    )}
                    {item.verificationStatus === "YET_TO_BE_VERIFIED" && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-amber-50 text-amber-700 border border-amber-200">
                        <Clock className="w-3 h-3 text-amber-600" />
                        NEEDS REVIEW
                      </span>
                    )}
                    {item.verificationStatus === "REJECTED" && (
                      <span className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-red-50 text-red-700 border border-red-200">
                        <XCircle className="w-3 h-3 text-red-600" />
                        REJECTED
                      </span>
                    )}
                  </td>

                  {/* Extracted Entities / Events */}
                  <td className="p-3.5">
                    {item.sourceType === "DIGITAL_DOC" ? (
                      <span className="text-[11px] text-[var(--blue)] font-semibold">
                        {item.eventsCount} events parsed
                      </span>
                    ) : (
                      <span className="text-[11px] text-amber-700 font-semibold">
                        {item.confidenceLevel || "HIGH"} confidence
                      </span>
                    )}
                  </td>

                  {/* Actions */}
                  <td className="p-3.5 text-right whitespace-nowrap" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center justify-end gap-2">
                      {/* One-click direct verify for OCR notes */}
                      {item.sourceType === "HANDWRITTEN_OCR" && item.verificationStatus === "YET_TO_BE_VERIFIED" && (
                        <button
                          onClick={(e) => handleDirectVerifyNote(item, e)}
                          disabled={verifyingNoteId === item.id}
                          className="px-3 py-1.5 rounded-lg disabled:opacity-50 text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 text-[11px] font-bold transition shadow-sm flex items-center gap-1 cursor-pointer"
                          title="Quick Approve & Verify Note"
                        >
                          {verifyingNoteId === item.id ? (
                            <RefreshCw className="w-3 h-3 animate-spin" />
                          ) : (
                            <Check className="w-3 h-3" />
                          )}
                          <span>{verifyingNoteId === item.id ? "VERIFYING..." : "VERIFY"}</span>
                        </button>
                      )}

                      <button
                        onClick={() => openItemDetails(item)}
                        className="px-3 py-1.5 rounded-lg text-[var(--blue)] bg-white border border-[var(--border)] hover:bg-[var(--surface-2)] text-[11px] font-bold transition flex items-center gap-1 cursor-pointer shadow-sm"
                      >
                        <Eye className="w-3 h-3 text-[var(--blue)]" />
                        <span>{item.verificationStatus === "YET_TO_BE_VERIFIED" ? "REVIEW" : "VIEW"}</span>
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── NEW DOCUMENT MODAL ── */}
      {showUploadModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/40 backdrop-blur-sm">
          {/* Modal Container */}
          <div className="w-full max-w-[800px] bg-white border border-[var(--border)] rounded-2xl shadow-2xl flex flex-col overflow-hidden relative p-8">
            {/* HEADER */}
            <div className="flex items-center justify-between w-full mb-6 pb-4 border-b border-[var(--border)]">
              <div className="flex items-center gap-4">
                <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-blue-50 border border-blue-200 shrink-0">
                  <UploadCloud className="w-6 h-6 text-[var(--blue)]" />
                </div>
                <div>
                  <h3 className="text-xl font-bold text-[var(--navy)] tracking-tight">
                    ADD NEW DOCUMENT
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] mt-0.5 font-mono">
                    Select document category for ingestion
                  </p>
                </div>
              </div>

              <button
                onClick={() => setShowUploadModal(false)}
                className="w-8 h-8 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* TABS */}
            <div className="flex gap-4 mb-6">
              {/* Digital Tab */}
              <button
                type="button"
                onClick={() => {
                  setUploadTab("DIGITAL");
                  setUploadMsg(null);
                }}
                className={`flex-1 py-3 px-4 rounded-xl flex items-center justify-center gap-2.5 font-bold text-xs transition-all cursor-pointer ${
                  uploadTab === "DIGITAL"
                    ? "bg-[var(--blue)] text-white shadow-sm"
                    : "bg-white border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                }`}
              >
                <FileCode className="w-4 h-4" />
                <span>DIGITAL FILE (PDF / DOCX / TXT)</span>
              </button>

              {/* OCR Tab */}
              <button
                type="button"
                onClick={() => {
                  setUploadTab("OCR");
                  setUploadMsg(null);
                }}
                className={`flex-1 py-3 px-4 rounded-xl flex items-center justify-center gap-2.5 font-bold text-xs transition-all cursor-pointer ${
                  uploadTab === "OCR"
                    ? "bg-[var(--blue)] text-white shadow-sm"
                    : "bg-white border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
                }`}
              >
                <ImageIcon className="w-4 h-4" />
                <span>HANDWRITTEN NOTE / OCR</span>
              </button>
            </div>

            {/* DESCRIPTION & UPLOAD ZONE */}
            <div className="flex-1 flex flex-col min-h-0 w-full">
              {uploadTab === "DIGITAL" ? (
                <div className="relative w-full rounded-2xl border-2 border-dashed border-blue-200 bg-blue-50/40 hover:bg-blue-50/80 flex flex-col items-center justify-center p-10 transition-colors cursor-pointer text-center">
                  <input
                    type="file"
                    onChange={handleDigitalFileUpload}
                    accept=".pdf,.txt,.csv,.docx,.log"
                    disabled={uploading}
                    className="absolute inset-0 opacity-0 cursor-pointer w-full h-full disabled:cursor-not-allowed z-20"
                  />

                  <div className="w-14 h-14 rounded-full bg-white border border-blue-200 flex items-center justify-center mb-4 shadow-sm">
                    <UploadCloud className={`w-7 h-7 text-[var(--blue)] ${uploading ? 'animate-bounce' : ''}`} />
                  </div>

                  <h4 className="text-base font-bold text-[var(--navy)] mb-1">
                    {uploading ? (
                      "Parsing & Verifying Document..."
                    ) : (
                      <>Click or Drag <span className="text-[var(--blue)]">PDF / DOCX / TXT</span> here</>
                    )}
                  </h4>

                  <p className="text-xs text-[var(--text-muted)] font-mono">
                    Supports PDF, TXT, CSV, DOCX (Max 50MB) • Auto-Verified
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <p className="text-xs text-[var(--text-muted)] leading-relaxed font-sans">
                    Upload photos or scans of handwritten field notes, shift logs, or inspection checklists. Selected OCR Engine will transcribe and place the document in the verification queue.
                  </p>

                  <form onSubmit={handleOcrSubmit} className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-[var(--navy)] uppercase tracking-wider block font-mono">Note Title (Optional)</label>
                        <input
                          type="text"
                          value={ocrTitle}
                          onChange={(e) => setOcrTitle(e.target.value)}
                          placeholder="e.g. Shift B - Pump 2 Inspection Log"
                          className="w-full bg-white border border-[var(--border)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--blue)] shadow-sm"
                        />
                      </div>
                      <div className="space-y-1.5">
                        <label className="text-[11px] font-bold text-[var(--navy)] uppercase tracking-wider block font-mono">OCR Engine</label>
                        <select
                          value={ocrModel}
                          onChange={(e) => setOcrModel(e.target.value)}
                          className="w-full bg-white border border-[var(--border)] rounded-lg px-3.5 py-2.5 text-xs text-[var(--navy)] font-semibold focus:outline-none focus:border-[var(--blue)] shadow-sm cursor-pointer"
                        >
                          <option value="mistral-ocr-latest">Mistral OCR Engine</option>
                          <option value="pixtral-12b-2409">Pixtral Vision Engine</option>
                        </select>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="text-[11px] font-bold text-[var(--navy)] uppercase tracking-wider block font-mono">Handwritten Image File</label>
                      {!ocrFile ? (
                        <div className="relative w-full rounded-xl border-2 border-dashed border-slate-300 bg-slate-50 hover:bg-slate-100 flex items-center p-4 transition-colors cursor-pointer">
                          <input
                            type="file"
                            accept="image/*,.pdf"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              if (f) setOcrFile(f);
                            }}
                            className="absolute inset-0 opacity-0 cursor-pointer w-full h-full z-10"
                          />
                          <div className="flex items-center gap-3 w-full pointer-events-none">
                            <div className="p-2.5 bg-white rounded-lg border border-slate-200 text-[var(--blue)] shadow-sm">
                              <ImageIcon className="w-5 h-5" />
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-xs font-bold text-[var(--navy)] truncate">
                                Click or drag to select handwritten image / PDF...
                              </p>
                              <p className="text-[10.5px] text-[var(--text-muted)] font-mono">Supports JPG, PNG, WEBP, PDF</p>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <div className="w-full rounded-xl border border-[var(--border)] bg-[var(--surface-2)] flex items-center justify-between p-3.5 shadow-sm">
                          <div className="flex items-center gap-3 min-w-0 flex-1">
                            <div className="p-2 bg-white rounded-lg border border-[var(--border)] text-[var(--blue)] shrink-0 shadow-sm">
                              <ImageIcon className="w-5 h-5" />
                            </div>
                            <div className="min-w-0 flex-1">
                              <p className="text-xs font-bold text-[var(--navy)] truncate font-mono">
                                {ocrFile.name}
                              </p>
                              <p className="text-[10.5px] text-emerald-700 font-mono">
                                {(ocrFile.size / 1024).toFixed(1)} KB • Ready for OCR processing
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 ml-3">
                            <label className="cursor-pointer px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--text-muted)] bg-white border border-[var(--border)] hover:bg-slate-50 transition-colors shadow-sm">
                              Change
                              <input
                                type="file"
                                accept="image/*,.pdf"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0];
                                  if (f) setOcrFile(f);
                                }}
                              />
                            </label>

                            <button
                              type="submit"
                              disabled={uploading}
                              className="px-4 py-2 rounded-lg text-xs font-bold text-white bg-[var(--blue)] hover:bg-[#165bc6] transition-colors flex items-center gap-1.5 cursor-pointer shadow-sm disabled:opacity-50"
                            >
                              {uploading ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                              <span>{uploading ? "TRANSCRIBING..." : "RUN TRANSCRIBER"}</span>
                            </button>
                          </div>
                        </div>
                      )}
                    </div>
                  </form>
                </div>
              )}

              {/* Status Message Area */}
              {uploadMsg && (
                <div
                  className={`mt-4 p-3.5 rounded-lg text-xs font-mono flex items-center gap-2.5 border ${
                    uploadMsg.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-emerald-800"
                      : uploadMsg.type === "duplicate"
                      ? "bg-amber-50 border-amber-200 text-amber-800"
                      : "bg-red-50 border-red-200 text-red-800"
                  }`}
                >
                  {uploadMsg.type === "success" && <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />}
                  {uploadMsg.type === "duplicate" && <AlertTriangle className="w-4 h-4 shrink-0 text-amber-600" />}
                  {uploadMsg.type === "error" && <XCircle className="w-4 h-4 shrink-0 text-red-600" />}
                  <span>{uploadMsg.text}</span>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ── DOCUMENT & NOTE DETAIL / VERIFICATION MODAL ── */}
      {activeItem && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center p-4 sm:p-6 bg-black/40 backdrop-blur-sm">
          <div className="w-full max-w-[1400px] h-[90vh] bg-white border border-[var(--border)] rounded-2xl shadow-2xl flex flex-col overflow-hidden relative">
            {/* Modal Header - Fixed at top */}
            <div className="shrink-0 sticky top-0 z-20 px-8 py-5 flex items-center justify-between border-b border-[var(--border)] bg-slate-50">
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl flex items-center justify-center bg-blue-50 border border-blue-200 text-[var(--blue)]">
                  {activeItem.sourceType === "DIGITAL_DOC" ? <FileCode className="w-6 h-6" /> : <ImageIcon className="w-6 h-6" />}
                </div>
                <div>
                  <h3 className="text-lg font-bold text-[var(--navy)] tracking-tight flex items-center gap-3">
                    {activeItem.title}
                    <span className="px-2.5 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-blue-50 text-[var(--blue)] border border-blue-200">
                      {activeItem.sourceType === "DIGITAL_DOC" ? `DIGITAL ${activeItem.fileType || "PDF"}` : "HANDWRITTEN OCR"}
                    </span>
                  </h3>
                  <p className="text-xs text-[var(--text-muted)] font-mono mt-0.5">ID: {activeItem.id}</p>
                </div>
              </div>
              <button
                onClick={() => setActiveItem(null)}
                className="w-9 h-9 rounded-full bg-slate-100 hover:bg-slate-200 flex items-center justify-center text-slate-500 hover:text-slate-800 transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Modal Body - Grid with independently scrolling columns */}
            <div className="flex-1 min-h-0 p-8 flex flex-col">
              {itemDetailLoading ? (
                <div className="py-20 flex-1 flex flex-col items-center justify-center text-center text-[var(--text-muted)] space-y-3 font-mono">
                  <RefreshCw className="w-8 h-8 animate-spin mx-auto text-[var(--blue)]" />
                  <p className="text-sm">Loading document details &amp; verified evidence...</p>
                </div>
              ) : activeItem.sourceType === "DIGITAL_DOC" && digitalDocDetails ? (
                /* Digital Document Content */
                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-6 h-full">
                  {/* Left Column: PDF Preview */}
                  <div className="flex flex-col h-full min-h-0 overflow-hidden bg-white border border-[var(--border)] rounded-xl shadow-sm">
                    <div className="px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-2)] flex items-center gap-3 shrink-0">
                      <ScanText className="w-5 h-5 text-[var(--blue)]" />
                      <h4 className="text-[13px] font-bold text-[var(--navy)] uppercase tracking-wider font-mono">DOCUMENT PREVIEW</h4>
                    </div>
                    
                    <div className="flex-1 min-h-0 relative p-4 flex flex-col">
                      <div className="flex-1 min-h-0 bg-slate-100 rounded-xl overflow-hidden border border-[var(--border)]">
                        {activeItem.filename?.toLowerCase().match(/\.(png|jpe?g|gif|webp)$/i) || ["PNG", "JPEG", "JPG", "GIF"].includes((digitalDocDetails.document.document_type || digitalDocDetails.document.doc_type || "").toUpperCase()) ? (
                          <div className="w-full h-full flex items-center justify-center p-2">
                            <img 
                              src={docContentBlobUrl || `${API_BASE_URL}/api/documents/${digitalDocDetails.document.id}/content`}
                              alt="Document Preview"
                              className="max-w-full max-h-full object-contain"
                            />
                          </div>
                        ) : (
                          <iframe
                            src={docContentBlobUrl ? `${docContentBlobUrl}#view=Fit` : `${API_BASE_URL}/api/documents/${digitalDocDetails.document.id}/content#view=Fit`}
                            className="w-full h-full bg-white border-0"
                            title="Document Preview"
                          />
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Details & Events */}
                  <div className="flex flex-col space-y-5 overflow-y-auto min-h-0 h-full pr-2 custom-scrollbar">
                    
                    <div className="p-5 bg-white border border-[var(--border)] rounded-xl shadow-sm shrink-0">
                      <h4 className="text-[13px] font-bold text-[var(--navy)] flex items-center gap-2 uppercase tracking-wider mb-4 font-mono">
                        <Info className="w-4 h-4 text-[var(--blue)]" /> Document Information
                      </h4>
                      <div className="grid grid-cols-2 gap-y-4 gap-x-4 text-xs font-mono">
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">ID:</span>
                          <span className="text-[var(--navy)] font-semibold break-words">{digitalDocDetails.document.id}</span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">TYPE:</span>
                          <span className="text-[var(--navy)] font-semibold uppercase break-words">{digitalDocDetails.document.document_type || digitalDocDetails.document.doc_type || "PDF"}</span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">STATUS:</span>
                          <span className="text-emerald-700 font-bold flex items-center gap-1.5"><div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div> VERIFIED</span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">EVENTS COUNT:</span>
                          <span className="text-[var(--blue)] font-bold">{digitalDocDetails.extracted_events?.length || 0}</span>
                        </div>
                      </div>
                    </div>

                    <div className="p-5 bg-white border border-[var(--border)] rounded-xl shadow-sm shrink-0">
                      <h4 className="text-[13px] font-bold text-[var(--navy)] flex items-center gap-2 uppercase tracking-wider mb-4 font-mono">
                        <FileText className="w-4 h-4 text-[var(--blue)]" /> Imported Details
                      </h4>
                      <div className="grid grid-cols-2 gap-y-4 gap-x-4 text-xs font-mono">
                        <div className="col-span-2">
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">FILE NAME:</span>
                          <span className="text-[var(--navy)] font-semibold break-words">{digitalDocDetails.document.filename}</span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">WELL ID:</span>
                          <span className="text-[var(--navy)] font-semibold break-words">{digitalDocDetails.document.source_metadata?.well_id || activeItem.wellId || "N/A"}</span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">DEPTH:</span>
                          <span className="text-[var(--navy)] font-semibold break-words">{digitalDocDetails.document.source_metadata?.depth || "N/A"}</span>
                        </div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">WATER DEPTH:</span>
                          <span className="text-[var(--navy)] font-semibold break-words">{digitalDocDetails.document.source_metadata?.water_depth || "N/A"}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">REPORT PERIOD:</span>
                          <span className="text-[var(--navy)] font-semibold break-words">{digitalDocDetails.document.source_metadata?.report_period || "N/A"}</span>
                        </div>
                        <div className="col-span-2">
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">ABNORMAL REMARKS:</span>
                          <span className="text-[var(--navy)] font-semibold break-words">{digitalDocDetails.document.source_metadata?.abnormal_remarks || "Stable"}</span>
                        </div>
                      </div>
                    </div>

                    {/* Extracted Events Section */}
                    <details className="w-full shrink-0 group [&_summary::-webkit-details-marker]:hidden mb-4">
                      <summary className="w-full flex items-center justify-between p-4 cursor-pointer bg-slate-50 border border-[var(--border)] rounded-xl hover:bg-slate-100 transition-colors list-none">
                        <span className="text-[13px] font-bold text-[var(--navy)] font-mono tracking-wider flex items-center gap-2">
                          <Layers className="w-4 h-4 text-[var(--blue)]" />
                          EXTRACTED EVENTS &amp; OPERATIONAL EPISODES ({digitalDocDetails.extracted_events?.length || 0})
                        </span>
                        <ChevronRight className="w-5 h-5 text-[var(--blue)] group-open:rotate-90 transition-transform" />
                      </summary>
                      <div className="p-4 mt-3 space-y-3 border border-[var(--border)] rounded-xl bg-white">
                        {digitalDocDetails.extracted_events?.length > 0 ? digitalDocDetails.extracted_events.map((ev: any, evIdx: number) => (
                          <div key={`${ev.id || 'ev'}-${evIdx}`} className="p-3 border border-[var(--border)] rounded-lg bg-[var(--surface-2)] space-y-1.5">
                            <div className="flex items-center justify-between text-xs font-mono">
                              <span className="font-bold text-[var(--blue)]">{ev.event_type || "Drilling Event"}</span>
                              <span className="text-[var(--text-muted)]">MD: {ev.onset_md ? `${ev.onset_md}m` : "N/A"}</span>
                            </div>
                            <p className="text-xs text-[var(--text)] font-mono leading-relaxed">{ev.summary || ev.raw_text}</p>
                          </div>
                        )) : (
                          <p className="text-xs text-[var(--text-muted)] font-mono">No events extracted.</p>
                        )}
                      </div>
                    </details>
                    
                  </div>
                </div>
              ) : noteDetails ? (
                /* Handwritten OCR Note Review & Edit */
                <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-[55fr_45fr] gap-6 h-full">
                  {/* Left Column: Image Preview and Transcription */}
                  <div className="flex flex-col h-full min-h-0 overflow-hidden gap-5">
                    <div className="flex-1 min-h-0 flex flex-col bg-white border border-[var(--border)] rounded-xl shadow-sm">
                      <div className="px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-2)] flex items-center gap-3 shrink-0">
                        <ScanText className="w-5 h-5 text-[var(--blue)]" />
                        <h4 className="text-[13px] font-bold text-[var(--navy)] uppercase tracking-wider font-mono">SCANNED NOTE IMAGE</h4>
                      </div>
                      <div className="flex-1 min-h-0 relative p-4 flex flex-col">
                        <div className="w-full flex-1 min-h-0 rounded-xl flex items-center justify-center overflow-hidden border border-[var(--border)] bg-slate-100">
                          <img
                            src={noteImageBlobUrl || `${API_BASE_URL}/api/v1/notes/images/${encodeURIComponent(
                              (noteDetails.metadata?.storage as any)?.stored_filename ||
                              noteDetails.storage_path?.split('/').pop() ||
                              noteDetails.public_url?.split('/').pop() ||
                              (noteDetails.metadata?.storage as any)?.filename ||
                              activeItem.filename ||
                              noteDetails.id
                            )}`}
                            alt="Scanned Handwritten Note"
                            className="max-w-full max-h-full object-contain p-2"
                            onError={(e) => {
                              const target = e.currentTarget;
                              if (!target.src.includes("fallback")) {
                                target.src = `${API_BASE_URL}/api/v1/notes/images/${encodeURIComponent(noteDetails.id)}?fallback=1`;
                              }
                            }}
                          />
                        </div>
                      </div>
                    </div>
                    
                    {/* Transcribed Text */}
                    <div className="h-1/3 min-h-[150px] flex flex-col shrink-0 bg-white border border-[var(--border)] rounded-xl shadow-sm">
                      <div className="px-5 py-3 border-b border-[var(--border)] bg-[var(--surface-2)] flex items-center gap-3 shrink-0">
                        <FileText className="w-5 h-5 text-[var(--blue)]" />
                        <h4 className="text-[13px] font-bold text-[var(--navy)] uppercase tracking-wider font-mono">TRANSCRIBED TEXT</h4>
                      </div>
                      <div className="p-4 flex-1 min-h-0 overflow-y-auto custom-scrollbar">
                        <p className="text-xs text-[var(--text)] whitespace-pre-wrap font-mono leading-relaxed bg-[var(--surface-2)] p-3 rounded-lg border border-[var(--border)]">
                          {noteDetails.verified_text || noteDetails.raw_ocr_text || "No transcription available."}
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Right Column: Details */}
                  <div className="flex flex-col space-y-5 overflow-y-auto min-h-0 h-full pr-2 custom-scrollbar">
                    {/* Note Information */}
                    <div className="p-5 bg-white border border-[var(--border)] rounded-xl shadow-sm shrink-0">
                      <h4 className="text-[13px] font-bold text-[var(--navy)] flex items-center gap-2 uppercase tracking-wider mb-4 font-mono">
                        <Info className="w-4 h-4 text-[var(--blue)]" /> Note Information
                      </h4>
                      <div className="grid grid-cols-2 gap-y-4 gap-x-4 text-xs font-mono">
                        <div><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">ID:</span><span className="text-[var(--navy)] font-semibold break-words">{noteDetails.id}</span></div>
                        <div><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">SOURCE:</span><span className="text-[var(--navy)] font-semibold uppercase break-words">HANDWRITTEN OCR</span></div>
                        <div>
                          <span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">STATUS:</span>
                          <span className={noteDetails.verification_status === "VERIFIED" ? "text-emerald-700 font-bold flex items-center gap-1.5" : noteDetails.verification_status === "REJECTED" ? "text-red-700 font-bold" : "text-amber-700 font-bold"}>
                            {noteDetails.verification_status === "VERIFIED" && <div className="w-1.5 h-1.5 rounded-full bg-emerald-500"></div>}
                            {noteDetails.verification_status === "VERIFIED" ? "VERIFIED" : noteDetails.verification_status === "REJECTED" ? "REJECTED" : "YET TO BE VERIFIED"}
                          </span>
                        </div>
                        <div><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">CONFIDENCE:</span><span className="text-[var(--navy)] font-semibold">{noteDetails.confidence ? `${(noteDetails.confidence * 100).toFixed(1)}%` : "HIGH"}</span></div>
                      </div>
                    </div>

                    {/* Imported Note Details */}
                    <div className="p-5 bg-white border border-[var(--border)] rounded-xl shadow-sm shrink-0">
                      <h4 className="text-[13px] font-bold text-[var(--navy)] flex items-center gap-2 uppercase tracking-wider mb-4 font-mono">
                        <FileText className="w-4 h-4 text-[var(--blue)]" /> Imported Details
                      </h4>
                      <div className="grid grid-cols-2 gap-y-4 gap-x-4 text-xs font-mono">
                        <div className="col-span-2"><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">FILE NAME:</span><span className="text-[var(--navy)] font-semibold break-words">{noteDetails.title || noteDetails.metadata?.storage?.filename || activeItem.filename}</span></div>
                        <div><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">WELL ID:</span><span className="text-[var(--navy)] font-semibold break-words">{noteDetails.structured_data?.well_id || noteDetails.well_id || "N/A"}</span></div>
                        <div><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">DEPTH:</span><span className="text-[var(--navy)] font-semibold break-words">{noteDetails.structured_data?.depth || "N/A"}</span></div>
                        <div><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">WATER DEPTH:</span><span className="text-[var(--navy)] font-semibold break-words">{noteDetails.structured_data?.water_depth || "N/A"}</span></div>
                        <div className="col-span-2"><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">REPORT PERIOD:</span><span className="text-[var(--navy)] font-semibold break-words">{noteDetails.structured_data?.report_period || "N/A"}</span></div>
                        <div className="col-span-2"><span className="text-[var(--text-muted)] block text-[10px] uppercase tracking-wider mb-1">ABNORMAL REMARKS:</span><span className="text-[var(--navy)] font-semibold break-words">{noteDetails.structured_data?.abnormal_remarks || "Stable"}</span></div>
                      </div>
                    </div>

                    {/* Human Verification & Editing Action */}
                    <div className="p-5 bg-white border border-[var(--border)] rounded-xl shadow-sm shrink-0">
                      <div className="flex items-center justify-between mb-3">
                        <h4 className="text-[13px] font-bold text-[var(--navy)] uppercase tracking-wider font-mono">Human Verification &amp; Edit</h4>
                        <span className="text-[10px] text-[var(--text-muted)] font-mono">Edit to promote to Ground Truth</span>
                      </div>
                      <textarea
                        rows={4}
                        value={editableVerifiedText}
                        onChange={(e) => setEditableVerifiedText(e.target.value)}
                        placeholder="Edit or correct OCR transcribed text..."
                        className="w-full bg-white border border-[var(--border)] rounded-xl p-3 text-xs text-[var(--text)] font-mono focus:outline-none focus:border-[var(--blue)] transition-colors resize-none shadow-sm"
                      />
                      <div className="flex items-center justify-end gap-3 pt-3">
                        {noteDetails.verification_status !== "REJECTED" && (
                          <button
                            onClick={handleRejectNote}
                            disabled={verifyingAction}
                            className="px-4 py-2 text-xs font-bold text-red-700 bg-red-50 border border-red-200 hover:bg-red-100 rounded-lg transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
                          >
                            <X className="w-4 h-4" /> REJECT OCR
                          </button>
                        )}
                        <button
                          onClick={handleVerifyNote}
                          disabled={verifyingAction}
                          className="px-4 py-2 text-xs font-bold text-white bg-[var(--blue)] hover:bg-[#165bc6] rounded-lg transition-all flex items-center gap-1.5 disabled:opacity-50 cursor-pointer shadow-sm"
                        >
                          <ShieldCheck className="w-4 h-4" /> VERIFY AS TRUTH
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* ── CHATBOT SLIDING DRAWER ── */}
      {showChatDrawer && (
        <div className="fixed inset-0 top-[70px] z-[100] bg-black/40 backdrop-blur-sm flex justify-end">
          <div className="bg-white border-l border-[var(--border)] w-full max-w-xl h-full shadow-2xl flex flex-col animate-in slide-in-from-right duration-300">
            {/* Drawer Header with Title and Clear/Exit Actions */}
            <div className="p-4 border-b border-[var(--border)] flex items-center justify-between bg-slate-50">
              <div className="flex items-center gap-3">
                <div className="p-2.5 bg-blue-50 border border-blue-200 rounded-xl text-[var(--blue)] shadow-sm">
                  <Bot className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-[var(--navy)] flex items-center gap-2">
                    AI Technical Assistant
                    <span className="px-2 py-0.5 rounded text-[9px] bg-blue-50 text-[var(--blue)] border border-blue-200 font-bold">
                      RAG Active
                    </span>
                  </h3>
                  <p className="text-[10px] text-[var(--text-muted)]">Grounded exclusively on your verified documents &amp; notes</p>
                </div>
              </div>
              <div className="flex items-center gap-2">
                <button
                  onClick={() => {
                    setChatMessages([
                      {
                        id: `welcome-${Date.now()}`,
                        sender: "gemini",
                        text: "Hello! I am your AI Technical Assistant powered by Grounded RAG. Ask me anything about your uploaded drilling reports, logbooks, or handwritten notes.",
                        timestamp: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
                      },
                    ]);
                  }}
                  className="px-2.5 py-1.5 text-[10px] font-bold text-[var(--text-muted)] hover:text-[var(--navy)] bg-white hover:bg-slate-100 rounded-lg border border-[var(--border)] transition cursor-pointer shadow-sm"
                  title="Clear conversation history"
                >
                  Clear Chat
                </button>
                <button
                  onClick={() => setShowChatDrawer(false)}
                  className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-red-700 bg-red-50 hover:bg-red-100 border border-red-200 rounded-xl transition cursor-pointer shadow-sm"
                  title="Exit Chat"
                >
                  <X className="w-4 h-4 text-red-600" />
                  <span>EXIT</span>
                </button>
              </div>
            </div>

            {/* Quick Prompt Pills */}
            <div className="p-3 bg-[var(--surface-2)] border-b border-[var(--border)] flex items-center gap-2 overflow-x-auto text-[11px]">
              <span className="text-[var(--text-muted)] font-bold shrink-0">Try:</span>
              <button
                onClick={() => setChatInput("Summarize the most recent daily drilling reports and equipment logs.")}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-[var(--text-muted)] hover:text-[var(--blue)] shrink-0 border border-[var(--border)] transition cursor-pointer shadow-sm"
              >
                Summarize recent reports
              </button>
              <button
                onClick={() => setChatInput("Were any high torque, pressure anomalies, or equipment warnings logged?")}
                className="px-2.5 py-1 rounded-lg bg-white hover:bg-blue-50 text-[var(--text-muted)] hover:text-[var(--blue)] shrink-0 border border-[var(--border)] transition cursor-pointer shadow-sm"
              >
                Check equipment anomalies
              </button>
            </div>

            {/* Messages Feed */}
            <div className="flex-1 p-4 overflow-y-auto space-y-4">
              {chatMessages.map((msg) => (
                <div
                  key={msg.id}
                  className={`flex flex-col ${msg.sender === "user" ? "items-end" : "items-start"}`}
                >
                  <div
                    className={`max-w-[88%] rounded-2xl p-3.5 text-xs leading-relaxed ${
                      msg.sender === "user"
                        ? "bg-[var(--blue)] text-white rounded-br-none shadow-sm"
                        : "bg-white border border-[var(--border)] text-[var(--text)] rounded-bl-none shadow-sm"
                    }`}
                  >
                    <p className="whitespace-pre-wrap">{msg.text}</p>

                    {/* Source Citations */}
                    {msg.sources && msg.sources.length > 0 && (
                      <div className="mt-3 pt-2.5 border-t border-[var(--border)] space-y-1.5">
                        <span className="text-[10px] font-bold text-[var(--blue)] block uppercase tracking-wider">
                          Referenced Sources ({msg.sources.length}):
                        </span>
                        {msg.sources.map((src, idx) => (
                          <div
                            key={idx}
                            className="text-[10px] bg-slate-50 border border-[var(--border)] rounded-lg p-2 text-[var(--text-muted)] flex items-start gap-1.5"
                          >
                            <span className="text-[var(--blue)] font-bold">[{idx + 1}]</span>
                            <div className="flex-1">
                              <strong className="text-[var(--navy)]">{src.title}</strong> — {src.section}
                              {src.verified_at && (
                                <span className="text-[var(--text-muted)] block text-[9px]">Verified: {new Date(src.verified_at).toLocaleDateString()}</span>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                  <span className="text-[9px] text-[var(--text-muted)] mt-1 px-1">{msg.timestamp}</span>
                </div>
              ))}

              {chatLoading && (
                <div className="flex items-center gap-2 p-3 bg-white border border-[var(--border)] rounded-2xl rounded-bl-none text-xs text-[var(--blue)] max-w-[75%] animate-pulse shadow-sm">
                  <Sparkles className="w-4 h-4 animate-spin text-[var(--blue)]" />
                  <span>AI assistant is querying verified knowledge index...</span>
                </div>
              )}
            </div>

            {/* Chat Input Bar */}
            <form onSubmit={handleChatSubmit} className="p-3.5 border-t border-[var(--border)] bg-white">
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={chatInput}
                  onChange={(e) => setChatInput(e.target.value)}
                  placeholder="Ask a technical question based on your documents..."
                  className="flex-1 bg-slate-50 border border-[var(--border)] focus:border-[var(--blue)] rounded-xl px-3.5 py-2.5 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={!chatInput.trim() || chatLoading}
                  className="p-2.5 bg-[var(--blue)] hover:bg-[#165bc6] disabled:opacity-50 text-white rounded-xl transition shadow-sm cursor-pointer"
                >
                  <Send className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  </div>
);
};

export default DocumentsPage;
