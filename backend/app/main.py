import logging
from contextlib import asynccontextmanager
from datetime import datetime
from typing import Dict, Any, List, Optional

from fastapi import FastAPI, Depends, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy.orm import Session

from app.core.database import Base, engine, get_db
from app.models.models import (
    Source, Document, Entity, Relationship, Hypothesis,
    OpportunityProfile, OpportunitySnapshot, EpisodicMemory,
    SystemSetting, DocumentEmbedding
)
from app.core.ollama_client import OllamaClient
from app.core.embeddings import EmbeddingManager
from app.pipelines.agents import CoordinatorAgent
from app.reasoning.reasoning import HypothesisAgent, OpportunityAgent, CausalEngine

# Set up logging
logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(name)s: %(message)s")
logger = logging.getLogger("ara.main")

# Startup database initialization
def init_db_and_seed(db: Session):
    Base.metadata.create_all(bind=engine)
    logger.info("Database tables verified.")

    # Seed default sources
    default_sources = [
        {"name": "arXiv", "type": "arxiv", "trust_score": 95, "url": "https://arxiv.org"},
        {"name": "TechCrunch AI", "type": "rss", "trust_score": 80, "url": "https://techcrunch.com/category/artificial-intelligence/feed/"},
        {"name": "VentureBeat AI", "type": "rss", "trust_score": 80, "url": "https://venturebeat.com/category/ai/feed/"},
        {"name": "MIT Technology Review AI", "type": "rss", "trust_score": 90, "url": "https://www.technologyreview.com/feed/"},
        {"name": "GitHub Trending", "type": "github", "trust_score": 85, "url": "https://github.com"}
    ]

    for src_data in default_sources:
        existing = db.query(Source).filter(Source.name == src_data["name"]).first()
        if not existing:
            source = Source(**src_data)
            db.add(source)
            logger.info(f"Seeded source: {src_data['name']}")
    
    # Seed default system settings
    default_settings = {
        "ollama_model": "llama3.2:3b",
        "embedding_provider": "sentence-transformers",
        "embedding_model": "all-MiniLM-L6-v2"
    }
    
    for key, val in default_settings.items():
        existing = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if not existing:
            setting = SystemSetting(key=key, value=val)
            db.add(setting)
            logger.info(f"Seeded system setting: {key} -> {val}")

    db.commit()

# Manage lifespan events
@asynccontextmanager
async def lifespan(app: FastAPI):
    # Startup
    db = Session(bind=engine)
    try:
        init_db_and_seed(db)
        logger.info("ARA backend successfully started.")
    finally:
        db.close()
    yield
    # Shutdown
    logger.info("ARA backend shutting down.")

app = FastAPI(
    title="Autonomous Research Analyst (ARA) API",
    description="Agentic Backend for Multi-source Intelligence Gathering & Reasoning",
    version="1.0.0",
    lifespan=lifespan
)

# CORS configuration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # For local development
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"]
)

# Global variables for singletons
_ollama_client = None
_embedding_manager = None

def get_ollama_client(db: Session = Depends(get_db)) -> OllamaClient:
    global _ollama_client
    if _ollama_client is None:
        model_setting = db.query(SystemSetting).filter(SystemSetting.key == "ollama_model").first()
        model_name = model_setting.value if model_setting else "llama3.2:3b"
        _ollama_client = OllamaClient(default_model=model_name)
    return _ollama_client

def get_embedding_manager(db: Session = Depends(get_db)) -> EmbeddingManager:
    global _embedding_manager
    if _embedding_manager is None:
        provider_setting = db.query(SystemSetting).filter(SystemSetting.key == "embedding_provider").first()
        model_setting = db.query(SystemSetting).filter(SystemSetting.key == "embedding_model").first()
        
        provider = provider_setting.value if provider_setting else "sentence-transformers"
        model_name = model_setting.value if model_setting else "all-MiniLM-L6-v2"
        
        _embedding_manager = EmbeddingManager(provider=provider, model_name=model_name)
    return _embedding_manager

# ----------------- API Endpoints -----------------

@app.get("/")
def read_root():
    return {"status": "running", "service": "ARA Backend", "timestamp": datetime.utcnow().isoformat()}

# --- INGESTION & PIPELINE ENDPOINTS ---

