from django.utils.translation import gettext as _
"""
Views cho Trợ lý AI Vietual và Quản lý Lịch sử hội thoại:
- POST /api/chat/
- GET  /api/chat/history/
- GET  /api/chat/history/{conversation_id}/
"""
import logging
from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import IsAuthenticated

from apps.chatbot.models import Conversation, ChatMessage
from apps.chatbot.serializers import (
    ChatRequestSerializer,
    ConversationListSerializer,
    ConversationDetailSerializer
)
from apps.chatbot.services import ChatPipeline, trigger_async_summary_generation, generate_conversation_summary
from apps.chatbot.llm import LLMTimeoutException

logger = logging.getLogger(__name__)

TIMEOUT_MESSAGES = {
    'vi': "Yêu cầu xử lý quá thời gian quy định (8 giây). Vui lòng thử lại câu hỏi của bạn.",
    'en': "Request timed out (8 seconds). Please try asking again.",
    'ru': "Время ожидания ответа истекло (8 секунд). Пожалуйста, повторите запрос.",
    'ko': "요청 처리 시간이 초과되었습니다 (8초). 다시 시도해 주세요.",
    'ja': "リクエストがタイムアウトしました (8秒)。もう一度お試しください。",
    'zh': "请求处理超时（8秒），请重试。",
}


class ChatEndpointView(APIView):
    """
    Endpoint gửi tin nhắn trò chuyện với Trợ lý AI (POST /api/chat/).
    Yêu cầu: JWT Authentication.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = ChatRequestSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors,
                "message": next(iter(serializer.errors.values()))[0] if serializer.errors else _("Invalid data.")
            }, status=status.HTTP_400_BAD_REQUEST)

        message = serializer.validated_data['message']
        conv_id = serializer.validated_data.get('conversation_id')

        # 1. Xác định hoặc tạo Conversation
        if conv_id:
            try:
                conversation = Conversation.objects.get(id=conv_id)
            except Conversation.DoesNotExist:
                return Response({
                    "status": "error",
                    "message": _("Conversation session not found.")
                }, status=status.HTTP_404_NOT_FOUND)

            # Ràng buộc bảo mật: không cho phép gửi tin vào hội thoại của người khác
            if conversation.user != request.user:
                return Response({
                    "status": "error",
                    "message": _("You do not have permission to send messages to this conversation.")
                }, status=status.HTTP_403_FORBIDDEN)
        else:
            conversation = Conversation.objects.create(user=request.user)

        # 2. Lưu bản ghi tin nhắn của user
        ChatMessage.objects.create(
            conversation=conversation,
            role='user',
            content=message
        )

        # 3. Xác định ngôn ngữ phản hồi theo thứ tự ưu tiên: payload > Accept-Language header > user.preferred_language
        req_lang = request.data.get('language')
        if not req_lang:
            header_lang = request.headers.get('Accept-Language', '')
            req_lang = header_lang.split(',')[0].split('-')[0].lower() if header_lang else ''

        if req_lang in ('vi', 'en', 'ru', 'ja', 'ko', 'zh'):
            user_lang = req_lang
            if request.user.preferred_language != user_lang:
                request.user.preferred_language = user_lang
                request.user.save(update_fields=['preferred_language'])
        else:
            user_lang = request.user.preferred_language or 'vi'

        # 4. Chạy Pipeline 4 bước (có quản lý timeout 8s)
        try:
            pipeline = ChatPipeline(user=request.user, message=message, conversation=conversation, lang_code=user_lang)
            result = pipeline.process()
        except LLMTimeoutException:
            timeout_msg = TIMEOUT_MESSAGES.get(user_lang, TIMEOUT_MESSAGES['en'])
            logger.error("[Chat API] 504 Gateway Timeout cho user #%s", request.user.id)
            return Response({
                "status": "error",
                "error_code": "GATEWAY_TIMEOUT",
                "message": timeout_msg
            }, status=status.HTTP_504_GATEWAY_TIMEOUT)

        # 4. Lưu bản ghi tin nhắn của assistant (đánh dấu needs_review nếu rơi vào Fallback)
        ChatMessage.objects.create(
            conversation=conversation,
            role='assistant',
            content=result['reply'],
            needs_review=result['needs_review']
        )

        # 5. Kích hoạt sinh tóm tắt bất đồng bộ nếu đạt chu kỳ 5 tin nhắn
        msg_count = conversation.messages.count()
        if msg_count >= 2 and (msg_count % 5 == 0 or not conversation.summary):
            trigger_async_summary_generation(conversation.id)

        # 6. Trả về Response 200
        return Response({
            "conversation_id": conversation.id,
            "reply": result['reply'],
            "suggested_services": result['suggested_services']
        }, status=status.HTTP_200_OK)


class ChatHistoryListView(APIView):
    """
    Lấy danh sách các phiên hội thoại của user hiện tại (GET /api/chat/history/).
    Sắp xếp theo created_at giảm dần, kèm trường summary.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        conversations = Conversation.objects.filter(user=request.user).order_by('-created_at')
        serializer = ConversationListSerializer(conversations, many=True)
        return Response({
            "status": "success",
            "data": serializer.data
        }, status=status.HTTP_200_OK)


