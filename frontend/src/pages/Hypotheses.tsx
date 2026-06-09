import React, { useState, useEffect } from "react";
import { 
  Lightbulb, 
  HelpCircle, 
  GitBranch, 
  AlertTriangle,
  RefreshCw,
  Clock
} from "lucide-react";

const API_BASE = "http://127.0.0.1:8000";

export default function Hypotheses() {
  const [hypotheses, setHypotheses] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [isGenerating, setIsGenerating] = useState<boolean>(false);

  const fetchHypotheses = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/reasoning/hypotheses`);
      if (res.ok) {
        const data = await res.json();
        setHypotheses(data);
      }
    } catch (e) {
      console.error("Error fetching hypotheses:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHypotheses();
  }, []);

  const triggerGeneration = async () => {
    if (isGenerating) return;
    setIsGenerating(true);
    try {
      const res = await fetch(`${API_BASE}/api/reasoning/hypotheses/run`, {
        method: "POST"
      });
      if (res.ok) {
        const data = await res.json();
        alert(`Hypothesis Agent run completed! Generated ${data.generated_count} new hypotheses.`);
        fetchHypotheses();
      } else {
        alert("Failed to generate hypotheses.");
      }
    } catch (e) {
      alert("Could not connect to reasoning endpoint.");
    } finally {
      setIsGenerating(false);
    }
  };

  const getConfidenceColor = (score: number) => {
    if (score >= 0.8) return "text-brand-emerald border-brand-emerald/20 bg-brand-emerald/5";
    if (score >= 0.5) return "text-brand-amber border-brand-amber/20 bg-brand-amber/5";
    return "text-brand-crimson border-brand-crimson/20 bg-brand-crimson/5";
  };

  return (
    <div className="h-full overflow-y-auto p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
        <div>
          <h2 className="text-xl font-bold tracking-wider text-slate-100">
            HYPOTHESIS GENERATION ENGINE
          </h2>
          <p className="text-xs text-slate-500 font-mono mt-1">
            CROSS-REFERENCE REASONING TO IDENTIFY HIDDEN CONNECTIONS AND TRENDS
          </p>
        </div>

        <button
          onClick={triggerGeneration}
          disabled={isGenerating || loading}
          className={`flex items-center gap-2 px-4 py-2.5 rounded text-xs font-bold tracking-wider transition-all duration-300 ${
            isGenerating
              ? "bg-bg-card-hover text-brand-amber cursor-not-allowed border border-brand-amber/30"
              : "bg-brand-violet text-bg-dark font-black hover:bg-brand-violet/90 cursor-pointer shadow-[0_0_15px_rgba(139,92,246,0.15)]"
          }`}
        >
          <RefreshCw className={`h-4 w-4 ${isGenerating ? "animate-spin" : ""}`} />
          {isGenerating ? "REASONING GRAPH..." : "RUN HYPOTHESIS DETECTOR"}
        </button>
      </div>

      {/* Main Content */}
      {loading && hypotheses.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-40 gap-3">
          <RefreshCw className="h-6 w-6 text-brand-cyan animate-spin" />
          <span className="text-xs text-slate-500 font-mono">RETRIEVING HYPOTHESIS MEMORY...</span>
        </div>
      ) : hypotheses.length === 0 ? (
        <div className="border border-border-card bg-bg-card rounded p-12 text-center text-slate-500 font-mono text-xs max-w-xl mx-auto mt-12 space-y-4">
          <Lightbulb className="h-8 w-8 mx-auto text-slate-600 animate-pulse" />
          <p>NO HYPOTHESES GENERATED YET.</p>
          <p className="text-[10px] text-slate-600 leading-relaxed">
            The Hypothesis Agent traverses paths in the knowledge graph, looking for concepts linked indirectly (e.g. A connects to B, B connects to C, but A does not connect to C), and runs LLM logical synthesis. Click &apos;RUN HYPOTHESIS DETECTOR&apos; above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 max-w-4xl">
          {hypotheses.map((hypo) => (
            <div 
              key={hypo.id}
              className="bg-bg-card border border-border-card rounded p-6 space-y-5 relative overflow-hidden group hover:border-brand-violet/30 transition-colors"
            >
              {/* Card Title & Confidence */}
              <div className="flex justify-between items-start gap-4">
                <div className="space-y-1">
                  <h3 className="text-md font-bold text-slate-200 group-hover:text-brand-violet transition-colors leading-snug">
                    {hypo.title}
                  </h3>
                  <div className="flex items-center gap-2 text-[10px] text-slate-500 font-mono">
                    <Clock className="h-3 w-3" />
                    <span>FORMULATED {new Date(hypo.created_at).toLocaleDateString()}</span>
                  </div>
                </div>

                <span className={`px-2.5 py-1 rounded border text-xs font-mono font-bold shrink-0 ${getConfidenceColor(hypo.confidence)}`}>
                  CONFIDENCE: {(hypo.confidence * 100).toFixed(0)}%
                </span>
              </div>

              {/* Summary */}
              <p className="text-xs text-slate-300 leading-relaxed bg-bg-dark/30 p-4 border border-border-card rounded italic border-l-2 border-l-brand-violet">
                {hypo.summary}
              </p>

              {/* Supporting Nodes & Edges (visual graph text) */}
              <div className="space-y-2.5">
                <h4 className="text-xs font-bold text-slate-400 font-mono flex items-center gap-2">
                  <GitBranch className="h-3.5 w-3.5 text-brand-cyan" />
                  SUPPORTING GRAPH PATH
                </h4>
                
                <div className="flex items-center flex-wrap gap-2.5 text-[11px] font-mono p-3 bg-bg-dark/40 border border-border-card rounded">
                  {hypo.supporting_graph?.nodes?.map((node: any, idx: number) => {
                    const isLast = idx === (hypo.supporting_graph?.nodes?.length || 0) - 1;
                    const edge = hypo.supporting_graph?.edges?.[idx];
                    
                    return (
                      <React.Fragment key={node.id}>
                        <div className="px-2 py-1 bg-bg-card border border-border-card rounded text-slate-300 flex items-center gap-1.5 shadow-sm">
                          <span className={`h-1.5 w-1.5 rounded-full ${
                            node.type === "Company" ? "bg-brand-cyan" :
                            node.type === "Technology" ? "bg-brand-violet" :
                            node.type === "Concept" ? "bg-brand-amber" :
                            "bg-brand-emerald"
                          }`}></span>
                          <span className="font-bold">{node.name}</span>
                          <span className="text-[8px] text-slate-500">({node.type})</span>
                        </div>
                        {!isLast && edge && (
                          <div className="flex flex-col items-center px-1 text-slate-500">
                            <span className="text-[8px] font-bold text-brand-cyan">-- {edge.type.toUpperCase()} --&gt;</span>
                          </div>
                        )}
                      </React.Fragment>
                    );
                  })}
                </div>
              </div>

              {/* Reasoning list and counterarguments */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {/* Logical reasoning chain */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-400 font-mono flex items-center gap-2">
                    <HelpCircle className="h-3.5 w-3.5 text-brand-emerald" />
                    REASONING CHAIN
                  </h4>
                  <pre className="bg-black/20 p-4 border border-border-card rounded text-[11px] text-slate-300 font-mono leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto">
                    {hypo.reasoning_chain || "No reasoning chain provided."}
                  </pre>
                </div>

                {/* Counterarguments / Bottle necks */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-400 font-mono flex items-center gap-2">
                    <AlertTriangle className="h-3.5 w-3.5 text-brand-crimson" />
                    RISKS & COUNTERARGUMENTS
                  </h4>
                  <div className="bg-black/20 p-4 border border-border-card rounded text-[11px] text-slate-400 font-mono leading-relaxed whitespace-pre-wrap max-h-40 overflow-y-auto italic">
                    {hypo.counterarguments || "No counterarguments logged."}
                  </div>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
