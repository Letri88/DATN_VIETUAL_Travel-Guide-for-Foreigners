from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
import logging
import os
import re
import sys
import threading
import requests
from django.conf import settings
from django.core.cache import cache
from django.db import OperationalError, ProgrammingError

from apps.core.models import TranslationEntry

logger = logging.getLogger(__name__)

LANG_NAMES = {
    'vi': 'Vietnamese',
    'en': 'English',
    'ru': 'Russian',
    'ko': 'Korean',
    'ja': 'Japanese',
    'zh': 'Simplified Chinese',
}

GOOGLE_LANG_CODES = {
    'vi': 'vi',
    'en': 'en',
    'ru': 'ru',
    'ko': 'ko',
    'ja': 'ja',
    'zh': 'zh-CN',
}

MAX_TEXTS_PER_REQUEST = 150
SUB_BATCH_SIZE = 20
MAX_WORKERS = 4
CACHE_TTL_SECONDS = 60 * 60 * 24 * 7
PROVIDER_COOLDOWN_SECONDS = 300  # 5 phút circuit-breaker khi provider lỗi 429/401/403/timeout
LLM_TIMEOUT_SECONDS = 8
GOOGLE_FREE_TIMEOUT_SECONDS = 6

# Tái sử dụng TCP/TLS connection (Keep-Alive) theo từng thread
_thread_local = threading.local()


def _get_session():
    sess = getattr(_thread_local, 'http_session', None)
    if sess is None:
        sess = requests.Session()
        _thread_local.http_session = sess
    return sess


def _is_provider_cooling_down(provider: str) -> bool:
    return bool(cache.get(f"tr:cb:{provider}"))


def _mark_provider_cooldown(provider: str, reason: str = ''):
    cache.set(f"tr:cb:{provider}", reason or 'unavailable', timeout=PROVIDER_COOLDOWN_SECONDS)
    logger.warning("TranslateBatch circuit-breaker opened for %s (%ss): %s", provider, PROVIDER_COOLDOWN_SECONDS, reason)


def _sha256(val: str) -> str:
    return hashlib.sha256(val.encode('utf-8')).hexdigest()


def _build_prompt(texts, target_lang, preserve_terms):
    lang_name = LANG_NAMES.get(target_lang, 'English')
    preserve_note = (
        f"Do NOT translate or alter these exact proper names (place names / provider names): "
        f"{json.dumps(preserve_terms, ensure_ascii=False)}. "
        if preserve_terms
        else ""
    )
    return (
        f"Translate each string in the JSON array below into natural, accurate {lang_name}. "
        f"Preserve all line breaks (\\n), numbers, prices/currency symbols, phone numbers, URLs, and order codes. "
        f"Keep Vietnamese geographic place names (provinces, cities, landmarks) and business/brand names untranslated or recognizable. "
        f"{preserve_note}"
        f"Return ONLY a valid JSON array of translated strings in the exact same order and length, with no markdown fences or extra commentary.\n\n"
        f"{json.dumps(texts, ensure_ascii=False)}"
    )


def _parse_json_array(raw_text, expected_len):
    cleaned = (raw_text or '').strip()
    if cleaned.startswith('```'):
        cleaned = re.sub(r'^```(?:json)?\s*', '', cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r'\s*```$', '', cleaned)
    try:
        parsed = json.loads(cleaned)
        if isinstance(parsed, list) and len(parsed) == expected_len:
            return parsed
    except Exception:
        pass

    start = cleaned.find('[')
    end = cleaned.rfind(']')
    if start != -1 and end > start:
        try:
            parsed = json.loads(cleaned[start : end + 1])
            if isinstance(parsed, list) and len(parsed) == expected_len:
                return parsed
        except Exception:
            return None
    return None


