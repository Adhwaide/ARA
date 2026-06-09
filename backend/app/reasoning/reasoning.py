import logging
import networkx as nx
from datetime import datetime, timedelta
from typing import List, Dict, Any, Optional
import json

from sqlalchemy.orm import Session
from app.models.models import (
    Entity, Relationship, Hypothesis, OpportunityProfile, OpportunitySnapshot,
    Document, DocumentEmbedding, EpisodicMemory
)
from app.core.ollama_client import OllamaClient
from app.core.embeddings import EmbeddingManager

logger = logging.getLogger("ara.reasoning")

class HypothesisAgent:
    def __init__(self, db: Session, ollama_client: OllamaClient):
        self.db = db
        self.ollama = ollama_client

    def _build_networkx_graph(self) -> nx.DiGraph:
        """
        Builds a NetworkX DiGraph from the SQLite database relationships.
        """
        G = nx.DiGraph()
        
        # Load all entities
        entities = self.db.query(Entity).all()
        for ent in entities:
            G.add_node(ent.id, name=ent.name, type=ent.type, confidence=ent.confidence, desc=ent.description)
            
        # Load all relationships
        rels = self.db.query(Relationship).all()
        for rel in rels:
            G.add_edge(
                rel.source_entity_id,
                rel.target_entity_id,
                id=rel.id,
                type=rel.type,
                confidence=rel.confidence,
                desc=rel.description
            )
            
        return G

    def generate_hypotheses(self, limit: int = 3) -> int:
        """
        Find path combinations in the graph and generate hypothetical insights.
        """
        logger.info("HypothesisAgent: Analyzing knowledge graph for potential hypotheses...")
        G = self._build_networkx_graph()
        
        if len(G.nodes) < 3:
            logger.info("HypothesisAgent: Graph too small to find multi-hop connections.")
            return 0
            
        # Algorithm: Find open triads (paths of length 2: A -> B -> C where A and C do not have a direct connection)
        # These represent "hidden opportunities" or indirect associations.
        paths_of_interest = []
        
        # For simplicity, look at combinations of nodes
        for node_b in G.nodes:
            predecessors = list(G.predecessors(node_b))
            successors = list(G.successors(node_b))
            
            # Find combinations
            for node_a in predecessors:
                for node_c in successors:
                    if node_a != node_c and not G.has_edge(node_a, node_c):
                        # Found a path A -> B -> C
                        ent_a = G.nodes[node_a]
                        ent_b = G.nodes[node_b]
                        ent_c = G.nodes[node_c]
                        
                        # Only look at interesting entity combinations (e.g. Technology -> Concept -> Market or similar)
                        paths_of_interest.append((node_a, node_b, node_c))
                        if len(paths_of_interest) >= 15: # limit search space
                            break
                if len(paths_of_interest) >= 15:
                    break
                    
        if not paths_of_interest:
            logger.info("HypothesisAgent: No open paths of length 2 found.")
            return 0
            
        logger.info(f"HypothesisAgent: Found {len(paths_of_interest)} path candidates. Analyzing top candidates...")
        
        count = 0
        # Analyze top paths
        for a, b, c in paths_of_interest[:limit]:
            ent_a = G.nodes[a]
            ent_b = G.nodes[b]
            ent_c = G.nodes[c]
            
            edge_ab = G.edges[a, b]
            edge_bc = G.edges[b, c]
            
            # Check if this hypothesis was already generated
            hypo_title_draft = f"Emerging connection: {ent_a['name']} and {ent_c['name']}"
            existing = self.db.query(Hypothesis).filter(Hypothesis.title.like(f"%{ent_a['name']}%"), Hypothesis.title.like(f"%{ent_c['name']}%")).first()
            if existing:
                continue
                
            prompt = (
                f"Fact 1: {ent_a['name']} ({ent_a['type']}) - {ent_a['desc']}\n"
                f"Fact 2: {ent_b['name']} ({ent_b['type']}) - {ent_b['desc']}\n"
                f"Fact 3: {ent_c['name']} ({ent_c['type']}) - {ent_c['desc']}\n\n"
                f"Relationship 1: {ent_a['name']} {edge_ab['type']} {ent_b['name']} ({edge_ab['desc']})\n"
                f"Relationship 2: {ent_b['name']} {edge_bc['type']} {ent_c['name']} ({edge_bc['desc']})\n\n"
                f"Synthesize this indirect path connection and formulate a plausible research hypothesis about "
                f"how {ent_a['name']} could impact or enable {ent_c['name']}.\n"
                f"Provide a structured JSON output with the following fields:\n"
                f" - 'title': Catchy title for the hypothesis (max 10 words)\n"
                f" - 'summary': Clear summary of the hypothesis (2-3 sentences)\n"
                f" - 'confidence': Float score (0.0 to 1.0) on the likelihood of this hypothesis being correct\n"
                f" - 'reasoning_chain': Bulleted list of logical steps explaining the link\n"
                f" - 'counterarguments': Potential bottlenecks, risks, or reasons why this might fail\n"
            )
            
            system_prompt = "You are a senior scientist formulating research hypotheses. Return ONLY a valid JSON object."
            hypo_json = self.ollama.query_json(prompt, system_prompt, temperature=0.3)
            
            if not hypo_json or "title" not in hypo_json:
                continue
                
            # Create Hypothesis
            supporting_graph = {
                "nodes": [
                    {"id": a, "name": ent_a["name"], "type": ent_a["type"]},
                    {"id": b, "name": ent_b["name"], "type": ent_b["type"]},
                    {"id": c, "name": ent_c["name"], "type": ent_c["type"]}
                ],
                "edges": [
                    {"source": a, "target": b, "type": edge_ab["type"]},
                    {"source": b, "target": c, "type": edge_bc["type"]}
                ]
            }
            
            reasoning_list = hypo_json.get("reasoning_chain", [])
            reasoning_str = "\n".join([f"- {r}" for r in reasoning_list]) if isinstance(reasoning_list, list) else str(reasoning_list)
            
            hypo = Hypothesis(
                title=hypo_json.get("title", hypo_title_draft),
                summary=hypo_json.get("summary", ""),
                confidence=float(hypo_json.get("confidence", 0.5)),
                supporting_nodes_edges=supporting_graph,
                counterarguments=hypo_json.get("counterarguments", ""),
                reasoning_chain=reasoning_str
            )
            
            self.db.add(hypo)
            count += 1
            
        self.db.commit()
        logger.info(f"HypothesisAgent: Successfully generated {count} new hypotheses.")
        return count


