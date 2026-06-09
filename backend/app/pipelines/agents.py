import xml.etree.ElementTree as ET
import urllib.request
import feedparser
import requests
import hashlib
import logging
from datetime import datetime
import json
import re
from typing import List, Dict, Any

from sqlalchemy.orm import Session
from app.models.models import (
    Source, Document, DocumentEmbedding, Entity, Relationship,
    EntityEvidence, RelationshipEvidence, EpisodicMemory, document_lineage
)
from app.core.ollama_client import OllamaClient
from app.core.embeddings import EmbeddingManager

logger = logging.getLogger("ara.agents")

class IngestionAgent:
    def __init__(self, db: Session):
        self.db = db

    def _get_or_create_source(self, name: str, source_type: str, url: str, trust_score: int) -> Source:
        source = self.db.query(Source).filter(Source.name == name).first()
        if not source:
            source = Source(name=name, type=source_type, url=url, trust_score=trust_score)
            self.db.add(source)
            self.db.commit()
            self.db.refresh(source)
        return source

    def ingest_arxiv(self, category: str = "cs.AI", max_results: int = 5) -> int:
        """
        Fetch papers from arXiv API for a given category.
        """
        logger.info(f"IngestionAgent: Fetching papers from arXiv for category {category}")
        source = self._get_or_create_source("arXiv", "arxiv", "https://arxiv.org", 95)
        
        # arXiv API url
        query_url = f"http://export.arxiv.org/api/query?search_query=cat:{category}&sortBy=submittedDate&sortOrder=descending&max_results={max_results}"
        
        count = 0
        try:
            with urllib.request.urlopen(query_url) as response:
                xml_data = response.read()
            
            root = ET.fromstring(xml_data)
            
            # XML namespace
            ns = {'atom': 'http://www.w3.org/2005/Atom'}
            
            for entry in root.findall('atom:entry', ns):
                arxiv_id = entry.find('atom:id', ns).text.split('/abs/')[-1]
                title = entry.find('atom:title', ns).text.strip().replace("\n", " ")
                summary = entry.find('atom:summary', ns).text.strip().replace("\n", " ")
                url = entry.find('atom:id', ns).text
                published_str = entry.find('atom:published', ns).text # e.g. 2026-06-05T12:00:00Z
                
                try:
                    publish_date = datetime.strptime(published_str[:19], "%Y-%m-%dT%H:%M:%S")
                except Exception:
                    publish_date = datetime.utcnow()
                
                # Check duplicate
                doc_id = hashlib.md5(url.encode()).hexdigest()
                existing_doc = self.db.query(Document).filter(Document.id == doc_id).first()
                
                if not existing_doc:
                    doc = Document(
                        id=doc_id,
                        source_id=source.id,
                        title=title,
                        content=f"Title: {title}\nAbstract: {summary}",
                        summary=summary[:300] + "...",  # temporary short summary
                        url=url,
                        publish_date=publish_date,
                        category=category,
                        status="pending"
                    )
                    self.db.add(doc)
                    count += 1
            
            self.db.commit()
            logger.info(f"IngestionAgent: Ingested {count} papers from arXiv {category}")
        except Exception as e:
            logger.error(f"IngestionAgent: Error fetching from arXiv: {e}")
            self.db.rollback()
        
        return count

    def ingest_rss(self, feed_name: str, feed_url: str, default_trust: int = 80) -> int:
        """
        Fetch news feed items using feedparser.
        """
        logger.info(f"IngestionAgent: Fetching RSS news from {feed_name}")
        source = self._get_or_create_source(feed_name, "rss", feed_url, default_trust)
        
        count = 0
        try:
            feed = feedparser.parse(feed_url)
            for entry in feed.entries[:5]:  # limit to 5 per fetch to prevent overloading
                title = getattr(entry, 'title', 'No Title').strip()
                link = getattr(entry, 'link', '')
                summary = getattr(entry, 'summary', getattr(entry, 'description', '')).strip()
                
                # Clean html tags from summary
                summary_cleaned = re.sub(r'<[^>]+>', '', summary)
                
                if not link:
                    continue
                    
                published = getattr(entry, 'published_parsed', None)
                if published:
                    publish_date = datetime(*published[:6])
                else:
                    publish_date = datetime.utcnow()
                
                doc_id = hashlib.md5(link.encode()).hexdigest()
                existing_doc = self.db.query(Document).filter(Document.id == doc_id).first()
                
                if not existing_doc:
                    doc = Document(
                        id=doc_id,
                        source_id=source.id,
                        title=title,
                        content=f"Title: {title}\nSummary: {summary_cleaned}",
                        summary=summary_cleaned[:300] + "...",
                        url=link,
                        publish_date=publish_date,
                        category="News/AI",
                        status="pending"
                    )
                    self.db.add(doc)
                    count += 1
                    
            self.db.commit()
            logger.info(f"IngestionAgent: Ingested {count} news articles from {feed_name}")
        except Exception as e:
            logger.error(f"IngestionAgent: Error fetching RSS {feed_name}: {e}")
            self.db.rollback()
            
        return count

    def ingest_github(self) -> int:
        """
        Fetch trending/highly-starred AI repositories on GitHub.
        """
        logger.info("IngestionAgent: Fetching trending repositories from GitHub API")
        source = self._get_or_create_source("GitHub Trending", "github", "https://github.com", 85)
        
        # Search repos matching "agentic" or "llm" or "artificial-intelligence" sorted by stars
        # Use a generic query that matches top repositories
        api_url = "https://api.github.com/search/repositories?q=topic:llm+OR+topic:ai-agents&sort=stars&order=desc"
        headers = {"User-Agent": "AutonomousResearchAnalystAgent"}
        
        count = 0
        try:
            response = requests.get(api_url, headers=headers, timeout=10)
            if response.status_code == 200:
                data = response.json()
                for repo in data.get("items", [])[:5]:
                    name = repo.get("name", "")
                    full_name = repo.get("full_name", "")
                    description = repo.get("description", "") or "No description provided."
                    url = repo.get("html_url", "")
                    stars = repo.get("stargazers_count", 0)
                    language = repo.get("language", "Python")
                    pushed_at_str = repo.get("pushed_at", "")
                    
                    try:
                        publish_date = datetime.strptime(pushed_at_str[:19], "%Y-%m-%dT%H:%M:%S")
                    except Exception:
                        publish_date = datetime.utcnow()
                        
                    doc_id = hashlib.md5(url.encode()).hexdigest()
                    existing_doc = self.db.query(Document).filter(Document.id == doc_id).first()
                    
                    if not existing_doc:
                        content = f"Repository: {full_name}\nDescription: {description}\nStars: {stars}\nPrimary Language: {language}\nURL: {url}"
                        doc = Document(
                            id=doc_id,
                            source_id=source.id,
                            title=f"GitHub Repo: {full_name}",
                            content=content,
                            summary=description[:300] + "...",
                            url=url,
                            publish_date=publish_date,
                            category="GitHub/AI",
                            status="pending"
                        )
                        doc.doc_metadata = {"stars": stars, "language": language}
                        self.db.add(doc)
                        count += 1
                self.db.commit()
                logger.info(f"IngestionAgent: Ingested {count} repositories from GitHub Trending")
            else:
                logger.warning(f"IngestionAgent: GitHub API responded with status {response.status_code}")
        except Exception as e:
            logger.error(f"IngestionAgent: Error fetching GitHub Trending: {e}")
            self.db.rollback()
            
        return count


