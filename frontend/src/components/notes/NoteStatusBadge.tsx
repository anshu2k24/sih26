import React from "react";
import { CheckCircle2, Clock, AlertCircle, Loader2, FileQuestion } from "lucide-react";
import type { NoteOCRStatus, NoteVerificationStatus } from "../../types/notes";

interface Props {
  verificationStatus?: NoteVerificationStatus;
  ocrStatus?: NoteOCRStatus;
  size?: "sm" | "md";
}

export const NoteStatusBadge: React.FC<Props> = ({
  verificationStatus,
  ocrStatus,
  size = "md",
}) => {
  const isSm = size === "sm";
  const commonClasses = `inline-flex items-center gap-1.5 font-bold rounded-md tracking-wide transition-all ${
    isSm ? "px-2 py-0.5 text-[10px]" : "px-2.5 py-1 text-[11px]"
  }`;

  if (ocrStatus === "PROCESSING") {
    return (
      <span className={`${commonClasses} bg-blue-50 text-blue-700 border border-blue-200 animate-pulse`}>
        <Loader2 className={`${isSm ? "w-3 h-3" : "w-3.5 h-3.5"} animate-spin`} />
        OCR Processing
      </span>
    );
  }

  if (ocrStatus === "FAILED") {
    return (
      <span className={`${commonClasses} bg-red-50 text-red-700 border border-red-200`}>
        <AlertCircle className={isSm ? "w-3 h-3" : "w-3.5 h-3.5"} />
        OCR Failed
      </span>
    );
  }

  if (verificationStatus === "VERIFIED") {
    return (
      <span className={`${commonClasses} bg-emerald-50 text-emerald-700 border border-emerald-200`}>
        <CheckCircle2 className={isSm ? "w-3 h-3" : "w-3.5 h-3.5"} />
        Verified Data
      </span>
    );
  }

  if (verificationStatus === "NEEDS_REVIEW") {
    return (
      <span className={`${commonClasses} bg-amber-50 text-amber-700 border border-amber-200`}>
        <Clock className={isSm ? "w-3 h-3" : "w-3.5 h-3.5"} />
        Needs Review
      </span>
    );
  }

  return (
    <span className={`${commonClasses} bg-slate-100 text-slate-700 border border-slate-200`}>
      <FileQuestion className={isSm ? "w-3 h-3" : "w-3.5 h-3.5"} />
      {verificationStatus || ocrStatus || "Uploaded"}
    </span>
  );
};
