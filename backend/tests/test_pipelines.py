import pytest
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
import numpy as np

from app.core.database import Base
from app.models.models import Source, Document, Entity, Relationship
from app.core.embeddings import EmbeddingManager

# Setup in-memory test database
SQLALCHEMY_DATABASE_URL = "sqlite:///:memory:"
engine = create_engine(SQLALCHEMY_DATABASE_URL, connect_args={"check_same_thread": False})
TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

@pytest.fixture
def db():
    Base.metadata.create_all(bind=engine)
    session = TestingSessionLocal()
    try:
        yield session
    finally:
        session.close()
        Base.metadata.drop_all(bind=engine)

def test_database_creation_and_sources(db):
    # Test seeding / creating sources
    src = Source(name="Test Source", type="arxiv", trust_score=90, url="https://test.com")
    db.add(src)
    db.commit()
    db.refresh(src)
    
    assert src.id is not None
    assert src.name == "Test Source"
    assert src.trust_score == 90

def test_document_addition(db):
    src = Source(name="arXiv Test", type="arxiv", trust_score=95)
    db.add(src)
    db.commit()
    db.refresh(src)

    doc = Document(
        id="test_hash_123",
        source_id=src.id,
        title="Test Paper Title",
        content="This is the full text abstract content of the test paper.",
        summary="Test paper summary",
        url="https://arxiv.org/abs/test",
        status="pending"
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    assert doc.id == "test_hash_123"
    assert doc.source.name == "arXiv Test"
    assert doc.status == "pending"

def test_embedding_manager_cosine_similarity():
    v1 = [1.0, 0.0, 0.0]
    v2 = [1.0, 0.0, 0.0]
    v3 = [0.0, 1.0, 0.0]
    v4 = [-1.0, 0.0, 0.0]

    # Orthogonal should be 0.0
    sim_orth = EmbeddingManager.cosine_similarity(v1, v3)
    assert abs(sim_orth) < 1e-6

    # Identical should be 1.0
    sim_ident = EmbeddingManager.cosine_similarity(v1, v2)
    assert abs(sim_ident - 1.0) < 1e-6

    # Opposite should be -1.0
    sim_opp = EmbeddingManager.cosine_similarity(v1, v4)
    assert abs(sim_opp + 1.0) < 1e-6
