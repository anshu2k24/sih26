import logging
import os
from typing import List, Dict, Any, Optional
import chromadb
from chromadb.config import Settings

from backend.config import (
    VECTOR_STORE_PATH,
    VECTOR_STORE_COLLECTION,
    VECTOR_STORE_URL
)
from backend.rag.chunker import DocumentChunk
from backend.rag.embeddings import EmbeddingEngine

logger = logging.getLogger(__name__)

class VectorSearchResult:
    def __init__(self, chunk_id: str, text: str, metadata: Dict[str, Any], similarity: float):
        self.chunk_id = chunk_id
        self.text = text
        self.metadata = metadata
        self.similarity = similarity

    def to_dict(self) -> Dict[str, Any]:
        return {
            "chunk_id": self.chunk_id,
            "text": self.text,
            "metadata": self.metadata,
            "similarity": round(self.similarity, 4)
        }

class ChromaVectorStore:
    """
    Self-hostable, persistent local Vector Store using ChromaDB.
    Supports incremental ingestion, persistent disk storage,
    and metadata-filtered similarity queries.
    """
    _instance: Optional["ChromaVectorStore"] = None

    def __init__(
        self,
        path: str = VECTOR_STORE_PATH,
        collection_name: str = VECTOR_STORE_COLLECTION,
        url: str = VECTOR_STORE_URL
    ):
        self.path = path
        self.collection_name = collection_name
        self.url = url
        self.embedding_engine = EmbeddingEngine.get_instance()
        self._init_client()

    def _init_client(self):
        os.makedirs(self.path, exist_ok=True)
        if self.url:
            # Connect to remote / containerized Chroma server if configured
            host, port = self.url.replace("http://", "").replace("https://", "").split(":")
            self.client = chromadb.HttpClient(host=host, port=int(port))
        else:
            # Persistent embedded local client (zero cloud dependency)
            self.client = chromadb.PersistentClient(
                path=self.path,
                settings=Settings(anonymized_telemetry=False, allow_reset=True)
            )
        self.collection = self.client.get_or_create_collection(
            name=self.collection_name,
            metadata={"hnsw:space": "cosine"}
        )
        logger.info(f"ChromaDB initialized at '{self.path}' [Collection: {self.collection_name}]")

    @classmethod
    def get_instance(cls) -> "ChromaVectorStore":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def upsert_chunks(self, chunks: List[DocumentChunk]):
        """
        Incrementally embeds and upserts chunks into the vector store.
        Existing chunks are updated; new chunks are added without rebuilding.
        """
        if not chunks:
            return

        chunk_ids = [c.chunk_id for c in chunks]
        texts = [c.text for c in chunks]
        
        # Ensure metadata values are types supported by ChromaDB (str, int, float, bool)
        clean_metadatas = []
        for c in chunks:
            clean_m = {}
            for k, v in c.metadata.items():
                if isinstance(v, (str, int, float, bool)):
                    clean_m[k] = v
                elif v is None:
                    clean_m[k] = ""
                else:
                    clean_m[k] = str(v)
            clean_metadatas.append(clean_m)

        # Generate dense embeddings
        embeddings = self.embedding_engine.encode(texts)

        self.collection.upsert(
            ids=chunk_ids,
            documents=texts,
            embeddings=embeddings,
            metadatas=clean_metadatas
        )
        logger.info(f"Successfully indexed {len(chunks)} chunks into ChromaDB.")

    def search(
        self,
        query: str,
        top_k: int = 5,
        metadata_filter: Optional[Dict[str, Any]] = None
    ) -> List[VectorSearchResult]:
        """
        Semantic vector search with optional metadata filtering (e.g. {'well_id': 'W-402-A'}).
        """
        if not query.strip():
            return []

        query_emb = self.embedding_engine.encode_query(query)
        
        # Build ChromaDB 'where' filter
        where_clause = None
        if metadata_filter:
            valid_filters = {k: v for k, v in metadata_filter.items() if v}
            if len(valid_filters) == 1:
                k, v = next(iter(valid_filters.items()))
                where_clause = {k: {"$eq": v}}
            elif len(valid_filters) > 1:
                where_clause = {"$and": [{k: {"$eq": v}} for k, v in valid_filters.items()]}

        try:
            results = self.collection.query(
                query_embeddings=[query_emb],
                n_results=min(top_k, max(1, self.collection.count())),
                where=where_clause
            )
        except Exception as e:
            logger.error(f"ChromaDB search error: {e}")
            return []

        output: List[VectorSearchResult] = []
        if results and results["ids"] and len(results["ids"][0]) > 0:
            ids = results["ids"][0]
            docs = results["documents"][0] if results["documents"] else []
            metas = results["metadatas"][0] if results["metadatas"] else []
            distances = results["distances"][0] if results.get("distances") else []

            for i in range(len(ids)):
                dist = distances[i] if i < len(distances) else 0.5
                # For cosine distance: similarity = 1.0 - distance
                similarity = max(0.0, min(1.0, 1.0 - dist))
                output.append(VectorSearchResult(
                    chunk_id=ids[i],
                    text=docs[i],
                    metadata=metas[i] if i < len(metas) else {},
                    similarity=similarity
                ))

        return output

    def count(self) -> int:
        return self.collection.count()

    def delete_chunks_by_doc_id(self, doc_id: str):
        """Removes all chunks associated with a specific doc_id from ChromaDB collection."""
        try:
            self.collection.delete(where={"doc_id": {"$eq": doc_id}})
            logger.info(f"Deleted existing vector chunks for doc_id '{doc_id}'")
        except Exception as e:
            logger.warning(f"ChromaDB delete by doc_id failed: {e}")

    def clear(self):
        """Completely purges all indexed vectors from ChromaDB collection."""
        try:
            self.client.delete_collection(self.collection_name)
        except Exception:
            pass
        self.collection = self.client.get_or_create_collection(
            name=self.collection_name,
            metadata={"hnsw:space": "cosine"}
        )
        logger.info(f"ChromaDB collection '{self.collection_name}' cleared.")
