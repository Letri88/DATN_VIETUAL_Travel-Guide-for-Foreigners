"""
Mô hình quản lý dịch vụ đa hình (Class Table Inheritance).
Bao gồm: Bảng cha Service, TourDetail, TourDeparture, ListingDetail, ServiceMedia.
"""
from django.db import models
from apps.users.models import ProviderProfile
from apps.common.models import Category, Region


class ServiceType(models.TextChoices):
    TOUR = 'tour', 'Tour du lịch'
    HOUSE = 'house', 'Nhà ở & Căn hộ'
    VEHICLE = 'vehicle', 'Phương tiện di chuyển'
    SIM = 'sim', 'SIM & Viễn thông'
    JOB = 'job', 'Việc làm'


class ServiceStatus(models.TextChoices):
    PENDING_REVIEW = 'pending_review', 'Chờ duyệt'
    PUBLISHED = 'published', 'Đã xuất bản'
    REJECTED = 'rejected', 'Bị từ chối'
    HIDDEN = 'hidden', 'Tạm ẩn'


class Service(models.Model):
    """
    Bảng cha chứa thông tin dùng chung cho mọi loại hình dịch vụ.
    """
    provider = models.ForeignKey(
        ProviderProfile,
        on_delete=models.CASCADE,
        related_name='services',
        verbose_name="Nhà cung cấp"
    )
    category = models.ForeignKey(
        Category,
        on_delete=models.PROTECT,
        related_name='services',
        verbose_name="Danh mục"
    )
    region = models.ForeignKey(
        Region,
        on_delete=models.PROTECT,
        related_name='services',
        verbose_name="Khu vực"
    )
    service_type = models.CharField(
        max_length=20,
        choices=ServiceType.choices,
        verbose_name="Phân loại dịch vụ"
    )
    title = models.CharField(max_length=255, verbose_name="Tiêu đề dịch vụ")
    description = models.TextField(verbose_name="Mô tả chi tiết")
    price = models.DecimalField(max_digits=12, decimal_places=2, verbose_name="Giá niêm yết (VND)")
    status = models.CharField(
        max_length=20,
        choices=ServiceStatus.choices,
        default=ServiceStatus.PENDING_REVIEW,
        verbose_name="Trạng thái kiểm duyệt"
    )
    rejection_reason = models.TextField(
        blank=True,
        null=True,
        verbose_name="Lý do từ chối kiểm duyệt"
    )
    reviewed_by = models.ForeignKey(
        'users.User',
        on_delete=models.SET_NULL,
        blank=True,
        null=True,
        related_name='reviewed_services',
        verbose_name="Admin kiểm duyệt"
    )
    reviewed_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời điểm kiểm duyệt"
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày tạo")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Ngày cập nhật")

    class Meta:
        verbose_name = "Dịch vụ"
        verbose_name_plural = "Danh sách dịch vụ"
        indexes = [
            models.Index(fields=['status', 'service_type', 'region'], name='idx_service_stat_type_reg'),
        ]

    def __str__(self):
        return f"[{self.get_service_type_display()}] {self.title}"


class TourPickupType(models.TextChoices):
    MEETING_POINT = 'meeting_point', 'Đón tập trung tại điểm hẹn'
    CUSTOMER_LOCATION = 'customer_location', 'Đón khách tận nơi (theo địa chỉ khách cung cấp)'


class TourCancellationPolicyTier(models.TextChoices):
    FLEXIBLE = 'flexible', 'Linh hoạt (Trước >= 2 ngày hoàn 100%, 1 ngày hoàn 80%)'
    MODERATE = 'moderate', 'Tiêu chuẩn (Trước >= 5 ngày hoàn 100%, 2-4 ngày hoàn 80%)'
    STRICT = 'strict', 'Nghiêm ngặt (Trước >= 14 ngày hoàn 100%, 7-13 ngày hoàn 50%)'


class TourDetail(models.Model):
    """
    Chi tiết dành riêng cho dịch vụ Tour (chỉ khi service_type=tour).
    """
    service = models.OneToOneField(
        Service,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name='tour_detail',
        verbose_name="Dịch vụ gốc"
    )
    tour_category = models.CharField(
        max_length=100,
        blank=True,
        default='Văn hóa & Khám phá',
        verbose_name="Loại tour (Nghỉ dưỡng, Mạo hiểm, Văn hóa, Sinh thái...)"
    )
    duration_days = models.PositiveIntegerField(default=1, verbose_name="Thời lượng: Số ngày")
    duration_nights = models.PositiveIntegerField(default=0, verbose_name="Thời lượng: Số đêm")
    child_price = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Giá vé trẻ em riêng biệt (VND)"
    )
    pickup_type = models.CharField(
        max_length=30,
        choices=TourPickupType.choices,
        default=TourPickupType.MEETING_POINT,
        verbose_name="Hình thức đón khách"
    )
    meeting_point_address = models.CharField(
        max_length=500,
        blank=True,
        default='',
        verbose_name="Địa chỉ điểm hẹn tập trung (dùng cho chỉ đường Google Maps)"
    )
    cancellation_policy_tier = models.CharField(
        max_length=20,
        choices=TourCancellationPolicyTier.choices,
        default=TourCancellationPolicyTier.MODERATE,
        verbose_name="Gói chính sách hoàn hủy chuẩn Sàn"
    )
    refund_policy = models.TextField(
        blank=True,
        default='Hoàn tiền 100% nếu hủy trước ngày khởi hành 5 ngày; Hoàn tiền 80% nếu hủy trước 2-4 ngày; Không hoàn tiền nếu hủy dưới 48h trước khi khởi hành.',
        verbose_name="Chính sách hoàn tiền & hủy tour"
    )
    is_active_visibility = models.BooleanField(
        default=True,
        verbose_name="Trạng thái hoạt động (True: Hoạt động mở bán, False: Tạm ẩn)"
    )
    itinerary = models.JSONField(default=list, verbose_name="Lịch trình chi tiết (JSON)")
    max_seats_per_departure = models.PositiveIntegerField(verbose_name="Số chỗ tối đa mỗi chuyến")

    class Meta:
        verbose_name = "Chi tiết Tour"
        verbose_name_plural = "Danh sách chi tiết Tour"

    def __str__(self):
        return f"Lịch trình Tour: {self.service.title} ({self.duration_days}N{self.duration_nights}Đ)"

    @property
    def duration_display(self):
        if self.duration_days <= 1 and self.duration_nights == 0:
            return "1 Ngày (Đi về trong ngày)"
        return f"{self.duration_days} Ngày {self.duration_nights} Đêm"