class ChatHistoryDetailView(APIView):
    """
    Quản lý chi tiết 1 phiên hội thoại:
    - GET: Lấy toàn bộ tin nhắn (chỉ chủ sở hữu).
    - DELETE: Xóa phiên hội thoại và các tin nhắn liên quan (chỉ chủ sở hữu).
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, conversation_id):
        try:
            conversation = Conversation.objects.prefetch_related('messages').get(id=conversation_id)
        except Conversation.DoesNotExist:
            return Response({
                "status": "error",
                "message": _("Conversation session not found.")
            }, status=status.HTTP_404_NOT_FOUND)

        if conversation.user != request.user:
            return Response({
                "status": "error",
                "message": _("You do not have permission to view this conversation.")
            }, status=status.HTTP_403_FORBIDDEN)

        serializer = ConversationDetailSerializer(conversation)
        return Response({
            "status": "success",
            "data": serializer.data
        }, status=status.HTTP_200_OK)

    def delete(self, request, conversation_id):
        try:
            conversation = Conversation.objects.get(id=conversation_id)
        except Conversation.DoesNotExist:
            return Response({
                "status": "error",
                "message": _("Conversation session not found.")
            }, status=status.HTTP_404_NOT_FOUND)

        if conversation.user != request.user:
            return Response({
                "status": "error",
                "message": _("You do not have permission to delete this conversation.")
            }, status=status.HTTP_403_FORBIDDEN)

        conversation.delete()
        return Response({
            "status": "success",
            "message": _("Conversation deleted successfully.")
        }, status=status.HTTP_200_OK)


class ChatHistorySummaryView(APIView):
    """
    Sinh hoặc cập nhật tóm tắt cho phiên hội thoại theo Prompt 7 (POST /api/chat/history/{conversation_id}/summary/).
    Chỉ cho phép người sở hữu phiên hội thoại thực hiện.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, conversation_id):
        try:
            conversation = Conversation.objects.prefetch_related('messages').get(id=conversation_id)
        except Conversation.DoesNotExist:
            return Response({
                "status": "error",
                "message": _("Conversation session not found.")
            }, status=status.HTTP_404_NOT_FOUND)

        if conversation.user != request.user:
            return Response({
                "status": "error",
                "message": _("You do not have permission to access this conversation.")
            }, status=status.HTTP_403_FORBIDDEN)

        summary = generate_conversation_summary(conversation)
        return Response({
            "status": "success",
            "conversation_id": conversation.id,
            "summary": conversation.summary or summary or ""
        }, status=status.HTTP_200_OK)