@app.post("/api/pipeline/run")
def run_pipeline(db: Session = Depends(get_db), ollama: OllamaClient = Depends(get_ollama_client)):
    """
    Trigger the complete ingestion, summary, and graph pipeline run.
    """
    try:
        coordinator = CoordinatorAgent(db, model_name=ollama.default_model)
        stats = coordinator.run_ingest_cycle()
        return {"status": "success", "stats": stats}
    except Exception as e:
        logger.error(f"Error running pipeline: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/pipeline/memories", response_model=List[Dict[str, Any]])
def get_memories(limit: int = 20, db: Session = Depends(get_db)):
    """
    Retrieve episodic logs.
    """
    mems = db.query(EpisodicMemory).order_by(EpisodicMemory.timestamp.desc()).limit(limit).all()
    return [{
        "id": m.id,
        "event_type": m.event_type,
        "description": m.description,
        "timestamp": m.timestamp.isoformat(),
        "metadata": m.event_metadata
    } for m in mems]

# --- DOCUMENT FEED ENDPOINTS ---

@app.get("/api/documents", response_model=Dict[str, Any])
def get_documents(
    page: int = 1,
    limit: int = 20,
    search: Optional[str] = None,
    category: Optional[str] = None,
    db: Session = Depends(get_db)
):
    query = db.query(Document)
    if search:
        query = query.filter(Document.title.like(f"%{search}%") | Document.content.like(f"%{search}%"))
    if category:
        query = query.filter(Document.category == category)
        
    total = query.count()
    docs = query.order_by(Document.publish_date.desc()).offset((page - 1) * limit).limit(limit).all()
    
    return {
        "total": total,
        "page": page,
        "limit": limit,
        "documents": [{
            "id": d.id,
            "title": d.title,
            "summary": d.summary,
            "url": d.url,
            "publish_date": d.publish_date.isoformat() if d.publish_date else None,
            "category": d.category,
            "status": d.status,
            "observed_at": d.observed_at.isoformat(),
            "source_name": d.source.name if d.source else "Unknown",
            "source_trust": d.source.trust_score if d.source else 50
        } for d in docs]
    }

@app.get("/api/documents/{doc_id}")
def get_document_details(doc_id: str, db: Session = Depends(get_db)):
    doc = db.query(Document).filter(Document.id == doc_id).first()
    if not doc:
        raise HTTPException(status_code=404, detail="Document not found")
        
    # Get document lineage
    parent_docs = [{
        "id": p.id,
        "title": p.title,
        "url": p.url
    } for p in doc.parent_documents]
    
    child_docs = [{
        "id": c.id,
        "title": c.title,
        "url": c.url
    } for c in doc.influenced_documents]
    
    return {
        "id": doc.id,
        "title": doc.title,
        "content": doc.content,
        "summary": doc.summary,
        "url": doc.url,
        "publish_date": doc.publish_date.isoformat() if doc.publish_date else None,
        "category": doc.category,
        "status": doc.status,
        "source_name": doc.source.name if doc.source else "Unknown",
        "source_trust": doc.source.trust_score if doc.source else 50,
        "lineage": {
            "parents": parent_docs,
            "children": child_docs
        }
    }

# --- KNOWLEDGE GRAPH ENDPOINTS ---

@app.get("/api/graph")
def get_graph(db: Session = Depends(get_db)):
    """
    Retrieve all nodes and edges for visualizer.
    """
    entities = db.query(Entity).all()
    relationships = db.query(Relationship).all()
    
    nodes = [{
        "id": f"entity_{e.id}",
        "name": e.name,
        "type": e.type,
        "description": e.description,
        "confidence": e.confidence,
        "evidence_count": e.evidence_count,
        "source_count": e.source_count
    } for e in entities]
    
    edges = [{
        "id": f"rel_{r.id}",
        "source": f"entity_{r.source_entity_id}",
        "target": f"entity_{r.target_entity_id}",
        "type": r.type,
        "description": r.description,
        "confidence": r.confidence,
        "evidence_count": r.evidence_count
    } for r in relationships]
    
    return {"nodes": nodes, "edges": edges}

