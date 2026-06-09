import React, { useState, useEffect } from "react";
import { 
  LayoutDashboard, 
  FileText, 
  Network, 
  MessageSquare, 
  Lightbulb, 
  TrendingUp, 
  Activity, 
  Settings as SettingsIcon, 
  Cpu, 
  AlertCircle,
  RefreshCw,
  Clock
} from "lucide-react";

import Dashboard from "./pages/Dashboard";
import ResearchFeed from "./pages/ResearchFeed";
import KnowledgeGraph from "./pages/KnowledgeGraph";
import Copilot from "./pages/Copilot";
import Hypotheses from "./pages/Hypotheses";
import Opportunities from "./pages/Opportunities";
import CausalSandbox from "./pages/CausalSandbox";
import Settings from "./pages/Settings";

const API_BASE = "http://127.0.0.1:8000";

export default function App() {
  const [activeTab, setActiveTab] = useState<string>("dashboard");
  const [isCrawling, setIsCrawling] = useState<boolean>(false);
  const [logs, setLogs] = useState<any[]>([]);
  const [stats, setStats] = useState({
    documents: 0,
    nodes: 0,
    edges: 0,
    hypotheses: 0,
    opportunities: 0
  });

  const fetchStats = async () => {
    try {
      // Fetch stats from documents, graph, hypotheses, opportunities
      const [docRes, graphRes, hypoRes, oppRes] = await Promise.all([
        fetch(`${API_BASE}/api/documents?limit=1`),
        fetch(`${API_BASE}/api/graph`),
        fetch(`${API_BASE}/api/reasoning/hypotheses`),
        fetch(`${API_BASE}/api/reasoning/opportunities`)
      ]);
      
      const docData = await docRes.json();
      const graphData = await graphRes.json();
      const hypoData = await hypoRes.json();
      const oppData = await oppRes.json();

      setStats({
        documents: docData.total || 0,
        nodes: graphData.nodes?.length || 0,
        edges: graphData.edges?.length || 0,
        hypotheses: hypoData.length || 0,
        opportunities: oppData.length || 0
      });
    } catch (e) {
      console.error("Error fetching stats:", e);
    }
  };

  const fetchLogs = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/pipeline/memories?limit=5`);
      if (res.ok) {
        const data = await res.json();
        setLogs(data);
      }
    } catch (e) {
      console.error("Error fetching logs:", e);
    }
  };

  useEffect(() => {
    fetchStats();
    fetchLogs();
    
    // Poll stats and logs every 15 seconds
    const interval = setInterval(() => {
      fetchStats();
      fetchLogs();
    }, 15000);
    
    return () => clearInterval(interval);
  }, []);

  const triggerCrawl = async () => {
    if (isCrawling) return;
    setIsCrawling(true);
    try {
      const res = await fetch(`${API_BASE}/api/pipeline/run`, { method: "POST" });
      if (res.ok) {
        const data = await res.json();
        alert(`Ingestion completed! Added arXiv, RSS and GitHub items.\nDuration: ${data.stats.duration_seconds.toFixed(1)}s`);
        fetchStats();
        fetchLogs();
      } else {
        alert("Pipeline execution failed.");
      }
    } catch (e) {
      alert("Could not connect to backend pipeline.");
    } finally {
      setIsCrawling(false);
    }
  };

  const renderContent = () => {
    switch (activeTab) {
      case "dashboard":
        return <Dashboard setActiveTab={setActiveTab} stats={stats} logs={logs} triggerCrawl={triggerCrawl} isCrawling={isCrawling} />;
      case "feed":
        return <ResearchFeed />;
      case "graph":
        return <KnowledgeGraph />;
      case "copilot":
        return <Copilot />;
      case "hypotheses":
        return <Hypotheses />;
      case "opportunities":
        return <Opportunities />;
      case "causal":
        return <CausalSandbox />;
      case "settings":
        return <Settings onSave={fetchStats} />;
      default:
        return <Dashboard setActiveTab={setActiveTab} stats={stats} logs={logs} triggerCrawl={triggerCrawl} isCrawling={isCrawling} />;
    }
  };

  const tabs = [
    { id: "dashboard", label: "DASHBOARD", icon: LayoutDashboard },
    { id: "feed", label: "RESEARCH FEED", icon: FileText },
    { id: "graph", label: "KNOWLEDGE GRAPH", icon: Network },
    { id: "copilot", label: "RESEARCH COPILOT", icon: MessageSquare },
    { id: "hypotheses", label: "HYPOTHESIS ENGINE", icon: Lightbulb },
    { id: "opportunities", label: "OPPORTUNITIES", icon: TrendingUp },
    { id: "causal", label: "CAUSAL FORESIGHT", icon: Activity },
    { id: "settings", label: "SETTINGS", icon: SettingsIcon },
  ];

  return (
    <div className="flex h-screen bg-bg-dark text-slate-200 overflow-hidden font-sans scanlines">
      {/* Sidebar navigation */}
      <aside className="w-64 bg-bg-card border-r border-border-card flex flex-col justify-between z-10">
        <div>
          {/* Header logo */}
          <div className="p-6 border-b border-border-card flex items-center gap-3">
            <Cpu className="text-brand-cyan h-8 w-8 animate-pulse" />
            <div>
              <h1 className="text-md font-bold tracking-widest text-slate-100 glow-cyan">
                ARA TERMINAL
              </h1>
              <span className="text-[10px] text-brand-cyan font-mono tracking-wider">
                V1.0 - OFFLINE ANALYST
              </span>
            </div>
          </div>

          {/* Tab buttons */}
          <nav className="p-4 space-y-1">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setActiveTab(tab.id)}
                  className={`w-full flex items-center gap-3 px-4 py-3 text-xs font-semibold tracking-wider rounded transition-all duration-200 text-left ${
                    isActive
                      ? "bg-bg-card-hover text-brand-cyan border-l-2 border-brand-cyan shadow-[inset_4px_0_10px_rgba(6,182,212,0.05)]"
                      : "text-slate-400 hover:bg-bg-card-hover/50 hover:text-slate-200"
                  }`}
                >
                  <Icon className={`h-4.5 w-4.5 ${isActive ? "text-brand-cyan" : ""}`} />
                  {tab.label}
                </button>
              );
            })}
          </nav>
        </div>

        {/* Sidebar Footer */}
        <div className="p-4 border-t border-border-card bg-bg-dark/40 space-y-3">
          {/* System status details */}
          <div className="flex items-center justify-between text-[10px] font-mono">
            <span className="text-slate-500">OLLAMA STATUS:</span>
            <span className="text-brand-emerald flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-brand-emerald animate-ping"></span>
              CONNECTED
            </span>
          </div>

          {/* Trigger manual run button */}
          <button
            onClick={triggerCrawl}
            disabled={isCrawling}
            className={`w-full flex items-center justify-center gap-2 py-2 text-xs font-semibold rounded tracking-wider transition-all duration-300 ${
              isCrawling
                ? "bg-bg-card-hover text-brand-amber cursor-not-allowed border border-brand-amber/30"
                : "bg-brand-cyan/15 hover:bg-brand-cyan/25 text-brand-cyan border border-brand-cyan/30 shadow-[0_0_10px_rgba(6,182,212,0.05)]"
            }`}
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isCrawling ? "animate-spin" : ""}`} />
            {isCrawling ? "ANALYZING FEEDS..." : "SYNC RESEARCH"}
          </button>
        </div>
      </aside>

      {/* Main workspace container */}
      <main className="flex-1 flex flex-col h-full overflow-hidden bg-bg-dark bg-[radial-gradient(ellipse_80%_80%_at_50%_-20%,rgba(6,182,212,0.04),rgba(255,255,255,0))]">
        {/* Top header bar */}
        <header className="h-16 border-b border-border-card px-8 flex items-center justify-between z-10 bg-bg-dark/40 backdrop-blur-md">
          <div className="flex items-center gap-4">
            <span className="text-slate-400 text-xs font-mono tracking-widest">
              LOCATION: <span className="text-slate-200">/SYSTEM/{activeTab.toUpperCase()}</span>
            </span>
          </div>

          <div className="flex items-center gap-6">
            {/* Quick status counters */}
            <div className="flex gap-4 text-[10px] font-mono">
              <div className="border border-border-card px-2.5 py-1 rounded bg-bg-card flex items-center gap-2">
                <span className="text-slate-500">DOCS:</span>
                <span className="text-brand-cyan font-bold">{stats.documents}</span>
              </div>
              <div className="border border-border-card px-2.5 py-1 rounded bg-bg-card flex items-center gap-2">
                <span className="text-slate-500">NODES:</span>
                <span className="text-brand-violet font-bold">{stats.nodes}</span>
              </div>
              <div className="border border-border-card px-2.5 py-1 rounded bg-bg-card flex items-center gap-2">
                <span className="text-slate-500">HYPOS:</span>
                <span className="text-brand-amber font-bold">{stats.hypotheses}</span>
              </div>
            </div>

            <div className="text-slate-500 text-xs font-mono flex items-center gap-2">
              <Clock className="h-3.5 w-3.5" />
              <span>{new Date().toISOString().slice(11, 16)} UTC</span>
            </div>
          </div>
        </header>

        {/* View content */}
        <section className="flex-1 overflow-hidden relative">
          {renderContent()}
        </section>
      </main>
    </div>
  );
}
