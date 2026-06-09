from sqlalchemy import Column, Integer, String, Float, DateTime, ForeignKey, Table, Text
from sqlalchemy.orm import declarative_base, relationship as sa_relationship
from datetime import datetime
import json

from app.core.database import Base

# Association table for document lineage: Document A influences Document B
document_lineage = Table(
    "document_lineage",
    Base.metadata,
    Column("parent_doc_id", String, ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True),
    Column("child_doc_id", String, ForeignKey("documents.id", ondelete="CASCADE"), primary_key=True),
    Column("type", String, default="influences"), # influences, cites, replies_to
)

class Source(Base):
    __tablename__ = "sources"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False)
    type = Column(String, nullable=False)  # arxiv, rss, github, custom
    trust_score = Column(Integer, default=50)  # 0 to 100
    url = Column(String, nullable=True)

    documents = sa_relationship("Document", back_populates="source", cascade="all, delete-orphan")


class Document(Base):
    __tablename__ = "documents"

    id = Column(String, primary_key=True, index=True)  # unique hash or custom id
    source_id = Column(Integer, ForeignKey("sources.id", ondelete="SET NULL"), nullable=True)
    title = Column(String, nullable=False)
    content = Column(Text, nullable=False)
    summary = Column(Text, nullable=True)
    url = Column(String, nullable=True)
    publish_date = Column(DateTime, nullable=True)
    category = Column(String, nullable=True)  # cs.AI, cs.RO, etc.
    status = Column(String, default="pending")  # pending, processed, error
    observed_at = Column(DateTime, default=datetime.utcnow)
    metadata_json = Column(Text, default="{}")  # stores extra metadata as stringified JSON

    source = sa_relationship("Source", back_populates="documents")
    
    # Document lineages
    influenced_documents = sa_relationship(
        "Document",
        secondary=document_lineage,
        primaryjoin="Document.id==document_lineage.c.parent_doc_id",
        secondaryjoin="Document.id==document_lineage.c.child_doc_id",
        backref="parent_documents"
    )

    entity_evidence = sa_relationship("EntityEvidence", back_populates="document", cascade="all, delete-orphan")
    relationship_evidence = sa_relationship("RelationshipEvidence", back_populates="document", cascade="all, delete-orphan")

    @property
    def doc_metadata(self):
        try:
            return json.loads(self.metadata_json)
        except Exception:
            return {}

    @doc_metadata.setter
    def doc_metadata(self, val):
        self.metadata_json = json.dumps(val)


class DocumentEmbedding(Base):
    __tablename__ = "document_embeddings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    document_id = Column(String, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    chunk_index = Column(Integer, nullable=False)
    chunk_text = Column(Text, nullable=False)
    embedding_json = Column(Text, nullable=False)  # stringified float array

    @property
    def embedding(self):
        try:
            return json.loads(self.embedding_json)
        except Exception:
            return []

    @embedding.setter
    def embedding(self, val):
        self.embedding_json = json.dumps(val)


class Entity(Base):
    __tablename__ = "entities"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False)
    type = Column(String, index=True, nullable=False)  # Company, Technology, Concept, Person, Market
    description = Column(Text, nullable=True)
    confidence = Column(Float, default=0.5)  # 0.0 to 1.0
    evidence_count = Column(Integer, default=0)
    source_count = Column(Integer, default=0)
    first_observed_at = Column(DateTime, default=datetime.utcnow)
    last_observed_at = Column(DateTime, default=datetime.utcnow)

    evidence = sa_relationship("EntityEvidence", back_populates="entity", cascade="all, delete-orphan")


class Relationship(Base):
    __tablename__ = "relationships"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    source_entity_id = Column(Integer, ForeignKey("entities.id", ondelete="CASCADE"), nullable=False)
    target_entity_id = Column(Integer, ForeignKey("entities.id", ondelete="CASCADE"), nullable=False)
    type = Column(String, nullable=False)  # developed_by, competes_with, increases_demand_for, etc.
    description = Column(Text, nullable=True)
    confidence = Column(Float, default=0.5)  # 0.0 to 1.0
    evidence_count = Column(Integer, default=0)
    source_count = Column(Integer, default=0)
    valid_from = Column(DateTime, nullable=True)
    valid_to = Column(DateTime, nullable=True)
    first_observed_at = Column(DateTime, default=datetime.utcnow)
    last_observed_at = Column(DateTime, default=datetime.utcnow)

    source_entity = sa_relationship("Entity", foreign_keys=[source_entity_id])
    target_entity = sa_relationship("Entity", foreign_keys=[target_entity_id])
    evidence = sa_relationship("RelationshipEvidence", back_populates="relationship", cascade="all, delete-orphan")


