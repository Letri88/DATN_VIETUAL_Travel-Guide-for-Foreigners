from django.conf import settings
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


class ArticleApprovalStatus(models.TextChoices):
    PENDING_REVIEW = 'pending_review', 'Chờ Admin duyệt'
    APPROVED = 'approved', 'Đã duyệt'
    REJECTED = 'rejected', 'Bị từ chối'


class Article(TimeStampedModel):
    """
    Bài viết cẩm nang chi tiết.
    Hỗ trợ đa ngôn ngữ thông qua modeltranslation (title, summary, content).
    """
    category = models.ForeignKey(Category, on_delete=models.CASCADE, related_name='articles', verbose_name="Danh mục")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='handbook_articles',
        verbose_name="Tác giả"
    )
    title = models.CharField(max_length=255, verbose_name="Tiêu đề bài viết")
    slug = models.SlugField(max_length=255, unique=True, verbose_name="Slug")
    summary = models.TextField(blank=True, verbose_name="Tóm tắt ngắn")
    content = models.TextField(verbose_name="Nội dung chi tiết (Markdown/HTML)")
    thumbnail = models.ImageField(upload_to='handbook/thumbnails/', blank=True, null=True, verbose_name="Ảnh đại diện")
    views_count = models.PositiveIntegerField(default=0, verbose_name="Lượt xem")
    is_featured = models.BooleanField(default=False, verbose_name="Bài viết nổi bật")
    is_published = models.BooleanField(default=True, verbose_name="Xuất bản")
    approval_status = models.CharField(
        max_length=20,
        choices=ArticleApprovalStatus.choices,
        default=ArticleApprovalStatus.APPROVED,
        verbose_name="Trạng thái duyệt"
    )
    rejection_reason = models.TextField(blank=True, default='', verbose_name="Lý do từ chối")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_handbook_articles',
        verbose_name="Người kiểm duyệt"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời gian kiểm duyệt")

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


class FoodCategoryEnum(models.TextChoices):
    STREET_FOOD = 'street_food', 'Ẩm thực đường phố'
    LOCAL_SPECIALTY = 'local_specialty', 'Đặc sản bản địa'
    HIDDEN_CAFE = 'hidden_cafe', 'Cà phê ẩn mình'
    SEAFOOD = 'seafood', 'Hải sản tươi sống'
    NIGHT_MARKET = 'night_market', 'Chợ đêm & Ăn vặt'
    VEGAN = 'vegan', 'Chay & Healthy'


class FoodSpot(TimeStampedModel):
    """
    Địa điểm ăn uống xác thực cho Bản đồ nhiệt Ẩm thực (Food Heatmap) & Chỉ đường Google Maps.
    """
    name = models.CharField(max_length=200, verbose_name="Tên quán / Địa điểm")
    slug = models.SlugField(max_length=220, unique=True, verbose_name="Slug")
    city = models.CharField(max_length=100, default="Đà Nẵng", verbose_name="Thành phố / Khu vực")
    food_category = models.CharField(
        max_length=30,
        choices=FoodCategoryEnum.choices,
        default=FoodCategoryEnum.STREET_FOOD,
        verbose_name="Phân loại ẩm thực"
    )
    specialty_dish = models.CharField(max_length=200, blank=True, default='', verbose_name="Món đặc trưng")
    description = models.TextField(blank=True, default='', verbose_name="Mô tả trải nghiệm")
    address = models.CharField(max_length=300, verbose_name="Địa chỉ chi tiết")
    latitude = models.FloatField(verbose_name="Vĩ độ (Lat)")
    longitude = models.FloatField(verbose_name="Kinh độ (Lng)")
    google_maps_url = models.CharField(max_length=500, blank=True, default='', verbose_name="Link Google Maps")
    price_range = models.CharField(max_length=100, blank=True, default='35.000đ - 85.000đ', verbose_name="Khoảng giá")
    opening_hours = models.CharField(max_length=100, blank=True, default='07:00 - 22:00', verbose_name="Giờ mở cửa")
    thumbnail = models.ImageField(upload_to='handbook/food_spots/', blank=True, null=True, verbose_name="Ảnh tải lên")
    thumbnail_url_ext = models.CharField(max_length=500, blank=True, default='', verbose_name="Ảnh URL ngoài")
    base_heat_score = models.PositiveIntegerField(default=80, verbose_name="Điểm nhiệt cơ sở (1-100)")
    views_count = models.PositiveIntegerField(default=0, verbose_name="Lượt xem")
    directions_clicks = models.PositiveIntegerField(default=0, verbose_name="Lượt bấm chỉ đường")
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='food_spots',
        verbose_name="Người đóng góp"
    )
    approval_status = models.CharField(
        max_length=20,
        choices=ArticleApprovalStatus.choices,
        default=ArticleApprovalStatus.APPROVED,
        verbose_name="Trạng thái duyệt"
    )
    is_published = models.BooleanField(default=True, verbose_name="Hiển thị công khai")
    rejection_reason = models.TextField(blank=True, default='', verbose_name="Lý do từ chối")
    reviewed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_food_spots',
        verbose_name="Người kiểm duyệt"
    )
    reviewed_at = models.DateTimeField(null=True, blank=True, verbose_name="Thời gian kiểm duyệt")

    class Meta:
        verbose_name = "Địa điểm ăn uống"
        verbose_name_plural = "Danh sách địa điểm ăn uống"
        ordering = ['-base_heat_score', '-directions_clicks', '-created_at']

    def __str__(self):
        return f"{self.name} ({self.city})"
