import React, { useState, useRef, useEffect } from "react";
import { 
  MessageSquare, 
  Send, 
  Bot, 
  User, 
  ExternalLink,
  ShieldCheck,
  Cpu,
  BookOpen
} from "lucide-react";

const API_BASE = "http://127.0.0.1:8000";

interface Citation {
  id: string;
  title: string;
  url: string;
  source_name: string;
  score: number;
}

interface Message {
  id: string;
  sender: "user" | "copilot";
  text: string;
  timestamp: Date;
  citations?: Citation[];
}

export default function Copilot() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      sender: "copilot",
      text: "Welcome to the Research Copilot. I can query our ingested literature databases and semantic knowledge graphs to answer complex questions about AI, Robotics, and emerging markets. Please ask your question below.",
      timestamp: new Date()
    }
  ]);
  const [input, setInput] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [activeCitations, setActiveCitations] = useState<Citation[]>([]);

  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const scrollToBottom = () => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages]);

  const handleSend = async (textToSend?: string) => {
    const queryText = textToSend || input;
    if (!queryText.trim() || loading) return;

    if (!textToSend) setInput("");

    // Add user message
    const userMsg: Message = {
      id: Math.random().toString(),
      sender: "user",
      text: queryText,
      timestamp: new Date()
    };
    
    setMessages(prev => [...prev, userMsg]);
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/copilot/chat?message=${encodeURIComponent(queryText)}`, {
        method: "POST"
      });

      if (res.ok) {
        const data = await res.json();
        
        const copilotMsg: Message = {
          id: Math.random().toString(),
          sender: "copilot",
          text: data.answer,
          timestamp: new Date(),
          citations: data.citations || []
        };
        
        setMessages(prev => [...prev, copilotMsg]);
        if (data.citations && data.citations.length > 0) {
          setActiveCitations(data.citations);
        }
      } else {
        throw new Error("API failed");
      }
    } catch (e) {
      setMessages(prev => [...prev, {
        id: Math.random().toString(),
        sender: "copilot",
        text: "Error: I encountered an issue connecting to the reasoning node. Ensure Ollama and the backend are running.",
        timestamp: new Date()
      }]);
    } finally {
      setLoading(false);
    }
  };

  const handleMessageClick = (msg: Message) => {
    if (msg.citations && msg.citations.length > 0) {
      setActiveCitations(msg.citations);
    }
  };

  const suggestions = [
    "What are the latest developments in AI and Robotics?",
    "Which technologies show the highest opportunity scoring right now?",
    "Explain the emerging trends from recent research papers."
  ];

  return (
    <div className="h-full flex overflow-hidden">
      {/* Chat Workspace */}
      <div className="flex-1 flex flex-col h-full overflow-hidden p-8">
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-xl font-bold tracking-wider text-slate-100">
            RESEARCH COPILOT CHAT
          </h2>
          <p className="text-xs text-slate-500 font-mono mt-1">
            RETRIEVAL AUGMENTED GENERATIVE (RAG) CHAT OVER RAW DATA & GRAPH FACT BASE
          </p>
        </div>

        {/* Chat History Panel */}
        <div className="flex-1 border border-border-card bg-bg-card rounded overflow-y-auto p-6 space-y-4 mb-4 bg-black/20">
          {messages.map((msg) => (
            <div 
              key={msg.id}
              onClick={() => handleMessageClick(msg)}
              className={`flex gap-4 p-4 rounded border transition-colors max-w-3xl ${
                msg.sender === "user" 
                  ? "bg-bg-card-hover/20 border-border-card/45 ml-auto" 
                  : "bg-bg-card-hover/40 border-border-card cursor-pointer"
              }`}
            >
              {/* Avatar Icon */}
              <div className={`p-2 rounded h-9 w-9 flex items-center justify-center border shrink-0 ${
                msg.sender === "user" 
                  ? "bg-brand-cyan/10 border-brand-cyan/25 text-brand-cyan" 
                  : "bg-brand-violet/10 border-brand-violet/25 text-brand-violet"
              }`}>
                {msg.sender === "user" ? <User className="h-4.5 w-4.5" /> : <Bot className="h-4.5 w-4.5 animate-pulse" />}
              </div>

              {/* Message text */}
              <div className="space-y-1.5 flex-1 min-w-0">
                <div className="flex justify-between items-center text-[10px] font-mono text-slate-500">
                  <span className="font-bold tracking-wider">
                    {msg.sender === "user" ? "USER_ANALYST" : "ARA_COGNITIVE_NODE"}
                  </span>
                  <span>{msg.timestamp.toLocaleTimeString()}</span>
                </div>
                <p className="text-xs leading-relaxed text-slate-200 whitespace-pre-wrap">
                  {msg.text}
                </p>
                {msg.citations && msg.citations.length > 0 && (
                  <div className="text-[10px] font-mono text-brand-cyan mt-3 flex items-center gap-1 font-semibold">
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Citations generated. Click message to inspect source list.
                  </div>
                )}
              </div>
            </div>
          ))}

          {loading && (
            <div className="flex gap-4 p-4 rounded border bg-bg-card-hover/40 border-border-card max-w-xl">
              <div className="p-2 rounded bg-brand-violet/10 border-brand-violet/25 text-brand-violet h-9 w-9 flex items-center justify-center shrink-0">
                <Cpu className="h-4.5 w-4.5 animate-spin" />
              </div>
              <div className="space-y-2 flex-1">
                <div className="text-[10px] font-mono text-slate-500">ARA_COGNITIVE_NODE is thinking...</div>
                <div className="h-2 bg-slate-700/35 rounded animate-pulse w-3/4"></div>
                <div className="h-2 bg-slate-700/35 rounded animate-pulse w-1/2"></div>
              </div>
            </div>
          )}

          <div ref={chatEndRef} />
        </div>

        {/* Suggested prompts (when input is empty) */}
        {input.length === 0 && !loading && (
          <div className="flex flex-wrap gap-2 mb-3">
            {suggestions.map((s, idx) => (
              <button
                key={idx}
                onClick={() => handleSend(s)}
                className="text-[10px] font-mono text-slate-400 border border-border-card bg-bg-card hover:bg-bg-card-hover hover:text-brand-cyan rounded px-3 py-1.5 cursor-pointer transition-colors"
              >
                {s}
              </button>
            ))}
          </div>
        )}

        {/* Input Bar */}
        <div className="flex gap-2">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && handleSend()}
            placeholder="Query details, entities, connections or opportunities..."
            className="flex-1 bg-bg-card border border-border-card rounded px-4 py-3 text-xs text-slate-200 focus:outline-none focus:border-brand-cyan transition-colors"
          />
          <button
            onClick={() => handleSend()}
            disabled={loading || !input.trim()}
            className="px-5 py-3 rounded bg-brand-cyan text-bg-dark font-extrabold hover:bg-brand-cyan/90 disabled:opacity-40 disabled:hover:bg-brand-cyan disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5 transition-colors"
          >
            <Send className="h-4 w-4" />
            QUERY
          </button>
        </div>
      </div>

      {/* Citations sidebar panel */}
      <div className="w-80 border-l border-border-card bg-bg-card h-full flex flex-col z-10 shadow-[inset_1px_0_0_rgba(255,255,255,0.03)]">
        <div className="p-5 border-b border-border-card flex items-center gap-2">
          <BookOpen className="h-4.5 w-4.5 text-brand-cyan" />
          <h3 className="text-xs font-bold tracking-wider text-slate-300 font-mono">
            SOURCE CITATIONS
          </h3>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-3">
          {activeCitations.length === 0 ? (
            <div className="text-[10px] font-mono text-slate-600 text-center py-20 italic">
              No active message citations loaded. Click on a message to view its sources.
            </div>
          ) : (
            activeCitations.map((c, idx) => (
              <div 
                key={c.id || idx}
                className="p-3 border border-border-card rounded bg-bg-dark/40 hover:bg-bg-card-hover/20 transition-colors space-y-2"
              >
                <div className="flex justify-between items-center text-[9px] font-mono text-slate-500">
                  <span>{c.source_name.toUpperCase()}</span>
                  <span className="text-brand-emerald">{(c.score * 100).toFixed(0)}% Relevance</span>
                </div>
                <h4 className="text-xs font-bold text-slate-300 leading-snug">{c.title}</h4>
                {c.url && (
                  <a
                    href={c.url}
                    target="_blank"
                    rel="noreferrer"
                    className="text-[10px] text-brand-cyan hover:underline flex items-center gap-1 font-mono font-bold mt-1"
                  >
                    View Source <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
