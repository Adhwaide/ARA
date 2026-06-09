import React, { useState, useEffect } from "react";
import { 
  Search, 
  FileText, 
  ExternalLink, 
  Clock, 
  Tag, 
  ShieldAlert, 
  ArrowRight,
  RefreshCw,
  GitBranch,
  X
} from "lucide-react";

const API_BASE = "http://127.0.0.1:8000";

export default function ResearchFeed() {
  const [docs, setDocs] = useState<any[]>([]);
  const [total, setTotal] = useState<number>(0);
  const [page, setPage] = useState<number>(1);
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [selectedDocId, setSelectedDocId] = useState<string | null>(null);
  const [docDetails, setDocDetails] = useState<any | null>(null);
  const [loadingDetails, setLoadingDetails] = useState<boolean>(false);

  const fetchDocs = async () => {
    try {
      const url = new URL(`${API_BASE}/api/documents`);
      url.searchParams.append("page", page.toString());
      url.searchParams.append("limit", "15");
      if (searchTerm) url.searchParams.append("search", searchTerm);
      if (categoryFilter) url.searchParams.append("category", categoryFilter);

      const res = await fetch(url.toString());
      if (res.ok) {
        const data = await res.json();
        setDocs(data.documents || []);
        setTotal(data.total || 0);
      }
    } catch (e) {
      console.error("Error fetching documents:", e);
    }
  };

  useEffect(() => {
    fetchDocs();
  }, [page, categoryFilter]);

  // Debounce search
  useEffect(() => {
    const delay = setTimeout(() => {
      setPage(1);
      fetchDocs();
    }, 4000); // 400ms delay
    return () => clearTimeout(delay);
  }, [searchTerm]);

  const fetchDocDetails = async (id: string) => {
    setLoadingDetails(true);
    try {
      const res = await fetch(`${API_BASE}/api/documents/${id}`);
      if (res.ok) {
        const data = await res.json();
        setDocDetails(data);
      }
    } catch (e) {
      console.error("Error fetching doc details:", e);
    } finally {
      setLoadingDetails(false);
    }
  };

  const handleDocClick = (id: string) => {
    setSelectedDocId(id);
    fetchDocDetails(id);
  };

  const closeDetails = () => {
    setSelectedDocId(null);
    setDocDetails(null);
  };

  const getTrustBadgeColor = (score: number) => {
    if (score >= 90) return "border-brand-cyan/20 bg-brand-cyan/5 text-brand-cyan";
    if (score >= 80) return "border-brand-emerald/20 bg-brand-emerald/5 text-brand-emerald";
    if (score >= 60) return "border-brand-amber/20 bg-brand-amber/5 text-brand-amber";
    return "border-brand-crimson/20 bg-brand-crimson/5 text-brand-crimson";
  };

  return (
    <div className="h-full flex overflow-hidden">
      {/* List Panel */}
      <div className="flex-1 flex flex-col h-full overflow-hidden p-8">
        {/* Header and filters */}
        <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center mb-6">
          <div>
            <h2 className="text-xl font-bold tracking-wider text-slate-100">
              RESEARCH FEED & INGESTION STORES
            </h2>
            <p className="text-xs text-slate-500 font-mono mt-1">
              RAW INTEL DATA STREAM FROM ACADEMIC AND NEWS OUTLETS
            </p>
          </div>

          <div className="flex items-center gap-3 w-full md:w-auto">
            <div className="relative flex-1 md:flex-initial">
              <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-500" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Search raw documents..."
                className="w-full md:w-64 bg-bg-card border border-border-card rounded pl-9 pr-4 py-2 text-xs text-slate-200 focus:outline-none focus:border-brand-cyan transition-colors"
              />
            </div>

            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="bg-bg-card border border-border-card rounded px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-brand-cyan"
            >
              <option value="">ALL SOURCES</option>
              <option value="cs.AI">arXiv (cs.AI)</option>
              <option value="cs.RO">arXiv (cs.RO)</option>
              <option value="cs.LG">arXiv (cs.LG)</option>
              <option value="News/AI">NEWS</option>
              <option value="GitHub/AI">GITHUB REPOS</option>
            </select>
          </div>
        </div>

        {/* Documents Table */}
        <div className="flex-1 border border-border-card bg-bg-card rounded overflow-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-border-card bg-bg-card-hover/20 text-slate-400 font-mono tracking-wider">
                <th className="py-3 px-4 font-semibold">SOURCE</th>
                <th className="py-3 px-4 font-semibold">CREDIBILITY</th>
                <th className="py-3 px-4 font-semibold">TITLE</th>
                <th className="py-3 px-4 font-semibold">CATEGORY</th>
                <th className="py-3 px-4 font-semibold">DATE INGESTED</th>
                <th className="py-3 px-4 font-semibold">STATUS</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-card/40">
              {docs.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-20 text-center text-slate-500 font-mono">
                    NO DOCUMENTS FOUND IN STORAGE.
                  </td>
                </tr>
              ) : (
                docs.map((doc) => (
                  <tr 
                    key={doc.id}
                    onClick={() => handleDocClick(doc.id)}
                    className={`hover:bg-bg-card-hover/40 cursor-pointer transition-colors ${
                      selectedDocId === doc.id ? "bg-bg-card-hover/60" : ""
                    }`}
                  >
                    <td className="py-3 px-4 font-semibold font-mono text-slate-300">
                      {doc.source_name}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded border text-[9px] font-mono font-bold ${getTrustBadgeColor(doc.source_trust)}`}>
                        TS: {doc.source_trust}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-200 max-w-md truncate">
                      {doc.title}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-400">
                      {doc.category || "General"}
                    </td>
                    <td className="py-3 px-4 text-slate-500 font-mono">
                      {new Date(doc.publish_date || doc.observed_at).toLocaleDateString()}
                    </td>
                    <td className="py-3 px-4">
                      <span className={`px-2 py-0.5 rounded text-[9px] font-mono font-bold ${
                        doc.status === "processed" ? "bg-brand-emerald/10 text-brand-emerald" :
                        doc.status === "pending" ? "bg-brand-amber/10 text-brand-amber" :
                        "bg-brand-crimson/10 text-brand-crimson"
                      }`}>
                        {doc.status.toUpperCase()}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="flex justify-between items-center mt-4 text-xs font-mono text-slate-500">
          <span>
            SHOWING {docs.length} OF {total} ENTRIES
          </span>
          <div className="flex gap-2">
            <button
              onClick={() => setPage(Math.max(1, page - 1))}
              disabled={page === 1}
              className="px-3 py-1.5 bg-bg-card border border-border-card rounded hover:bg-bg-card-hover disabled:opacity-40 disabled:hover:bg-bg-card cursor-pointer transition-colors"
            >
              PREV
            </button>
            <span className="px-3 py-1.5 text-slate-300 bg-bg-card border border-border-card rounded">
              PAGE {page}
            </span>
            <button
              onClick={() => setPage(page + 1)}
              disabled={page * 15 >= total}
              className="px-3 py-1.5 bg-bg-card border border-border-card rounded hover:bg-bg-card-hover disabled:opacity-40 disabled:hover:bg-bg-card cursor-pointer transition-colors"
            >
              NEXT
            </button>
          </div>
        </div>
      </div>

      {/* Slide-out detail panel */}
      {selectedDocId && (
        <div className="w-120 border-l border-border-card bg-bg-card h-full flex flex-col z-20 shadow-[0_0_50px_rgba(0,0,0,0.8)]">
          {/* Panel Header */}
          <div className="p-5 border-b border-border-card flex justify-between items-start">
            <div>
              <span className="text-[9px] text-slate-500 font-mono tracking-widest uppercase">
                DOCUMENT DETAILS & RECURSIVE LINEAGE
              </span>
              <h3 className="text-sm font-bold text-slate-200 mt-1 leading-snug">
                {docDetails ? docDetails.title : "Loading..."}
              </h3>
            </div>
            <button
              onClick={closeDetails}
              className="p-1 text-slate-400 hover:text-slate-200 rounded hover:bg-bg-card-hover transition-colors"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Panel Content */}
          <div className="flex-1 overflow-y-auto p-6 space-y-6">
            {loadingDetails || !docDetails ? (
              <div className="flex flex-col items-center justify-center py-40 gap-3">
                <RefreshCw className="h-6 w-6 text-brand-cyan animate-spin" />
                <span className="text-xs text-slate-500 font-mono">LOADING COGNITIVE STREAM...</span>
              </div>
            ) : (
              <>
                {/* Meta details */}
                <div className="grid grid-cols-2 gap-3 text-[11px] font-mono bg-bg-dark/40 p-4 border border-border-card rounded">
                  <div className="space-y-1">
                    <span className="text-slate-500">SOURCE:</span>
                    <p className="text-slate-300 font-bold">{docDetails.source_name}</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-500">TRUST SCORE:</span>
                    <p className="text-brand-cyan font-bold">{docDetails.source_trust}/100</p>
                  </div>
                  <div className="space-y-1">
                    <span className="text-slate-500">PUBLISHED:</span>
                    <p className="text-slate-300">
                      {docDetails.publish_date ? new Date(docDetails.publish_date).toLocaleDateString() : "N/A"}
                    </p>
                  </div>
                  <div className="space-y-1 flex flex-col justify-end">
                    {docDetails.url && (
                      <a
                        href={docDetails.url}
                        target="_blank"
                        rel="noreferrer"
                        className="text-brand-cyan hover:underline flex items-center gap-1 font-bold"
                      >
                        Source Link <ExternalLink className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>

                {/* AI generated summary */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 font-mono flex items-center gap-2">
                    <FileText className="h-4 w-4 text-brand-cyan" />
                    STRUCTURED AI SUMMARY
                  </h4>
                  <div className="bg-brand-cyan/5 border border-brand-cyan/15 p-4 rounded text-xs text-slate-300 leading-relaxed italic border-l-2 border-l-brand-cyan">
                    {docDetails.summary || "No summary generated yet."}
                  </div>
                </div>

                {/* Document lineage */}
                <div className="space-y-3">
                  <h4 className="text-xs font-bold text-slate-300 font-mono flex items-center gap-2">
                    <GitBranch className="h-4 w-4 text-brand-violet" />
                    RESEARCH LINEAGE & INFLUENCE
                  </h4>
                  
                  <div className="space-y-4">
                    {/* Parents (what influenced this paper) */}
                    <div>
                      <span className="text-[10px] text-slate-500 font-mono tracking-wider">INFLUENCED BY (PARENTS)</span>
                      <div className="space-y-1.5 mt-1.5">
                        {docDetails.lineage.parents.length === 0 ? (
                          <div className="text-[10px] text-slate-600 font-mono italic p-2 border border-border-card/40 rounded bg-bg-dark/20">
                            No older documents in database identified as influence
                          </div>
                        ) : (
                          docDetails.lineage.parents.map((p: any) => (
                            <button
                              key={p.id}
                              onClick={() => handleDocClick(p.id)}
                              className="w-full text-left text-[11px] p-2 border border-border-card rounded hover:bg-bg-card-hover transition-colors font-medium text-slate-300 truncate block"
                            >
                              ← {p.title}
                            </button>
                          ))
                        )}
                      </div>
                    </div>

                    {/* Children (what this paper influenced) */}
                    <div>
                      <span className="text-[10px] text-slate-500 font-mono tracking-wider">INFLUENCED (CHILDREN)</span>
                      <div className="space-y-1.5 mt-1.5">
                        {docDetails.lineage.children.length === 0 ? (
                          <div className="text-[10px] text-slate-600 font-mono italic p-2 border border-border-card/40 rounded bg-bg-dark/20">
                            No newer documents in database citing this yet
                          </div>
                        ) : (
                          docDetails.lineage.children.map((c: any) => (
                            <button
                              key={c.id}
                              onClick={() => handleDocClick(c.id)}
                              className="w-full text-left text-[11px] p-2 border border-border-card rounded hover:bg-bg-card-hover transition-colors font-medium text-slate-300 truncate block"
                            >
                              → {c.title}
                            </button>
                          ))
                        )}
                      </div>
                    </div>
                  </div>
                </div>

                {/* Raw content snippet */}
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-slate-300 font-mono">
                    RAW CONTENT EXTRACT
                  </h4>
                  <pre className="bg-black/30 p-4 border border-border-card rounded text-[11px] text-slate-400 font-mono leading-relaxed whitespace-pre-wrap max-h-60 overflow-y-auto">
                    {docDetails.content}
                  </pre>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
