"""
Mô hình Video Feed ngắn quảng bá dịch vụ từ Nhà cung cấp kèm lượt Thích (Like) và Lượt xem (View).
"""
from django.db import models
from apps.users.models import User, ProviderProfile
from apps.services.models import Service


class VideoStatusEnum(models.TextChoices):
    PENDING_REVIEW = 'pending_review', 'Chờ duyệt'
    PUBLISHED = 'published', 'Đã xuất bản'
    REJECTED = 'rejected', 'Bị từ chối'


class ProviderVideo(models.Model):
    """
    Video ngắn do nhà cung cấp đăng tải để quảng bá dịch vụ hoặc trải nghiệm.
    """
    provider = models.ForeignKey(
        ProviderProfile,
        on_delete=models.CASCADE,
        related_name='videos',
        verbose_name="Nhà cung cấp"
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name='videos',
        verbose_name="Dịch vụ liên kết (nếu có)"
    )
    video_url = models.CharField(max_length=500, verbose_name="Đường dẫn Video URL")
    thumbnail_url = models.CharField(max_length=500, blank=True, null=True, verbose_name="Ảnh đại diện Video")
    caption = models.TextField(blank=True, null=True, verbose_name="Nội dung chú thích / Caption")
    duration_seconds = models.PositiveIntegerField(verbose_name="Thời lượng video (giây)")
    status = models.CharField(
        max_length=20,
        choices=VideoStatusEnum.choices,
        default=VideoStatusEnum.PENDING_REVIEW,
        verbose_name="Trạng thái kiểm duyệt"
    )
    view_count = models.BigIntegerField(default=0, verbose_name="Lượt xem")
    like_count = models.BigIntegerField(default=0, verbose_name="Lượt thích")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày đăng")

    class Meta:
        verbose_name = "Video Nhà cung cấp"
        verbose_name_plural = "Danh sách Video Nhà cung cấp"
        ordering = ['-created_at']

    def __str__(self):
        return f"Video #{self.id} by {self.provider.business_name} ({self.get_status_display()})"


class VideoLike(models.Model):
    """
    Ghi nhận tương tác Thích (Like) video của người dùng.
    """
    video = models.ForeignKey(
        ProviderVideo,
        on_delete=models.CASCADE,
        related_name='likes',
        verbose_name="Video"
    )
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='video_likes',
        verbose_name="Người thích"
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian thích")

    class Meta:
        verbose_name = "Lượt thích Video"
        verbose_name_plural = "Danh sách lượt thích Video"
        constraints = [
            models.UniqueConstraint(
                fields=['video', 'user'],
                name='unique_video_user_like'
            )
        ]

    def __str__(self):
        return f"{self.user.username} liked Video #{self.video_id}"


class VideoView(models.Model):
    """
    Ghi nhận nhật ký lượt xem video (hỗ trợ cả người dùng ẩn danh hoặc đã đăng nhập).
    """
    video = models.ForeignKey(
        ProviderVideo,
        on_delete=models.CASCADE,
        related_name='views',
        verbose_name="Video"
    )
    user = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name='video_views',
        verbose_name="Người xem (nếu đã đăng nhập)"
    )
    viewed_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian xem")

    class Meta:
        verbose_name = "Lượt xem Video"
        verbose_name_plural = "Danh sách lượt xem Video"

    def __str__(self):
        return f"View for Video #{self.video_id} at {self.viewed_at}"
