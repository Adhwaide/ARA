import React, { useState, useEffect, useRef } from "react";
import { 
  Network, 
  Search, 
  Filter, 
  RefreshCw, 
  BookOpen, 
  Calendar,
  Layers,
  X 
} from "lucide-react";

const API_BASE = "http://127.0.0.1:8000";

interface GraphNode {
  id: string;
  name: string;
  type: string;
  description: string;
  confidence: number;
  evidence_count: number;
  source_count: number;
  x?: number;
  y?: number;
  vx?: number;
  vy?: number;
}

interface GraphEdge {
  id: string;
  source: string;
  target: string;
  type: string;
  description: string;
  confidence: number;
  evidence_count: number;
}

export default function KnowledgeGraph() {
  const [nodes, setNodes] = useState<GraphNode[]>([]);
  const [edges, setEdges] = useState<GraphEdge[]>([]);
  const [filteredNodes, setFilteredNodes] = useState<GraphNode[]>([]);
  const [filteredEdges, setFilteredEdges] = useState<GraphEdge[]>([]);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [typeFilter, setTypeFilter] = useState<string>("");
  const [selectedNodeId, setSelectedNodeId] = useState<string | null>(null);
  const [entityDetails, setEntityDetails] = useState<any | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);
  const [isSimulating, setIsSimulating] = useState<boolean>(true);

  const svgRef = useRef<SVGSVGElement | null>(null);
  const dragNodeRef = useRef<GraphNode | null>(null);

  const fetchGraph = async () => {
    try {
      const res = await fetch(`${API_BASE}/api/graph`);
      if (res.ok) {
        const data = await res.json();
        
        // Initialize nodes with random position near the center of the viewport
        const width = 800;
        const height = 500;
        const initializedNodes = (data.nodes || []).map((node: any) => ({
          ...node,
          x: width / 2 + (Math.random() - 0.5) * 200,
          y: height / 2 + (Math.random() - 0.5) * 200,
          vx: 0,
          vy: 0
        }));

        setNodes(initializedNodes);
        setEdges(data.edges || []);
      }
    } catch (e) {
      console.error("Error fetching graph data:", e);
    }
  };

  useEffect(() => {
    fetchGraph();
  }, []);

  // Filter nodes and edges based on search and type
  useEffect(() => {
    let newNodes = [...nodes];
    if (searchTerm) {
      newNodes = newNodes.filter(n => n.name.toLowerCase().includes(searchTerm.toLowerCase()));
    }
    if (typeFilter) {
      newNodes = newNodes.filter(n => n.type === typeFilter);
    }

    const nodeIds = new Set(newNodes.map(n => n.id));
    const newEdges = edges.filter(e => nodeIds.has(e.source) && nodeIds.has(e.target));

    setFilteredNodes(newNodes);
    setFilteredEdges(newEdges);
  }, [nodes, edges, searchTerm, typeFilter]);

  // Physics simulation loop
  useEffect(() => {
    if (!isSimulating || filteredNodes.length === 0) return;

    const width = 800;
    const height = 500;
    const center_x = width / 2;
    const center_y = height / 2;
    
    // Simulation parameters
    const gravity = 0.05;
    const repulsion = 150; // force pushing nodes apart
    const linkStrength = 0.04;
    const friction = 0.85;

    let animFrameId: number;

    const tick = () => {
      // 1. Repulsion between all node pairs
      for (let i = 0; i < filteredNodes.length; i++) {
        const n1 = filteredNodes[i];
        if (!n1.x || !n1.y) continue;
        
        for (let j = i + 1; j < filteredNodes.length; j++) {
          const n2 = filteredNodes[j];
          if (!n2.x || !n2.y) continue;

          const dx = n2.x - n1.x;
          const dy = n2.y - n1.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          
          if (dist < 250) {
            const force = (repulsion * repulsion) / dist;
            const fx = (dx / dist) * force * 0.02;
            const fy = (dy / dist) * force * 0.02;
            
            // Adjust velocities (repelling)
            n1.vx = (n1.vx || 0) - fx;
            n1.vy = (n1.vy || 0) - fy;
            n2.vx = (n2.vx || 0) + fx;
            n2.vy = (n2.vy || 0) + fy;
          }
        }

        // Gravity towards center
        const dx = center_x - n1.x;
        const dy = center_y - n1.y;
        n1.vx = (n1.vx || 0) + dx * gravity * 0.05;
        n1.vy = (n1.vy || 0) + dy * gravity * 0.05;
      }

      // 2. Attraction along edges
      const nodeMap = new Map(filteredNodes.map(n => [n.id, n]));
      for (const edge of filteredEdges) {
        const sourceNode = nodeMap.get(edge.source);
        const targetNode = nodeMap.get(edge.target);

        if (sourceNode && targetNode && sourceNode.x && sourceNode.y && targetNode.x && targetNode.y) {
          const dx = targetNode.x - sourceNode.x;
          const dy = targetNode.y - sourceNode.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          
          // Desired link length is 100px
          const desiredLen = 100;
          const diff = dist - desiredLen;
          const force = diff * linkStrength;
          
          const fx = (dx / dist) * force;
          const fy = (dy / dist) * force;

          sourceNode.vx = (sourceNode.vx || 0) + fx;
          sourceNode.vy = (sourceNode.vy || 0) + fy;
          targetNode.vx = (targetNode.vx || 0) - fx;
          targetNode.vy = (targetNode.vy || 0) - fy;
        }
      }

      // 3. Update positions and boundary check
      const updatedNodes = filteredNodes.map(n => {
        if (n === dragNodeRef.current) return n; // Don't apply physics to dragged node

        n.vx = (n.vx || 0) * friction;
        n.vy = (n.vy || 0) * friction;
        
        let newX = (n.x || 0) + n.vx;
        let newY = (n.y || 0) + n.vy;

        // Boundary containment
        newX = Math.max(25, Math.min(width - 25, newX));
        newY = Math.max(25, Math.min(height - 25, newY));

        return {
          ...n,
          x: newX,
          y: newY,
          vx: n.vx,
          vy: n.vy
        };
      });

      setFilteredNodes(updatedNodes);
      animFrameId = requestAnimationFrame(tick);
    };

    animFrameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(animFrameId);
  }, [isSimulating, filteredNodes, filteredEdges]);

  const fetchEntityDetails = async (id: number) => {
    setLoadingDetails(true);
    try {
      const res = await fetch(`${API_BASE}/api/graph/entities/${id}`);
      if (res.ok) {
        const data = await res.json();
        setEntityDetails(data);
      }
    } catch (e) {
      console.error("Error fetching entity details:", e);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleNodeClick = (node: GraphNode) => {
    // Extract integer id from visual node string prefix (entity_X)
    const entId = parseInt(node.id.split("_")[1]);
    setSelectedNodeId(node.id);
    fetchEntityDetails(entId);
  };

  const closeDossier = () => {
    setSelectedNodeId(null);
    setEntityDetails(null);
  };

  // Node drag handlers
  const handleMouseDown = (e: React.MouseEvent<SVGElement>, node: GraphNode) => {
    dragNodeRef.current = node;
    setIsSimulating(true); // Restart simulation on drag
  };

  const handleMouseMove = (e: React.MouseEvent<SVGSVGElement>) => {
    if (!dragNodeRef.current || !svgRef.current) return;
    
    // Get mouse coordinates relative to SVG
    const rect = svgRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;

    // Constrain within bounds
    const constrainedX = Math.max(25, Math.min(775, mouseX));
    const constrainedY = Math.max(25, Math.min(475, mouseY));

    // Update dragged node coordinates
    dragNodeRef.current.x = constrainedX;
    dragNodeRef.current.y = constrainedY;
    dragNodeRef.current.vx = 0;
    dragNodeRef.current.vy = 0;

    // Trigger local render update
    setFilteredNodes(prev => prev.map(n => n.id === dragNodeRef.current?.id ? { ...n, x: constrainedX, y: constrainedY } : n));
  };

  const handleMouseUp = () => {
    dragNodeRef.current = null;
  };

  const getNodeColor = (type: string) => {
    switch (type) {
      case "Company": return "fill-brand-cyan stroke-brand-cyan/40";
      case "Technology": return "fill-brand-violet stroke-brand-violet/40";
      case "Concept": return "fill-brand-amber stroke-brand-amber/40";
      case "Person": return "fill-brand-emerald stroke-brand-emerald/40";
      case "Market": return "fill-brand-crimson stroke-brand-crimson/40";
      default: return "fill-slate-400 stroke-slate-400/40";
    }
  };

  const getNodeShape = (type: string, x: number, y: number, r: number) => {
    const colorClass = getNodeColor(type);
    switch (type) {
      case "Company":
        // Diamond
        return (
          <polygon 
            points={`${x},${y - r * 1.25} ${x + r * 1.25},${y} ${x},${y + r * 1.25} ${x - r * 1.25},${y}`} 
            className={`${colorClass} hover:brightness-125 transition-all cursor-pointer`}
          />
        );
      case "Technology":
        // Square
        return (
          <rect 
            x={x - r} 
            y={y - r} 
            width={r * 2} 
            height={r * 2} 
            className={`${colorClass} hover:brightness-125 transition-all cursor-pointer`}
          />
        );
      case "Market":
        // Hexagon
        return (
          <polygon 
            points={`${x},${y - r * 1.2} ${x + r * 1.1},${y - r * 0.6} ${x + r * 1.1},${y + r * 0.6} ${x},${y + r * 1.2} ${x - r * 1.1},${y + r * 0.6} ${x - r * 1.1},${y - r * 0.6}`} 
            className={`${colorClass} hover:brightness-125 transition-all cursor-pointer`}
          />
        );
      default:
        // Circle
        return (
          <circle 
            cx={x} 
            cy={y} 
            r={r} 
            className={`${colorClass} hover:brightness-125 transition-all cursor-pointer`}
          />
        );
    }
  };

  return (
    <div className="h-full flex overflow-hidden">
      {/* Graph Visualizer Panel */}
      <div className="flex-1 flex flex-col h-full overflow-hidden p-8">
        {/* Header and Filter actions */}
        <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center mb-6">
          <div>
            <h2 className="text-xl font-bold tracking-wider text-slate-100">
              KNOWLEDGE GRAPH VISUALIZER
            </h2>
            <p className="text-xs text-slate-500 font-mono mt-1">
              SEMANTIC ASSOCIATION AND DIRECT/INDIRECT CONNECTION GRAPH
            </p>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:flex-initial">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search entities..."
                className="w-full md:w-64 bg-bg-card border border-border-card rounded pl-9 pr-4 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-cyan transition-colors"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="bg-bg-card border border-border-card rounded px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-brand-cyan"
            >
              <option value="">ALL TYPES</option>
              <option value="Company">COMPANY</option>
              <option value="Technology">TECHNOLOGY</option>
              <option value="Concept">CONCEPT</option>
              <option value="Person">PERSON</option>
              <option value="Market">MARKET</option>
            </select>

            <button
              onClick={fetchGraph}
              className="p-2 bg-bg-card border border-border-card rounded hover:bg-bg-card-hover text-slate-400 hover:text-brand-cyan cursor-pointer transition-colors"
              title="Reset Layout"
            >
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Dynamic SVG canvas wrapper */}
        <div className="flex-1 bg-black/45 border border-border-card rounded relative overflow-hidden flex items-center justify-center">
          {nodes.length === 0 ? (
            <div className="text-slate-500 text-center py-20 font-mono text-xs flex flex-col items-center gap-3">
              <Network className="h-8 w-8 text-slate-600 animate-pulse" />
              <span>GRAPH IS EMPTY. SYNC RESEARCH TO GENERATE SEMANTIC NODES.</span>
            </div>
          ) : (
            <svg
              ref={svgRef}
              viewBox="0 0 800 500"
              className="w-full h-full select-none cursor-grab active:cursor-grabbing"
              onMouseMove={handleMouseMove}
              onMouseUp={handleMouseUp}
              onMouseLeave={handleMouseUp}
            >
              {/* Define markers/gradients */}
              <defs>
                <marker
                  id="arrow"
                  viewBox="0 0 10 10"
                  refX="22"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 1 L 10 5 L 0 9 z" className="fill-slate-700/60" />
                </marker>
              </defs>

              {/* Edge Links */}
              <g>
                {filteredEdges.map((edge) => {
                  const nodeMap = new Map(filteredNodes.map(n => [n.id, n]));
                  const sourceNode = nodeMap.get(edge.source);
                  const targetNode = nodeMap.get(edge.target);

                  if (!sourceNode || !targetNode || !sourceNode.x || !sourceNode.y || !targetNode.x || !targetNode.y) {
                    return null;
                  }

                  return (
                    <g key={edge.id} className="group">
                      <line
                        x1={sourceNode.x}
                        y1={sourceNode.y}
                        x2={targetNode.x}
                        y2={targetNode.y}
                        className="stroke-slate-700/40 hover:stroke-slate-500/80 transition-colors"
                        strokeWidth={1.5}
                        markerEnd="url(#arrow)"
                      />
                      {/* Edge Label on hover */}
                      <text
                        x={(sourceNode.x + targetNode.x) / 2}
                        y={(sourceNode.y + targetNode.y) / 2 - 5}
                        className="fill-slate-500 text-[8px] font-mono text-center opacity-0 group-hover:opacity-100 transition-opacity bg-bg-dark px-1 pointer-events-none"
                      >
                        {edge.type.toUpperCase()}
                      </text>
                    </g>
                  );
                })}
              </g>

              {/* Node Circles/Shapes */}
              <g>
                {filteredNodes.map((node) => {
                  if (!node.x || !node.y) return null;
                  const radius = 10 + Math.min(10, node.evidence_count * 1.5);
                  const isSelected = selectedNodeId === node.id;
                  
                  return (
                    <g 
                      key={node.id} 
                      className="group"
                      transform={`translate(0, 0)`}
                    >
                      {/* Outer selection ring */}
                      {isSelected && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={radius + 4}
                          className="fill-none stroke-brand-cyan/40 stroke-dashed animate-spin"
                          strokeDasharray="4 2"
                        />
                      )}

                      {/* Main Node shape */}
                      <g 
                        onMouseDown={(e) => handleMouseDown(e, node)}
                        onClick={() => handleNodeClick(node)}
                      >
                        {getNodeShape(node.type, node.x, node.y, radius)}
                      </g>

                      {/* Label Text */}
                      <text
                        x={node.x}
                        y={node.y + radius + 13}
                        textAnchor="middle"
                        className="fill-slate-300 hover:fill-slate-100 text-[10px] font-medium pointer-events-none font-sans filter drop-shadow-[0_2px_2px_rgba(0,0,0,0.9)]"
                      >
                        {node.name}
                      </text>
                    </g>
                  );
                })}
              </g>
            </svg>
          )}

          {/* Type Legend Badge Overlays */}
          <div className="absolute bottom-4 left-4 bg-bg-card/75 backdrop-blur-sm p-3 border border-border-card rounded flex gap-4 text-[9px] font-mono">
            <div className="flex items-center gap-1.5">
              <polygon points="0,-4 4,0 0,4 -4,0" className="fill-brand-cyan" />
              <span className="text-slate-400">COMPANY</span>
            </div>
            <div className="flex items-center gap-1.5">
              <rect x="-3.5" y="-3.5" width="7" height="7" className="fill-brand-violet" />
              <span className="text-slate-400">TECHNOLOGY</span>
            </div>
            <div className="flex items-center gap-1.5">
              <circle cx="0" cy="0" r="3.5" className="fill-brand-amber" />
              <span className="text-slate-400">CONCEPT</span>
            </div>
            <div className="flex items-center gap-1.5">
              <circle cx="0" cy="0" r="3.5" className="fill-brand-emerald" />
              <span className="text-slate-400">PERSON</span>
            </div>
            <div className="flex items-center gap-1.5">
              <polygon points="0,-4 3.5,-1.7 3.5,1.7 0,4 -3.5,1.7 -3.5,-1.7" className="fill-brand-crimson" />
              <span className="text-slate-400">MARKET</span>
            </div>
          </div>
        </div>
      </div>

      {/* Slide-out entity dossier panel */}
      {selectedNodeId && (
        <div className="w-120 border-l border-border-card bg-bg-card h-full flex flex-col z-20 shadow-[0_0_50px_rgba(0,0,0,0.8)]">
          {/* Panel Header */}
          <div className="p-5 border-b border-border-card flex justify-between items-start">
            <div>
              <span className="text-[9px] text-slate-500 font-mono tracking-widest uppercase">
                ENTITY DOSSIER & COGNITIVE STACK
              </span>
              <h3 className="text-md font-bold text-slate-200 mt-1">
                {entityDetails ? entityDetails.name : "Loading..."}
              </h3>
            </div>
            <button
              onClick={closeDossier}
              className="p-1 text-slate-400 hover:text-slate-200 rounded hover:bg-bg-card-hover transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Panel Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {loadingDetails || !entityDetails ? (
              <div className="flex flex-col items-center justify-center py-40 gap-3">
                <RefreshCw className="h-6 w-6 text-brand-cyan animate-spin" />
                <span className="text-xs text-slate-500 font-mono">RETRIEVING STACK...</span>
              </div>
            ) : (
              <>
                {/* Profile Stats */}
                <div className="grid grid-cols-3 gap-2.5 text-center text-[10px] font-mono bg-bg-dark/40 p-4 border border-border-card rounded">
                  <div className="space-y-1">
                    <span className="text-slate-500">TYPE:</span>
                    <p className="text-slate-200 font-bold uppercase">{entityDetails.type}</p>
                  </div>
                  <div className="space-y-1 border-x border-border-card/60">
                    <span className="text-slate-500">CONFIDENCE:</span>
                    <p className="text-brand-cyan font-bold">{(entityDetails.confidence * 100).toFixed(0)}%</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-500">EVIDENCE:</span>
                    <p className="text-brand-violet font-bold">{entityDetails.evidence_count} docs</p>
                  </div>
                </div>

                {/* Description */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 font-mono flex items-center gap-2">
                    <Layers className="h-4 w-4 text-brand-cyan" />
                    SEMANTIC DEFINITION
                  </h4>
                  <p className="text-xs text-slate-300 leading-relaxed bg-bg-card-hover/20 p-4 border border-border-card rounded">
                    {entityDetails.description || "No description generated yet."}
                  </p>
                </div>

                {/* Direct connections */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-300 font-mono flex items-center gap-2">
                    <Network className="h-4 w-4 text-brand-violet" />
                    GRAPH RELATIONSHIPS
                  </h4>

                  <div className="space-y-2">
                    {entityDetails.connections.length === 0 ? (
                      <div className="text-[10px] text-slate-600 font-mono italic p-2 border border-border-card/40 rounded bg-bg-dark/20">
                        No direct links mapped in graph
                      </div>
                    ) : (
                      entityDetails.connections.map((c: any) => (
                        <div 
                          key={c.rel_id}
                          className="flex items-center justify-between p-2.5 border border-border-card rounded bg-bg-card-hover/20 hover:bg-bg-card-hover/50 text-[11px] font-mono transition-colors"
                        >
                          <div className="flex items-center gap-1.5">
                            <span className="text-slate-400 font-bold">{entityDetails.name}</span>
                            <span className="text-brand-cyan font-semibold">{c.type.toUpperCase()}</span>
                            <span className="text-slate-200">{c.target_name}</span>
                          </div>
                          <span className="text-[9px] text-slate-500">{(c.confidence * 100).toFixed(0)}%</span>
                        </div>
                      ))
                    )}
                  </div>
                </div>

                {/* Literature References */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-300 font-mono flex items-center gap-2">
                    <BookOpen className="h-4 w-4 text-brand-amber" />
                    LITERATURE EVIDENCE ({entityDetails.sources.length})
                  </h4>

                  <div className="space-y-3">
                    {entityDetails.sources.map((s: any) => (
                      <div 
                        key={s.id}
                        className="p-3 border border-border-card rounded bg-bg-dark/20 space-y-2"
                      >
                        <div className="flex justify-between items-start text-[10px] font-mono text-slate-500">
                          <span>{s.source_name}</span>
                          {s.publish_date && (
                            <span className="flex items-center gap-1">
                              <Calendar className="h-3 w-3" />
                              {new Date(s.publish_date).toLocaleDateString()}
                            </span>
                          )}
                        </div>
                        <h5 className="text-xs font-bold text-slate-300 leading-snug">{s.title}</h5>
                        {s.quote && (
                          <div className="text-[11px] italic text-slate-400 bg-black/25 p-2 rounded border-l border-l-brand-amber/40">
                            &quot;{s.quote}&quot;
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
