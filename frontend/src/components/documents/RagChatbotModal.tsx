import React, { useState, useRef, useEffect } from 'react';
import {
  X,
  Send,
  Bot,
  User,
  Sparkles,
  FileText,
  Database,
  CornerDownLeft,
  Loader2,
  ExternalLink,
  Cpu,
  Layers,
  CheckCircle,
} from 'lucide-react';
import { queryRagAssistant, sampleQuickPrompts } from '../../services/ocrApi';

interface RagChatbotModalProps {
  isOpen: boolean;
  onClose: () => void;
  onViewDocFromCitation?: (docId: string) => void;
}

interface ChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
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

export const RagChatbotModal: React.FC<RagChatbotModalProps> = ({
  isOpen,
  onClose,
  onViewDocFromCitation,
}) => {
  if (!isOpen) return null;

  const [messages, setMessages] = useState<ChatMessage[]>([
    {
      id: 'msg-1',
      sender: 'bot',
      text: 'Hello! I am your **ORIS Geological & Telemetry RAG Assistant** backed by local ChromaDB & BM25 hybrid retrieval.\n\nAsk me any question about your parsed OCR documents, drilling depths, well logs, mud weights, bit data, or operational remarks. Every answer is strictly grounded with source document and page citations.',
      timestamp: 'Just now',
      sources: [],
    },
  ]);
  const [inputText, setInputText] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSendMessage = async (textToSend?: string) => {
    const text = (textToSend || inputText).trim();
    if (!text || isTyping) return;

    const userMessage: ChatMessage = {
      id: `usr-${Date.now()}`,
      sender: 'user',
      text,
      timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };

    setMessages((prev) => [...prev, userMessage]);
    if (!textToSend) setInputText('');
    setIsTyping(true);

    try {
      const ragResponse = await queryRagAssistant(text);

      const botMessage: ChatMessage = {
        id: `bot-${Date.now()}`,
        sender: 'bot',
        text: ragResponse.answer,
        timestamp: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
        sources: ragResponse.sources || [],
      };

      setMessages((prev) => [...prev, botMessage]);
    } catch (err: any) {
      console.error('RAG Error:', err);
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-err-${Date.now()}`,
          sender: 'bot',
          text: 'Encountered an issue executing hybrid retrieval: ' + (err.message || 'Unknown error'),
          timestamp: 'Now',
        },
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal-dialog rag-chatbot-modal" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="modal-header">
          <div className="modal-header-title">
            <div className="modal-icon-badge bot">
              <Bot size={18} />
            </div>
            <div>
              <h3>ORIS RAG Telemetry Assistant</h3>
              <p className="modal-subtitle">Grounded LLM synthesis backed by ChromaDB &amp; BM25</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="rag-badge-indicator flex items-center gap-1">
              <Sparkles size={11} /> Grounded RAG
            </span>
            <button type="button" className="modal-close-btn" onClick={onClose}>
              <X size={16} />
            </button>
          </div>
        </div>

        {/* Message Thread */}
        <div className="modal-body chat-thread-body">
          {messages.map((m) => (
            <div key={m.id} className={`chat-message-row ${m.sender}`}>
              <div className="chat-avatar">
                {m.sender === 'bot' ? <Bot size={16} /> : <User size={16} />}
              </div>
              <div className="chat-bubble-container">
                <div className="chat-bubble">
                  <div className="chat-text-content whitespace-pre-wrap">{m.text}</div>

                  {/* Citations block */}
                  {m.sources && m.sources.length > 0 && (
                    <div className="citations-block">
                      <div className="citations-title">
                        <FileText size={12} />
                        <span>Grounded Provenance Citations ({m.sources.length}):</span>
                      </div>
                      <div className="citations-list">
                        {m.sources.map((s, idx) => (
                          <button
                            key={s.citation_id || idx}
                            type="button"
                            className="citation-chip cursor-pointer"
                            onClick={() => onViewDocFromCitation && onViewDocFromCitation(s.doc_id)}
                            title={`Jump to ${s.file_name} (Page ${s.page_number})`}
                          >
                            <span className="cit-doc-name">{s.file_name}</span>
                            <span className="cit-page">p.{s.page_number}</span>
                            {s.similarity !== undefined && (
                              <span className="cit-sim">({(s.similarity * 100).toFixed(0)}%)</span>
                            )}
                            <ExternalLink size={10} className="cit-icon" />
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
                <span className="chat-timestamp">{m.timestamp}</span>
              </div>
            </div>
          ))}

          {isTyping && (
            <div className="chat-message-row bot typing">
              <div className="chat-avatar">
                <Bot size={16} />
              </div>
              <div className="chat-bubble-container">
                <div className="chat-bubble typing-bubble">
                  <Loader2 size={15} className="animate-spin text-red-500" />
                  <span>Searching vector index &amp; synthesizing grounded answer...</span>
                </div>
              </div>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {/* Quick Prompts Strip */}
        <div className="quick-prompts-strip">
          <div className="quick-prompts-label">Quick Prompts:</div>
          <div className="quick-prompts-scroll">
            {sampleQuickPrompts.map((prompt, i) => (
              <button
                key={i}
                type="button"
                className="quick-prompt-pill"
                onClick={() => handleSendMessage(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>
        </div>

        {/* Input Bar */}
        <div className="modal-footer chat-input-footer">
          <div className="chat-input-bar">
            <input
              type="text"
              placeholder="Ask about well depths, mud properties, formations, or incidents..."
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              disabled={isTyping}
              className="chat-text-input"
            />
            <button
              type="button"
              className="chat-send-btn"
              onClick={() => handleSendMessage()}
              disabled={!inputText.trim() || isTyping}
            >
              <Send size={15} />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
