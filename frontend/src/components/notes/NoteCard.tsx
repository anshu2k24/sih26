import React from "react";
import { Link } from "react-router-dom";
import {
  FileText,
  Calendar,
  ChevronRight,
  Gauge,
  Tag,
  CheckCircle2,
  Trash2,
} from "lucide-react";
import type { HandwrittenNote } from "../../types/notes";
import { NoteStatusBadge } from "./NoteStatusBadge";
import { getNoteImageUrl } from "../../services/notesApi";

interface Props {
  note: HandwrittenNote;
  onDelete?: (id: string) => void;
}

export const NoteCard: React.FC<Props> = ({ note, onDelete }) => {
  const imageUrl = getNoteImageUrl(note.public_url);
  const snippet = note.verified_text || note.raw_ocr_text || "No text extracted yet.";
  const measurementsCount = note.structured_data?.measurements?.length || 0;
  const tasksCount = note.structured_data?.tasks?.length || 0;

  return (
    <div className="flex flex-col justify-between rounded-xl p-5 bg-white border border-[var(--border)] shadow-sm hover:shadow-md hover:border-[var(--blue)] transition-all duration-200 group relative">
      <div>
        {/* Header: Title & Badges */}
        <div className="flex items-start justify-between gap-3 mb-4">
          <div className="flex-1 min-w-0">
            <h3 className="text-sm font-bold text-[var(--navy)] truncate group-hover:text-[var(--blue)] transition-colors">
              {note.title}
            </h3>
            <div className="flex items-center gap-2 text-[11px] text-[var(--text-muted)] mt-1 font-mono">
              <span className="flex items-center gap-1 font-medium">
                <Calendar className="w-3.5 h-3.5 text-slate-400" />
                {new Date(note.created_at).toLocaleDateString()}
              </span>
              {note.structured_data?.date && (
                <span className="text-[var(--blue)] font-bold">
                  • {note.structured_data.date}
                </span>
              )}
            </div>
          </div>
          <NoteStatusBadge
            verificationStatus={note.verification_status}
            ocrStatus={note.ocr_status}
            size="md"
          />
        </div>

        {/* Thumbnail + Excerpt */}
        <div className="flex gap-4 mb-4">
          {imageUrl ? (
            <div className="w-20 h-20 rounded-lg overflow-hidden shrink-0 relative bg-slate-100 border border-[var(--border)]">
              <img
                src={imageUrl}
                alt={note.title}
                className="w-full h-full object-cover group-hover:scale-105 transition duration-300"
              />
            </div>
          ) : (
            <div className="w-20 h-20 rounded-lg shrink-0 flex items-center justify-center bg-[var(--surface-2)] border border-[var(--border)]">
              <FileText className="w-6 h-6 text-slate-400 group-hover:text-[var(--blue)] transition-colors" />
            </div>
          )}

          <div className="flex-1 min-w-0">
            <p className="text-xs text-[var(--text-muted)] line-clamp-3 leading-relaxed font-sans">
              {snippet}
            </p>
          </div>
        </div>

        {/* Structured badges count */}
        <div className="flex flex-wrap items-center gap-2 mb-4 text-[10px] font-bold uppercase tracking-wider">
          {measurementsCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-50 text-amber-700 border border-amber-200">
              <Gauge className="w-3 h-3" />
              {measurementsCount} param
            </span>
          )}
          {tasksCount > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-emerald-700 border border-emerald-200">
              <CheckCircle2 className="w-3 h-3" />
              {tasksCount} tasks
            </span>
          )}
          {note.structured_data?.tags?.slice(0, 2).map((t, idx) => (
            <span
              key={idx}
              className="inline-flex items-center gap-1 px-2 py-1 rounded bg-blue-50 text-blue-700 border border-blue-200"
            >
              <Tag className="w-3 h-3" />
              {t}
            </span>
          ))}
        </div>
      </div>

      {/* Footer Actions */}
      <div className="flex items-center justify-between pt-3 mt-auto border-t border-[var(--border)]">
        <span className="text-[11px] font-mono font-bold text-[var(--text-muted)]">
          {note.confidence ? `CONF: ${(note.confidence * 100).toFixed(0)}%` : "DRAFT OCR"}
        </span>

        <div className="flex items-center gap-2">
          {onDelete && (
            <button
              onClick={() => onDelete(note.id)}
              className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer"
              title="Delete Note"
            >
              <Trash2 className="w-4 h-4" />
            </button>
          )}

          {note.verification_status === "NEEDS_REVIEW" ? (
            <Link
              to={`/notes/${note.id}/review`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-white bg-amber-600 hover:bg-amber-700 rounded-lg transition-colors shadow-sm"
            >
              <span>Review OCR</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          ) : (
            <Link
              to={`/notes/${note.id}`}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-bold text-[var(--blue)] bg-blue-50 border border-blue-200 hover:bg-blue-100 rounded-lg transition-colors"
            >
              <span>View Detail</span>
              <ChevronRight className="w-3.5 h-3.5" />
            </Link>
          )}
        </div>
      </div>
    </div>
  );
};

export default NoteCard;
