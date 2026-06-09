import React from "react";
import { 
  FileText, 
  Network, 
  Lightbulb, 
  TrendingUp, 
  RefreshCw, 
  Terminal,
  ArrowRight
} from "lucide-react";

interface DashboardProps {
  setActiveTab: (tab: string) => void;
  stats: {
    documents: number;
    nodes: number;
    edges: number;
    hypotheses: number;
    opportunities: number;
  };
  logs: any[];
  triggerCrawl: () => void;
  isCrawling: boolean;
}

export default function Dashboard({ setActiveTab, stats, logs, triggerCrawl, isCrawling }: DashboardProps) {
  return (
    <div className="h-full overflow-y-auto p-8 space-y-6">
      {/* Header section */}
      <div className="flex justify-between items-center">
        <div>
          <h2 className="text-xl font-bold tracking-wider text-slate-100">
            SYSTEM STATUS & ANALYTICS OVERVIEW
          </h2>
          <p className="text-xs text-slate-500 font-mono mt-1">
            REAL-TIME INTELLIGENCE FEED AND REASONING METRICS
          </p>
        </div>
      </div>

      {/* Stats Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        {/* Card 1: Documents */}
        <div 
          onClick={() => setActiveTab("feed")}
          className="bg-bg-card border border-border-card p-5 rounded relative group cursor-pointer hover:bg-bg-card-hover hover:border-brand-cyan/40 transition-all duration-300"
        >
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] text-slate-500 font-mono tracking-widest">INGESTED MEMORY</span>
              <h3 className="text-2xl font-bold text-slate-200 mt-1">{stats.documents}</h3>
              <p className="text-[11px] text-brand-cyan font-mono mt-2 flex items-center gap-1">
                View Source Feed <ArrowRight className="h-3 w-3 group-hover:translate-x-1 transition-transform" />
              </p>
            </div>
            <div className="p-2.5 rounded bg-brand-cyan/5 border border-brand-cyan/10">
              <FileText className="h-5 w-5 text-brand-cyan" />
            </div>
          </div>
        </div>

        {/* Card 2: Graph */}
        <div 
          onClick={() => setActiveTab("graph")}
          className="bg-bg-card border border-border-card p-5 rounded relative group cursor-pointer hover:bg-bg-card-hover hover:border-brand-violet/40 transition-all duration-300"
        >
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] text-slate-500 font-mono tracking-widest">KNOWLEDGE STORES</span>
              <h3 className="text-2xl font-bold text-slate-200 mt-1">{stats.nodes} <span className="text-xs text-slate-400 font-mono font-normal">nodes</span></h3>
              <p className="text-[11px] text-brand-violet font-mono mt-2 flex items-center gap-1">
                {stats.edges} connections <ArrowRight className="h-3 w-3 group-hover:translate-x-1 transition-transform" />
              </p>
            </div>
            <div className="p-2.5 rounded bg-brand-violet/5 border border-brand-violet/10">
              <Network className="h-5 w-5 text-brand-violet" />
            </div>
          </div>
        </div>

        {/* Card 3: Hypotheses */}
        <div 
          onClick={() => setActiveTab("hypotheses")}
          className="bg-bg-card border border-border-card p-5 rounded relative group cursor-pointer hover:bg-bg-card-hover hover:border-brand-amber/40 transition-all duration-300"
        >
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] text-slate-500 font-mono tracking-widest">HYPOTHESES</span>
              <h3 className="text-2xl font-bold text-slate-200 mt-1">{stats.hypotheses}</h3>
              <p className="text-[11px] text-brand-amber font-mono mt-2 flex items-center gap-1">
                Evaluate Reasoning <ArrowRight className="h-3 w-3 group-hover:translate-x-1 transition-transform" />
              </p>
            </div>
            <div className="p-2.5 rounded bg-brand-amber/5 border border-brand-amber/10">
              <Lightbulb className="h-5 w-5 text-brand-amber" />
            </div>
          </div>
        </div>

        {/* Card 4: Opportunities */}
        <div 
          onClick={() => setActiveTab("opportunities")}
          className="bg-bg-card border border-border-card p-5 rounded relative group cursor-pointer hover:bg-bg-card-hover hover:border-brand-emerald/40 transition-all duration-300"
        >
          <div className="flex justify-between items-start">
            <div>
              <span className="text-[10px] text-slate-500 font-mono tracking-widest">OPPORTUNITIES</span>
              <h3 className="text-2xl font-bold text-slate-200 mt-1">{stats.opportunities}</h3>
              <p className="text-[11px] text-brand-emerald font-mono mt-2 flex items-center gap-1">
                View Opportunity Scores <ArrowRight className="h-3 w-3 group-hover:translate-x-1 transition-transform" />
              </p>
            </div>
            <div className="p-2.5 rounded bg-brand-emerald/5 border border-brand-emerald/10">
              <TrendingUp className="h-5 w-5 text-brand-emerald" />
            </div>
          </div>
        </div>
      </div>

      {/* Main Grid Content */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Terminal Logs (Episodic Memory) */}
        <div className="lg:col-span-8 bg-bg-card border border-border-card rounded flex flex-col h-[400px]">
          <div className="px-5 py-4 border-b border-border-card flex justify-between items-center bg-bg-card-hover/20">
            <h3 className="text-xs font-bold font-mono tracking-wider text-slate-300 flex items-center gap-2">
              <Terminal className="h-4 w-4 text-brand-cyan" />
              EPISODIC MEMORY / ACTIVITY LOG
            </h3>
            <span className="text-[9px] font-mono px-2 py-0.5 rounded border border-brand-cyan/20 bg-brand-cyan/5 text-brand-cyan">
              LIVE BROADCAST
            </span>
          </div>
          
          <div className="flex-1 p-5 font-mono text-[11px] text-slate-300 overflow-y-auto space-y-3.5 bg-black/35">
            {logs.length === 0 ? (
              <div className="text-slate-500 text-center py-20">
                SYSTEM NOT INITIALIZED. SYNC RESEARCH FEEDS TO POPULATE MEMORY LOG.
              </div>
            ) : (
              logs.map((log) => (
                <div key={log.id} className="border-b border-border-card/30 pb-3 last:border-b-0">
                  <div className="flex items-center justify-between mb-1.5">
                    <span className={`text-[10px] px-1.5 py-0.2 rounded border font-semibold ${
                      log.event_type === "ingestion" ? "border-brand-cyan/20 bg-brand-cyan/5 text-brand-cyan" :
                      log.event_type === "graph_extraction" ? "border-brand-violet/20 bg-brand-violet/5 text-brand-violet" :
                      log.event_type === "summarization" ? "border-brand-emerald/20 bg-brand-emerald/5 text-brand-emerald" :
                      "border-slate-500/20 bg-slate-500/5 text-slate-400"
                    }`}>
                      [{log.event_type.toUpperCase()}]
                    </span>
                    <span className="text-[10px] text-slate-500">
                      {new Date(log.timestamp).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-slate-300 leading-relaxed">{log.description}</p>
                  {log.metadata && Object.keys(log.metadata).length > 0 && (
                    <div className="mt-1 text-[10px] text-slate-500 font-mono">
                      METADATA: {JSON.stringify(log.metadata)}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </div>

        {/* Sync Panel / Quick Start */}
        <div className="lg:col-span-4 bg-bg-card border border-border-card rounded p-6 flex flex-col justify-between h-[400px]">
          <div>
            <h3 className="text-xs font-bold tracking-wider text-slate-300 font-mono mb-4">
              CONTROL HUB
            </h3>
            <p className="text-xs text-slate-400 leading-relaxed mb-4">
              ARA works by continuously pulling documents from standard scholarly and news outlets, parsing them, extracting knowledge relations, and reasoning over them.
            </p>
            
            <div className="space-y-3.5 mt-5">
              <div className="flex justify-between items-center text-xs font-mono pb-2 border-b border-border-card/60">
                <span className="text-slate-500">arXiv Feeds:</span>
                <span className="text-slate-300 font-semibold">cs.AI, cs.RO, cs.LG</span>
              </div>
              <div className="flex justify-between items-center text-xs font-mono pb-2 border-b border-border-card/60">
                <span className="text-slate-500">News Feeds:</span>
                <span className="text-slate-300 font-semibold">TechCrunch, VentureBeat</span>
              </div>
              <div className="flex justify-between items-center text-xs font-mono pb-2 border-b border-border-card/60">
                <span className="text-slate-500">Open Source:</span>
                <span className="text-slate-300 font-semibold">GitHub Trending AI</span>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <button
              onClick={triggerCrawl}
              disabled={isCrawling}
              className={`w-full flex items-center justify-center gap-2 py-3 rounded text-xs font-bold tracking-wider transition-all duration-300 ${
                isCrawling
                  ? "bg-bg-card-hover text-brand-amber cursor-not-allowed border border-brand-amber/30"
                  : "bg-brand-cyan text-bg-dark font-black hover:bg-brand-cyan/95 cursor-pointer shadow-[0_0_15px_rgba(6,182,212,0.2)]"
              }`}
            >
              <RefreshCw className={`h-4 w-4 ${isCrawling ? "animate-spin" : ""}`} />
              {isCrawling ? "CRAWLING & EXTRACTING..." : "TRIGGER SYSTEM DISCOVERY CYCLE"}
            </button>
            <p className="text-[10px] text-slate-500 font-mono text-center">
              *Runs arXiv, RSS, and GitHub API fetching, summarization, and graph node mapping.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
