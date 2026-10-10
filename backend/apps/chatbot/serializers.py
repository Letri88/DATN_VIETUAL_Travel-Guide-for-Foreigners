"""
Serializers cho API Chatbot và Lịch sử hội thoại.
"""
from rest_framework import serializers
from apps.chatbot.models import Conversation, ChatMessage


class ChatRequestSerializer(serializers.Serializer):
    """
    Serializer tiếp nhận tin nhắn từ người dùng (POST /api/chat/).
    Ràng buộc:
    - Bắt buộc có message, không được chỉ chứa khoảng trắng.
    - Giới hạn tối đa 1000 ký tự.
    - conversation_id tùy chọn.
    """
    message = serializers.CharField(required=True)
    conversation_id = serializers.IntegerField(required=False, allow_null=True)

    def validate_message(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError("Nội dung tin nhắn không được để trống.")
        if len(value) > 1000:
            raise serializers.ValidationError("Nội dung tin nhắn không được vượt quá 1000 ký tự.")
        return value.strip()


class SuggestedServiceSerializer(serializers.Serializer):
    id = serializers.IntegerField()
    title = serializers.CharField()
    price = serializers.FloatField()
    thumbnail_url = serializers.CharField(allow_blank=True, allow_null=True)


class ChatResponseSerializer(serializers.Serializer):
    conversation_id = serializers.IntegerField()
    reply = serializers.CharField()
    suggested_services = SuggestedServiceSerializer(many=True, default=list)


class ChatMessageSerializer(serializers.ModelSerializer):
    class Meta:
        model = ChatMessage
        fields = ['id', 'role', 'content', 'needs_review', 'created_at']


class ConversationListSerializer(serializers.ModelSerializer):
    class Meta:
        model = Conversation
        fields = ['id', 'summary', 'created_at']


class ConversationDetailSerializer(serializers.ModelSerializer):
    conversation_id = serializers.IntegerField(source='id')
    messages = ChatMessageSerializer(many=True, read_only=True)

    class Meta:
        model = Conversation
        fields = ['conversation_id', 'summary', 'created_at', 'messages']
