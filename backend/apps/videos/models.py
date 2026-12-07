"""
Mô hình Video ngắn quảng bá (Reels / Shorts) từ Quản trị viên & Nhà cung cấp kèm lượt Thích (Like) và Lượt xem (View).
"""
from django.db import models
from apps.users.models import User, ProviderProfile
from apps.services.models import Service


class VideoStatusEnum(models.TextChoices):
    PENDING_REVIEW = 'pending_review', 'Chờ duyệt'
    PUBLISHED = 'published', 'Đã xuất bản'
    REJECTED = 'rejected', 'Bị từ chối'


class VideoCategoryEnum(models.TextChoices):
    FOOD = 'food', 'Ẩm thực bản địa'
    TOUR = 'tour', 'Điểm đến & Tour'
    STAY = 'stay', 'Không gian Lưu trú'
    CULTURE = 'culture', 'Văn hóa & Đời sống'
    TIPS = 'tips', 'Mẹo du lịch Việt Nam'


class ProviderVideo(models.Model):
    """
    Video ngắn do Admin hoặc Nhà cung cấp đăng tải để quảng bá ẩm thực, điểm đến và dịch vụ.
    """
    provider = models.ForeignKey(
        ProviderProfile,
        on_delete=models.CASCADE,
        blank=True,
        null=True,
        related_name='videos',
        verbose_name="Nhà cung cấp"
    )
    author = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name='authored_videos',
        verbose_name="Người đăng"
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name='videos',
        verbose_name="Dịch vụ liên kết (nếu có)"
    )
    title = models.CharField(max_length=255, blank=True, default='', verbose_name="Tiêu đề video")
    category = models.CharField(
        max_length=30,
        choices=VideoCategoryEnum.choices,
        default=VideoCategoryEnum.TOUR,
        verbose_name="Chuyên mục video"
    )
    video_file = models.FileField(upload_to='videos/uploads/%Y/%m/', blank=True, null=True, verbose_name="Tệp Video tải lên")
    video_url = models.CharField(max_length=500, blank=True, default='', verbose_name="Đường dẫn Video URL")
    thumbnail_file = models.ImageField(upload_to='videos/thumbnails/%Y/%m/', blank=True, null=True, verbose_name="Ảnh đại diện tải lên")
    thumbnail_url = models.CharField(max_length=500, blank=True, null=True, verbose_name="Ảnh đại diện URL")
    caption = models.TextField(blank=True, null=True, verbose_name="Nội dung chú thích / Caption")
    location_name = models.CharField(max_length=200, blank=True, default='', verbose_name="Tên địa điểm")
    google_maps_url = models.CharField(max_length=500, blank=True, default='', verbose_name="Link chỉ đường Google Maps")
    duration_seconds = models.PositiveIntegerField(default=30, verbose_name="Thời lượng video (giây)")
    is_featured = models.BooleanField(default=False, verbose_name="Video nổi bật")
    status = models.CharField(
        max_length=20,
        choices=VideoStatusEnum.choices,
        default=VideoStatusEnum.PENDING_REVIEW,
        verbose_name="Trạng thái kiểm duyệt"
    )
    rejection_reason = models.TextField(blank=True, default='', verbose_name="Lý do từ chối")
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name='reviewed_videos',
        verbose_name="Người kiểm duyệt"
    )
    reviewed_at = models.DateTimeField(blank=True, null=True, verbose_name="Thời gian kiểm duyệt")
    view_count = models.BigIntegerField(default=0, verbose_name="Lượt xem")
    like_count = models.BigIntegerField(default=0, verbose_name="Lượt thích")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày đăng")

    class Meta:
        verbose_name = "Video Quảng bá"
        verbose_name_plural = "Danh sách Video Quảng bá"
        ordering = ['-is_featured', '-created_at']

    def __str__(self):
        owner = self.provider.business_name if self.provider else "Vietual Editorial"
        return f"Video #{self.id} - {self.title or owner} ({self.get_status_display()})"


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
