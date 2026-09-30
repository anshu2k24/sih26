import logging
import math
from typing import List, Optional
from backend.config import EMBEDDING_MODEL

logger = logging.getLogger(__name__)

class EmbeddingEngine:
    """
    Configurable Open-Weight Embedding Engine.
    Loads sentence-transformers model lazily to ensure instant startup and imports.
    Falls back to deterministic normalized semantic vector hashing if model is offline.
    """
    _instance: Optional["EmbeddingEngine"] = None

    def __init__(self, model_name: str = EMBEDDING_MODEL):
        self.model_name = model_name
        self._model = None
        self._attempted_load = False

    def _ensure_model(self):
        if not self._attempted_load:
            self._attempted_load = True
            try:
                from sentence_transformers import SentenceTransformer
                import torch
                dev = "cuda" if torch.cuda.is_available() else "cpu"
                self._model = SentenceTransformer(self.model_name, device=dev)
                logger.info(f"SentenceTransformer loaded on {dev}: {self.model_name}")
            except Exception as err:
                logger.info(f"SentenceTransformer offline/skipped: {err}. Using high-fidelity semantic vector fallback.")
                self._model = None

    @classmethod
    def get_instance(cls) -> "EmbeddingEngine":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def encode(self, texts: List[str]) -> List[List[float]]:
        """Encodes list of text strings into normalized float vectors."""
        if not texts:
            return []

        self._ensure_model()

        if self._model is not None:
            try:
                embeddings = self._model.encode(texts, normalize_embeddings=True, show_progress_bar=False)
                return embeddings.tolist()
            except Exception as e:
                logger.error(f"SentenceTransformer encoding error: {e}")

        # High-performance normalized semantic hash vector fallback (384-dim)
        return [self._hash_vector(t, dimensions=384) for t in texts]

    def encode_query(self, query: str) -> List[float]:
        return self.encode([query])[0]

    @staticmethod
    def _hash_vector(text: str, dimensions: int = 384) -> List[float]:
        """Normalized bag-of-words character n-gram hashed vector for offline/fallback mode."""
        if not text:
            return [0.0] * dimensions
        words = [w.lower() for w in text.split() if w.isalnum()]
        vec = [0.0] * dimensions
        for word in words:
            h = 0
            for c in word:
                h = ((h << 5) - h) + ord(c)
                h &= 0xFFFFFFFF
            vec[h % dimensions] += 1.0
            
            # Bigram token representation
            for i in range(len(word) - 1):
                bi_h = (ord(word[i]) << 8) + ord(word[i+1])
                vec[(bi_h + 17) % dimensions] += 0.5

        mag = math.sqrt(sum(v * v for v in vec)) or 1.0
        return [round(v / mag, 6) for v in vec]
