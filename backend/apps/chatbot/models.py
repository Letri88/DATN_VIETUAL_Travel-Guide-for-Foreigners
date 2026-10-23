"""
Mô hình lưu trữ hội thoại và tri thức RAG Chatbot (quan hệ trong PostgreSQL).
Vector embeddings được quản lý riêng trong Chroma DB, chỉ lưu embedding_id tham chiếu.
"""
from django.db import models
from apps.users.models import User


class Conversation(models.Model):
    """
    Phiên trò chuyện giữa người dùng và Trợ lý AI Vietual.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='conversations',
        verbose_name="Người dùng"
    )
    summary = models.TextField(blank=True, null=True, verbose_name="Tóm tắt nội dung hội thoại")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian bắt đầu")

    class Meta:
        verbose_name = "Phiên hội thoại AI"
        verbose_name_plural = "Danh sách phiên hội thoại AI"

    def __str__(self):
        return f"Conversation #{self.id} - {self.user.username}"


class ChatRoleEnum(models.TextChoices):
    USER = 'user', 'Người dùng (User)'
    ASSISTANT = 'assistant', 'Trợ lý AI (Assistant)'


class ChatMessage(models.Model):
    """
    Tin nhắn chi tiết trong từng phiên hội thoại.
    """
    conversation = models.ForeignKey(
        Conversation,
        on_delete=models.CASCADE,
        related_name='messages',
        verbose_name="Phiên hội thoại"
    )
    role = models.CharField(
        max_length=15,
        choices=ChatRoleEnum.choices,
        verbose_name="Vai trò gửi tin"
    )
    content = models.TextField(verbose_name="Nội dung tin nhắn")
    needs_review = models.BooleanField(
        default=False,
        verbose_name="Cần chuyên viên rà soát kiểm tra"
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian gửi")

    class Meta:
        verbose_name = "Tin nhắn hội thoại"
        verbose_name_plural = "Danh sách tin nhắn hội thoại"
        indexes = [
            models.Index(fields=['conversation', 'created_at'], name='idx_chat_msg_conv_created'),
            models.Index(fields=['needs_review', '-created_at'], name='idx_chat_msg_needs_rev'),
        ]

    def __str__(self):
        return f"[{self.get_role_display()}] {self.content[:40]}..."


class FAQTopicEnum(models.TextChoices):
    VISA = 'visa', 'Thị thực & Xuất nhập cảnh (Visa)'
    TAM_TRU = 'tam_tru', 'Đăng ký tạm trú & Cư trú (Tạm trú)'
    LUAT_DOISONG = 'luat_doisong', 'Pháp luật & Đời sống (Giao thông, Bằng lái, Ngân hàng, Lao động)'


class FAQEntry(models.Model):
    """
    Cơ sở dữ liệu tri thức FAQ phục vụ tra cứu và RAG.
    Vector DB (Chroma) được quản lý riêng, chỉ lưu embedding_id làm khóa tham chiếu.
    """
    topic = models.CharField(
        max_length=20,
        choices=FAQTopicEnum.choices,
        verbose_name="Chủ đề hỏi đáp"
    )
    content = models.TextField(verbose_name="Nội dung câu hỏi và trả lời chuẩn hóa")
    language = models.CharField(
        max_length=10,
        default='en',
        verbose_name="Mã ngôn ngữ (vi, en, ko, ja, zh)"
    )
    embedding_id = models.CharField(
        max_length=255,
        blank=True,
        null=True,
        help_text="ID tham chiếu tới vector tương ứng trong Chroma DB ngoài",
        verbose_name="Vector DB Reference ID"
    )
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name='faq_entries',
        verbose_name="Người tạo / Biên soạn"
    )
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Cập nhật lần cuối")

    class Meta:
        verbose_name = "Mục tri thức FAQ / RAG"
        verbose_name_plural = "Cơ sở tri thức FAQ / RAG"

    def __str__(self):
        return f"FAQ [{self.get_topic_display()}] ({self.language}) - {self.content[:50]}..."