class SummarizationAgent:
    def __init__(self, db: Session, ollama_client: OllamaClient):
        self.db = db
        self.ollama = ollama_client

    def process_pending_documents(self) -> int:
        """
        Find pending documents, generate structured summaries, and embed them.
        """
        pending_docs = self.db.query(Document).filter(Document.status == "pending").all()
        if not pending_docs:
            logger.info("SummarizationAgent: No pending documents to process.")
            return 0
            
        logger.info(f"SummarizationAgent: Processing {len(pending_docs)} pending documents.")
        count = 0
        
        for doc in pending_docs:
            try:
                # Prompt model for concise summary
                prompt = (
                    f"Analyze the following document and write a highly dense, professional 3-sentence summary "
                    f"suitable for a research database. Summarize what it is, key findings, and why it matters.\n\n"
                    f"Title: {doc.title}\n\n"
                    f"Content:\n{doc.content[:3000]}" # Truncate to prevent overloading context
                )
                
                system_prompt = "You are a professional research intelligence analyst. Write objective, high-information summaries."
                summary_text = self.ollama.query(prompt, system_prompt, temperature=0.1)
                
                if summary_text:
                    doc.summary = summary_text.strip()
                    doc.status = "processed"
                    count += 1
                else:
                    doc.status = "error"
                    
            except Exception as e:
                logger.error(f"SummarizationAgent: Error processing doc {doc.id}: {e}")
                doc.status = "error"
                
        self.db.commit()
        logger.info(f"SummarizationAgent: Successfully summarized {count} documents.")
        return count