def _translate_with_gemini(texts, target_lang, preserve_terms):
    api_key = getattr(settings, 'GEMINI_API_KEY', '')
    if not api_key or _is_provider_cooling_down('gemini'):
        return None

    prompt = _build_prompt(texts, target_lang, preserve_terms)
    models_to_try = ['gemini-2.5-flash', 'gemini-2.0-flash']
    hard_fail_reason = None

    for model_name in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        try:
            resp = requests.post(
                url,
                json={
                    "contents": [{"parts": [{"text": prompt}]}],
                    "generationConfig": {"temperature": 0.1},
                },
                timeout=LLM_TIMEOUT_SECONDS,
            )
            if resp.status_code in (401, 403, 429):
                hard_fail_reason = f"HTTP {resp.status_code}"
                if resp.status_code in (401, 403):
                    break
                continue
            if resp.status_code != 200:
                continue
            data = resp.json()
            raw_text = (
                data.get('candidates', [{}])[0]
                .get('content', {})
                .get('parts', [{}])[0]
                .get('text', '')
            )
            parsed = _parse_json_array(raw_text, len(texts))
            if parsed is not None:
                return parsed
        except requests.Timeout:
            hard_fail_reason = "timeout"
            continue
        except Exception as exc:
            hard_fail_reason = str(exc)
            logger.warning("TranslateBatch Gemini fallback (%s): %s", model_name, exc)
            continue

    if hard_fail_reason:
        _mark_provider_cooldown('gemini', hard_fail_reason)
    return None


def _translate_with_groq(texts, target_lang, preserve_terms):
    api_key = getattr(settings, 'GROQ_API_KEY', None)
    if api_key is None:
        api_key = os.getenv('GROQ_API_KEY', '')
    if not api_key or _is_provider_cooling_down('groq'):
        return None

    prompt = _build_prompt(texts, target_lang, preserve_terms)
    # Ưu tiên llama-3.1-8b-instant trước để phản hồi cực nhanh (< 1s)
    models_to_try = ['llama-3.1-8b-instant', 'llama-3.3-70b-versatile']
    hard_fail_reason = None

    for model_name in models_to_try:
        try:
            resp = requests.post(
                'https://api.groq.com/openai/v1/chat/completions',
                headers={
                    'Authorization': f'Bearer {api_key}',
                    'Content-Type': 'application/json',
                },
                json={
                    'model': model_name,
                    'temperature': 0.1,
                    'messages': [
                        {'role': 'system', 'content': 'You are a precise JSON array translator. Output ONLY a valid JSON array.'},
                        {'role': 'user', 'content': prompt},
                    ],
                },
                timeout=LLM_TIMEOUT_SECONDS,
            )
            if resp.status_code in (401, 403, 429):
                hard_fail_reason = f"HTTP {resp.status_code}"
                if resp.status_code in (401, 403):
                    break
                continue
            if resp.status_code != 200:
                continue
            data = resp.json()
            raw_text = (
                data.get('choices', [{}])[0]
                .get('message', {})
                .get('content', '')
            )
            parsed = _parse_json_array(raw_text, len(texts))
            if parsed is not None:
                return parsed
        except requests.Timeout:
            hard_fail_reason = "timeout"
            continue
        except Exception as exc:
            hard_fail_reason = str(exc)
            logger.warning("TranslateBatch Groq fallback (%s): %s", model_name, exc)
            continue

    if hard_fail_reason:
        _mark_provider_cooldown('groq', hard_fail_reason)
    return None


def _mask_preserve_terms(text: str, preserve_terms):
    masked = text
    tokens = []
    for idx, term in enumerate(sorted(preserve_terms, key=len, reverse=True)):
        if term and term in masked:
            placeholder = f"__VTKEEP{idx}__"
            masked = masked.replace(term, placeholder)
            tokens.append((placeholder, term))
    return masked, tokens


def _unmask_preserve_terms(text: str, tokens):
    restored = text
    for placeholder, term in tokens:
        restored = restored.replace(placeholder, term)
        restored = restored.replace(placeholder.lower(), term)
    return restored


def _translate_single_google_free(text: str, target_lang: str, preserve_terms):
    tl = GOOGLE_LANG_CODES.get(target_lang, 'en')
    masked, tokens = _mask_preserve_terms(text, preserve_terms)
    try:
        resp = requests.get(
            'https://translate.googleapis.com/translate_a/single',
            params={
                'client': 'gtx',
                'sl': 'auto',
                'tl': tl,
                'dt': 't',
                'q': masked,
            },
            timeout=GOOGLE_FREE_TIMEOUT_SECONDS,
        )
        if resp.status_code != 200:
            return None
        payload = resp.json()
        if not isinstance(payload, list) or not payload or not isinstance(payload[0], list):
            return None
        translated = ''.join(
            segment[0] for segment in payload[0] if isinstance(segment, list) and segment and segment[0]
        ).strip()
        if not translated:
            return None
        return _unmask_preserve_terms(translated, tokens)
    except Exception as exc:
        logger.warning("TranslateBatch Google free fallback error: %s", exc)
        return None