class OpportunityAgent:
    def __init__(self, db: Session, ollama_client: OllamaClient):
        self.db = db
        self.ollama = ollama_client

    def score_opportunities(self) -> int:
        """
        Evaluate and score technologies based on mention frequency, funding interest, and growth rates.
        """
        logger.info("OpportunityAgent: Scoring emerging technologies...")
        
        # We look at entities of type 'Technology'
        tech_entities = self.db.query(Entity).filter(Entity.type == "Technology").all()
        if not tech_entities:
            logger.info("OpportunityAgent: No 'Technology' entities in database to score.")
            return 0
            
        # Get count of total docs
        total_docs = self.db.query(Document).count()
        if total_docs == 0:
            return 0
            
        count = 0
        for tech in tech_entities:
            # 1. Research Score (based on evidence count in research documents)
            research_mentions = self.db.query(Document).join(Document.entity_evidence).filter(
                Entity.id == tech.id,
                Document.category.like("cs.%")
            ).count()
            # Normalize score out of 100
            research_score = min(100.0, (research_mentions / max(1, total_docs)) * 300.0)
            
            # 2. Funding Score: count mentions of money/funding keywords in documents referencing this entity
            funding_keywords = ["funding", "raise", "raises", "venture", "investment", "funded", "acquisition", "round", "dollars", "million"]
            funding_mentions = 0
            
            # Retrieve all docs mentioning this tech
            related_docs = self.db.query(Document).join(Document.entity_evidence).filter(Entity.id == tech.id).all()
            for doc in related_docs:
                content_lower = doc.content.lower()
                if any(kw in content_lower for kw in funding_keywords):
                    funding_mentions += 1
            
            funding_score = min(100.0, (funding_mentions / max(1, len(related_docs))) * 100.0) if related_docs else 0.0
            
            # 3. Trend Score (Velocity: recent vs overall)
            # Find documents in the last 7 days vs older
            cutoff_date = datetime.utcnow() - timedelta(days=7)
            recent_mentions = self.db.query(Document).join(Document.entity_evidence).filter(
                Entity.id == tech.id,
                Document.publish_date >= cutoff_date
            ).count()
            
            trend_score = min(100.0, (recent_mentions / max(1, len(related_docs))) * 200.0) if related_docs else 0.0
            
            # 4. Overall Score
            overall_score = (research_score * 0.4) + (funding_score * 0.3) + (trend_score * 0.3)
            # Smooth out
            overall_score = round(max(10.0, min(99.0, overall_score)), 1)
            research_score = round(research_score, 1)
            funding_score = round(funding_score, 1)
            trend_score = round(trend_score, 1)
            
            # Query LLM for reasoning summary (if overall score changes or profile is new)
            existing_profile = self.db.query(OpportunityProfile).filter(OpportunityProfile.name == tech.name).first()
            
            reasoning_summary = ""
            if not existing_profile or abs(existing_profile.overall_score - overall_score) > 5.0:
                # Ask LLM to write a concise reasoning summary
                prompt = (
                    f"Technology: {tech.name}\n"
                    f"Description: {tech.description}\n"
                    f"Metrics: Research Score = {research_score}/100, Funding Score = {funding_score}/100, Trend Score = {trend_score}/100.\n\n"
                    f"Write a single sentence explaining why this technology is a high-value opportunity and what its primary constraint is."
                )
                system_prompt = "You are a venture capital investment advisor. Write a dense, one-sentence opportunity evaluation."
                reasoning_summary = self.ollama.query(prompt, system_prompt, temperature=0.2).strip()
                
            if existing_profile:
                existing_profile.overall_score = overall_score
                existing_profile.research_score = research_score
                existing_profile.funding_score = funding_score
                existing_profile.trend_score = trend_score
                if reasoning_summary:
                    existing_profile.reasoning = reasoning_summary
                existing_profile.last_updated = datetime.utcnow()
                profile = existing_profile
            else:
                profile = OpportunityProfile(
                    name=tech.name,
                    overall_score=overall_score,
                    research_score=research_score,
                    funding_score=funding_score,
                    trend_score=trend_score,
                    reasoning=reasoning_summary or f"Growing research mentions across {research_mentions} documents.",
                    last_updated=datetime.utcnow()
                )
                self.db.add(profile)
                self.db.flush()
                
            # Create OpportunitySnapshot for charting
            snapshot = OpportunitySnapshot(
                opportunity_profile_id=profile.id,
                date=datetime.utcnow(),
                research_score=research_score,
                funding_score=funding_score,
                trend_score=trend_score,
                overall_score=overall_score
            )
            self.db.add(snapshot)
            count += 1
            
        self.db.commit()
        logger.info(f"OpportunityAgent: Scored and snapshotted {count} technology profiles.")
        return count


