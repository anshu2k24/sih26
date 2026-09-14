/**
 * RAG Search Page
 * ================
 * Hybrid search + optional AI Q&A interface for the PS121 RAG module.
 *
 * STANDALONE PAGE — does not modify any existing pages.
 * Mount at route /rag in App.tsx (see docs/integration.md).
 *
 * Features:
 * - Hybrid search (semantic + keyword + metadata)
 * - Metadata filters (date range, tags, identifiers)
 * - Full provenance display (note → OCR run → image)
 * - AI Q&A mode with source citations
 * - RAG health status indicator
 */

import React, { useState, useCallback, useRef, useEffect } from "react";
import {
  Search,
  Brain,
  Tag,
  Calendar,
  Fingerprint,
  ChevronDown,
  ChevronUp,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Activity,
  Zap,
  BookOpen,
  Link,
  BarChart3,
  X,
  Send,
  Info,
  RefreshCw,
  Shield,
} from "lucide-react";
import {
  ragSearch,
  ragQuery,
  getRAGHealth,
  type SearchResult,
  type SourceCitation,
  type SearchFilters,
  type RAGHealth,
} from "../services/ragApi";

// ── Types ─────────────────────────────────────────────────────────────────

type Mode = "search" | "qa";
type SearchMode = "hybrid" | "semantic" | "keyword" | "metadata";

interface SearchState {
  query: string;
  mode: SearchMode;
  filters: SearchFilters;
  tags: string;
  identifiers: string;
  dateFrom: string;
  dateTo: string;
  topK: number;
}

interface ResultsState {
  results: SearchResult[];
  duration_ms: number | null;
  query: string;
  mode: string;
}

interface QAState {
  question: string;
  answer: string | null;
  sources: SourceCitation[];
  llm_used: boolean;
  insufficient: boolean;
  duration_ms: number | null;
  retrieval_count: number;
}

// ── Sub-Components ────────────────────────────────────────────────────────