class TourDeparture(models.Model):
    """
    Lịch khởi hành và số lượng chỗ còn trống cho từng chuyến Tour.
    """
    tour_detail = models.ForeignKey(
        TourDetail,
        on_delete=models.CASCADE,
        related_name='departures',
        verbose_name="Thông tin Tour"
    )
    departure_date = models.DateField(verbose_name="Ngày khởi hành")
    seats_available = models.IntegerField(verbose_name="Số chỗ còn trống")

    class Meta:
        verbose_name = "Lịch khởi hành Tour"
        verbose_name_plural = "Danh sách lịch khởi hành Tour"
        indexes = [
            models.Index(fields=['departure_date'], name='idx_tour_dep_date'),
        ]
        constraints = [
            models.CheckConstraint(condition=models.Q(seats_available__gte=0),
                name='check_tour_departure_seats_available_gte_0'
            )
        ]

    def __str__(self):
        return f"{self.tour_detail.service.title} - Khởi hành {self.departure_date} (Còn {self.seats_available} chỗ)"


class ListingDetail(models.Model):
    """
    Chi tiết dành cho các dịch vụ dạng tin đăng (House, Vehicle, SIM, Job).

    GHI CHÚ KIẾN TRÚC:
    Việc gán Vehicle vào ListingDetail chỉ là triển khai tạm thời ở mức tối giản;
    khi mở rộng đầy đủ, Vehicle cần tách thành mô hình Bookable riêng theo khoảng ngày
    (VehicleUnit + VehicleBooking với kiểm tra overlap), không dùng chung TourDeparture.
    """
    service = models.OneToOneField(
        Service,
        on_delete=models.CASCADE,
        primary_key=True,
        related_name='listing_detail',
        verbose_name="Dịch vụ gốc"
    )
    area_sqm = models.DecimalField(
        max_digits=8,
        decimal_places=2,
        blank=True,
        null=True,
        verbose_name="Diện tích (m2) - Chỉ áp dụng cho House"
    )
    min_lease_months = models.PositiveIntegerField(
        blank=True,
        null=True,
        verbose_name="Thời hạn thuê tối thiểu (tháng) - Chỉ áp dụng cho House"
    )
    deposit_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        blank=True,
        null=True,
        verbose_name="Tiền đặt cọc giữ chỗ (VND)"
    )
    extra_attributes = models.JSONField(
        blank=True,
        null=True,
        verbose_name="Thuộc tính mở rộng bổ sung (JSON)"
    )

    class Meta:
        verbose_name = "Chi tiết Tin đăng"
        verbose_name_plural = "Danh sách chi tiết Tin đăng"

    def __str__(self):
        return f"Chi tiết tin đăng: {self.service.title}"


class MediaTypeEnum(models.TextChoices):
    IMAGE = 'image', 'Hình ảnh'
    VIDEO = 'video', 'Video'


class ServiceMedia(models.Model):
    """
    Đa phương tiện (hình ảnh/video) đính kèm cho dịch vụ.
    """
    service = models.ForeignKey(
        Service,
        on_delete=models.CASCADE,
        related_name='media_files',
        verbose_name="Dịch vụ"
    )
    media_type = models.CharField(
        max_length=10,
        choices=MediaTypeEnum.choices,
        verbose_name="Loại đa phương tiện"
    )
    file_url = models.CharField(max_length=500, verbose_name="Đường dẫn tệp / URL")
    thumbnail_url = models.CharField(max_length=500, blank=True, null=True, verbose_name="Ảnh thu nhỏ (Thumbnail)")
    duration_seconds = models.PositiveIntegerField(blank=True, null=True, verbose_name="Thời lượng video (giây)")
    order_index = models.IntegerField(default=0, verbose_name="Thứ tự hiển thị")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày tải lên")

    class Meta:
        verbose_name = "Tệp đa phương tiện dịch vụ"
        verbose_name_plural = "Danh sách đa phương tiện dịch vụ"
        indexes = [
            models.Index(fields=['service', 'order_index'], name='idx_service_media_order'),
        ]
        ordering = ['order_index', 'id']

    def __str__(self):
        return f"Media [{self.get_media_type_display()}] - {self.service.title}"
