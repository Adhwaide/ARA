import json
import logging
import numpy as np
from typing import List

logger = logging.getLogger("ara.embeddings")

class EmbeddingManager:
    def __init__(self, provider: str = "sentence-transformers", model_name: str = "all-MiniLM-L6-v2"):
        self.provider = provider
        self.model_name = model_name
        self.model = None

        if self.provider == "sentence-transformers":
            try:
                from sentence_transformers import SentenceTransformer
                logger.info(f"Initializing local sentence-transformers model: {model_name}")
                self.model = SentenceTransformer(model_name)
            except Exception as e:
                logger.error(f"Failed to load sentence-transformers: {e}. Vector search will be unavailable until installed.")

    def get_embedding(self, text: str) -> List[float]:
        if not text:
            return []

        if self.provider == "sentence-transformers" and self.model:
            emb = self.model.encode(text, convert_to_numpy=True)
            return emb.tolist()
        
        elif self.provider == "ollama":
            try:
                import ollama
                response = ollama.embeddings(model=self.model_name, prompt=text)
                return response["embedding"]
            except Exception as e:
                logger.error(f"Failed to get embedding from Ollama ({self.model_name}): {e}")
                return []
        
        else:
            # Fallback mock or empty
            logger.warning("No embedding model loaded or supported provider.")
            return []

    def get_embeddings_batch(self, texts: List[str]) -> List[List[float]]:
        if not texts:
            return []

        if self.provider == "sentence-transformers" and self.model:
            embs = self.model.encode(texts, convert_to_numpy=True)
            return embs.tolist()
        
        # Fallback to single calls
        return [self.get_embedding(text) for text in texts]

    @staticmethod
    def cosine_similarity(v1: List[float], v2: List[float]) -> float:
        if not v1 or not v2:
            return 0.0
        arr1 = np.array(v1)
        arr2 = np.array(v2)
        norm1 = np.linalg.norm(arr1)
        norm2 = np.linalg.norm(arr2)
        if norm1 == 0 or norm2 == 0:
            return 0.0
        return float(np.dot(arr1, arr2) / (norm1 * norm2))