function HealthBadge({ health }: { health: RAGHealth | null }) {
  if (!health) return null;
  const ok = health.status === "HEALTHY";
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-mono font-bold border ${
        ok
          ? "bg-emerald-50 text-emerald-700 border-emerald-200"
          : "bg-amber-50 text-amber-700 border-amber-200"
      }`}
    >
      <span className={`w-1.5 h-1.5 rounded-full ${ok ? "bg-emerald-500 animate-pulse" : "bg-amber-500"}`} />
      {health.status}
    </span>
  );
}

function ScoreBar({ score, label, color }: { score: number | null; label: string; color: string }) {
  if (score === null || score === undefined) return null;
  return (
    <div className="flex items-center gap-2">
      <span className="text-[10px] text-slate-500 font-mono w-14 shrink-0">{label}</span>
      <div className="flex-1 bg-slate-100 rounded-full h-1.5 border border-slate-200">
        <div
          className={`h-1.5 rounded-full ${color} transition-all duration-500`}
          style={{ width: `${Math.min(100, score * 100)}%` }}
        />
      </div>
      <span className="text-[10px] font-mono text-slate-600 w-10 text-right">
        {(score * 100).toFixed(0)}%
      </span>
    </div>
  );
}

function ProvenancePanel({ result }: { result: SearchResult }) {
  const [open, setOpen] = useState(false);
  const prov = result.provenance;

  return (
    <div className="mt-3 border-t border-[var(--border)] pt-2">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-1.5 text-[11px] text-[var(--blue)] hover:underline font-mono transition-colors cursor-pointer"
      >
        <Link className="w-3 h-3" />
        PROVENANCE
        {open ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
      </button>
      {open && prov && (
        <div className="mt-2.5 p-3 rounded-lg bg-slate-50 border border-slate-200 grid grid-cols-2 gap-x-4 gap-y-1.5 text-[11px] font-mono">
          {[
            ["NOTE ID", prov.note_id?.slice(0, 8) + "..."],
            ["CHUNK ID", prov.chunk_id?.slice(0, 8) + "..."],
            ["VERIFIED BY", prov.verified_by || "—"],
            ["VERIFIED AT", prov.verified_at ? new Date(prov.verified_at).toLocaleDateString() : "—"],
            ["SOURCE FILE", prov.source_file_id?.slice(0, 12) + "..." || "—"],
            ["OCR RUN", prov.ocr_run_id?.slice(0, 8) + "..." || "—"],
            ["VERSION", String(prov.version)],
            ["STATUS", prov.verification_status],
          ].map(([k, v]) => (
            <div key={k} className="flex gap-2">
              <span className="text-slate-500 w-24 shrink-0 font-semibold">{k}</span>
              <span className="text-slate-800 truncate">{v}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ResultCard({ result, index }: { result: SearchResult; index: number }) {
  const [expanded, setExpanded] = useState(false);
  const isLong = result.text.length > 280;
  const displayText = isLong && !expanded ? result.text.slice(0, 280) + "…" : result.text;

  const sectionColor: Record<string, string> = {
    observations: "text-amber-700 bg-amber-50 border-amber-200",
    measurements: "text-blue-700 bg-blue-50 border-blue-200",
    tasks: "text-purple-700 bg-purple-50 border-purple-200",
    entities: "text-emerald-700 bg-emerald-50 border-emerald-200",
    title: "text-blue-700 bg-blue-50 border-blue-200",
    summary: "text-slate-700 bg-slate-100 border-slate-200",
    body: "text-slate-600 bg-slate-50 border-slate-200",
  };
  const sectionStyle = sectionColor[result.section] || sectionColor.body;

  return (
    <div className="bg-white border border-[var(--border)] rounded-xl p-5 shadow-sm space-y-3 transition-all hover:border-[var(--blue)]">
      {/* Header */}
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <span className="flex-shrink-0 w-6 h-6 rounded bg-slate-100 border border-slate-200 text-slate-700 text-[11px] font-mono font-bold flex items-center justify-center">
            {index + 1}
          </span>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--navy)] truncate">{result.title}</p>
            <span className={`inline-block mt-1 px-2 py-0.5 rounded text-[10px] font-mono font-bold border ${sectionStyle}`}>
              {result.section.toUpperCase()}
            </span>
          </div>
        </div>

        {/* Score badge */}
        <div className="flex-shrink-0 flex flex-col items-end gap-1">
          <div className="px-2.5 py-1 rounded-lg bg-blue-50 border border-blue-200">
            <span className="text-[var(--blue)] font-mono font-bold text-xs">
              {(result.score * 100).toFixed(0)}% MATCH
            </span>
          </div>
        </div>
      </div>

      {/* Content */}
      <p className="text-sm text-[var(--text)] leading-relaxed font-sans whitespace-pre-line">
        {displayText}
      </p>
      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 text-[11px] text-[var(--blue)] font-bold hover:underline font-mono transition-colors cursor-pointer"
        >
          {expanded ? "Show less" : "Show more"}
        </button>
      )}

      {/* Score breakdown */}
      {result.score_breakdown && (
        <div className="mt-3 space-y-1">
          <ScoreBar score={result.score_breakdown.semantic} label="SEMANTIC" color="bg-[var(--blue)]" />
          <ScoreBar score={result.score_breakdown.keyword} label="KEYWORD" color="bg-emerald-500" />
        </div>
      )}

      {/* Metadata tags */}
      {Array.isArray(result.metadata?.tags) && result.metadata.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5 mt-3">
          {(result.metadata.tags as string[]).map((tag) => (
            <span
              key={tag}
              className="px-2 py-0.5 bg-slate-100 border border-slate-200 rounded text-[10px] font-mono text-slate-700"
            >
              {tag}
            </span>
          ))}
        </div>
      )}

      <ProvenancePanel result={result} />
    </div>
  );
}

function QASourceCard({ source }: { source: SourceCitation }) {
  return (
    <div className="bg-white border border-[var(--border)] rounded-xl p-4 shadow-sm space-y-2">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="w-5 h-5 rounded bg-blue-50 border border-blue-200 text-[var(--blue)] text-[10px] font-mono font-bold flex items-center justify-center">
            {source.citation_index}
          </span>
          <span className="text-xs font-bold text-[var(--navy)] font-mono truncate max-w-[180px]">
            {source.title}
          </span>
        </div>
        <span className="text-[10px] font-mono font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded">
          {(source.relevance_score * 100).toFixed(0)}%
        </span>
      </div>
      <span className="text-[10px] font-mono text-slate-500 uppercase tracking-wider block">
        {source.section}
      </span>
      {source.text_preview && (
        <p className="text-[12px] text-[var(--text-muted)] leading-relaxed line-clamp-2">
          {source.text_preview}
        </p>
      )}
    </div>
  );
}

// ── Main Page ─────────────────────────────────────────────────────────────

export const RAGSearchPage: React.FC = () => {
  const [mode, setMode] = useState<Mode>("search");
  const [health, setHealth] = useState<RAGHealth | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [showFilters, setShowFilters] = useState(false);

  const [searchState, setSearchState] = useState<SearchState>({
    query: "",
    mode: "hybrid",
    filters: {},
    tags: "",
    identifiers: "",
    dateFrom: "",
    dateTo: "",
    topK: 10,
  });

  const [results, setResults] = useState<ResultsState | null>(null);
  const [qa, setQA] = useState<QAState>({
    question: "",
    answer: null,
    sources: [],
    llm_used: false,
    insufficient: false,
    duration_ms: null,
    retrieval_count: 0,
  });

  const inputRef = useRef<HTMLInputElement>(null);
  const qaRef = useRef<HTMLTextAreaElement>(null);

  // Load health on mount
  useEffect(() => {
    getRAGHealth()
      .then(setHealth)
      .catch(() => {});
  }, []);

  const buildFilters = (): SearchFilters => {
    const f: SearchFilters = {};
    if (searchState.dateFrom) f.date_from = searchState.dateFrom;
    if (searchState.dateTo) f.date_to = searchState.dateTo;
    if (searchState.tags.trim()) {
      f.tags = searchState.tags
        .split(",")
        .map((t) => t.trim())
        .filter(Boolean);
    }
    if (searchState.identifiers.trim()) {
      f.identifiers = searchState.identifiers
        .split(",")
        .map((i) => i.trim())
        .filter(Boolean);
    }
    return f;
  };

  const handleSearch = useCallback(async () => {
    if (!searchState.query.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ragSearch({
        query: searchState.query,
        top_k: searchState.topK,
        mode: searchState.mode,
        filters: buildFilters(),
      });
      setResults({
        results: res.results || [],
        duration_ms: res.duration_ms,
        query: res.query,
        mode: res.mode,
      });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [searchState]);

  const handleQA = useCallback(async () => {
    if (!qa.question.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await ragQuery({
        question: qa.question,
        top_k: searchState.topK,
        filters: buildFilters(),
      });
      setQA((prev) => ({
        ...prev,
        answer: res.answer,
        sources: res.sources || [],
        llm_used: res.llm_used,
        insufficient: res.insufficient_information,
        duration_ms: res.duration_ms,
        retrieval_count: res.retrieval_count ?? res.sources.length,
      }));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, [qa.question, searchState.topK]);

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      mode === "search" ? handleSearch() : handleQA();
    }
  };

  const modeButtons: { id: SearchMode; label: string; icon: React.ReactNode }[] = [
    { id: "hybrid", label: "Hybrid", icon: <Zap className="w-3 h-3" /> },
    { id: "semantic", label: "Semantic", icon: <Brain className="w-3 h-3" /> },
    { id: "keyword", label: "Keyword", icon: <Search className="w-3 h-3" /> },
    { id: "metadata", label: "Metadata", icon: <Tag className="w-3 h-3" /> },
  ];

  return (
    <div className="min-h-screen bg-[var(--bg)] pb-12">
      <div className="max-w-[1400px] mx-auto px-6 py-8 space-y-6">
        {/* Header */}
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 pb-2 border-b border-[var(--border)]">
          <div>
            <h1 className="text-[22px] font-bold text-[var(--navy)] tracking-tight">
              RAG INTELLIGENT SEARCH &amp; QA
            </h1>
            <p className="text-[13px] text-[var(--text-muted)] mt-1">
              Verified well documents only • Hybrid semantic vector + keyword retrieval engine
            </p>
          </div>
          <div className="flex items-center gap-3">
            <HealthBadge health={health} />
            <button
              type="button"
              onClick={() => getRAGHealth().then(setHealth).catch(() => {})}
              className="p-2 text-[var(--text-muted)] hover:text-[var(--blue)] hover:bg-[var(--surface-2)] rounded-lg transition-colors border border-[var(--border)] bg-white cursor-pointer"
              title="Refresh health"
            >
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mode Tabs */}
        <div className="flex gap-3">
          {(["search", "qa"] as Mode[]).map((m) => (
            <button
              key={m}
              type="button"
              id={`rag-mode-${m}`}
              onClick={() => setMode(m)}
              className={`flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-bold transition-all cursor-pointer ${
                mode === m
                  ? "bg-[var(--blue)] text-white shadow-sm"
                  : "bg-white border border-[var(--border)] text-[var(--text-muted)] hover:bg-[var(--surface-2)]"
              }`}
            >
              {m === "search" ? (
                <><Search className="w-4 h-4" /> HYBRID SEARCH</>
              ) : (
                <><BookOpen className="w-4 h-4" /> AI Q&amp;A</>
              )}
            </button>
          ))}
        </div>

        {/* Search / QA Input Panel */}
        <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm space-y-4">
          {mode === "search" ? (
            <>
              {/* Search mode controls */}
              <div className="flex gap-2">
                {modeButtons.map((b) => (
                  <button
                    key={b.id}
                    type="button"
                    id={`rag-search-mode-${b.id}`}
                    onClick={() => setSearchState((s) => ({ ...s, mode: b.id }))}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors cursor-pointer ${
                      searchState.mode === b.id
                        ? "bg-blue-50 text-[var(--blue)] border-blue-200"
                        : "bg-white text-[var(--text-muted)] border-[var(--border)] hover:bg-[var(--surface-2)]"
                    }`}
                  >
                    {React.cloneElement(b.icon as React.ReactElement<any>, { className: "w-3.5 h-3.5" })}
                    {b.label}
                  </button>
                ))}
              </div>

              <div className="relative">
                <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-[var(--text-muted)]" />
                <input
                  ref={inputRef}
                  id="rag-search-input"
                  type="text"
                  placeholder="Search verified documents... e.g. 'pump vibration above threshold'"
                  value={searchState.query}
                  onChange={(e) => setSearchState((s) => ({ ...s, query: e.target.value }))}
                  onKeyDown={handleKeyDown}
                  className="w-full bg-white border border-[var(--border)] rounded-xl pl-12 pr-10 py-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--blue)] shadow-sm transition-all"
                />
                {searchState.query && (
                  <button
                    type="button"
                    onClick={() => setSearchState((s) => ({ ...s, query: "" }))}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                  >
                    <X className="w-4 h-4" />
                  </button>
                )}
              </div>
            </>
          ) : (
            <div className="relative">
              <Brain className="absolute left-4 top-4 w-5 h-5 text-[var(--blue)]" />
              <textarea
                ref={qaRef}
                id="rag-qa-input"
                placeholder="Ask a question about verified documents... e.g. 'What vibration issues were reported in August 2026?'"
                value={qa.question}
                onChange={(e) => setQA((prev) => ({ ...prev, question: e.target.value }))}
                onKeyDown={handleKeyDown}
                rows={3}
                className="w-full bg-white border border-[var(--border)] rounded-xl pl-12 pr-12 py-3.5 text-sm text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--blue)] shadow-sm transition-all resize-none"
              />
              {!health?.llm_enabled && (
                <div className="mt-2 flex items-center gap-2 text-[12px] text-amber-700 bg-amber-50 p-2 rounded-lg border border-amber-200 font-sans">
                  <Info className="w-4 h-4 shrink-0 text-amber-600" />
                  LLM disabled — search-only mode. Set RAG_LLM_ENABLED=true to enable AI answers.
                </div>
              )}
            </div>
          )}

          {/* Filters */}
          <div>
            <button
              type="button"
              id="rag-filters-toggle"
              onClick={() => setShowFilters((v) => !v)}
              className="flex items-center gap-1.5 text-xs font-semibold text-[var(--blue)] hover:underline cursor-pointer"
            >
              FILTERS
              {showFilters ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
              {(searchState.dateFrom || searchState.dateTo || searchState.tags || searchState.identifiers) && (
                <span className="w-2 h-2 rounded-full bg-[var(--blue)]" />
              )}
            </button>

            {showFilters && (
              <div className="mt-3 grid grid-cols-2 md:grid-cols-4 gap-3 bg-[var(--surface-2)] p-4 rounded-xl border border-[var(--border)]">
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
                    <Calendar className="inline w-3 h-3 mr-1 text-[var(--blue)]" />Date From
                  </label>
                  <input
                    id="rag-filter-date-from"
                    type="date"
                    value={searchState.dateFrom}
                    onChange={(e) => setSearchState((s) => ({ ...s, dateFrom: e.target.value }))}
                    className="w-full bg-white border border-[var(--border)] rounded-lg px-3 py-1.5 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--blue)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
                    <Calendar className="inline w-3 h-3 mr-1 text-[var(--blue)]" />Date To
                  </label>
                  <input
                    id="rag-filter-date-to"
                    type="date"
                    value={searchState.dateTo}
                    onChange={(e) => setSearchState((s) => ({ ...s, dateTo: e.target.value }))}
                    className="w-full bg-white border border-[var(--border)] rounded-lg px-3 py-1.5 text-xs text-[var(--text)] focus:outline-none focus:border-[var(--blue)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
                    <Tag className="inline w-3 h-3 mr-1 text-[var(--blue)]" />Tags
                  </label>
                  <input
                    id="rag-filter-tags"
                    type="text"
                    placeholder="Maintenance, Vibration"
                    value={searchState.tags}
                    onChange={(e) => setSearchState((s) => ({ ...s, tags: e.target.value }))}
                    className="w-full bg-white border border-[var(--border)] rounded-lg px-3 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--blue)]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[var(--text-muted)] mb-1 uppercase tracking-wider">
                    <Fingerprint className="inline w-3 h-3 mr-1 text-[var(--blue)]" />Identifiers
                  </label>
                  <input
                    id="rag-filter-identifiers"
                    type="text"
                    placeholder="MUD-PUMP-008"
                    value={searchState.identifiers}
                    onChange={(e) => setSearchState((s) => ({ ...s, identifiers: e.target.value }))}
                    className="w-full bg-white border border-[var(--border)] rounded-lg px-3 py-1.5 text-xs text-[var(--text)] placeholder:text-[var(--text-faint)] focus:outline-none focus:border-[var(--blue)]"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Action button */}
          <div className="flex items-center justify-between pt-2 border-t border-[var(--border)]">
            <div className="flex items-center gap-2">
              <label className="text-[12px] font-semibold text-[var(--text-muted)]">
                TOP K RESULTS:
              </label>
              <select
                id="rag-top-k"
                value={searchState.topK}
                onChange={(e) => setSearchState((s) => ({ ...s, topK: Number(e.target.value) }))}
                className="bg-white border border-[var(--border)] rounded-lg px-2 py-1 text-xs font-semibold text-[var(--navy)] focus:outline-none focus:border-[var(--blue)] cursor-pointer"
              >
                {[5, 10, 20, 50].map((n) => (
                  <option key={n} value={n}>{n}</option>
                ))}
              </select>
            </div>
            <button
              id="rag-submit-btn"
              type="button"
              onClick={mode === "search" ? handleSearch : handleQA}
              disabled={loading || (mode === "search" ? !searchState.query.trim() : !qa.question.trim())}
              className="flex items-center gap-2 px-6 py-2.5 bg-[var(--blue)] hover:bg-[#165bc6] disabled:opacity-50 disabled:cursor-not-allowed text-white rounded-xl font-bold text-xs tracking-wider transition-colors shadow-sm cursor-pointer"
            >
              {loading ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : mode === "search" ? (
                <Search className="w-4 h-4" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {loading ? "PROCESSING..." : mode === "search" ? "SEARCH" : "ASK"}
            </button>
          </div>
        </div>

        {/* Error */}
        {error && (
          <div className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl p-4 text-sm text-red-700">
            <AlertCircle className="w-5 h-5 shrink-0 text-red-600" />
            {error}
          </div>
        )}

        {/* Search Results */}
        {mode === "search" && results && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <BarChart3 className="w-4 h-4 text-[var(--blue)]" />
                <span className="text-sm text-[var(--text-muted)] font-medium">
                  Found <span className="text-[var(--navy)] font-bold">{results.results.length}</span> results for{" "}
                  <span className="text-[var(--blue)] font-semibold">"{results.query}"</span>
                </span>
              </div>
              {results.duration_ms && (
                <span className="text-[12px] font-mono text-[var(--text-muted)]">
                  {results.duration_ms.toFixed(0)}ms
                </span>
              )}
            </div>

            {results.results.length === 0 ? (
              <div className="bg-white border border-[var(--border)] rounded-xl p-12 text-center text-[var(--text-muted)] shadow-sm">
                <Search className="w-10 h-10 mx-auto mb-3 opacity-30 text-[var(--blue)]" />
                <p className="text-sm font-semibold text-[var(--text)]">No matching documents found</p>
                <p className="text-xs mt-1 text-[var(--text-muted)]">
                  Try different search keywords or check if the document is verified and indexed.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {results.results.map((r, i) => (
                  <ResultCard key={r.chunk_id} result={r} index={i} />
                ))}
              </div>
            )}
          </div>
        )}

        {/* Q&A Results */}
        {mode === "qa" && qa.answer !== null && (
          <div className="space-y-6">
            {/* Answer Panel */}
            <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-sm space-y-3">
              <div className="flex items-center gap-2 mb-2">
                {qa.insufficient ? (
                  <AlertCircle className="w-5 h-5 text-amber-600" />
                ) : (
                  <CheckCircle2 className="w-5 h-5 text-emerald-600" />
                )}
                <span className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider">
                  {qa.llm_used ? "AI ANSWER" : "SEARCH SUMMARY"}
                </span>
                {qa.llm_used && (
                  <span className="px-2 py-0.5 rounded-full text-[10px] font-mono font-bold text-emerald-700 bg-emerald-50 border border-emerald-200">
                    LLM GENERATED
                  </span>
                )}
                {qa.duration_ms && (
                  <span className="ml-auto text-[11px] font-mono text-[var(--text-muted)]">
                    {qa.duration_ms.toFixed(0)}ms
                  </span>
                )}
              </div>
              <p className="text-sm text-[var(--text)] leading-relaxed whitespace-pre-line">
                {qa.answer}
              </p>
              {!qa.insufficient && (
                <div className="mt-3 flex items-center gap-2 text-[12px] text-emerald-700 bg-emerald-50 p-2.5 rounded-lg border border-emerald-200 font-semibold">
                  <Shield className="w-4 h-4 text-emerald-600" />
                  Answer derived from {qa.retrieval_count} verified document
                  {qa.retrieval_count !== 1 ? "s" : ""}
                </div>
              )}
            </div>

            {/* Sources */}
            {qa.sources.length > 0 && (
              <div>
                <h3 className="text-xs font-bold text-[var(--navy)] uppercase tracking-wider mb-3 flex items-center gap-2">
                  <Link className="w-4 h-4 text-[var(--blue)]" />
                  SOURCE CITATIONS ({qa.sources.length})
                </h3>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {qa.sources.map((s) => (
                    <QASourceCard key={`${s.note_id}-${s.chunk_id}`} source={s} />
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Empty state */}
        {!loading && !error && !results && qa.answer === null && (
          <div className="bg-white border border-[var(--border)] rounded-xl p-12 text-center shadow-sm">
            <div className="w-14 h-14 mx-auto rounded-full bg-blue-50 border border-blue-200 flex items-center justify-center mb-3">
              <Brain className="w-7 h-7 text-[var(--blue)]" />
            </div>
            <h3 className="text-base font-bold text-[var(--navy)]">Ready for Intelligent Search</h3>
            <p className="text-xs text-[var(--text-muted)] max-w-md mx-auto mt-1">
              Enter search terms or ask natural language questions above to query across all verified well logs, DDR reports, and OCR records.
            </p>
          </div>
        )}
      </div>
    </div>
  );
};

export default RAGSearchPage;