@app.get("/api/graph/entities/{ent_id}")
def get_entity_details(ent_id: int, db: Session = Depends(get_db)):
    ent = db.query(Entity).filter(Entity.id == ent_id).first()
    if not ent:
        raise HTTPException(status_code=404, detail="Entity not found")
        
    # Get associated documents via evidence
    evidences = db.query(EntityEvidence).filter(EntityEvidence.entity_id == ent.id).all()
    source_docs = []
    seen_docs = set()
    for ev in evidences:
        if ev.document_id not in seen_docs:
            seen_docs.add(ev.document_id)
            source_docs.append({
                "id": ev.document.id,
                "title": ev.document.title,
                "url": ev.document.url,
                "source_name": ev.document.source.name if ev.document.source else "Unknown",
                "publish_date": ev.document.publish_date.isoformat() if ev.document.publish_date else None,
                "quote": ev.quote
            })
            
    # Get outgoing and incoming relations
    connections = []
    outgoing = db.query(Relationship).filter(Relationship.source_entity_id == ent.id).all()
    for rel in outgoing:
        connections.append({
            "rel_id": rel.id,
            "target_id": rel.target_entity_id,
            "target_name": rel.target_entity.name,
            "target_type": rel.target_entity.type,
            "type": rel.type,
            "direction": "outgoing",
            "confidence": rel.confidence
        })
        
    incoming = db.query(Relationship).filter(Relationship.target_entity_id == ent.id).all()
    for rel in incoming:
        connections.append({
            "rel_id": rel.id,
            "target_id": rel.source_entity_id,
            "target_name": rel.source_entity.name,
            "target_type": rel.source_entity.type,
            "type": rel.type,
            "direction": "incoming",
            "confidence": rel.confidence
        })

    return {
        "id": ent.id,
        "name": ent.name,
        "type": ent.type,
        "description": ent.description,
        "confidence": ent.confidence,
        "evidence_count": ent.evidence_count,
        "source_count": ent.source_count,
        "first_observed": ent.first_observed_at.isoformat(),
        "last_observed": ent.last_observed_at.isoformat(),
        "sources": source_docs,
        "connections": connections
    }

# --- REASONING ENGINE ENDPOINTS ---

@app.post("/api/reasoning/hypotheses/run")
def run_hypotheses(db: Session = Depends(get_db), ollama: OllamaClient = Depends(get_ollama_client)):
    """
    Trigger hypothesis generation.
    """
    try:
        agent = HypothesisAgent(db, ollama)
        count = agent.generate_hypotheses(limit=3)
        return {"status": "success", "generated_count": count}
    except Exception as e:
        logger.error(f"Error generating hypotheses: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/reasoning/hypotheses", response_model=List[Dict[str, Any]])
def get_hypotheses(db: Session = Depends(get_db)):
    hypos = db.query(Hypothesis).order_by(Hypothesis.created_at.desc()).all()
    return [{
        "id": h.id,
        "title": h.title,
        "summary": h.summary,
        "confidence": h.confidence,
        "supporting_graph": h.supporting_nodes_edges,
        "counterarguments": h.counterarguments,
        "reasoning_chain": h.reasoning_chain,
        "created_at": h.created_at.isoformat()
    } for h in hypos]

@app.post("/api/reasoning/opportunities/run")
def run_opportunities(db: Session = Depends(get_db), ollama: OllamaClient = Depends(get_ollama_client)):
    """
    Trigger opportunity calculation and snapshots.
    """
    try:
        agent = OpportunityAgent(db, ollama)
        count = agent.score_opportunities()
        return {"status": "success", "scored_count": count}
    except Exception as e:
        logger.error(f"Error scoring opportunities: {e}")
        raise HTTPException(status_code=500, detail=str(e))

@app.get("/api/reasoning/opportunities", response_model=List[Dict[str, Any]])
def get_opportunities(db: Session = Depends(get_db)):
    profiles = db.query(OpportunityProfile).order_by(OpportunityProfile.overall_score.desc()).all()
    result = []
    for p in profiles:
        # Get snapshots for charting
        snapshots = db.query(OpportunitySnapshot).filter(
            OpportunitySnapshot.opportunity_profile_id == p.id
        ).order_by(OpportunitySnapshot.date.asc()).all()
        
        result.append({
            "id": p.id,
            "name": p.name,
            "overall_score": p.overall_score,
            "research_score": p.research_score,
            "funding_score": p.funding_score,
            "trend_score": p.trend_score,
            "reasoning": p.reasoning,
            "last_updated": p.last_updated.isoformat(),
            "history": [{
                "date": s.date.isoformat(),
                "overall_score": s.overall_score,
                "research_score": s.research_score,
                "funding_score": s.funding_score,
                "trend_score": s.trend_score
            } for s in snapshots]
        })
    return result

