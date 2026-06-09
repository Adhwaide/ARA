import React, { useState } from "react";
import { 
  Activity, 
  Send, 
  Cpu, 
  RefreshCw, 
  ChevronRight,
  TrendingDown
} from "lucide-react";

const API_BASE = "http://127.0.0.1:8000";

interface CausalNode {
  title: string;
  description: string;
  probability: number;
  step: number;
  children: CausalNode[];
}

export default function CausalSandbox() {
  const [premise, setPremise] = useState<string>("");
  const [loading, setLoading] = useState<boolean>(false);
  const [cascadeTree, setCascadeTree] = useState<CausalNode | null>(null);
  const [selectedNode, setSelectedNode] = useState<CausalNode | null>(null);

  const runSimulation = async () => {
    if (!premise.trim() || loading) return;
    setLoading(true);
    setSelectedNode(null);
    try {
      const res = await fetch(`${API_BASE}/api/reasoning/causal?premise=${encodeURIComponent(premise)}`, {
        method: "POST"
      });
      if (res.ok) {
        const data = await res.json();
        setCascadeTree(data.cascade_tree);
        setSelectedNode(data.cascade_tree);
      }
    } catch (e) {
      alert("Could not connect to causal reasoning node.");
    } finally {
      setLoading(false);
    }
  };

  // Flat helper to extract coordinates and nodes recursively for tree layout
  // Width: 800, Height: 500
  const buildLayout = (node: CausalNode, x: number = 60, y: number = 250, depth: number = 0, index: number = 0, totalAtDepth: number = 1) => {
    const coords: { node: CausalNode; x: number; y: number; parentX?: number; parentY?: number }[] = [];
    
    // Calculate layout coords based on depth and count
    const nextX = 60 + depth * 220;
    
    // Spread vertically based on index and depth
    let nextY = 250;
    if (depth > 0) {
      const offset = (totalAtDepth - 1) * 75 / 2;
      nextY = 250 - offset + index * 105;
    }

    coords.push({ node, x: nextX, y: nextY });

    if (node.children && node.children.length > 0) {
      const childrenLen = node.children.length;
      node.children.forEach((child, cIdx) => {
        const childCoords = buildLayout(child, nextX, nextY, depth + 1, cIdx, childrenLen);
        // Add parent references for drawing lines
        childCoords.forEach(cc => {
          if (cc.node === child) {
            cc.parentX = nextX;
            cc.parentY = nextY;
          }
        });
        coords.push(...childCoords);
      });
    }

    return coords;
  };

  const layoutPoints = cascadeTree ? buildLayout(cascadeTree) : [];

  const getProbColor = (prob: number) => {
    if (prob >= 0.8) return "text-brand-emerald bg-brand-emerald/5 border-brand-emerald/20";
    if (prob >= 0.5) return "text-brand-amber bg-brand-amber/5 border-brand-amber/20";
    return "text-brand-crimson bg-brand-crimson/5 border-brand-crimson/20";
  };

  return (
    <div className="h-full flex overflow-hidden">
      {/* Sandbox Visualizer */}
      <div className="flex-1 flex flex-col h-full overflow-hidden p-8">
        {/* Header */}
        <div className="mb-6">
          <h2 className="text-xl font-bold tracking-wider text-slate-100">
            CAUSAL WHAT-HAPPENS-IF ENGINE
          </h2>
          <p className="text-xs text-slate-500 font-mono mt-1">
            SIMULATE SHOCKWAVES AND FIRST/SECOND/THIRD ORDER EFFECTS FROM PREMISES
          </p>
        </div>

        {/* Input Sandbox bar */}
        <div className="flex gap-2 mb-6">
          <input
            type="text"
            value={premise}
            onChange={(e) => setPremise(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && runSimulation()}
            placeholder="e.g., What happens if open source AI models become better than proprietary AI?"
            className="flex-1 bg-bg-card border border-border-card rounded px-4 py-3 text-xs text-slate-200 focus:outline-none focus:border-brand-cyan transition-colors"
          />
          <button
            onClick={runSimulation}
            disabled={loading || !premise.trim()}
            className="px-5 py-3 rounded bg-brand-cyan text-bg-dark font-extrabold hover:bg-brand-cyan/90 disabled:opacity-40 disabled:hover:bg-brand-cyan disabled:cursor-not-allowed cursor-pointer flex items-center gap-1.5 transition-colors"
          >
            {loading ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
            SIMULATE
          </button>
        </div>

        {/* Simulation Canvas */}
        <div className="flex-1 bg-black/45 border border-border-card rounded relative overflow-hidden flex items-center justify-center">
          {loading ? (
            <div className="flex flex-col items-center justify-center gap-3 font-mono text-xs text-slate-500">
              <RefreshCw className="h-8 w-8 text-brand-cyan animate-spin" />
              <span>PROPAGATING SIMULATION SHOCKWAVES...</span>
            </div>
          ) : !cascadeTree ? (
            <div className="text-slate-500 text-center py-20 font-mono text-xs flex flex-col items-center gap-3">
              <Activity className="h-8 w-8 text-slate-600 animate-pulse" />
              <span>PREMISE IS EMPTY. INPUT A FORESIGHT PREMISE ABOVE.</span>
            </div>
          ) : (
            <svg viewBox="0 0 800 500" className="w-full h-full select-none">
              {/* Draw connecting paths */}
              <g>
                {layoutPoints.map((p, idx) => {
                  if (p.parentX === undefined || p.parentY === undefined) return null;
                  // Draw cubic bezier curve for smoother connection
                  const dx = p.x - p.parentX;
                  const c1x = p.parentX + dx * 0.4;
                  const c2x = p.parentX + dx * 0.6;
                  return (
                    <path
                      key={`path_${idx}`}
                      d={`M ${p.parentX} ${p.parentY} C ${c1x} ${p.parentY}, ${c2x} ${p.y}, ${p.x} ${p.y}`}
                      className="stroke-slate-700/60 fill-none"
                      strokeWidth={1.5}
                    />
                  );
                })}
              </g>

              {/* Draw Nodes */}
              <g>
                {layoutPoints.map((p, idx) => {
                  const isRoot = p.node.step === 0;
                  const isSelected = selectedNode === p.node;
                  const radius = isRoot ? 12 : 8;
                  const fillColor = isRoot 
                    ? "fill-brand-cyan stroke-brand-cyan/30" 
                    : p.node.step === 1 ? "fill-brand-violet stroke-brand-violet/30"
                    : p.node.step === 2 ? "fill-brand-amber stroke-brand-amber/30"
                    : "fill-brand-emerald stroke-brand-emerald/30";

                  return (
                    <g 
                      key={`node_${idx}`}
                      onClick={() => setSelectedNode(p.node)}
                      className="cursor-pointer group"
                    >
                      {/* outer selection glow */}
                      {isSelected && (
                        <circle
                          cx={p.x}
                          cy={p.y}
                          r={radius + 4}
                          className="fill-none stroke-brand-cyan/40 stroke-dashed animate-spin"
                          strokeDasharray="3 1"
                        />
                      )}
                      
                      {/* Node circle */}
                      <circle
                        cx={p.x}
                        cy={p.y}
                        r={radius}
                        className={`${fillColor} stroke-2 hover:brightness-125 transition-all`}
                      />

                      {/* Title label */}
                      <text
                        x={p.x}
                        y={p.y + radius + 11}
                        textAnchor="middle"
                        className="fill-slate-300 group-hover:fill-slate-100 text-[9px] font-mono tracking-wide"
                      >
                        {p.node.title}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* Level indicators overlay */}
          {cascadeTree && (
            <div className="absolute bottom-4 left-4 bg-bg-card/75 backdrop-blur-sm p-3 border border-border-card rounded flex gap-4 text-[9px] font-mono">
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-brand-cyan"></span>
                <span className="text-slate-400">PREMISE</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-brand-violet"></span>
                <span className="text-slate-400">1ST ORDER</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-brand-amber"></span>
                <span className="text-slate-400">2ND ORDER</span>
              </div>
              <div className="flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-brand-emerald"></span>
                <span className="text-slate-400">3RD ORDER</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Details Side Dossier */}
      <div className="w-80 border-l border-border-card bg-bg-card h-full flex flex-col z-10 shadow-[inset_1px_0_0_rgba(255,255,255,0.03)]">
        <div className="p-5 border-b border-border-card flex items-center gap-2">
          <Cpu className="h-4.5 w-4.5 text-brand-cyan" />
          <h3 className="text-xs font-bold tracking-wider text-slate-300 font-mono">
            CASCADE NODE DETAILS
          </h3>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          {selectedNode ? (
            <>
              {/* Node Title & Probability */}
              <div className="space-y-2">
                <span className="text-[9px] text-slate-500 font-mono tracking-widest block uppercase">
                  EVENT LEVEL {selectedNode.step}
                </span>
                <h4 className="text-xs font-bold text-slate-200 uppercase leading-snug">
                  {selectedNode.title}
                </h4>
                
                {selectedNode.step > 0 && (
                  <span className={`inline-block px-2 py-0.5 rounded border text-[10px] font-mono font-bold ${getProbColor(selectedNode.probability)}`}>
                    PROBABILITY: {(selectedNode.probability * 100).toFixed(0)}%
                  </span>
                )}
              </div>

              {/* Node Description */}
              <div className="space-y-1.5 bg-bg-dark/40 p-4 border border-border-card rounded">
                <span className="text-[9px] text-slate-500 font-mono tracking-widest block uppercase">
                  SIMULATION ANALYSIS
                </span>
                <p className="text-xs text-slate-300 leading-relaxed italic">
                  &quot;{selectedNode.description}&quot;
                </p>
              </div>

              {/* Descendant List */}
              {selectedNode.children && selectedNode.children.length > 0 && (
                <div className="space-y-2">
                  <span className="text-[9px] text-slate-500 font-mono tracking-widest block uppercase">
                    CASCADING REPERCUSSIONS
                  </span>
                  <div className="space-y-1.5">
                    {selectedNode.children.map((c, cIdx) => (
                      <button
                        key={cIdx}
                        onClick={() => setSelectedNode(c)}
                        className="w-full flex items-center justify-between p-2 border border-border-card rounded hover:bg-bg-card-hover/40 text-[11px] font-mono text-left text-slate-300 transition-colors"
                      >
                        <span className="truncate flex items-center gap-1">
                          <ChevronRight className="h-3 w-3 text-brand-cyan shrink-0" />
                          {c.title}
                        </span>
                        <span className="text-slate-500 shrink-0">{(c.probability * 100).toFixed(0)}%</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : (
            <div className="text-[10px] font-mono text-slate-600 text-center py-20 italic">
              Select any node in the cascade diagram to view simulation details
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
