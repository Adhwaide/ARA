import React, { useState, useEffect } from "react";
import { 
  TrendingUp, 
  RefreshCw, 
  HelpCircle, 
  BarChart4, 
  Award,
  Clock
} from "lucide-react";

const API_BASE = "http://127.0.0.1:8000";

export default function Opportunities() {
  const [opportunities, setOpportunities] = useState<any[]>([]);
  const [loading, setLoading] = useState<boolean>(false);
  const [isScoring, setIsScoring] = useState<boolean>(false);
  const [activeProfileId, setActiveProfileId] = useState<number | null>(null);

  const fetchOpportunities = async () => {
    setLoading(true);
    try {
      const res = await fetch(`${API_BASE}/api/reasoning/opportunities`);
      if (res.ok) {
        const data = await res.json();
        setOpportunities(data);
        if (data.length > 0 && activeProfileId === null) {
          setActiveProfileId(data[0].id);
        }
      }
    } catch (e) {
      console.error("Error fetching opportunities:", e);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOpportunities();
  }, []);

  const triggerScoring = async () => {
    if (isScoring) return;
    setIsScoring(true);
    try {
      const res = await fetch(`${API_BASE}/api/reasoning/opportunities/run`, {
        method: "POST"
      });
      if (res.ok) {
        const data = await res.json();
        alert(`Opportunity Detector run completed! Scored ${data.scored_count} technologies.`);
        fetchOpportunities();
      } else {
        alert("Failed to compute opportunity scores.");
      }
    } catch (e) {
      alert("Could not connect to reasoning endpoint.");
    } finally {
      setIsScoring(false);
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-brand-emerald border-brand-emerald/20 bg-brand-emerald/5";
    if (score >= 50) return "text-brand-amber border-brand-amber/20 bg-brand-amber/5";
    return "text-brand-cyan border-brand-cyan/20 bg-brand-cyan/5";
  };

  const activeProfile = opportunities.find(o => o.id === activeProfileId);

  // Render a custom SVG line graph for score history
  const renderHistoryChart = (history: any[]) => {
    if (!history || history.length < 2) {
      return (
        <div className="text-[10px] text-slate-500 font-mono italic p-6 border border-border-card/45 rounded bg-bg-dark/30 text-center">
          Not enough historical snapshots to chart trend. Ingest data multiple times to build history.
        </div>
      );
    }

    const width = 450;
    const height = 180;
    const padding = 25;
    
    // Map values to coordinates
    const points = history.map((h, idx) => {
      const x = padding + (idx / (history.length - 1)) * (width - padding * 2);
      const y = height - padding - (h.overall_score / 100) * (height - padding * 2);
      return { x, y, score: h.overall_score, date: new Date(h.date).toLocaleDateString() };
    });

    const pathD = `M ${points.map(p => `${p.x} ${p.y}`).join(" L ")}`;

    return (
      <div className="bg-bg-dark/45 border border-border-card p-4 rounded space-y-3">
        <span className="text-[9px] text-slate-500 font-mono tracking-widest block uppercase">
          OVERALL OPPORTUNITY VELOCITY
        </span>
        <svg viewBox={`0 0 ${width} ${height}`} className="w-full h-auto">
          {/* Grid lines */}
          <line x1={padding} y1={padding} x2={width - padding} y2={padding} stroke="#1e293b" strokeWidth={0.7} strokeDasharray="3 3" />
          <line x1={padding} y1={height / 2} x2={width - padding} y2={height / 2} stroke="#1e293b" strokeWidth={0.7} strokeDasharray="3 3" />
          <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} stroke="#1e293b" strokeWidth={0.7} />

          {/* Connect line path */}
          <path d={pathD} fill="none" stroke="#10b981" strokeWidth={2.2} className="drop-shadow-[0_0_8px_rgba(16,185,129,0.3)] animate-pulse" />

          {/* Dots */}
          {points.map((p, idx) => (
            <g key={idx} className="group cursor-pointer">
              <circle cx={p.x} cy={p.y} r={4} className="fill-bg-card stroke-brand-emerald stroke-2 hover:r-5 transition-all" />
              {/* Tooltip on hover */}
              <text x={p.x} y={p.y - 8} textAnchor="middle" className="fill-slate-300 text-[8px] font-mono opacity-0 group-hover:opacity-100 transition-opacity">
                {p.score.toFixed(0)} ({p.date})
              </text>
            </g>
          ))}

          {/* Labels */}
          <text x={padding - 5} y={padding + 4} textAnchor="end" className="fill-slate-500 text-[8px] font-mono">100</text>
          <text x={padding - 5} y={height / 2 + 3} textAnchor="end" className="fill-slate-500 text-[8px] font-mono">50</text>
          <text x={padding - 5} y={height - padding + 3} textAnchor="end" className="fill-slate-500 text-[8px] font-mono">0</text>
          
          <text x={padding} y={height - padding + 13} textAnchor="start" className="fill-slate-500 text-[7px] font-mono">{points[0].date}</text>
          <text x={width - padding} y={height - padding + 13} textAnchor="end" className="fill-slate-500 text-[7px] font-mono">{points[points.length - 1].date}</text>
        </svg>
      </div>
    );
  };

  return (
    <div className="h-full overflow-y-auto p-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center">
        <div>
          <h2 className="text-xl font-bold tracking-wider text-slate-100">
            OPPORTUNITY DETECTION ENGINE
          </h2>
          <p className="text-xs text-slate-500 font-mono mt-1">
            CONTINUOUS MULTI-DIMENSIONAL SCORING FOR EMERGING DOMAINS
          </p>
        </div>

        <button
          onClick={triggerScoring}
          disabled={isScoring || loading}
          className={`flex items-center gap-2 px-4 py-2.5 rounded text-xs font-bold tracking-wider transition-all duration-300 ${
            isScoring
              ? "bg-bg-card-hover text-brand-amber cursor-not-allowed border border-brand-amber/30"
              : "bg-brand-emerald text-bg-dark font-black hover:bg-brand-emerald/90 cursor-pointer shadow-[0_0_15px_rgba(16,185,129,0.15)]"
          }`}
        >
          <RefreshCw className={`h-4 w-4 ${isScoring ? "animate-spin" : ""}`} />
          {isScoring ? "COMPUTING SCORES..." : "RUN OPPORTUNITY SCORER"}
        </button>
      </div>

      {/* Main workspace layout */}
      {loading && opportunities.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-40 gap-3">
          <RefreshCw className="h-6 w-6 text-brand-cyan animate-spin" />
          <span className="text-xs text-slate-500 font-mono">CALCULATING ACCELERATIONS...</span>
        </div>
      ) : opportunities.length === 0 ? (
        <div className="border border-border-card bg-bg-card rounded p-12 text-center text-slate-500 font-mono text-xs max-w-xl mx-auto mt-12 space-y-4">
          <TrendingUp className="h-8 w-8 mx-auto text-slate-600 animate-pulse" />
          <p>NO OPPORTUNITY SCORES EVALUATED YET.</p>
          <p className="text-[10px] text-slate-600 leading-relaxed">
            The Opportunity Agent scans extracted Technology nodes in the knowledge base, calculating Research Mentions (academic papers), Funding Markers (investment terms in text), and Growth Trend velocity. Click &apos;RUN OPPORTUNITY SCORER&apos; above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Opportunities list */}
          <div className="lg:col-span-6 space-y-3">
            <span className="text-[10px] text-slate-500 font-mono tracking-widest block uppercase">
              RANKED DOMAINS
            </span>
            {opportunities.map((opp) => (
              <div
                key={opp.id}
                onClick={() => setActiveProfileId(opp.id)}
                className={`bg-bg-card border p-4.5 rounded flex justify-between items-center cursor-pointer transition-all duration-200 hover:bg-bg-card-hover ${
                  activeProfileId === opp.id
                    ? "border-brand-emerald shadow-[0_0_10px_rgba(16,185,129,0.05)]"
                    : "border-border-card"
                }`}
              >
                <div className="space-y-1 min-w-0">
                  <h3 className="text-xs font-bold text-slate-200 truncate">{opp.name}</h3>
                  <div className="flex items-center gap-2 text-[10px] font-mono text-slate-500">
                    <Clock className="h-3 w-3" />
                    <span>UPDATED {new Date(opp.last_updated).toLocaleDateString()}</span>
                  </div>
                </div>

                <span className={`px-3 py-1.5 rounded border text-xs font-mono font-black shrink-0 ${getScoreColor(opp.overall_score)}`}>
                  {opp.overall_score.toFixed(1)}
                </span>
              </div>
            ))}
          </div>

          {/* Active Dossier details */}
          <div className="lg:col-span-6 bg-bg-card border border-border-card rounded p-6 space-y-6">
            {activeProfile ? (
              <>
                {/* Profile Title */}
                <div>
                  <span className="text-[9px] text-slate-500 font-mono tracking-widest uppercase block">
                    OPPORTUNITY DOSSIER
                  </span>
                  <h3 className="text-sm font-extrabold text-slate-200 mt-1 uppercase tracking-wide">
                    {activeProfile.name}
                  </h3>
                </div>

                {/* Scores Indicators */}
                <div className="grid grid-cols-3 gap-3">
                  {/* Research */}
                  <div className="border border-border-card p-3 rounded bg-bg-dark/40 text-center font-mono">
                    <span className="text-[9px] text-slate-500">RESEARCH:</span>
                    <p className="text-xs font-bold text-brand-cyan mt-1">{activeProfile.research_score}/100</p>
                  </div>
                  {/* Funding */}
                  <div className="border border-border-card p-3 rounded bg-bg-dark/40 text-center font-mono">
                    <span className="text-[9px] text-slate-500">FUNDING:</span>
                    <p className="text-xs font-bold text-brand-amber mt-1">{activeProfile.funding_score}/100</p>
                  </div>
                  {/* Trend velocity */}
                  <div className="border border-border-card p-3 rounded bg-bg-dark/40 text-center font-mono">
                    <span className="text-[9px] text-slate-500">TREND:</span>
                    <p className="text-xs font-bold text-brand-violet mt-1">{activeProfile.trend_score}/100</p>
                  </div>
                </div>

                {/* Score History Graph */}
                {renderHistoryChart(activeProfile.history)}

                {/* Reasoning summary text */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 font-mono flex items-center gap-2">
                    <Award className="h-4 w-4 text-brand-emerald" />
                    DECISION EVALUATION
                  </h4>
                  <div className="bg-brand-emerald/5 border border-brand-emerald/15 p-4 rounded text-xs text-slate-300 leading-relaxed italic border-l-2 border-l-brand-emerald">
                    {activeProfile.reasoning || "Reasoning evaluation pending."}
                  </div>
                </div>
              </>
            ) : (
              <div className="text-[10px] font-mono text-slate-600 text-center py-20 italic">
                Select a technology profile to load dossier metrics
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
