import hashlib
import json
import logging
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
    Dịch hàng loạt văn bản động (tiêu đề/mô tả dịch vụ) sang ngôn ngữ đích,
    có cache và giữ nguyên tên địa danh / tên nhà cung cấp.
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

        clean_texts = [str(t) if t is not None else '' for t in texts[:40]]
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
            cache_key = f"tr:{target_lang}:{hashlib.sha256((stripped + '||' + preserve_sig).encode('utf-8')).hexdigest()}"
            cached = cache.get(cache_key)
            if cached is not None:
                results[idx] = cached
            else:
                missing_indices.append((idx, cache_key))
                missing_texts.append(text)

        if missing_texts:
            translated_list = self._translate_with_gemini(
                missing_texts,
                target_lang=target_lang,
                preserve_terms=clean_preserve,
            )
            if translated_list and len(translated_list) == len(missing_texts):
                for (orig_idx, cache_key), translated in zip(missing_indices, translated_list):
                    final_val = str(translated) if translated is not None else results[orig_idx]
                    results[orig_idx] = final_val
                    cache.set(cache_key, final_val, timeout=60 * 60 * 24 * 7)

        return Response({"translations": results}, status=status.HTTP_200_OK)

    def _translate_with_gemini(self, texts, target_lang, preserve_terms):
        api_key = getattr(settings, 'GEMINI_API_KEY', '')
        if not api_key:
            return None

        lang_name = LANG_NAMES.get(target_lang, 'English')
        preserve_note = (
            f"Do NOT translate or alter these exact proper names (place names / provider names): {json.dumps(preserve_terms, ensure_ascii=False)}. "
            if preserve_terms
            else ""
        )
        prompt = (
            f"Translate each string in the JSON array below into {lang_name}. "
            f"Keep Vietnamese geographic place names (provinces, cities, landmarks) and business/brand names untranslated or recognizable. "
            f"{preserve_note}"
            f"Return ONLY a valid JSON array of translated strings in the exact same order and length, with no markdown fences.\n\n"
            f"{json.dumps(texts, ensure_ascii=False)}"
        )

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
                    timeout=12,
                )
                if resp.status_code != 200:
                    continue
                data = resp.json()
                raw_text = (
                    data.get('candidates', [{}])[0]
                    .get('content', {})
                    .get('parts', [{}])[0]
                    .get('text', '')
                    .strip()
                )
                if raw_text.startswith('```'):
                    raw_text = raw_text.strip('`')
                    if raw_text.lower().startswith('json'):
                        raw_text = raw_text[4:].strip()
                parsed = json.loads(raw_text)
                if isinstance(parsed, list) and len(parsed) == len(texts):
                    return parsed
            except Exception as exc:
                logger.warning("TranslateBatch Gemini fallback (%s): %s", model_name, exc)
                continue
        return None
