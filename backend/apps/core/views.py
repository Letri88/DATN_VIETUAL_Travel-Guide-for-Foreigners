from django.conf import settings
from rest_framework import status
from rest_framework.permissions import AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.core.services.translator import (
    LANG_NAMES,
    MAX_TEXTS_PER_REQUEST,
    translate_texts_batch,
)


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
    đơn đặt chỗ...) sang ngôn ngữ đích, có cache RAM + lưu DB bền vững TranslationEntry,
    tự động tách sub-batch và fallback 3 tầng (Gemini -> Groq -> Google Translate public).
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

        results = translate_texts_batch(
            texts,
            target_lang=target_lang,
            preserve_terms=preserve_terms,
            max_items=MAX_TEXTS_PER_REQUEST,
        )
        return Response({"translations": results}, status=status.HTTP_200_OK)
