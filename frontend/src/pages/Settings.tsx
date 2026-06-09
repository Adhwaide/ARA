import React, { useState, useEffect } from "react";
import { 
  Settings as SettingsIcon, 
  Save, 
  Cpu, 
  Layers, 
  Database,
  RefreshCw
} from "lucide-react";

const API_BASE = "http://127.0.0.1:8000";

interface SettingsProps {
  onSave: () => void;
}

export default function Settings({ onSave }: SettingsProps) {
  const [ollamaModel, setOllamaModel] = useState<string>("llama3.2:3b");
  const [embProvider, setEmbProvider] = useState<string>("sentence-transformers");
  const [embModel, setEmbModel] = useState<string>("all-MiniLM-L6-v2");
  const [loading, setLoading] = useState<boolean>(false);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    const fetchSettings = async () => {
      setLoading(true);
      try {
        const res = await fetch(`${API_BASE}/api/settings`);
        if (res.ok) {
          const data = await res.json();
          if (data.ollama_model) setOllamaModel(data.ollama_model);
          if (data.embedding_provider) setEmbProvider(data.embedding_provider);
          if (data.embedding_model) setEmbModel(data.embedding_model);
        }
      } catch (e) {
        console.error("Error loading settings:", e);
      } finally {
        setLoading(false);
      }
    };
    fetchSettings();
  }, []);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await fetch(`${API_BASE}/api/settings`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({
          ollama_model: ollamaModel,
          embedding_provider: embProvider,
          embedding_model: embModel
        })
      });

      if (res.ok) {
        alert("System configurations updated successfully.");
        onSave();
      } else {
        alert("Failed to update settings.");
      }
    } catch (e) {
      alert("Could not connect to settings endpoint.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="h-full overflow-y-auto p-8 max-w-2xl space-y-6">
      {/* Header */}
      <div>
        <h2 className="text-xl font-bold tracking-wider text-slate-100">
          SYSTEM CONFIGURATION
        </h2>
        <p className="text-xs text-slate-500 font-mono mt-1">
          CONFIGURE LOCAL LLM MODEL PARAMS AND EMBEDDING PROVIDERS
        </p>
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-24 gap-3">
          <RefreshCw className="h-6 w-6 text-brand-cyan animate-spin" />
          <span className="text-xs text-slate-500 font-mono">LOADING CONFIGURATION...</span>
        </div>
      ) : (
        <form onSubmit={handleSave} className="space-y-6">
          {/* Section 1: Reasoning LLM */}
          <div className="bg-bg-card border border-border-card rounded p-6 space-y-4">
            <h3 className="text-xs font-bold tracking-wider text-slate-300 font-mono flex items-center gap-2">
              <Cpu className="h-4.5 w-4.5 text-brand-cyan" />
              REASONING COGNITIVE MODEL
            </h3>
            
            <div className="space-y-2">
              <label className="block text-[10px] text-slate-500 font-mono tracking-wider">
                OLLAMA MODEL IDENTIFIER
              </label>
              <select
                value={ollamaModel}
                onChange={(e) => setOllamaModel(e.target.value)}
                className="w-full bg-bg-dark border border-border-card rounded px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-brand-cyan"
              >
                <option value="llama3.2:3b">llama3.2:3b (Recommended 3GB)</option>
                <option value="mistral:latest">mistral:latest (4.1GB)</option>
                <option value="phi3.5:3.8b">phi3.5:3.8b (2.2GB)</option>
              </select>
              <span className="text-[9px] text-slate-500 font-mono block">
                *The system maps entity extraction and summarization prompts to this local Ollama instance.
              </span>
            </div>
          </div>

          {/* Section 2: Embeddings */}
          <div className="bg-bg-card border border-border-card rounded p-6 space-y-4">
            <h3 className="text-xs font-bold tracking-wider text-slate-300 font-mono flex items-center gap-2">
              <Layers className="h-4.5 w-4.5 text-brand-violet" />
              VECTOR MEMORY CONFIGURATION
            </h3>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <label className="block text-[10px] text-slate-500 font-mono tracking-wider">
                  EMBEDDING PROVIDER
                </label>
                <select
                  value={embProvider}
                  onChange={(e) => {
                    setEmbProvider(e.target.value);
                    if (e.target.value === "sentence-transformers") {
                      setEmbModel("all-MiniLM-L6-v2");
                    } else {
                      setEmbModel("nomic-embed-text");
                    }
                  }}
                  className="w-full bg-bg-dark border border-border-card rounded px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-brand-cyan"
                >
                  <option value="sentence-transformers">sentence-transformers (In-Process CPU)</option>
                  <option value="ollama">Ollama (Local API Server)</option>
                </select>
              </div>

              <div className="space-y-2">
                <label className="block text-[10px] text-slate-500 font-mono tracking-wider">
                  MODEL SPECIFICATION
                </label>
                <input
                  type="text"
                  value={embModel}
                  onChange={(e) => setEmbModel(e.target.value)}
                  className="w-full bg-bg-dark border border-border-card rounded px-3 py-2 text-xs text-slate-300 focus:outline-none focus:border-brand-cyan font-mono"
                  placeholder="e.g. all-MiniLM-L6-v2"
                />
              </div>
            </div>
            
            <p className="text-[10px] text-slate-500 font-mono leading-relaxed">
              *Local In-process `sentence-transformers/all-MiniLM-L6-v2` is auto-downloaded on first run, providing high-efficiency offline embeddings without needing Ollama configuration.
            </p>
          </div>

          {/* Section 3: Data Stores */}
          <div className="bg-bg-card border border-border-card rounded p-6 space-y-4">
            <h3 className="text-xs font-bold tracking-wider text-slate-300 font-mono flex items-center gap-2">
              <Database className="h-4.5 w-4.5 text-brand-amber" />
              PERSISTENT STORAGE SPEC
            </h3>
            
            <div className="space-y-1 text-xs font-mono">
              <div className="flex justify-between pb-1 border-b border-border-card/40">
                <span className="text-slate-500">DATABASE:</span>
                <span className="text-slate-300">SQLite (ara.db)</span>
              </div>
              <div className="flex justify-between pt-1">
                <span className="text-slate-500">GRAPH TYPE:</span>
                <span className="text-slate-300">Relational SQLite Map (NetworkX Cache)</span>
              </div>
            </div>
          </div>

          {/* Submit */}
          <button
            type="submit"
            disabled={saving}
            className="flex items-center justify-center gap-2 px-5 py-3 rounded bg-brand-cyan text-bg-dark font-black hover:bg-brand-cyan/90 disabled:opacity-40 cursor-pointer shadow-[0_0_15px_rgba(6,182,212,0.15)] transition-colors"
          >
            {saving ? <RefreshCw className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            SAVE CONFIGURATION
          </button>
        </form>
      )}
    </div>
  );
}