class GraphAgent:
    def __init__(self, db: Session, ollama_client: OllamaClient):
        self.db = db
        self.ollama = ollama_client

    def _normalize_name(self, name: str) -> str:
        """
        Normalize entity names to help linkage.
        """
        # Lowercase, strip punctuation, strip whitespaces, handle common variants
        name_clean = name.strip().replace('"', '').replace("'", "")
        
        # Synonyms mapping
        synonyms = {
            "openai inc": "OpenAI",
            "openai": "OpenAI",
            "anthropic pbc": "Anthropic",
            "anthropic": "Anthropic",
            "google deepmind": "Google DeepMind",
            "deepmind": "Google DeepMind",
            "google gemini": "Gemini",
            "gemini robotics": "Gemini Robotics",
            "microsoft corp": "Microsoft",
            "microsoft": "Microsoft",
            "meta platforms": "Meta",
            "meta": "Meta",
            "gpt 4": "GPT-4",
            "gpt4": "GPT-4",
            "gpt-4": "GPT-4",
            "gpt 3": "GPT-3",
            "gpt-3": "GPT-3",
            "claude 3": "Claude 3",
            "claude 3.5": "Claude 3.5",
            "claude 3.5 sonnet": "Claude 3.5 Sonnet",
            "llama 3": "Llama 3",
            "llama 3.2": "Llama 3.2",
            "all-minilm-l6-v2": "MiniLM",
            "nomic-embed-text": "Nomic Embed"
        }
        
        return synonyms.get(name_clean.lower(), name_clean)

    def extract_graph_from_documents(self) -> int:
        """
        Extract entities and relationships from processed documents that don't have relationships yet.
        """
        # Find processed documents that don't have entity evidence
        processed_docs = self.db.query(Document).filter(
            Document.status == "processed"
        ).all()
        
        docs_to_parse = []
        for doc in processed_docs:
            # check if it already has evidence
            has_evidence = self.db.query(EntityEvidence).filter(EntityEvidence.document_id == doc.id).first()
            if not has_evidence:
                docs_to_parse.append(doc)
                
        if not docs_to_parse:
            logger.info("GraphAgent: No new documents available for graph extraction.")
            return 0
            
        logger.info(f"GraphAgent: Extracting graph facts from {len(docs_to_parse)} documents.")
        extracted_facts_count = 0
        
        for doc in docs_to_parse:
            try:
                trust_score = doc.source.trust_score if doc.source else 50
                
                # Formulate a schema extraction prompt
                prompt = (
                    f"Document Title: {doc.title}\n"
                    f"Summary: {doc.summary}\n"
                    f"Content Snippet: {doc.content[:1500]}\n\n"
                    f"Based on the text above, extract the key Entities and their Relationships.\n"
                    f"Return a JSON object containing two lists: 'entities' and 'relationships'.\n\n"
                    f"Format specifications:\n"
                    f"For 'entities':\n"
                    f" - 'name': Name of entity (be specific, e.g., 'OpenAI', 'GPT-4', 'Reinforcement Learning', 'Anthropic')\n"
                    f" - 'type': Must be one of: 'Company', 'Technology', 'Concept', 'Person', 'Market'\n"
                    f" - 'description': 1-sentence description of what it is\n"
                    f" - 'confidence': Float score (0.0 to 1.0) indicating LLM confidence\n\n"
                    f"For 'relationships':\n"
                    f" - 'source': Name of the source entity\n"
                    f" - 'target': Name of the target entity\n"
                    f" - 'type': Relational verb/action (e.g., 'developed_by', 'partnered_with', 'competes_with', 'increases_demand_for', 'requires', 'cites', 'instance_of', 'based_on')\n"
                    f" - 'description': Short description of the relationship context\n"
                    f" - 'quote': Exact sentence/quote from text indicating this relationship\n"
                    f" - 'confidence': Float score (0.0 to 1.0) indicating LLM confidence\n"
                    f" - 'valid_from': Approximate start year (e.g. '2026') or leave null\n"
                    f" - 'valid_to': Approximate end year or leave null\n\n"
                    f"CRITICAL: Do not make up entities. Ensure every entity name is exactly referenced in the text."
                )
                
                system_prompt = (
                    "You are a graph extraction system. You parse unstructured text and convert it to a rigid, "
                    "high-confidence network of entities and relationships. Return ONLY valid JSON."
                )
                
                extracted_json = self.ollama.query_json(prompt, system_prompt, temperature=0.0)
                
                if not extracted_json or ("entities" not in extracted_json and "relationships" not in extracted_json):
                    logger.warning(f"GraphAgent: Model output did not match expected schema for doc {doc.id}")
                    continue
                
                # 1. Process and Insert Entities
                entity_map = {}  # temporary name -> entity mapping
                for ent_data in extracted_json.get("entities", []):
                    raw_name = ent_data.get("name", "").strip()
                    ent_type = ent_data.get("type", "Concept").strip()
                    ent_desc = ent_data.get("description", "").strip()
                    llm_conf = float(ent_data.get("confidence", 0.5))
                    
                    if not raw_name or ent_type not in ["Company", "Technology", "Concept", "Person", "Market"]:
                        continue
                        
                    normalized_name = self._normalize_name(raw_name)
                    
                    # Compute initial confidence: source trust weight (e.g. 0.95) * LLM confidence (e.g. 0.9)
                    initial_confidence = (trust_score / 100.0) * llm_conf
                    
                    # Check DB
                    db_entity = self.db.query(Entity).filter(Entity.name == normalized_name).first()
                    if db_entity:
                        # Update Entity: rolling confidence increase, increment counts
                        db_entity.evidence_count += 1
                        db_entity.confidence = min(1.0, db_entity.confidence + (0.1 * initial_confidence))
                        db_entity.last_observed_at = datetime.utcnow()
                        if ent_desc and (not db_entity.description or len(db_entity.description) < len(ent_desc)):
                            db_entity.description = ent_desc
                    else:
                        # New Entity
                        db_entity = Entity(
                            name=normalized_name,
                            type=ent_type,
                            description=ent_desc,
                            confidence=initial_confidence,
                            evidence_count=1,
                            source_count=1,
                            first_observed_at=doc.publish_date or datetime.utcnow(),
                            last_observed_at=datetime.utcnow()
                        )
                        self.db.add(db_entity)
                        self.db.flush() # flush to get primary key ID
                        
                    entity_map[normalized_name] = db_entity
                    
                    # Create EntityEvidence
                    evidence = EntityEvidence(
                        entity_id=db_entity.id,
                        document_id=doc.id,
                        quote=ent_desc[:200]
                    )
                    self.db.add(evidence)
                    
                # 2. Process and Insert Relationships
                for rel_data in extracted_json.get("relationships", []):
                    source_name = self._normalize_name(rel_data.get("source", "").strip())
                    target_name = self._normalize_name(rel_data.get("target", "").strip())
                    rel_type = rel_data.get("type", "").strip().lower().replace(" ", "_")
                    rel_desc = rel_data.get("description", "").strip()
                    rel_quote = rel_data.get("quote", "").strip()
                    llm_conf = float(rel_data.get("confidence", 0.5))
                    
                    if not source_name or not target_name or not rel_type:
                        continue
                        
                    # Map source/target entities from DB or local map
                    source_ent = entity_map.get(source_name) or self.db.query(Entity).filter(Entity.name == source_name).first()
                    target_ent = entity_map.get(target_name) or self.db.query(Entity).filter(Entity.name == target_name).first()
                    
                    if not source_ent or not target_ent:
                        continue
                        
                    # Calculate relationship confidence
                    initial_rel_confidence = (trust_score / 100.0) * llm_conf
                    
                    # Temporal attributes
                    valid_from_str = rel_data.get("valid_from")
                    valid_from_dt = None
                    if valid_from_str:
                        try:
                            valid_from_dt = datetime(int(valid_from_str), 1, 1)
                        except Exception:
                            pass
                            
                    # Check DB for existing relation
                    db_rel = self.db.query(Relationship).filter(
                        Relationship.source_entity_id == source_ent.id,
                        Relationship.target_entity_id == target_ent.id,
                        Relationship.type == rel_type
                    ).first()
                    
                    if db_rel:
                        db_rel.evidence_count += 1
                        db_rel.confidence = min(1.0, db_rel.confidence + (0.1 * initial_rel_confidence))
                        db_rel.last_observed_at = datetime.utcnow()
                    else:
                        db_rel = Relationship(
                            source_entity_id=source_ent.id,
                            target_entity_id=target_ent.id,
                            type=rel_type,
                            description=rel_desc,
                            confidence=initial_rel_confidence,
                            evidence_count=1,
                            source_count=1,
                            valid_from=valid_from_dt,
                            first_observed_at=doc.publish_date or datetime.utcnow(),
                            last_observed_at=datetime.utcnow()
                        )
                        self.db.add(db_rel)
                        self.db.flush()
                        
                    # Create RelationshipEvidence
                    rel_evidence = RelationshipEvidence(
                        relationship_id=db_rel.id,
                        document_id=doc.id,
                        quote=rel_quote or rel_desc
                    )
                    self.db.add(rel_evidence)
                    
                    # Update source counts for linked entities (if unique documents)
                    # Check if this document has already provided evidence for this entity
                    already_counted = self.db.query(EntityEvidence).filter(
                        EntityEvidence.entity_id == source_ent.id,
                        EntityEvidence.document_id == doc.id
                    ).count() > 1
                    if not already_counted:
                        source_ent.source_count += 1
                        target_ent.source_count += 1
                    
                # 3. Lineage construction
                # Simple logic: check if the document content references any other document's title
                # or URL in the database
                all_other_docs = self.db.query(Document.id, Document.title).filter(Document.id != doc.id).all()
                for other_id, other_title in all_other_docs:
                    if len(other_title) > 10 and other_title.lower() in doc.content.lower():
                        # add lineage
                        # check if already exists
                        existing_lin = self.db.execute(
                            document_lineage.select().where(
                                document_lineage.c.parent_doc_id == other_id,
                                document_lineage.c.child_doc_id == doc.id
                            )
                        ).first()
                        if not existing_lin:
                            self.db.execute(
                                document_lineage.insert().values(
                                    parent_doc_id=other_id,
                                    child_doc_id=doc.id,
                                    type="influences"
                                )
                            )
                            
                self.db.commit()
                extracted_facts_count += 1
                
            except Exception as e:
                logger.error(f"GraphAgent: Error extracting graph from doc {doc.id}: {e}")
                self.db.rollback()
                
        return extracted_facts_count


