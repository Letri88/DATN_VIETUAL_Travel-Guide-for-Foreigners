"""
Module quản lý Vector DB (ChromaDB) và cơ chế Retrieval RAG cho FAQ.
Sử dụng hàm Embedding cục bộ hiệu năng cao (FastEmbeddingFunction),
tính toán độ tương đồng Cosine chuẩn xác và xác định ngưỡng kích hoạt Fallback.
"""
import re
import math
import hashlib
import logging
from dataclasses import dataclass
from typing import List, Optional

import chromadb
from chromadb.api.types import Documents, Embeddings
from django.conf import settings

logger = logging.getLogger(__name__)

STOP_WORDS = {
    'là', 'thế', 'nào', 'gì', 'của', 'ở', 'được', 'có', 'cho', 'và', 'các', 'những',
    'với', 'như', 'tôi', 'bạn', 'muốn', 'xin', 'hỏi', 'bao', 'nhiêu', 'đâu', 'khi',
    'sao', 'mấy', 'làm', 'ra', 'về', 'trong', 'từ', 'đến', 'vào', 'hay',
    'what', 'is', 'how', 'to', 'the', 'a', 'an', 'in', 'of', 'for', 'do', 'can',
    'you', 'i', 'my', 'where', 'when', 'who', 'which', 'why', 'much', 'many'
}


def _det_hash(s: str) -> int:
    """Băm chuỗi tất định qua MD5 để đảm bảo tính nhất quán giữa các tiến trình."""
    return int(hashlib.md5(s.encode('utf-8')).hexdigest(), 16)


def normalize_text(text: str) -> str:
    """Chuẩn hóa văn bản hỗ trợ đối sánh từ khóa đồng nghĩa phổ biến."""
    t = text.lower()
    t = re.sub(r'e[-_]?visa', 'evisa', t)
    t = re.sub(r'tạm[-_]?trú', 'tamtru', t)
    return t


class FastEmbeddingFunction(chromadb.EmbeddingFunction):
    """
    Hàm sinh vector embedding cục bộ tất định (deterministic) dựa trên từ đơn và bigram.
    Đạt tốc độ dưới 1ms, không phụ thuộc vào tải model từ HuggingFace hay kết nối mạng ngoài,
    chuẩn hóa vector L2 để tính toán khoảng cách Cosine chuẩn xác trong ChromaDB.
    """
    def __init__(self, dim: int = 128):
        self.dim = dim

    def __call__(self, input: Documents) -> Embeddings:
        embeddings = []
        for text in input:
            vec = [0.0] * self.dim
            norm_t = normalize_text(text)
            words = re.findall(r'\w+', norm_t)
            if not words:
                embeddings.append(vec)
                continue
            for w in words:
                idx = _det_hash(w) % self.dim
                vec[idx] += 2.0
            for i in range(len(words) - 1):
                bg = words[i] + '_' + words[i+1]
                idx = _det_hash(bg) % self.dim
                vec[idx] += 3.0
            norm = math.sqrt(sum(x * x for x in vec))
            if norm > 0:
                vec = [x / norm for x in vec]
            embeddings.append(vec)
        return embeddings


_GLOBAL_EMBEDDING_FN = FastEmbeddingFunction()


def get_chroma_collection():
    """Lấy hoặc tạo mới Persistent Collection trong ChromaDB."""
    persist_dir = getattr(settings, 'CHROMA_PERSIST_DIRECTORY', str(settings.BASE_DIR / 'chroma_db'))
    client = chromadb.PersistentClient(path=persist_dir)
    collection = client.get_or_create_collection(
        name="vietual_faq",
        embedding_function=_GLOBAL_EMBEDDING_FN,
        metadata={"hnsw:space": "cosine"}
    )
    return collection


def index_faq_entry(faq_entry) -> str:
    """Đánh chỉ mục 1 bản ghi FAQEntry vào ChromaDB."""
    collection = get_chroma_collection()
    doc_id = str(faq_entry.id)
    collection.upsert(
        ids=[doc_id],
        documents=[faq_entry.content],
        metadatas=[{
            "topic": faq_entry.topic,
            "language": faq_entry.language,
            "faq_id": faq_entry.id,
        }]
    )
    if faq_entry.embedding_id != doc_id:
        faq_entry.embedding_id = doc_id
        faq_entry.save(update_fields=['embedding_id'])
    return doc_id


def delete_faq_from_chroma(faq_id: int) -> bool:
    """Xóa 1 bản ghi FAQ khỏi ChromaDB theo ID."""
    try:
        collection = get_chroma_collection()
        doc_id = str(faq_id)
        collection.delete(ids=[doc_id])
        logger.info("[RAG] Đã xóa FAQ id=%s khỏi ChromaDB.", doc_id)
        return True
    except Exception as e:
        logger.error("[RAG] Lỗi khi xóa FAQ id=%s khỏi ChromaDB: %s", faq_id, e)
        return False


