import hashlib
import json
import logging
import os
import requests
from django.conf import settings
from django.core.cache import cache
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

logger = logging.getLogger(__name__)

LANG_NAMES = {
    'vi': 'Vietnamese',
    'en': 'English',
    'ru': 'Russian',
    'ko': 'Korean',
    'ja': 'Japanese',
    'zh': 'Simplified Chinese',
}

MAX_TEXTS_PER_REQUEST = 150
SUB_BATCH_SIZE = 25


class HealthCheckView(APIView):
    """
    Endpoint kiểm tra trạng thái hoạt động của Backend API.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        return Response({
            "status": "healthy",
            "service": "Vietual API",
            "version": "1.0.0",
            "languages_supported": [lang[0] for lang in settings.LANGUAGES]
        })


class TranslateBatchView(APIView):
    """
    Dịch hàng loạt văn bản động (bài viết cẩm nang, tiêu đề/mô tả dịch vụ, danh bạ SOS,
    đơn đặt chỗ...) sang ngôn ngữ đích, có cache 7 ngày, tự động tách sub-batch,
    fallback đa tầng LLM (Gemini -> Groq) và giữ nguyên tên địa danh / thương hiệu.
    """
    permission_classes = [AllowAny]

    def post(self, request):
        target_lang = (request.data.get('target_lang') or '').strip().lower()
        texts = request.data.get('texts')
        preserve_terms = request.data.get('preserve_terms') or []

        if target_lang not in LANG_NAMES:
            return Response(
                {"detail": "Unsupported target_lang."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if not isinstance(texts, list):
            return Response(
                {"detail": "texts must be a list of strings."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        clean_texts = [str(t) if t is not None else '' for t in texts[:MAX_TEXTS_PER_REQUEST]]
        clean_preserve = sorted({str(p).strip() for p in preserve_terms if p and str(p).strip()})

        if target_lang == 'vi' or not any(t.strip() for t in clean_texts):
            return Response({"translations": clean_texts}, status=status.HTTP_200_OK)

        results = list(clean_texts)
        missing_indices = []
        missing_texts = []
        preserve_sig = '|'.join(clean_preserve)

        for idx, text in enumerate(clean_texts):
            stripped = text.strip()
            if not stripped:
                continue
            cache_key = f"tr:v2:{target_lang}:{hashlib.sha256((stripped + '||' + preserve_sig).encode('utf-8')).hexdigest()}"
            cached = cache.get(cache_key)
            if cached is not None:
                results[idx] = cached
            else:
                missing_indices.append((idx, cache_key))
                missing_texts.append(text)

        if missing_texts:
            for start in range(0, len(missing_texts), SUB_BATCH_SIZE):
                chunk_texts = missing_texts[start : start + SUB_BATCH_SIZE]
                chunk_meta = missing_indices[start : start + SUB_BATCH_SIZE]

                translated_chunk = self._translate_with_gemini(
                    chunk_texts,
                    target_lang=target_lang,
                    preserve_terms=clean_preserve,
                )
                if not translated_chunk:
                    translated_chunk = self._translate_with_groq(
                        chunk_texts,
                        target_lang=target_lang,
                        preserve_terms=clean_preserve,
                    )

                if translated_chunk and len(translated_chunk) == len(chunk_texts):
                    for (orig_idx, cache_key), translated in zip(chunk_meta, translated_chunk):
                        final_val = str(translated) if translated is not None else results[orig_idx]
                        results[orig_idx] = final_val
                        cache.set(cache_key, final_val, timeout=60 * 60 * 24 * 7)

        return Response({"translations": results}, status=status.HTTP_200_OK)

    def _build_prompt(self, texts, target_lang, preserve_terms):
        lang_name = LANG_NAMES.get(target_lang, 'English')
        preserve_note = (
            f"Do NOT translate or alter these exact proper names (place names / provider names): {json.dumps(preserve_terms, ensure_ascii=False)}. "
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

    def _parse_json_array(self, raw_text, expected_len):
        cleaned = (raw_text or '').strip()
        if cleaned.startswith('```'):
            cleaned = cleaned.strip('`')
            if cleaned.lower().startswith('json'):
                cleaned = cleaned[4:].strip()
        parsed = json.loads(cleaned)
        if isinstance(parsed, list) and len(parsed) == expected_len:
            return parsed
        return None

    def _translate_with_gemini(self, texts, target_lang, preserve_terms):
        api_key = getattr(settings, 'GEMINI_API_KEY', '')
        if not api_key:
            return None

        prompt = self._build_prompt(texts, target_lang, preserve_terms)
        models_to_try = ['gemini-2.5-flash', 'gemini-2.0-flash', 'gemini-1.5-flash']
        for model_name in models_to_try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
            try:
                resp = requests.post(
                    url,
                    json={
                        "contents": [{"parts": [{"text": prompt}]}],
                        "generationConfig": {"temperature": 0.1},
                    },
                    timeout=15,
                )
                if resp.status_code != 200:
                    continue
                data = resp.json()
                raw_text = (
                    data.get('candidates', [{}])[0]
                    .get('content', {})
                    .get('parts', [{}])[0]
                    .get('text', '')
                )
                parsed = self._parse_json_array(raw_text, len(texts))
                if parsed is not None:
                    return parsed
            except Exception as exc:
                logger.warning("TranslateBatch Gemini fallback (%s): %s", model_name, exc)
                continue
        return None

    def _translate_with_groq(self, texts, target_lang, preserve_terms):
        api_key = getattr(settings, 'GROQ_API_KEY', None)
        if api_key is None:
            api_key = os.getenv('GROQ_API_KEY', '')
        if not api_key:
            return None

        prompt = self._build_prompt(texts, target_lang, preserve_terms)
        models_to_try = ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant']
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
                    timeout=15,
                )
                if resp.status_code != 200:
                    continue
                data = resp.json()
                raw_text = (
                    data.get('choices', [{}])[0]
                    .get('message', {})
                    .get('content', '')
                )
                parsed = self._parse_json_array(raw_text, len(texts))
                if parsed is not None:
                    return parsed
            except Exception as exc:
                logger.warning("TranslateBatch Groq fallback (%s): %s", model_name, exc)
                continue
        return None