class EntityEvidence(Base):
    __tablename__ = "entity_evidence"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    entity_id = Column(Integer, ForeignKey("entities.id", ondelete="CASCADE"), nullable=False)
    document_id = Column(String, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    quote = Column(Text, nullable=True)
    extracted_at = Column(DateTime, default=datetime.utcnow)

    entity = sa_relationship("Entity", back_populates="evidence")
    document = sa_relationship("Document", back_populates="entity_evidence")


class RelationshipEvidence(Base):
    __tablename__ = "relationship_evidence"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    relationship_id = Column(Integer, ForeignKey("relationships.id", ondelete="CASCADE"), nullable=False)
    document_id = Column(String, ForeignKey("documents.id", ondelete="CASCADE"), nullable=False)
    quote = Column(Text, nullable=True)
    extracted_at = Column(DateTime, default=datetime.utcnow)

    relationship = sa_relationship("Relationship", back_populates="evidence")
    document = sa_relationship("Document", back_populates="relationship_evidence")


class Hypothesis(Base):
    __tablename__ = "hypotheses"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    title = Column(String, nullable=False)
    summary = Column(Text, nullable=False)
    confidence = Column(Float, default=0.5)
    supporting_nodes_edges_json = Column(Text, default="{}")  # JSON representation of sub-graph
    counterarguments = Column(Text, nullable=True)
    reasoning_chain = Column(Text, nullable=True)
    created_at = Column(DateTime, default=datetime.utcnow)

    @property
    def supporting_nodes_edges(self):
        try:
            return json.loads(self.supporting_nodes_edges_json)
        except Exception:
            return {}

    @supporting_nodes_edges.setter
    def supporting_nodes_edges(self, val):
        self.supporting_nodes_edges_json = json.dumps(val)


class OpportunityProfile(Base):
    __tablename__ = "opportunity_profiles"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    name = Column(String, unique=True, index=True, nullable=False)  # e.g., "Warehouse humanoid robots"
    overall_score = Column(Float, default=0.0)
    research_score = Column(Float, default=0.0)
    funding_score = Column(Float, default=0.0)
    trend_score = Column(Float, default=0.0)
    reasoning = Column(Text, nullable=True)
    last_updated = Column(DateTime, default=datetime.utcnow)

    snapshots = sa_relationship("OpportunitySnapshot", back_populates="profile", cascade="all, delete-orphan")


class OpportunitySnapshot(Base):
    __tablename__ = "opportunity_snapshots"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    opportunity_profile_id = Column(Integer, ForeignKey("opportunity_profiles.id", ondelete="CASCADE"), nullable=False)
    date = Column(DateTime, default=datetime.utcnow)
    research_score = Column(Float, default=0.0)
    funding_score = Column(Float, default=0.0)
    trend_score = Column(Float, default=0.0)
    overall_score = Column(Float, default=0.0)

    profile = sa_relationship("OpportunityProfile", back_populates="snapshots")


class EpisodicMemory(Base):
    __tablename__ = "episodic_memories"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    event_type = Column(String, index=True, nullable=False)  # ingestion, hypothesis_generated, reasoning_run, etc.
    description = Column(Text, nullable=False)
    timestamp = Column(DateTime, default=datetime.utcnow)
    metadata_json = Column(Text, default="{}")

    @property
    def event_metadata(self):
        try:
            return json.loads(self.metadata_json)
        except Exception:
            return {}

    @event_metadata.setter
    def event_metadata(self, val):
        self.metadata_json = json.dumps(val)


class SystemSetting(Base):
    __tablename__ = "system_settings"

    id = Column(Integer, primary_key=True, index=True, autoincrement=True)
    key = Column(String, unique=True, index=True, nullable=False)
    value = Column(Text, nullable=False)