def _translate_google_group(args):
    indices, items, target_lang, preserve_terms = args
    delimiter = "\n[[[VT_SEP_99]]]\n"
    pairs = []

    if len(items) == 1:
        tr_val = _translate_single_google_free(items[0], target_lang, preserve_terms)
        pairs.append((indices[0], items[0], tr_val or items[0]))
        return pairs

    joined = delimiter.join(items)
    translated_joined = _translate_single_google_free(joined, target_lang, preserve_terms)
    parts = None
    if translated_joined:
        parts = [p.strip() for p in re.split(r'\[\[\[\s*VT_SEP_99\s*\]\]\]', translated_joined)]

    if parts and len(parts) == len(items):
        for idx, orig, tr_val in zip(indices, items, parts):
            pairs.append((idx, orig, tr_val or orig))
    else:
        for idx, orig in zip(indices, items):
            tr_val = _translate_single_google_free(orig, target_lang, preserve_terms)
            pairs.append((idx, orig, tr_val or orig))
    return pairs


def _translate_with_google_free(texts, target_lang, preserve_terms):
    """
    Tầng dự phòng thứ 3 (miễn phí, không cần API key), chạy song song các nhóm <= 1800 ký tự.
    """
    if not texts:
        return []

    delimiter_len = 18
    out = list(texts)
    any_changed = False

    groups = []
    cur_indices = []
    cur_items = []
    cur_len = 0
    for idx, item in enumerate(texts):
        item_len = len(item)
        if cur_items and (cur_len + item_len + delimiter_len > 1800 or len(cur_items) >= 12):
            groups.append((cur_indices, cur_items, target_lang, preserve_terms))
            cur_indices, cur_items, cur_len = [], [], 0
        cur_indices.append(idx)
        cur_items.append(item)
        cur_len += item_len + delimiter_len
    if cur_items:
        groups.append((cur_indices, cur_items, target_lang, preserve_terms))

    if len(groups) == 1:
        all_results = [_translate_google_group(groups[0])]
    else:
        with ThreadPoolExecutor(max_workers=min(MAX_WORKERS, len(groups))) as pool:
            all_results = list(pool.map(_translate_google_group, groups))

    for group_pairs in all_results:
        for idx, orig, tr_val in group_pairs:
            out[idx] = tr_val
            if tr_val != orig:
                any_changed = True

    return out if any_changed else None


def _translate_chunk_3_tiers(chunk_meta, target_lang, preserve_terms):
    chunk_texts = [item[1] for item in chunk_meta]
    provider_used = 'gemini'
    translated_chunk = _translate_with_gemini(
        chunk_texts,
        target_lang=target_lang,
        preserve_terms=preserve_terms,
    )
    if not translated_chunk:
        provider_used = 'groq'
        translated_chunk = _translate_with_groq(
            chunk_texts,
            target_lang=target_lang,
            preserve_terms=preserve_terms,
        )
    if not translated_chunk:
        provider_used = 'google_free'
        translated_chunk = _translate_with_google_free(
            chunk_texts,
            target_lang=target_lang,
            preserve_terms=preserve_terms,
        )
    return chunk_meta, translated_chunk, provider_used


