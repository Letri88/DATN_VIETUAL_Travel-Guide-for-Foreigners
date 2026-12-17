"""
Mô hình quản lý giao dịch & tương tác: Booking, ContactRequest, Review, Complaint, Notification.
"""
import datetime
from django.db import models
from django.utils import timezone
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


class BookingType(models.TextChoices):
    TOUR = 'tour', 'Tour du lịch'
    HOUSE_DEPOSIT = 'house_deposit', 'Đặt cọc giữ nhà'
    VEHICLE_RENTAL = 'vehicle_rental', 'Thuê phương tiện'
    SIM_PURCHASE = 'sim_purchase', 'Mua SIM / eSIM'


class Booking(models.Model):
    """
    Đơn đặt chỗ Tour du lịch & Đặt cọc giữ nhà (Mô hình Escrow Sàn giữ tiền trung gian).
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='bookings',
        verbose_name="Khách hàng đặt chỗ"
    )
    booking_type = models.CharField(
        max_length=20,
        choices=BookingType.choices,
        default=BookingType.TOUR,
        verbose_name="Loại đặt chỗ"
    )
    tour_departure = models.ForeignKey(
        TourDeparture,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='bookings',
        verbose_name="Chuyến khởi hành (Áp dụng cho Tour)"
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.PROTECT,
        null=True,
        blank=True,
        related_name='bookings',
        verbose_name="Dịch vụ đặt cọc (Áp dụng cho Nhà/Căn hộ)"
    )
    quantity = models.PositiveIntegerField(default=1, verbose_name="Số lượng vé / người / đơn vị")
    adult_quantity = models.PositiveIntegerField(default=1, verbose_name="Số vé người lớn (áp dụng Tour)")
    child_quantity = models.PositiveIntegerField(default=0, verbose_name="Số vé trẻ em (áp dụng Tour)")
    free_child_quantity = models.PositiveIntegerField(default=0, verbose_name="Số trẻ em miễn phí đi kèm (dưới tuổi tính phí)")
    customer_pickup_address = models.CharField(
        max_length=500,
        blank=True,
        default='',
        verbose_name="Địa chỉ đón khách do khách cung cấp (khi Tour đón tận nơi)"
    )
    move_in_date = models.DateField(
        null=True,
        blank=True,
        verbose_name="Ngày nhận bàn giao nhà (Áp dụng cho Nhà/Căn hộ)"
    )
    check_out_date = models.DateField(
        null=True,
        blank=True,
        verbose_name="Ngày trả nhà / kết thúc thuê (Áp dụng cho thuê ngắn ngày & dài hạn)"
    )
    rental_days = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Tổng số ngày thuê nhà theo lịch"
    )
    rental_mode = models.CharField(
        max_length=20,
        blank=True,
        default='monthly',
        verbose_name="Hình thức tính tiền thuê nhà (daily / monthly)"
    )
    lease_duration_months = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Thời hạn thuê (tháng) (Áp dụng cho Nhà/Căn hộ)"
    )
    payment_channel = models.CharField(
        max_length=25,
        blank=True,
        default='stripe_card',
        verbose_name="Phương thức thanh toán (stripe_card / wallet / vietqr_legacy)"
    )
    stripe_payment_id = models.CharField(
        max_length=150,
        blank=True,
        default='',
        verbose_name="Mã giao dịch thẻ quốc tế Visa/Mastercard (Stripe)"
    )
    status = models.CharField(
        max_length=20,
        choices=BookingStatus.choices,
        default=BookingStatus.PENDING,
        verbose_name="Trạng thái đặt chỗ"
    )

    # -------------------------------------------------------------------------
    # Các trường tài chính & Mô hình trung gian giữ tiền (Escrow & Commission)
    # -------------------------------------------------------------------------
    voucher = models.ForeignKey(
        'Voucher',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='bookings',
        verbose_name="Mã giảm giá (Voucher) đã áp dụng"
    )
    voucher_code = models.CharField(
        max_length=40,
        blank=True,
        default='',
        verbose_name="Mã Voucher snapshot lúc đặt"
    )
    original_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Tổng tiền gốc trước khi giảm giá (VND)"
    )
    discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Số tiền giảm giá từ Voucher (VND)"
    )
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
    refund_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Số tiền thực hoàn cho khách khi hủy (VND)"
    )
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

    # -------------------------------------------------------------------------
    # Vòng đời Hoàn thành dịch vụ & Giải ngân 3 bên
    # -------------------------------------------------------------------------
    provider_completed = models.BooleanField(
        default=False,
        verbose_name="Nhà cung cấp đã bấm xác nhận hoàn thành dịch vụ"
    )
    provider_completed_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời điểm NCC bấm xác nhận hoàn thành"
    )
    customer_completed_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời điểm khách hàng bấm xác nhận hoàn thành chuyến đi"
    )
    customer_auto_completed = models.BooleanField(
        default=False,
        verbose_name="Hệ thống tự động hoàn thành chuyến đi sau 2 ngày"
    )
    is_disputed = models.BooleanField(
        default=False,
        verbose_name="Đơn đang trong trạng thái khiếu nại / tranh chấp"
    )
    dispute_status = models.CharField(
        max_length=25,
        choices=[
            ('none', 'Không có khiếu nại'),
            ('pending', 'Chờ Admin xử lý'),
            ('resolved_refunded', 'Đã duyệt hoàn tiền'),
            ('rejected', 'Admin đã bác bỏ khiếu nại'),
        ],
        default='none',
        verbose_name="Trạng thái xử lý khiếu nại"
    )

    booked_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian đặt")
    cancelled_at = models.DateTimeField(blank=True, null=True, verbose_name="Thời gian hủy")
    checked_in_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời điểm Provider quét QR Check-in"
    )
    checked_in_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='checked_in_bookings',
        verbose_name="Người thực hiện Check-in QR"
    )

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

    def get_service_start_datetime(self):
        """
        Thời điểm khởi hành / bàn giao chính xác (theo múi giờ hệ thống) của đơn đặt chỗ.
        """
        tz = timezone.get_current_timezone()
        if self.tour_departure_id and getattr(self, 'tour_departure', None):
            return self.tour_departure.get_departure_datetime()
        if self.move_in_date:
            if self.booking_type == BookingType.SIM_PURCHASE:
                return timezone.make_aware(
                    datetime.datetime.combine(self.move_in_date, datetime.time(0, 0)),
                    tz
                )
            if self.service_id and getattr(self, 'service', None):
                ld = getattr(self.service, 'listing_detail', None)
                if ld:
                    return ld.get_handover_datetime(self.move_in_date)
            default_time = datetime.time(14, 0) if self.booking_type == BookingType.HOUSE_DEPOSIT else datetime.time(8, 0)
            return timezone.make_aware(datetime.datetime.combine(self.move_in_date, default_time), tz)
        return self.paid_at or self.booked_at

    def get_dispute_deadline(self):
        """
        Khi Nhà cung cấp đã bấm hoàn thành dịch vụ, khách hàng có đúng 2 ngày (48 giờ)
        để gửi khiếu nại / báo cáo dịch vụ trước khi hệ thống tự động hoàn tất chuyến đi.
        """
        if self.provider_completed and self.provider_completed_at:
            return self.provider_completed_at + datetime.timedelta(days=2)
        return None


class ContactRequestStatus(models.TextChoices):
    NEW = 'new', 'Mới tiếp nhận'
    RESPONDED = 'responded', 'Đã phản hồi'
    CONVERTED = 'converted', 'Đã chốt thành công'


class ContactRequestType(models.TextChoices):
    INQUIRY = 'inquiry', 'Tư vấn thông tin'
    VIEWING = 'viewing', 'Hẹn xem nhà trực tiếp'
    JOB_APPLICATION = 'job_application', 'Nộp hồ sơ ứng tuyển'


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
    request_type = models.CharField(
        max_length=20,
        choices=ContactRequestType.choices,
        default=ContactRequestType.INQUIRY,
        verbose_name="Loại yêu cầu"
    )
    phone = models.CharField(
        max_length=30,
        blank=True,
        null=True,
        verbose_name="Số điện thoại / WhatsApp liên hệ"
    )
    email = models.EmailField(
        blank=True,
        null=True,
        verbose_name="Email liên hệ"
    )
    move_in_date = models.DateField(
        blank=True,
        null=True,
        verbose_name="Ngày dự kiến nhận nhà / xem nhà"
    )
    lease_months = models.PositiveIntegerField(
        blank=True,
        null=True,
        verbose_name="Số tháng dự kiến thuê"
    )
    message = models.TextField(verbose_name="Nội dung lời nhắn")
    provider_note = models.TextField(
        blank=True,
        null=True,
        verbose_name="Ghi chú / Phản hồi của chủ nhà"
    )
    status = models.CharField(
        max_length=20,
        choices=ContactRequestStatus.choices,
        default=ContactRequestStatus.NEW,
        verbose_name="Trạng thái yêu cầu"
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian gửi")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Thời gian cập nhật")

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


class DisputeReasonCategory(models.TextChoices):
    NOT_AS_DESCRIBED = 'not_as_described', 'Dịch vụ không đúng như mô tả / cam kết'
    PROVIDER_NO_SHOW = 'provider_no_show', 'Nhà cung cấp / HDV không đón, không xuất hiện'
    UNAUTHORIZED_FEES = 'unauthorized_fees', 'Bị ép đóng thêm phụ phí trái phép'
    POOR_QUALITY = 'poor_quality', 'Chất lượng quá kém / không đảm bảo vệ sinh, an toàn'
    BAD_ATTITUDE = 'bad_attitude', 'Thái độ phục vụ thô bạo / vi phạm cam kết'
    OTHER = 'other', 'Lý do khác'


class DisputeStatus(models.TextChoices):
    PENDING = 'pending', 'Chờ Admin xử lý'
    RESOLVED_REFUNDED = 'resolved_refunded', 'Đã duyệt hoàn tiền'
    REJECTED = 'rejected', 'Bác bỏ khiếu nại'


class BookingDispute(models.Model):
    """
    Hồ sơ khiếu nại & báo cáo dịch vụ của khách hàng khi gặp sự cố hoặc dịch vụ không đúng mô tả.
    """
    booking = models.ForeignKey(
        Booking,
        on_delete=models.CASCADE,
        related_name='disputes',
        verbose_name="Đơn đặt chỗ bị khiếu nại"
    )
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='booking_disputes',
        verbose_name="Khách hàng gửi khiếu nại"
    )
    reason_category = models.CharField(
        max_length=50,
        choices=DisputeReasonCategory.choices,
        default=DisputeReasonCategory.NOT_AS_DESCRIBED,
        verbose_name="Phân loại lý do khiếu nại"
    )
    title = models.CharField(
        max_length=255,
        verbose_name="Tiêu đề khiếu nại"
    )
    description = models.TextField(
        verbose_name="Mô tả chi tiết sự việc & dẫn chứng"
    )
    evidence_images = models.JSONField(
        default=list,
        blank=True,
        verbose_name="Danh sách link ảnh/video bằng chứng"
    )
    requested_refund_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Số tiền khách yêu cầu hoàn (VND)"
    )
    status = models.CharField(
        max_length=25,
        choices=DisputeStatus.choices,
        default=DisputeStatus.PENDING,
        verbose_name="Trạng thái khiếu nại"
    )
    admin_resolver = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='resolved_booking_disputes',
        verbose_name="Admin xử lý"
    )
    actual_refund_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Số tiền Admin phê duyệt hoàn (VND)"
    )
    admin_resolution_note = models.TextField(
        blank=True,
        default='',
        verbose_name="Căn cứ và kết luận của Admin"
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời gian gửi khiếu nại")
    resolved_at = models.DateTimeField(blank=True, null=True, verbose_name="Thời gian Admin xử lý")

    class Meta:
        verbose_name = "Khiếu nại Đơn đặt chỗ"
        verbose_name_plural = "Danh sách Khiếu nại Đơn đặt chỗ"
        ordering = ['-created_at']

    def __str__(self):
        return f"Dispute #{self.id} for Booking #{self.booking_id} [{self.get_status_display()}]"


class DisputeEvidenceFile(models.Model):
    """
    Tệp tin hình ảnh / video bằng chứng đính kèm hồ sơ khiếu nại.
    """
    dispute = models.ForeignKey(
        BookingDispute,
        on_delete=models.CASCADE,
        related_name='evidence_files',
        verbose_name="Hồ sơ khiếu nại"
    )
    file = models.FileField(
        upload_to='disputes/evidence/%Y/%m/',
        verbose_name="Tệp bằng chứng"
    )
    uploaded_at = models.DateTimeField(auto_now_add=True)


class NotificationType(models.TextChoices):
    TOUR_REMINDER = 'tour_reminder', 'Nhắc nhở lịch khởi hành Tour'
    VISA_REMINDER = 'visa_reminder', 'Nhắc nhở gia hạn Visa'
    LEASE_REMINDER = 'lease_reminder', 'Nhắc nhở hợp đồng thuê nhà'
    BOOKING_UPDATE = 'booking_update', 'Cập nhật đặt chỗ & Giao dịch'
    SYSTEM_ALERT = 'system_alert', 'Thông báo hệ thống'


class Notification(models.Model):
    """
    Thông báo đẩy và lịch nhắc nhở dành cho người dùng (Chức năng #14).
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
    title = models.CharField(
        max_length=255,
        blank=True,
        default='',
        verbose_name="Tiêu đề thông báo"
    )
    content = models.TextField(verbose_name="Nội dung thông báo")
    action_url = models.CharField(
        max_length=255,
        blank=True,
        default='',
        verbose_name="Đường dẫn điều hướng"
    )
    dedup_key = models.CharField(
        max_length=150,
        unique=True,
        null=True,
        blank=True,
        verbose_name="Khóa định danh chống gửi trùng"
    )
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


class WalletTransactionType(models.TextChoices):
    DEPOSIT = 'deposit', 'Nạp tiền vào ví'
    TOUR_PAYMENT = 'tour_payment', 'Thanh toán đơn đặt tour'
    TOUR_REFUND = 'tour_refund', 'Hoàn tiền đơn đặt tour'
    PAYOUT_RECEIVED = 'payout_received', 'Nhận tiền giải ngân từ Sàn'
    WITHDRAWAL = 'withdrawal', 'Rút tiền về tài khoản ngân hàng'


class WalletTransaction(models.Model):
    """
    Sổ cái biến động số dư ví (Wallet Transaction Ledger).
    Lưu vết từng giao dịch cộng/trừ tiền trên ví điện tử của Khách hàng và Provider.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='wallet_transactions',
        verbose_name="Chủ tài khoản ví"
    )
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        verbose_name="Số tiền biến động (VND)"
    )
    balance_after = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        verbose_name="Số dư sau biến động (VND)"
    )
    tx_type = models.CharField(
        max_length=30,
        choices=WalletTransactionType.choices,
        verbose_name="Loại giao dịch ví"
    )
    description = models.CharField(
        max_length=255,
        verbose_name="Mô tả giao dịch"
    )
    booking = models.ForeignKey(
        'Booking',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='wallet_transactions',
        verbose_name="Đơn tour liên quan (nếu có)"
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name="Thời gian giao dịch"
    )

    class Meta:
        verbose_name = "Biến động số dư ví"
        verbose_name_plural = "Lịch sử biến động ví"
        ordering = ['-created_at']

    def __str__(self):
        sign = "+" if self.amount >= 0 else ""
        return f"{self.user.username} - {sign}{int(self.amount):,} ₫ ({self.get_tx_type_display()})"


class DepositChannel(models.TextChoices):
    STRIPE_CARD = 'stripe_card', 'Thẻ quốc tế (Visa / Mastercard)'
    VIETQR_BANK = 'vietqr_bank', 'Chuyển khoản VietQR nội địa'


class DepositStatus(models.TextChoices):
    PENDING = 'pending', 'Chờ duyệt'
    APPROVED = 'approved', 'Đã nạp tiền'
    REJECTED = 'rejected', 'Từ chối'


class DepositRequest(models.Model):
    """
    Yêu cầu nạp tiền vào ví của Khách hàng.
    Hỗ trợ cả Thẻ quốc tế Visa/Mastercard (Stripe) và VietQR nội địa.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='deposit_requests',
        verbose_name="Khách hàng nạp tiền"
    )
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        verbose_name="Số tiền nạp (VND)"
    )
    channel = models.CharField(
        max_length=20,
        choices=DepositChannel.choices,
        default=DepositChannel.VIETQR_BANK,
        verbose_name="Kênh nạp tiền"
    )
    status = models.CharField(
        max_length=20,
        choices=DepositStatus.choices,
        default=DepositStatus.PENDING,
        verbose_name="Trạng thái nạp tiền"
    )
    transfer_memo = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        verbose_name="Nội dung chuyển khoản (VietQR)"
    )
    stripe_payment_id = models.CharField(
        max_length=120,
        blank=True,
        null=True,
        verbose_name="Mã thanh toán Stripe (nếu nạp qua thẻ)"
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name="Thời gian tạo lệnh nạp"
    )
    approved_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời gian duyệt"
    )
    approved_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='approved_deposits',
        verbose_name="Người duyệt"
    )
    admin_note = models.TextField(
        blank=True,
        null=True,
        verbose_name="Ghi chú của Quản trị viên"
    )

    class Meta:
        verbose_name = "Yêu cầu nạp tiền"
        verbose_name_plural = "Danh sách yêu cầu nạp tiền"
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        is_new = self.pk is None
        super().save(*args, **kwargs)
        if is_new and not self.transfer_memo:
            self.transfer_memo = f"VIETUAL NAP {self.id}"
            super().save(update_fields=['transfer_memo'])

    def __str__(self):
        return f"Deposit #{self.id} - {self.user.username} ({int(self.amount):,} ₫) [{self.get_status_display()}]"