# --- CAUSAL WHAT-IF SANDBOX ENDPOINT ---

@app.post("/api/reasoning/causal")
def run_causal_what_if(
    premise: str = Query(..., description="The user what-if question"),
    db: Session = Depends(get_db),
    ollama: OllamaClient = Depends(get_ollama_client),
    embeddings: EmbeddingManager = Depends(get_embedding_manager)
):
    try:
        engine_causal = CausalEngine(db, ollama, embeddings)
        tree = engine_causal.simulate_what_if(premise)
        return {"premise": premise, "cascade_tree": tree}
    except Exception as e:
        logger.error(f"Error in causal engine: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# --- RESEARCH COPILOT CHAT ENDPOINT ---

@app.post("/api/copilot/chat")
def copilot_chat(
    message: str = Query(..., description="The user query"),
    db: Session = Depends(get_db),
    ollama: OllamaClient = Depends(get_ollama_client),
    embeddings: EmbeddingManager = Depends(get_embedding_manager)
):
    """
    RAG Chat over Ingested Research memory and Knowledge Graph contexts.
    """
    try:
        # 1. Semantic vector search
        query_vector = embeddings.get_embedding(message)
        relevant_chunks = []
        citations = []
        
        if query_vector:
            embeddings_rows = db.query(DocumentEmbedding).all()
            scored = []
            for row in embeddings_rows:
                row_vec = row.embedding
                if row_vec:
                    score = embeddings.cosine_similarity(query_vector, row_vec)
                    scored.append((score, row))
            
            scored.sort(key=lambda x: x[0], reverse=True)
            for score, row in scored[:4]:
                doc = db.query(Document).filter(Document.id == row.document_id).first()
                if doc:
                    relevant_chunks.append(f"Context [Doc: {doc.title}]: {row.chunk_text}")
                    citations.append({
                        "id": doc.id,
                        "title": doc.title,
                        "url": doc.url,
                        "source_name": doc.source.name if doc.source else "Unknown",
                        "score": round(score, 2)
                    })
                    
        # 2. Graph retrieval: Find entities matching keywords in query
        graph_entities = db.query(Entity).all()
        matching_entities = []
        for ent in graph_entities:
            if ent.name.lower() in message.lower():
                matching_entities.append(ent)
                
        graph_context = []
        for ent in matching_entities[:3]:
            # Get connections
            outgoing = db.query(Relationship).filter(Relationship.source_entity_id == ent.id).limit(3).all()
            for rel in outgoing:
                graph_context.append(f"Graph Fact: {ent.name} {rel.type} {rel.target_entity.name} (Confidence: {rel.confidence})")
                
        # 3. Assemble prompt
        context_str = "\n".join(relevant_chunks)
        graph_str = "\n".join(graph_context)
        
        prompt = (
            f"User Question: {message}\n\n"
            f"Here is relevant information from the research documents:\n{context_str}\n\n"
            f"Here are relevant facts from the knowledge graph:\n{graph_str}\n\n"
            f"Answer the user question comprehensively based on the context. If the answer cannot be found in the context, "
            f"use your background scientific knowledge but clearly state what is background and what is from sources. "
            f"Cite documents where relevant (e.g. using '[Doc: Title]'). Keep the tone analytical and objective."
        )
        
        system_prompt = "You are the Copilot Agent of the Autonomous Research Analyst (ARA) system. You provide rigorous, cited scientific intelligence."
        answer = ollama.query(prompt, system_prompt, temperature=0.3)
        
        return {
            "answer": answer,
            "citations": citations
        }
    except Exception as e:
        logger.error(f"Error in Copilot chat: {e}")
        raise HTTPException(status_code=500, detail=str(e))

# --- SYSTEM SETTINGS ENDPOINTS ---

@app.get("/api/settings")
def get_settings(db: Session = Depends(get_db)):
    settings = db.query(SystemSetting).all()
    return {s.key: s.value for s in settings}

@app.post("/api/settings")
def update_settings(settings_dict: Dict[str, str], db: Session = Depends(get_db)):
    global _ollama_client, _embedding_manager
    for key, val in settings_dict.items():
        setting = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if setting:
            setting.value = val
        else:
            setting = SystemSetting(key=key, value=val)
            db.add(setting)
    db.commit()
    
    # Reset singletons to force re-initialization with new values
    _ollama_client = None
    _embedding_manager = None
    
    return {"status": "success", "message": "Settings updated"}