def translate_texts_batch(texts, target_lang: str, preserve_terms=None, max_items: int = MAX_TEXTS_PER_REQUEST):
    """
    Dịch hàng loạt văn bản động (Hướng B: ưu tiên Gemini -> Groq -> Google Translate public):
      Cache RAM -> DB TranslationEntry -> Engine 3 tầng có Circuit-Breaker & song song hóa.
    """
    clean_lang = (target_lang or '').strip().lower()
    if clean_lang not in LANG_NAMES:
        raise ValueError("Unsupported target_lang.")

    clean_texts = [str(t) if t is not None else '' for t in texts[:max_items]]
    clean_preserve = sorted({str(p).strip() for p in (preserve_terms or []) if p and str(p).strip()})

    if clean_lang == 'vi' or not any(t.strip() for t in clean_texts):
        return clean_texts

    results = list(clean_texts)
    preserve_sig = '|'.join(clean_preserve)
    preserve_hash = _sha256(preserve_sig) if preserve_sig else ''

    # 1. Kiểm tra Django RAM Cache
    unresolved = []
    for idx, text in enumerate(clean_texts):
        stripped = text.strip()
        if not stripped:
            continue
        src_hash = _sha256(stripped)
        cache_key = f"tr:v3:{clean_lang}:{src_hash}:{preserve_hash[:12]}"
        cached = cache.get(cache_key)
        if cached is not None:
            results[idx] = cached
        else:
            unresolved.append((idx, text, src_hash, cache_key))

    if not unresolved:
        return results

    # 2. Kiểm tra DB TranslationEntry (bền vững qua restart server)
    db_map = {}
    try:
        hashes = list({u[2] for u in unresolved})
        entries = TranslationEntry.objects.filter(
            target_lang=clean_lang,
            preserve_hash=preserve_hash,
            source_hash__in=hashes,
        ).only('source_hash', 'translated_text')
        for entry in entries:
            db_map[entry.source_hash] = entry.translated_text
    except (OperationalError, ProgrammingError):
        db_map = {}

    still_missing = []
    for orig_idx, text, src_hash, cache_key in unresolved:
        if src_hash in db_map:
            val = db_map[src_hash]
            results[orig_idx] = val
            cache.set(cache_key, val, timeout=CACHE_TTL_SECONDS)
        else:
            still_missing.append((orig_idx, text, src_hash, cache_key))

    if not still_missing:
        return results

    # 3. Chia sub-batch và dịch song song (Hướng B: Gemini -> Groq -> Google Translate public)
    chunks = [
        still_missing[start : start + SUB_BATCH_SIZE]
        for start in range(0, len(still_missing), SUB_BATCH_SIZE)
    ]

    if len(chunks) == 1:
        chunk_outputs = [_translate_chunk_3_tiers(chunks[0], clean_lang, clean_preserve)]
    else:
        with ThreadPoolExecutor(max_workers=min(MAX_WORKERS, len(chunks))) as pool:
            chunk_outputs = list(
                pool.map(lambda c: _translate_chunk_3_tiers(c, clean_lang, clean_preserve), chunks)
            )

    to_persist = []
    for chunk_meta, translated_chunk, provider_used in chunk_outputs:
        if translated_chunk and len(translated_chunk) == len(chunk_meta):
            for (orig_idx, orig_text, src_hash, cache_key), translated in zip(chunk_meta, translated_chunk):
                final_val = str(translated).strip() if translated is not None else orig_text
                if not final_val:
                    final_val = orig_text
                results[orig_idx] = final_val
                if final_val != orig_text or len(orig_text.strip()) <= 3:
                    cache.set(cache_key, final_val, timeout=CACHE_TTL_SECONDS)
                    to_persist.append(
                        TranslationEntry(
                            source_hash=src_hash,
                            target_lang=clean_lang,
                            preserve_hash=preserve_hash,
                            source_text=orig_text,
                            translated_text=final_val,
                            provider=provider_used,
                        )
                    )

    if to_persist:
        try:
            TranslationEntry.objects.bulk_create(to_persist, ignore_conflicts=True)
        except (OperationalError, ProgrammingError):
            pass

    return results


def schedule_background_pretranslate(texts, preserve_terms=None, langs=('en', 'ja', 'ko', 'ru', 'zh')):
    """
    Dịch nền không chặn (daemon thread) sau khi Admin/Provider đăng hoặc cập nhật bài viết/dịch vụ.
    Tự động bỏ qua khi đang chạy test để không gây nhiễu DB test.
    """
    if 'test' in sys.argv or 'pytest' in sys.argv:
        return
    clean = [str(t).strip() for t in (texts or []) if isinstance(t, str) and t.strip()]
    if not clean:
        return

    def _worker():
        for lang in langs:
            try:
                translate_texts_batch(clean, lang, preserve_terms=preserve_terms, max_items=300)
            except Exception as exc:
                logger.warning("Background pretranslate error (%s): %s", lang, exc)

    threading.Thread(target=_worker, daemon=True).start()