class WithdrawalStatus(models.TextChoices):
    PENDING = 'pending', 'Chờ chuyển khoản'
    COMPLETED = 'completed', 'Đã chuyển khoản thành công'
    REJECTED = 'rejected', 'Từ chối'


class WithdrawalRequest(models.Model):
    """
    Yêu cầu rút tiền từ Ví về tài khoản Ngân hàng của Provider.
    """
    provider = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='withdrawal_requests',
        verbose_name="Provider yêu cầu rút tiền"
    )
    amount = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        verbose_name="Số tiền rút (VND)"
    )
    status = models.CharField(
        max_length=20,
        choices=WithdrawalStatus.choices,
        default=WithdrawalStatus.PENDING,
        verbose_name="Trạng thái rút tiền"
    )
    bank_code = models.CharField(
        max_length=50,
        verbose_name="Ngân hàng nhận tiền"
    )
    bank_account_no = models.CharField(
        max_length=50,
        verbose_name="Số tài khoản nhận tiền"
    )
    bank_account_holder = models.CharField(
        max_length=255,
        verbose_name="Tên chủ tài khoản"
    )
    created_at = models.DateTimeField(
        auto_now_add=True,
        verbose_name="Thời gian tạo lệnh rút"
    )
    completed_at = models.DateTimeField(
        blank=True,
        null=True,
        verbose_name="Thời gian hoàn tất chuyển khoản"
    )
    completed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='completed_withdrawals',
        verbose_name="Admin xác nhận chuyển khoản"
    )
    admin_note = models.TextField(
        blank=True,
        null=True,
        verbose_name="Ghi chú chuyển khoản (Mã FT/Giao dịch bank)"
    )

    class Meta:
        verbose_name = "Yêu cầu rút tiền"
        verbose_name_plural = "Danh sách yêu cầu rút tiền"
        ordering = ['-created_at']

    def __str__(self):
        return f"Withdrawal #{self.id} - {self.provider.username} ({int(self.amount):,} ₫) [{self.get_status_display()}]"


