import React, { useEffect, useRef, useState } from "react";
import { Bot, Send, X } from "lucide-react";

interface ChatMessage { id: number; from: "bot" | "user"; text: string }

const GREETING = "Hi! I'm your ORIS assistant. Ask me anything about wells, drilling telemetry or risk alerts.";

/** Floating "Ask AI" launcher — bottom-right on every page, friendly bot icon
 *  that expands into a lightweight chat panel. UI shell only for now (no
 *  backend wired up yet); replies are a placeholder acknowledgement. */
export const AskAIWidget: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([{ id: 0, from: "bot", text: GREETING }]);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, open]);

  const send = (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text) return;
    setInput("");
    setMessages((m) => [
      ...m,
      { id: m.length, from: "user", text },
      { id: m.length + 1, from: "bot", text: "Thanks for asking — full AI answers are coming soon. For now, try the RAG / AI Search page for well knowledge queries." },
    ]);
  };

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      {open && (
        <div
          className="w-[320px] sm:w-[360px] max-h-[70vh] flex flex-col bg-white border border-[var(--border)] rounded-2xl shadow-[0_20px_60px_rgba(16,32,58,0.25)] overflow-hidden"
          style={{ animation: "oris-fade-in 150ms ease-out" }}
        >
          {/* Header */}
          <div className="flex items-center justify-between gap-2 px-4 py-3.5 text-white" style={{ background: "linear-gradient(135deg, var(--blue) 0%, var(--navy) 100%)" }}>
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-full bg-white/15 border border-white/25 grid place-items-center">
                <Bot className="w-4.5 h-4.5" style={{ width: 18, height: 18 }} />
              </div>
              <div className="leading-tight">
                <div className="text-[13.5px] font-bold">Ask AI</div>
                <div className="text-[10.5px] text-white/70">ORIS Assistant</div>
              </div>
            </div>
            <button onClick={() => setOpen(false)} className="w-7 h-7 grid place-items-center rounded-md hover:bg-white/15 transition-colors cursor-pointer" title="Close">
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Messages */}
          <div ref={listRef} className="flex-1 overflow-y-auto px-4 py-4 space-y-3 bg-[var(--surface-2)]">
            {messages.map((m) => (
              <div key={m.id} className={"flex " + (m.from === "user" ? "justify-end" : "justify-start")}>
                <div
                  className={
                    "max-w-[85%] text-[13px] leading-relaxed px-3.5 py-2.5 rounded-2xl " +
                    (m.from === "user"
                      ? "text-white rounded-br-sm"
                      : "bg-white border border-[var(--border)] text-[var(--text)] rounded-bl-sm")
                  }
                  style={m.from === "user" ? { background: "var(--blue)" } : undefined}
                >
                  {m.text}
                </div>
              </div>
            ))}
          </div>

          {/* Input */}
          <form onSubmit={send} className="flex items-center gap-2 p-3 border-t border-[var(--border)] bg-white">
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask AI"
              className="flex-1 px-3.5 py-2.5 rounded-full border border-[var(--border-strong)] text-[13px] text-[var(--text)] outline-none focus:border-[var(--blue)] focus:ring-2 focus:ring-[rgba(29,78,216,0.15)] transition"
            />
            <button
              type="submit"
              disabled={!input.trim()}
              className="w-9 h-9 shrink-0 grid place-items-center rounded-full text-white disabled:opacity-40 transition-all cursor-pointer"
              style={{ background: "var(--blue)" }}
              title="Send"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      )}

      {/* Launcher button — friendly gradient bot */}
      <button
        onClick={() => setOpen((v) => !v)}
        title="Ask AI"
        className="relative w-14 h-14 rounded-full grid place-items-center text-white shadow-[0_10px_30px_rgba(29,78,216,0.45)] hover:scale-105 active:scale-95 transition-transform cursor-pointer"
        style={{ background: "linear-gradient(135deg, #60a5fa 0%, var(--blue) 55%, var(--navy) 100%)" }}
      >
        {open ? <X className="w-5.5 h-5.5" style={{ width: 22, height: 22 }} /> : <Bot className="w-6.5 h-6.5" style={{ width: 26, height: 26 }} />}
      </button>
    </div>
  );
};
