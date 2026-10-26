"""
Mô hình quản lý giao dịch & tương tác: Booking, ContactRequest, Review, Complaint, Notification.
"""
from django.db import models
from apps.users.models import User
from apps.services.models import Service, TourDeparture


class BookingStatus(models.TextChoices):
    PENDING = 'pending', 'Chờ xác nhận'
    AWAITING_PAYMENT = 'awaiting_payment', 'Chờ thanh toán'
    CONFIRMED = 'confirmed', 'Đã xác nhận'
    COMPLETED = 'completed', 'Hoàn tất'
    CANCELLED = 'cancelled', 'Đã hủy'
    REFUNDED = 'refunded', 'Đã hoàn tiền'


class PayoutStatus(models.TextChoices):
    PENDING = 'pending', 'Chờ giải ngân'
    ELIGIBLE = 'eligible', 'Đủ điều kiện thanh toán'
    PAID = 'paid', 'Đã thanh toán cho Đối tác'
    REFUNDED = 'refunded', 'Đã hoàn tiền cho Khách'


class Booking(models.Model):
    """
    Đơn đặt chỗ Tour du lịch (Mô hình Escrow Sàn giữ tiền trung gian).
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='bookings',
        verbose_name="Khách hàng đặt chỗ"
    )
    tour_departure = models.ForeignKey(
        TourDeparture,
        on_delete=models.PROTECT,
        related_name='bookings',
        verbose_name="Chuyến khởi hành"
    )
    quantity = models.PositiveIntegerField(verbose_name="Số lượng vé / người")
    status = models.CharField(
        max_length=20,
        choices=BookingStatus.choices,
        default=BookingStatus.PENDING,
        verbose_name="Trạng thái đặt chỗ"
    )

    # -------------------------------------------------------------------------
    # Các trường tài chính & Mô hình trung gian giữ tiền (Escrow & Commission)
    # -------------------------------------------------------------------------
    total_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Tổng tiền khách thanh toán cho Sàn (VND)"
    )
    commission_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=0.10,
        verbose_name="Tỷ lệ hoa hồng sàn (mặc định 10%)"
    )
    commission_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Tiền hoa hồng sàn giữ lại (VND)"
    )
    provider_payout_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Tiền thực nhận của Provider sau khi trừ phí (VND)"
    )
    payout_status = models.CharField(
        max_length=20,
        choices=PayoutStatus.choices,
        default=PayoutStatus.PENDING,
        verbose_name="Trạng thái quyết toán cho Đối tác"
    )
    paid_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời điểm sàn xác nhận đã nhận tiền từ khách"
    )
    payout_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời điểm sàn chuyển tiền quyết toán cho Provider"
    )

    # Dấu mốc khách hàng báo đã chuyển tiền
    customer_transferred_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời điểm khách báo đã chuyển khoản ngân hàng"
    )

    # Xử lý khiếu nại / hoàn tiền (Refund)
    refunded_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời điểm sàn thực hiện hoàn tiền cho khách"
    )
    refund_reason = models.TextField(
        blank=True,
        default='',
        verbose_name="Lý do hoàn tiền khiếu nại / hủy tour"
    )

    booked_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian đặt")
    cancelled_at = models.DateTimeField(blank=True, null=True, verbose_name="Thời gian hủy")

    class Meta:
        verbose_name = "Đơn đặt Tour"
        verbose_name_plural = "Danh sách đơn đặt Tour"
        indexes = [
            models.Index(fields=['user', 'status'], name='idx_booking_user_status'),
        ]
        constraints = [
            models.CheckConstraint(condition=models.Q(quantity__gt=0),
                name='check_booking_quantity_gt_0'
            )
        ]

    def __str__(self):
        return f"Booking #{self.id} - {self.user.username} ({self.get_status_display()})"


class ContactRequestStatus(models.TextChoices):
    NEW = 'new', 'Mới tiếp nhận'
    RESPONDED = 'responded', 'Đã phản hồi'
    CONVERTED = 'converted', 'Đã chốt thành công'


class ContactRequest(models.Model):
    """
    Yêu cầu liên hệ và tư vấn dành cho House, Vehicle, SIM, Job.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='contact_requests',
        verbose_name="Khách hàng gửi yêu cầu"
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.CASCADE,
        related_name='contact_requests',
        verbose_name="Dịch vụ quan tâm"
    )
    message = models.TextField(verbose_name="Nội dung lời nhắn")
    status = models.CharField(
        max_length=20,
        choices=ContactRequestStatus.choices,
        default=ContactRequestStatus.NEW,
        verbose_name="Trạng thái yêu cầu"
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian gửi")

    class Meta:
        verbose_name = "Yêu cầu liên hệ"
        verbose_name_plural = "Danh sách yêu cầu liên hệ"
        indexes = [
            models.Index(fields=['user', 'status'], name='idx_contact_req_user_stat'),
        ]

    def __str__(self):
        return f"Contact #{self.id} - {self.user.username} -> {self.service.title}"


class ReviewContentType(models.TextChoices):
    BOOKING = 'booking', 'Đơn đặt Tour (Booking)'
    CONTACT_REQUEST = 'contact_request', 'Yêu cầu liên hệ (ContactRequest)'


class Review(models.Model):
    """
    Đánh giá và phản hồi của người dùng sau khi giao dịch hoặc liên hệ dịch vụ.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='reviews',
        verbose_name="Người đánh giá"
    )
    content_type = models.CharField(
        max_length=30,
        choices=ReviewContentType.choices,
        verbose_name="Loại giao dịch gốc"
    )
    object_id = models.BigIntegerField(verbose_name="ID của giao dịch tương ứng")
    rating = models.SmallIntegerField(verbose_name="Điểm đánh giá (1-5 sao)")
    comment = models.TextField(blank=True, null=True, verbose_name="Nội dung nhận xét")
    is_hidden = models.BooleanField(default=False, verbose_name="Ẩn đánh giá")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày đánh giá")

    class Meta:
        verbose_name = "Đánh giá dịch vụ"
        verbose_name_plural = "Danh sách đánh giá dịch vụ"
        constraints = [
            models.CheckConstraint(condition=models.Q(rating__gte=1, rating__lte=5),
                name='check_review_rating_1_to_5'
            ),
            models.UniqueConstraint(
                fields=['user', 'content_type', 'object_id'],
                name='unique_user_review_target'
            )
        ]

    def __str__(self):
        return f"Review by {self.user.username} ({self.rating} sao)"


class ComplaintTargetType(models.TextChoices):
    SERVICE = 'service', 'Dịch vụ'
    USER = 'user', 'Người dùng'
    REVIEW = 'review', 'Đánh giá'
    VIDEO = 'video', 'Video'


class ComplaintStatus(models.TextChoices):
    OPEN = 'open', 'Mới tạo'
    IN_PROGRESS = 'in_progress', 'Đang xử lý'
    RESOLVED = 'resolved', 'Đã giải quyết'


class Complaint(models.Model):
    """
    Khiếu nại và báo cáo vi phạm nội dung / chất lượng dịch vụ.
    """
    reporter = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='complaints',
        verbose_name="Người khiếu nại"
    )
    target_type = models.CharField(
        max_length=20,
        choices=ComplaintTargetType.choices,
        verbose_name="Đối tượng khiếu nại"
    )
    target_id = models.BigIntegerField(verbose_name="ID đối tượng bị khiếu nại")
    content = models.TextField(verbose_name="Nội dung khiếu nại")
    status = models.CharField(
        max_length=20,
        choices=ComplaintStatus.choices,
        default=ComplaintStatus.OPEN,
        verbose_name="Trạng thái xử lý"
    )
    admin_response = models.TextField(blank=True, null=True, verbose_name="Phản hồi từ quản trị viên")
    resolved_at = models.DateTimeField(blank=True, null=True, verbose_name="Thời gian giải quyết")

    class Meta:
        verbose_name = "Khiếu nại"
        verbose_name_plural = "Danh sách khiếu nại"

    def __str__(self):
        return f"Complaint #{self.id} by {self.reporter.username} [{self.get_status_display()}]"


class NotificationType(models.TextChoices):
    TOUR_REMINDER = 'tour_reminder', 'Nhắc nhở lịch khởi hành Tour'
    VISA_REMINDER = 'visa_reminder', 'Nhắc nhở gia hạn Visa'
    LEASE_REMINDER = 'lease_reminder', 'Nhắc nhở hợp đồng thuê nhà'


class Notification(models.Model):
    """
    Thông báo đẩy và lịch nhắc nhở dành cho người dùng.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='notifications',
        verbose_name="Người nhận"
    )
    type = models.CharField(
        max_length=30,
        choices=NotificationType.choices,
        verbose_name="Loại thông báo"
    )
    content = models.TextField(verbose_name="Nội dung thông báo")
    is_read = models.BooleanField(default=False, verbose_name="Đã đọc")
    scheduled_at = models.DateTimeField(verbose_name="Thời gian lên lịch gửi")
    sent_at = models.DateTimeField(blank=True, null=True, verbose_name="Thời gian đã gửi thực tế")

    class Meta:
        verbose_name = "Thông báo"
        verbose_name_plural = "Danh sách thông báo"
        indexes = [
            models.Index(fields=['user', 'is_read', 'scheduled_at'], name='idx_notif_user_read_sched'),
        ]

    def __str__(self):
        return f"Notif to {self.user.username} ({self.get_type_display()})"


class BankTransaction(models.Model):
    """
    Sổ phụ biến động số dư ngân hàng thực tế (Bank Transaction Audit Log).
    Lưu vết các giao dịch chuyển tiền thật vào tài khoản Sàn từ Webhook ngân hàng (SePay, Casso, MB Bank...).
    """
    reference_code = models.CharField(
        max_length=120,
        unique=True,
        null=True,
        blank=True,
        verbose_name="Mã tham chiếu ngân hàng"
    )
    amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        verbose_name="Số tiền nhận được (VND)"
    )
    content = models.TextField(
        verbose_name="Nội dung chuyển khoản ngân hàng"
    )
    booking = models.ForeignKey(
        Booking,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='bank_transactions',
        verbose_name="Đơn đặt tour tương ứng"
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name="Thời gian tiền vào"
    )

    class Meta:
        verbose_name = "Giao dịch ngân hàng"
        verbose_name_plural = "Danh sách giao dịch ngân hàng"
        ordering = ['-created_at']

    def __str__(self):
        return f"BankTx {self.reference_code or self.id} - {int(self.amount):,} ₫"

