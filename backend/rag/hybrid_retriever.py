import re
from typing import List, Dict, Any, Optional

try:
    from rank_bm25 import BM25Okapi
except ImportError:
    BM25Okapi: Any = None

from backend.rag.vector_store import ChromaVectorStore, VectorSearchResult
from backend.rag.chunker import DocumentChunk

def tokenize(text: str) -> List[str]:
    """Tokenizes text for BM25 keyword matching."""
    return re.findall(r"\b[a-zA-Z0-9_-]+\b", text.lower())

class HybridRetriever:
    """
    Hybrid Retrieval Engine combining:
    1. Dense Vector Similarity (ChromaDB semantic search)
    2. BM25 Sparse Keyword Ranking (exact well IDs, bit numbers, mud densities)
    Fused via Reciprocal Rank Fusion (RRF).
    """
    _instance: Optional["HybridRetriever"] = None

    def __init__(self):
        self.vector_store = ChromaVectorStore.get_instance()
        self.corpus_chunks: List[DocumentChunk] = []
        self.bm25: Any = None
        self._sync_corpus_from_store()

    @classmethod
    def get_instance(cls) -> "HybridRetriever":
        if cls._instance is None:
            cls._instance = cls()
        return cls._instance

    def _sync_corpus_from_store(self):
        """Loads indexed chunks from ChromaDB to initialize the BM25 index."""
        try:
            total = self.vector_store.count()
            if total > 0:
                all_data = self.vector_store.collection.get()
                ids = all_data.get("ids") or []
                texts = all_data.get("documents") or []
                metas = all_data.get("metadatas") or []
                
                chunks: List[DocumentChunk] = []
                for i in range(min(len(ids), len(texts))):
                    chunk_text = str(texts[i]) if texts[i] is not None else ""
                    raw_meta = metas[i] if (metas and i < len(metas) and metas[i]) else {}
                    chunk_meta: Dict[str, Any] = dict(raw_meta) if hasattr(raw_meta, "items") else {}
                    chunks.append(
                        DocumentChunk(
                            chunk_id=str(ids[i]),
                            text=chunk_text,
                            metadata=chunk_meta
                        )
                    )
                self.corpus_chunks = chunks
                tokenized_corpus = [tokenize(c.text) for c in self.corpus_chunks]
                if tokenized_corpus and callable(BM25Okapi):
                    self.bm25 = BM25Okapi(tokenized_corpus)
        except Exception:
            self.corpus_chunks = []
            self.bm25 = None

    def index_chunks(self, chunks: List[DocumentChunk]):
        """Incrementally updates both Vector Store and BM25 index."""
        if not chunks:
            return
        # 1. Update ChromaDB
        self.vector_store.upsert_chunks(chunks)

        # 2. Update local corpus and BM25
        chunk_map = {c.chunk_id: c for c in self.corpus_chunks}
        for c in chunks:
            chunk_map[c.chunk_id] = c
        self.corpus_chunks = list(chunk_map.values())
        
        tokenized_corpus = [tokenize(c.text) for c in self.corpus_chunks]
        if tokenized_corpus and callable(BM25Okapi):
            self.bm25 = BM25Okapi(tokenized_corpus)

    def delete_chunks_by_doc_id(self, doc_id: str):
        """Purges old document chunks from both ChromaDB and BM25 index."""
        self.vector_store.delete_chunks_by_doc_id(doc_id)
        self.corpus_chunks = [c for c in self.corpus_chunks if c.metadata.get("doc_id") != doc_id]
        tokenized_corpus = [tokenize(c.text) for c in self.corpus_chunks]
        if tokenized_corpus and callable(BM25Okapi):
            self.bm25 = BM25Okapi(tokenized_corpus)
        else:
            self.bm25 = None

    def clear(self):
        """Clears both persistent ChromaDB vector store and in-memory BM25 index."""
        self.vector_store.clear()
        self.corpus_chunks = []
        self.bm25 = None

    def retrieve(
        self,
        query: str,
        top_k: int = 5,
        metadata_filter: Optional[Dict[str, Any]] = None,
        use_hybrid: bool = True
    ) -> List[Dict[str, Any]]:
        """
        Executes hybrid retrieval (Dense + BM25 with RRF) with metadata filtering.
        """
        clean_query = query.strip()
        if not clean_query:
            return []

        # 1. Dense Semantic Vector Search
        dense_results = self.vector_store.search(
            query=clean_query,
            top_k=max(top_k * 2, 10),
            metadata_filter=metadata_filter
        )

        if not use_hybrid or self.bm25 is None or not self.corpus_chunks:
            # Fall back to dense only
            return [
                {
                    "chunk_id": r.chunk_id,
                    "text": r.text,
                    "metadata": r.metadata,
                    "similarity": r.similarity,
                    "retrieval_mode": "dense"
                }
                for r in dense_results[:top_k]
            ]

        # 2. BM25 Keyword Search
        query_tokens = tokenize(clean_query)
        bm25_scores = self.bm25.get_scores(query_tokens)
        
        # Rank BM25 candidates
        scored_bm25 = []
        for idx, score in enumerate(bm25_scores):
            if score > 0.0:
                chunk = self.corpus_chunks[idx]
                
                # Check metadata filter
                if metadata_filter:
                    match = True
                    for fk, fv in metadata_filter.items():
                        if fv and str(chunk.metadata.get(fk, "")).lower() != str(fv).lower():
                            match = False
                            break
                    if not match:
                        continue

                scored_bm25.append((score, chunk))

        scored_bm25.sort(key=lambda x: x[0], reverse=True)
        top_bm25 = scored_bm25[: max(top_k * 2, 10)]

        # 3. Reciprocal Rank Fusion (RRF)
        # RRF_Score = 1 / (60 + dense_rank) + 1 / (60 + bm25_rank)
        rrf_constant = 60
        fused_scores: Dict[str, float] = {}
        chunk_lookup: Dict[str, Any] = {}
        dense_sim_lookup: Dict[str, float] = {}

        for rank, r in enumerate(dense_results, 1):
            cid = r.chunk_id
            fused_scores[cid] = fused_scores.get(cid, 0.0) + (1.0 / (rrf_constant + rank))
            chunk_lookup[cid] = (r.text, r.metadata)
            dense_sim_lookup[cid] = r.similarity

        for rank, (score, chunk) in enumerate(top_bm25, 1):
            cid = chunk.chunk_id
            fused_scores[cid] = fused_scores.get(cid, 0.0) + (1.0 / (rrf_constant + rank))
            if cid not in chunk_lookup:
                chunk_lookup[cid] = (chunk.text, chunk.metadata)
                dense_sim_lookup[cid] = 0.5  # Neutral default for pure BM25 hits

        # Sort by final RRF score
        sorted_rrf = sorted(fused_scores.items(), key=lambda x: x[1], reverse=True)
        
        final_results = []
        for cid, rrf_score in sorted_rrf[:top_k]:
            text, meta = chunk_lookup[cid]
            sim = dense_sim_lookup.get(cid, 0.5)
            # Boost similarity slightly if matched on exact BM25 keyword
            boosted_sim = min(0.99, sim + (0.1 if any(t in text.lower() for t in query_tokens) else 0.0))
            
            final_results.append({
                "chunk_id": cid,
                "text": text,
                "metadata": meta,
                "similarity": round(boosted_sim, 3),
                "rrf_score": round(rrf_score, 5),
                "retrieval_mode": "hybrid"
            })

        return final_results