class CausalEngine:
    def __init__(self, db: Session, ollama_client: OllamaClient, embedding_manager: EmbeddingManager):
        self.db = db
        self.ollama = ollama_client
        self.embeddings = embedding_manager

    def simulate_what_if(self, premise: str) -> Dict[str, Any]:
        """
        Build a tree graph of cascading causal impacts resulting from a user premise.
        """
        logger.info(f"CausalEngine: Running simulation for: '{premise}'")
        
        # 1. Semantic retrieval of relevant knowledge
        premise_vector = self.embeddings.get_embedding(premise)
        relevant_chunks = []
        
        if premise_vector:
            # Query document embeddings for context
            embeddings_rows = self.db.query(DocumentEmbedding).all()
            scored_chunks = []
            for row in embeddings_rows:
                row_vec = row.embedding
                if row_vec:
                    score = self.embeddings.cosine_similarity(premise_vector, row_vec)
                    scored_chunks.append((score, row.chunk_text))
            
            # Sort and get top 3
            scored_chunks.sort(key=lambda x: x[0], reverse=True)
            relevant_chunks = [text for score, text in scored_chunks[:3]]
            
        context_str = "\n".join(relevant_chunks) if relevant_chunks else "No specific documents match the query."
        
        # 2. Query LLM to generate the causal tree
        prompt = (
            f"Premise: {premise}\n\n"
            f"Relevant contextual knowledge:\n{context_str}\n\n"
            f"Based on this premise and context, simulate the cascading first-order, second-order, and third-order effects.\n"
            f"Generate a causal tree where each node represents an event.\n"
            f"Return a strict JSON object with a single root node. The node format must recursively be:\n"
            f" - 'title': Concise title of the event (3-5 words)\n"
            f" - 'description': 1-sentence description of the cause/effect\n"
            f" - 'probability': Float score (0.0 to 1.0) indicating the likelihood of this event occurring\n"
            f" - 'step': Integer representing the cascade level (1 for first-order, 2 for second-order, 3 for third-order)\n"
            f" - 'children': List of child event nodes (maximum of 2-3 children per node, depth limit of 3)\n\n"
            f"Ensure the causal paths make logical, scientific, and economic sense."
        )
        
        system_prompt = "You are a strategic foresight simulation engine. You build logical causal trees. Return ONLY valid JSON."
        tree_json = self.ollama.query_json(prompt, system_prompt, temperature=0.4)
        
        if not tree_json or "title" not in tree_json:
            # Fallback mock tree if LLM fails
            tree_json = {
                "title": "Initial Premise",
                "description": premise,
                "probability": 1.0,
                "step": 0,
                "children": [
                    {
                        "title": "Infrastructure Shift",
                        "description": "Adoption of new structures occurs rapidly.",
                        "probability": 0.8,
                        "step": 1,
                        "children": []
                    },
                    {
                        "title": "Cost Efficiency Gain",
                        "description": "Operating costs decrease by a significant factor.",
                        "probability": 0.9,
                        "step": 1,
                        "children": []
                    }
                ]
            }
            
        return tree_json
