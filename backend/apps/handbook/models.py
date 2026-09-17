from django.db import models
from apps.core.models import TimeStampedModel


class Category(TimeStampedModel):
    """
    Danh mục cẩm nang (VD: Visa & Pháp lý, Ẩm thực, Giao thông, Nhà ở, Khẩn cấp).
    Hỗ trợ đa ngôn ngữ thông qua modeltranslation (name, description).
    """
    name = models.CharField(max_length=150, verbose_name="Tên danh mục")
    slug = models.SlugField(max_length=150, unique=True, verbose_name="Slug")
    icon = models.CharField(max_length=50, blank=True, default="compass", verbose_name="Icon name (Lucide/Heroicons)")
    description = models.TextField(blank=True, verbose_name="Mô tả danh mục")
    order = models.PositiveIntegerField(default=0, verbose_name="Thứ tự sắp xếp")

    class Meta:
        verbose_name = "Danh mục"
        verbose_name_plural = "Danh sách danh mục"
        ordering = ['order', 'id']

    def __str__(self):
        return self.name


class Article(TimeStampedModel):
    """
    Bài viết cẩm nang chi tiết.
    Hỗ trợ đa ngôn ngữ thông qua modeltranslation (title, summary, content).
    """
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name='articles', verbose_name="Danh mục")
    title = models.CharField(max_length=255, verbose_name="Tiêu đề bài viết")
    slug = models.SlugField(max_length=255, unique=True, verbose_name="Slug")
    summary = models.TextField(blank=True, verbose_name="Tóm tắt ngắn")
    content = models.TextField(verbose_name="Nội dung chi tiết (Markdown/HTML)")
    thumbnail = models.ImageField(upload_to='handbook/thumbnails/', blank=True, null=True, verbose_name="Ảnh đại diện")
    views_count = models.PositiveIntegerField(default=0, verbose_name="Lượt xem")
    is_featured = models.BooleanField(default=False, verbose_name="Bài viết nổi bật")
    is_published = models.BooleanField(default=True, verbose_name="Xuất bản")

    class Meta:
        verbose_name = "Bài viết cẩm nang"
        verbose_name_plural = "Danh sách bài viết cẩm nang"
        ordering = ['-created_at']

    def __str__(self):
        return self.title


class EmergencyContact(TimeStampedModel):
    """
    Số điện thoại và địa chỉ liên hệ khẩn cấp (Cứu thương, Công an, Cứu hỏa, Đại sứ quán).
    """
    EMERGENCY_TYPES = [
        ('police', 'Công an / Cảnh sát (113)'),
        ('fire', 'Cứu hỏa (114)'),
        ('medical', 'Cấp cứu y tế (115)'),
        ('embassy', 'Đại sứ quán / Lãnh sự quán'),
        ('helpline', 'Đường dây trợ giúp du lịch'),
    ]

    title = models.CharField(max_length=200, verbose_name="Tên dịch vụ / Cơ quan")
    contact_type = models.CharField(max_length=20, choices=EMERGENCY_TYPES, default='police', verbose_name="Loại khẩn cấp")
    phone_number = models.CharField(max_length=50, verbose_name="Số điện thoại")
    address = models.CharField(max_length=255, blank=True, verbose_name="Địa chỉ")
    description = models.TextField(blank=True, verbose_name="Ghi chú / Hướng dẫn liên hệ")
    city = models.CharField(max_length=100, default="Toàn quốc", verbose_name="Thành phố / Khu vực")

    class Meta:
        verbose_name = "Liên hệ khẩn cấp"
        verbose_name_plural = "Danh sách liên hệ khẩn cấp"

    def __str__(self):
        return f"{self.title} - {self.phone_number}"