class WishlistItemType(models.TextChoices):
    SERVICE = 'service', 'Dịch vụ (Tour / Nhà / Xe / SIM / Việc làm)'
    FOOD_SPOT = 'food_spot', 'Địa điểm Ẩm thực (FoodMap)'


class WishlistItem(models.Model):
    """
    Danh sách Yêu thích (Wishlist / Saved) của người dùng:
    Hỗ trợ lưu nhanh Dịch vụ (Tour, Căn hộ, Xe, SIM, Việc làm) và Địa điểm ẩm thực trên FoodMap.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='wishlist_items',
        verbose_name="Người dùng"
    )
    item_type = models.CharField(
        max_length=20,
        choices=WishlistItemType.choices,
        default=WishlistItemType.SERVICE,
        verbose_name="Loại mục đã lưu"
    )
    service = models.ForeignKey(
        Service,
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='wishlisted_by',
        verbose_name="Dịch vụ yêu thích"
    )
    food_spot = models.ForeignKey(
        'handbook.FoodSpot',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='wishlisted_by',
        verbose_name="Địa điểm ẩm thực yêu thích"
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Thời điểm lưu")

    class Meta:
        verbose_name = "Mục yêu thích"
        verbose_name_plural = "Danh sách yêu thích"
        ordering = ['-created_at']
        constraints = [
            models.UniqueConstraint(
                fields=['user', 'service'],
                condition=models.Q(service__isnull=False),
                name='uniq_wishlist_user_service',
            ),
            models.UniqueConstraint(
                fields=['user', 'food_spot'],
                condition=models.Q(food_spot__isnull=False),
                name='uniq_wishlist_user_food_spot',
            ),
        ]
        indexes = [
            models.Index(fields=['user', 'item_type', '-created_at'], name='idx_wishlist_user_type'),
        ]

    def __str__(self):
        target = self.service.title if self.service_id else (self.food_spot.name if self.food_spot_id else 'N/A')
        return f"Wishlist({self.user.username}) -> {target}"


class VoucherIssuerType(models.TextChoices):
    PLATFORM = 'platform', 'Sàn phát hành (Admin)'
    PROVIDER = 'provider', 'Nhà cung cấp phát hành (Provider)'


class VoucherDiscountType(models.TextChoices):
    PERCENT = 'percent', 'Giảm theo phần trăm (%)'
    FIXED = 'fixed', 'Giảm số tiền cố định (VND)'


class VoucherBookingScope(models.TextChoices):
    ALL = 'all', 'Tất cả dịch vụ'
    TOUR = 'tour', 'Đặt Tour du lịch'
    HOUSE_DEPOSIT = 'house_deposit', 'Đặt cọc Căn hộ'
    VEHICLE_RENTAL = 'vehicle_rental', 'Thuê Xe tự lái'
    SIM_PURCHASE = 'sim_purchase', 'Mua SIM / eSIM'


class Voucher(models.Model):
    """
    Hệ thống Mã giảm giá / Khuyến mãi (Voucher / Promo Code) do Sàn (Admin)
    hoặc Nhà cung cấp (Provider) phát hành.
    """
    code = models.CharField(
        max_length=40,
        unique=True,
        db_index=True,
        verbose_name="Mã giảm giá (Viết hoa, không dấu cách)"
    )
    title = models.CharField(
        max_length=150,
        verbose_name="Tên chương trình khuyến mãi"
    )
    description = models.TextField(
        blank=True,
        default='',
        verbose_name="Mô tả điều kiện áp dụng"
    )
    issuer_type = models.CharField(
        max_length=20,
        choices=VoucherIssuerType.choices,
        default=VoucherIssuerType.PLATFORM,
        verbose_name="Đơn vị phát hành"
    )
    provider = models.ForeignKey(
        'users.ProviderProfile',
        on_delete=models.CASCADE,
        null=True,
        blank=True,
        related_name='vouchers',
        verbose_name="Nhà cung cấp phát hành (nếu có)"
    )
    applicable_service = models.ForeignKey(
        Service,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='vouchers',
        verbose_name="Áp dụng riêng cho dịch vụ (để trống = tất cả)"
    )
    applicable_booking_type = models.CharField(
        max_length=25,
        choices=VoucherBookingScope.choices,
        default=VoucherBookingScope.ALL,
        verbose_name="Phạm vi loại đơn áp dụng"
    )
    discount_type = models.CharField(
        max_length=15,
        choices=VoucherDiscountType.choices,
        default=VoucherDiscountType.PERCENT,
        verbose_name="Loại giảm giá"
    )
    discount_value = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        verbose_name="Giá trị giảm (% hoặc VND)"
    )
    max_discount_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        null=True,
        blank=True,
        verbose_name="Mức giảm tối đa (VND, áp dụng cho giảm %)"
    )
    min_order_amount = models.DecimalField(
        max_digits=12,
        decimal_places=2,
        default=0,
        verbose_name="Giá trị đơn hàng tối thiểu (VND)"
    )
    usage_limit = models.PositiveIntegerField(
        null=True,
        blank=True,
        verbose_name="Tổng số lượt dùng tối đa (để trống = không giới hạn)"
    )
    per_user_limit = models.PositiveIntegerField(
        default=1,
        verbose_name="Số lượt dùng tối đa mỗi khách hàng"
    )
    used_count = models.PositiveIntegerField(
        default=0,
        verbose_name="Số lượt đã sử dụng"
    )
    start_at = models.DateTimeField(
        default=timezone.now,
        verbose_name="Thời điểm bắt đầu hiệu lực"
    )
    end_at = models.DateTimeField(
        verbose_name="Thời điểm hết hạn"
    )
    is_active = models.BooleanField(
        default=True,
        verbose_name="Đang kích hoạt"
    )
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_vouchers',
        verbose_name="Người tạo"
    )
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        verbose_name = "Mã giảm giá (Voucher)"
        verbose_name_plural = "Danh sách Mã giảm giá (Voucher)"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['code', 'is_active'], name='idx_voucher_code_active'),
            models.Index(fields=['issuer_type', 'provider'], name='idx_voucher_issuer_prov'),
        ]

    def save(self, *args, **kwargs):
        if self.code:
            self.code = ''.join(self.code.strip().upper().split())
        super().save(*args, **kwargs)

    def __str__(self):
        unit = '%' if self.discount_type == VoucherDiscountType.PERCENT else 'VND'
        return f"{self.code} (-{self.discount_value}{unit})"