class CoordinatorAgent:
    def __init__(self, db: Session, model_name: str = "llama3.2:3b"):
        self.db = db
        self.ollama_client = OllamaClient(default_model=model_name)
        self.ingestion = IngestionAgent(db)
        self.summarizer = SummarizationAgent(db, self.ollama_client)
        self.graph = GraphAgent(db, self.ollama_client)

    def log_episodic_memory(self, event_type: str, description: str, metadata: dict = None):
        """
        Log system action to episodic memories table.
        """
        mem = EpisodicMemory(
            event_type=event_type,
            description=description
        )
        if metadata:
            mem.event_metadata = metadata
        self.db.add(mem)
        self.db.commit()

    def run_ingest_cycle(self) -> Dict[str, Any]:
        """
        Executes a full ingestion, summary, and graph pipeline run.
        """
        start_time = datetime.utcnow()
        logger.info("CoordinatorAgent: Starting ingestion cycle...")
        
        # 1. Run Ingestions
        arxiv_count = 0
        arxiv_count += self.ingestion.ingest_arxiv("cs.AI", max_results=3)
        arxiv_count += self.ingestion.ingest_arxiv("cs.RO", max_results=2)
        arxiv_count += self.ingestion.ingest_arxiv("cs.LG", max_results=3)
        
        rss_count = 0
        rss_count += self.ingestion.ingest_rss("TechCrunch AI", "https://techcrunch.com/category/artificial-intelligence/feed/")
        rss_count += self.ingestion.ingest_rss("VentureBeat AI", "https://venturebeat.com/category/ai/feed/")
        
        github_count = self.ingestion.ingest_github()
        
        total_ingested = arxiv_count + rss_count + github_count
        self.log_episodic_memory(
            "ingestion",
            f"Ingested {total_ingested} new documents (arXiv: {arxiv_count}, RSS: {rss_count}, GitHub: {github_count}).",
            {"arxiv": arxiv_count, "rss": rss_count, "github": github_count}
        )

        # 2. Summarize
        summarized_count = self.summarizer.process_pending_documents()
        if summarized_count > 0:
            self.log_episodic_memory(
                "summarization",
                f"Generated summaries and structured content for {summarized_count} documents."
            )

        # 3. Extract Graph
        graph_extracted_count = self.graph.extract_graph_from_documents()
        if graph_extracted_count > 0:
            self.log_episodic_memory(
                "graph_extraction",
                f"Extracted entities and relationships from {graph_extracted_count} newly processed documents."
            )

        end_time = datetime.utcnow()
        duration = (end_time - start_time).total_seconds()
        
        stats = {
            "arxiv_ingested": arxiv_count,
            "rss_ingested": rss_count,
            "github_ingested": github_count,
            "summarized": summarized_count,
            "graph_extracted_docs": graph_extracted_count,
            "duration_seconds": duration
        }
        
        logger.info(f"CoordinatorAgent: Ingestion cycle completed in {duration:.1f}s. Stats: {stats}")
        return stats