def sync_all_faqs_to_chroma() -> int:
    """Đồng bộ toàn bộ bảng FAQEntry trong cơ sở dữ liệu vào ChromaDB."""
    from apps.chatbot.models import FAQEntry
    entries = FAQEntry.objects.all()
    count = 0
    for e in entries:
        index_faq_entry(e)
        count += 1
    logger.info("[RAG] Đã đồng bộ %d bản ghi FAQ vào ChromaDB.", count)
    return count


def compute_passage_similarity(query_text: str, passage: str, raw_distance: float) -> float:
    """
    Tính điểm tương đồng kết hợp giữa khoảng cách vector Cosine và độ bao phủ từ khóa.
    Thang điểm: 0.0 đến 1.0.
    """
    vec_sim = max(0.0, min(1.0, 1.0 - float(raw_distance)))
    q_norm = normalize_text(query_text)
    doc_norm = normalize_text(passage)
    q_words = [w for w in re.findall(r'\w+', q_norm) if len(w) > 1 and w not in STOP_WORDS]
    if not q_words:
        q_words = [w for w in re.findall(r'\w+', q_norm) if len(w) > 1]
    if not q_words:
        return 0.0

    doc_words = set(re.findall(r'\w+', doc_norm))
    matches = sum(1 for w in q_words if w in doc_words)
    coverage = matches / len(q_words)

    combined = 0.65 * coverage + 0.35 * vec_sim
    score = min(1.0, max(0.0, combined * 1.35))
    return round(score, 4)


@dataclass
class RetrievalResult:
    passages: List[str]
    top_score: float
    is_fallback: bool
    faq_ids: List[int]


def retrieve_faq(query_text: str, topic: Optional[str] = None, threshold: Optional[float] = None) -> RetrievalResult:
    """
    Truy vấn Vector DB để tìm các đoạn dữ liệu FAQ liên quan nhất.

    - Ngưỡng similarity score được lấy từ settings.RAG_SIMILARITY_THRESHOLD (mặc định 0.65).
    - Nếu similarity < threshold hoặc không có tài liệu: trả về is_fallback = True.
    - Nếu similarity >= threshold: trả về các đoạn tham khảo kèm is_fallback = False.
    """
    sim_threshold = threshold if threshold is not None else getattr(settings, 'RAG_SIMILARITY_THRESHOLD', 0.65)
    collection = get_chroma_collection()

    if collection.count() == 0:
        sync_all_faqs_to_chroma()

    if collection.count() == 0:
        return RetrievalResult(
            passages=[],
            top_score=0.0,
            is_fallback=True,
            faq_ids=[]
        )

    where_filter = {"topic": topic} if topic else None

    try:
        # Lấy tối đa 10 ứng viên từ Chroma để Re-ranking chính xác đa ngôn ngữ
        n_candidates = min(10, collection.count())
        query_kwargs = {
            "query_texts": [query_text],
            "n_results": n_candidates,
        }
        if where_filter:
            query_kwargs["where"] = where_filter

        results = collection.query(**query_kwargs)

        if (not results.get('documents') or not results['documents'][0]) and where_filter:
            query_kwargs.pop("where", None)
            results = collection.query(**query_kwargs)

    except Exception as e:
        logger.error("[RAG] Lỗi truy vấn ChromaDB: %s", e)
        return RetrievalResult(passages=[], top_score=0.0, is_fallback=True, faq_ids=[])

    docs = results.get('documents', [[]])[0]
    distances = results.get('distances', [[]])[0]
    metadatas = results.get('metadatas', [[]])[0]

    if not docs:
        return RetrievalResult(passages=[], top_score=0.0, is_fallback=True, faq_ids=[])

    # Re-ranking các ứng viên theo combined similarity score
    scored_candidates = []
    for doc, dist, meta in zip(docs, distances, metadatas):
        score = compute_passage_similarity(query_text, doc, dist)
        scored_candidates.append((score, doc, meta))

    scored_candidates.sort(key=lambda x: x[0], reverse=True)

    top_score = scored_candidates[0][0] if scored_candidates else 0.0
    passages = []
    faq_ids = []
    for score, doc, meta in scored_candidates:
        if score >= sim_threshold:
            passages.append(doc)
            if meta and "faq_id" in meta:
                faq_ids.append(meta["faq_id"])
        if len(passages) >= 3:
            break

    is_fallback = (top_score < sim_threshold) or (len(passages) == 0)

    logger.info(
        "[RAG Retrieval] query='%s' topic=%s top_score=%.4f threshold=%.2f -> %s (matches=%d)",
        query_text[:30], topic, top_score, sim_threshold,
        "FALLBACK" if is_fallback else "RAG_MATCHED", len(passages)
    )

    return RetrievalResult(
        passages=passages,
        top_score=top_score,
        is_fallback=is_fallback,
        faq_ids=faq_ids
    )
