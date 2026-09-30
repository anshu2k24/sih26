import React, { useState, useEffect } from "react";
import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { LogIn } from "lucide-react";
import { TopNav } from "./TopNav";
import { Footer } from "./Footer";
import { useAuth } from "../../context/AuthContext";
import { LiveTelemetryWidget } from "../documents/LiveTelemetryWidget";
import { RagChatbotModal } from "../documents/RagChatbotModal";

/**
 * Global shell: TopNav + routed content + footer, for every visitor —
 * signed in or not. TopNav itself hides authenticated-only nav/controls
 * and shows a Login button until signed in.
 *
 * The Dashboard is the public landing page — it renders fully for guests
 * so opening the site shows the real product, not an empty gate. Every
 * other protected route (which assumes a real session and operator data)
 * still shows a sign-in prompt in place of its content until logged in.
 *
 * Also hosts the persistent Live Telemetry Widget and ORIS Grounded RAG AI Assistant (for authenticated operators).
 */
export const AppLayout: React.FC = () => {
  const { status } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const isPublicRoute = location.pathname === "/dashboard" || location.pathname === "/";
  const [isChatOpen, setIsChatOpen] = useState(false);

  // Close chatbot immediately if session is logged out / unauthenticated
  useEffect(() => {
    if (status !== "authenticated") {
      setIsChatOpen(false);
    }
  }, [status]);

  if (status === "initializing") {
    return (
      <div className="min-h-screen grid place-items-center bg-[var(--bg)]">
        <div className="flex flex-col items-center gap-3">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--blue)] border-t-transparent animate-spin" />
          <span className="text-[13px] font-semibold text-[var(--navy)]">Initializing ORIS security context...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col bg-[var(--bg)]">
      <TopNav />
      <main className="flex-1">
        {status === "authenticated" || isPublicRoute ? (
          <Outlet />
        ) : (
          <div className="min-h-[70vh] grid place-items-center px-6">
            <div className="max-w-md text-center bg-white border border-[var(--border)] rounded-lg p-10 shadow-[0_10px_40px_rgba(16,32,58,0.10)]">
              <h1 className="text-[22px] font-bold text-[var(--text)]">Sign in to continue</h1>
              <p className="mt-2 text-[14px] text-[var(--text-muted)]">
                This section requires an ORIS operator account. Sign in to access live telemetry, well data and operational tools.
              </p>
              <button
                onClick={() => navigate("/login", { state: { from: location } })}
                className="mt-6 inline-flex items-center gap-2 px-4 py-2.5 rounded-md text-[13px] font-semibold text-white cursor-pointer"
                style={{ background: "var(--blue)" }}
              >
                <LogIn className="w-4 h-4" /> Log In
              </button>
            </div>
          </div>
        )}
      </main>
      <Footer />

      {/* Global Live Telemetry Feed (Live well-id/depth) & Grounded RAG Chatbot Modal (Authenticated only) */}
      <LiveTelemetryWidget
        onOpenChatbot={() => setIsChatOpen(true)}
        isChatOpen={isChatOpen}
        showChatbot={status === "authenticated"}
      />
      {status === "authenticated" && (
        <RagChatbotModal
          isOpen={isChatOpen}
          onClose={() => setIsChatOpen(false)}
          onViewDocFromCitation={(docId) => {
            setIsChatOpen(false);
            navigate("/documents", { state: { openDocId: docId } });
          }}
        />
      )}
    </div>
  );
};
