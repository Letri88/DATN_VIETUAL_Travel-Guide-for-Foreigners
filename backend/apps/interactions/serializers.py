import re
import urllib.parse
from decimal import Decimal
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from apps.interactions.models import Booking, BookingStatus, PayoutStatus, Notification
from apps.services.models import TourDeparture, ServiceStatus


def sanitize_in_app_message(text):
    """
    Bộ lọc chống rò rỉ giao dịch ngoài sàn (Airbnb Anti-Leakage Filter):
    Tự động che số điện thoại, email và tài khoản mạng xã hội ngoài luồng
    trong tin nhắn hỏi đáp trước khi đặt cọc.
    """
    if not text:
        return ''
    cleaned = str(text)
    # 1. Che địa chỉ email
    cleaned = re.sub(
        r'[a-zA-Z0-9_.+-]+@[a-zA-Z0-9-]+\.[a-zA-Z0-9-.]+',
        '[🔒 Email bảo mật theo chính sách Sàn]',
        cleaned
    )
    # 2. Che chuỗi số điện thoại (từ 8 đến 13 chữ số, kể cả có dấu cách, dấu chấm hoặc gạch ngang)
    cleaned = re.sub(
        r'(?:\+?\d[\d\s.\-]{7,13}\d)',
        '[🔒 SĐT bảo mật cho đến khi Đặt cọc giữ chỗ]',
        cleaned
    )
    # 3. Che các từ khóa rủ giao dịch ngoài luồng (Zalo, WhatsApp, Telegram, WeChat, Viber)
    cleaned = re.sub(
        r'\b(zalo|whatsapp|telegram|wechat|viber)\b',
        '[🔒 Kênh liên hệ ngoài Sàn đã ẩn]',
        cleaned,
        flags=re.IGNORECASE
    )
    return cleaned


def mask_phone_number(phone):
    if not phone:
        return '🔒 Mở khóa sau khi đặt cọc'
    s = str(phone).strip()
    if len(s) <= 5:
        return '***'
    return f"{s[:3]}***{s[-3:]}"


def mask_email_address(email):
    if not email or '@' not in str(email):
        return '🔒 Mở khóa sau khi đặt cọc'
    local, domain = str(email).strip().split('@', 1)
    prefix = local[:2] if len(local) >= 2 else local[:1]
    return f"{prefix}***@{domain}"


class BookingCreateSerializer(serializers.Serializer):
    """
    Serializer nhận yêu cầu đặt chỗ Tour, Đặt cọc giữ nhà hoặc Thuê xe / Mua SIM.
    """
    booking_type = serializers.ChoiceField(choices=['tour', 'house_deposit', 'vehicle_rental', 'sim_purchase'], default='tour', required=False)
    # Tour fields
    tour_departure_id = serializers.IntegerField(required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1, default=1, required=False)
    adult_quantity = serializers.IntegerField(min_value=0, default=1, required=False)
    child_quantity = serializers.IntegerField(min_value=0, default=0, required=False)
    # House deposit & Vehicle rental fields
    service_id = serializers.IntegerField(required=False, allow_null=True)
    move_in_date = serializers.DateField(required=False, allow_null=True)
    lease_duration_months = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    contact_request_id = serializers.IntegerField(required=False, allow_null=True)
    note = serializers.CharField(required=False, allow_blank=True, default='')

    def validate(self, attrs):
        b_type = attrs.get('booking_type', 'tour')
        if b_type == 'tour':
            dep_id = attrs.get('tour_departure_id')
            if not dep_id:
                raise serializers.ValidationError({"tour_departure_id": "Vui lòng chọn chuyến khởi hành Tour."})
            try:
                departure = TourDeparture.objects.select_related('tour_detail__service__provider').get(pk=dep_id)
            except TourDeparture.DoesNotExist:
                raise serializers.ValidationError({"tour_departure_id": "Chuyến khởi hành không tồn tại."})
            if departure.tour_detail.service.status != ServiceStatus.PUBLISHED:
                raise serializers.ValidationError("Dịch vụ Tour này hiện chưa được xuất bản hoặc đang tạm khóa.")
            if departure.departure_date < timezone.now().date():
                raise serializers.ValidationError("Chuyến khởi hành này đã qua thời gian đăng ký.")
            attrs['departure_obj'] = departure

        elif b_type == 'house_deposit':
            svc_id = attrs.get('service_id')
            if not svc_id:
                raise serializers.ValidationError({"service_id": "Vui lòng chọn căn hộ/nhà muốn đặt cọc giữ chỗ."})
            from apps.services.models import Service
            try:
                service = Service.objects.select_related('provider', 'listing_detail').get(pk=svc_id, status=ServiceStatus.PUBLISHED)
            except Service.DoesNotExist:
                raise serializers.ValidationError({"service_id": "Căn hộ/dịch vụ này không tồn tại hoặc chưa được xuất bản."})
            
            move_in = attrs.get('move_in_date')
            if not move_in:
                raise serializers.ValidationError({"move_in_date": "Vui lòng chọn ngày dự kiến dọn vào nhận nhà."})
            if move_in < timezone.now().date():
                raise serializers.ValidationError({"move_in_date": "Ngày nhận nhà không được ở trong quá khứ."})
            
            lease_months = attrs.get('lease_duration_months') or 1
            min_lease = getattr(service.listing_detail, 'min_lease_months', 1) or 1
            if lease_months < min_lease:
                raise serializers.ValidationError({
                    "lease_duration_months": f"Thời hạn thuê tối thiểu của căn hộ này là {min_lease} tháng."
                })
            attrs['service_obj'] = service

        elif b_type == 'vehicle_rental':
            svc_id = attrs.get('service_id')
            if not svc_id:
                raise serializers.ValidationError({"service_id": "Vui lòng chọn phương tiện cần thuê."})
            from apps.services.models import Service, ServiceType
            try:
                service = Service.objects.select_related('provider', 'listing_detail').get(pk=svc_id, status=ServiceStatus.PUBLISHED)
            except Service.DoesNotExist:
                raise serializers.ValidationError({"service_id": "Phương tiện này không tồn tại hoặc chưa được xuất bản."})
            if service.service_type != ServiceType.VEHICLE:
                raise serializers.ValidationError({"service_id": "Dịch vụ đã chọn không phải là dịch vụ Cho thuê Phương tiện."})

            pickup_date = attrs.get('move_in_date')
            if not pickup_date:
                raise serializers.ValidationError({"move_in_date": "Vui lòng chọn ngày nhận xe."})
            if pickup_date < timezone.now().date():
                raise serializers.ValidationError({"move_in_date": "Ngày nhận xe không được ở trong quá khứ."})

            rental_days = attrs.get('lease_duration_months') or 1
            extra = getattr(service.listing_detail, 'extra_attributes', {}) or {}
            min_days = int(extra.get('min_rental_days') or 1)
            if rental_days < min_days:
                raise serializers.ValidationError({
                    "lease_duration_months": f"Số ngày thuê tối thiểu của phương tiện này là {min_days} ngày."
                })
            attrs['service_obj'] = service

        elif b_type == 'sim_purchase':
            svc_id = attrs.get('service_id')
            if not svc_id:
                raise serializers.ValidationError({"service_id": "Vui lòng chọn gói SIM / eSIM muốn đặt mua."})
            from apps.services.models import Service, ServiceType
            try:
                service = Service.objects.select_related('provider', 'listing_detail').get(pk=svc_id, status=ServiceStatus.PUBLISHED)
            except Service.DoesNotExist:
                raise serializers.ValidationError({"service_id": "Gói SIM này không tồn tại hoặc chưa được xuất bản."})
            if service.service_type != ServiceType.SIM:
                raise serializers.ValidationError({"service_id": "Dịch vụ đã chọn không phải là dịch vụ SIM / eSIM Du lịch."})

            start_date = attrs.get('move_in_date')
            if not start_date:
                raise serializers.ValidationError({"move_in_date": "Vui lòng chọn ngày kích hoạt hoặc ngày nhận SIM."})
            if start_date < timezone.now().date():
                raise serializers.ValidationError({"move_in_date": "Ngày nhận/kích hoạt SIM không được ở trong quá khứ."})

            qty = attrs.get('quantity') or 1
            if qty < 1:
                raise serializers.ValidationError({"quantity": "Số lượng SIM mua tối thiểu là 1."})

            attrs['service_obj'] = service

        return attrs


class BookingDetailSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị chi tiết Đơn đặt Tour & Đặt cọc giữ nhà (Booking).
    """
    booking_type = serializers.CharField(read_only=True)
    service_id = serializers.SerializerMethodField()
    service_type = serializers.SerializerMethodField()
    tour_id = serializers.SerializerMethodField()
    tour_title = serializers.SerializerMethodField()
    tour_region_name = serializers.SerializerMethodField()
    provider_id = serializers.SerializerMethodField()
    provider_business_name = serializers.SerializerMethodField()
    provider_bank_code = serializers.SerializerMethodField()
    provider_bank_account_no = serializers.SerializerMethodField()
    provider_bank_account_holder = serializers.SerializerMethodField()
    departure_date = serializers.SerializerMethodField()
    move_in_date = serializers.DateField(read_only=True)
    lease_duration_months = serializers.IntegerField(read_only=True)
    adult_quantity = serializers.IntegerField(read_only=True)
    child_quantity = serializers.IntegerField(read_only=True)
    unit_price = serializers.SerializerMethodField()
    child_price = serializers.SerializerMethodField()
    tour_category = serializers.SerializerMethodField()
    duration_display = serializers.SerializerMethodField()
    refund_policy = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    payout_status_display = serializers.CharField(source='get_payout_status_display', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    user_name = serializers.SerializerMethodField()
    tour_image = serializers.SerializerMethodField()
    transfer_memo = serializers.SerializerMethodField()
    unlocked_address = serializers.SerializerMethodField()
    unlocked_provider_email = serializers.SerializerMethodField()
    unlocked_sim_data = serializers.SerializerMethodField()

    def _get_service(self, obj):
        if obj.service:
            return obj.service
        if obj.tour_departure and hasattr(obj.tour_departure, 'tour_detail'):
            return obj.tour_departure.tour_detail.service
        return None

    def get_service_id(self, obj):
        s = self._get_service(obj)
        return s.id if s else None

    def get_service_type(self, obj):
        s = self._get_service(obj)
        return s.service_type if s else 'tour'

    def get_tour_id(self, obj):
        return self.get_service_id(obj)

    def get_tour_title(self, obj):
        s = self._get_service(obj)
        return s.title if s else ''

    def get_tour_region_name(self, obj):
        s = self._get_service(obj)
        return s.region.name if s and s.region else ''

    def get_provider_id(self, obj):
        s = self._get_service(obj)
        return s.provider.id if s and s.provider else None

    def get_provider_business_name(self, obj):
        s = self._get_service(obj)
        return s.provider.business_name if s and s.provider else ''

    def get_provider_bank_code(self, obj):
        s = self._get_service(obj)
        return s.provider.bank_code if s and s.provider else ''

    def get_provider_bank_account_no(self, obj):
        s = self._get_service(obj)
        return s.provider.bank_account_no if s and s.provider else ''

    def get_provider_bank_account_holder(self, obj):
        s = self._get_service(obj)
        return s.provider.bank_account_holder if s and s.provider else ''

    def get_departure_date(self, obj):
        if obj.tour_departure:
            return obj.tour_departure.departure_date
        return obj.move_in_date

    def get_unit_price(self, obj):
        s = self._get_service(obj)
        return s.price if s else 0

    def _get_tour_detail(self, obj):
        if obj.tour_departure and hasattr(obj.tour_departure, 'tour_detail'):
            return obj.tour_departure.tour_detail
        s = self._get_service(obj)
        if s and hasattr(s, 'tour_detail'):
            return s.tour_detail
        return None

    def get_child_price(self, obj):
        td = self._get_tour_detail(obj)
        return td.child_price if td else 0

    def get_tour_category(self, obj):
        td = self._get_tour_detail(obj)
        return td.tour_category if td else ''

    def get_duration_display(self, obj):
        td = self._get_tour_detail(obj)
        return td.duration_display if td else ''

    def get_refund_policy(self, obj):
        td = self._get_tour_detail(obj)
        return td.refund_policy if td else ''

    def get_transfer_memo(self, obj):
        return f"VIETUAL BOOKING {obj.id}"

    def get_user_name(self, obj):
        profile = getattr(obj.user, 'foreigner_profile', None)
        return (profile.full_name if profile and profile.full_name else '') or obj.user.username or obj.user.email

    def get_tour_image(self, obj):
        s = self._get_service(obj)
        if s:
            primary = s.media_files.first()
            if primary:
                return primary.file_url or (primary.file.url if hasattr(primary, 'file') and primary.file else None)
        return None

    def get_unlocked_address(self, obj):
        """
        Chỉ mở khóa địa chỉ số nhà / địa điểm nhận xe / quầy nhận SIM cụ thể sau khi đơn đặt cọc đã CONFIRMED hoặc COMPLETED.
        """
        if obj.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return None
        s = self._get_service(obj)
        if s and hasattr(s, 'listing_detail') and s.listing_detail:
            extra = s.listing_detail.extra_attributes or {}
            addr = extra.get('detailed_address') or extra.get('address') or extra.get('pickup_address') or extra.get('store_address')
            if addr:
                return addr
            if s.service_type == 'sim':
                counters = extra.get('airport_counters')
                if counters:
                    if isinstance(counters, list):
                        return " / ".join(counters)
                    return str(counters)
                return "Mã QR kích hoạt điện tử (Xem chi tiết mục eSIM Voucher)"
        if s and s.region:
            return f"Khu vực {s.region.name} (Liên hệ nhà cung cấp để nhận hỗ trợ trực tiếp)"
        return None

    def get_unlocked_sim_data(self, obj):
        """
        Mở khóa mã QR kích hoạt eSIM, mã SM-DP+, mã kích hoạt và hướng dẫn khi đơn đã thanh toán Escrow.
        """
        if obj.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return None
        s = self._get_service(obj)
        if not s or s.service_type != 'sim':
            return None
        extra = getattr(s.listing_detail, 'extra_attributes', {}) or {}
        sim_type = extra.get('sim_type', 'esim')
        qr_url = extra.get('qr_code_url') or f"https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=LPA:1$smdp.vietual.vn$VM-{obj.id}-{obj.user.id}"
        smdp = extra.get('smdp_address') or "smdp.vietual.vn"
        act_code = extra.get('activation_code') or f"VM-SIM-{obj.id:06d}-VN"
        provider_phone = getattr(s.provider, 'business_phone', '') or '1900 1595'
        return {
            'sim_type': sim_type,
            'telco': extra.get('telco', 'viettel'),
            'data_plan': extra.get('data_plan', '4GB/ngày'),
            'validity_days': extra.get('validity_days', 15),
            'voice_call_included': extra.get('voice_call_included', True),
            'qr_code_url': qr_url,
            'smdp_address': smdp,
            'activation_code': act_code,
            'airport_counters': extra.get('airport_counters', []),
            'hotline': extra.get('support_hotline') or provider_phone
        }

    def get_unlocked_provider_email(self, obj):
        if obj.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return None
        s = self._get_service(obj)
        if s and s.provider and s.provider.user:
            return s.provider.user.email
        return None

    class Meta:
        model = Booking
        fields = [
            'id',
            'booking_type',
            'service_id',
            'service_type',
            'tour_id',
            'tour_title',
            'tour_image',
            'tour_region_name',
            'provider_id',
            'provider_business_name',
            'provider_bank_code',
            'provider_bank_account_no',
            'provider_bank_account_holder',
            'departure_date',
            'move_in_date',
            'lease_duration_months',
            'unit_price',
            'child_price',
            'quantity',
            'adult_quantity',
            'child_quantity',
            'tour_category',
            'duration_display',
            'refund_policy',
            'total_amount',
            'commission_rate',
            'commission_amount',
            'provider_payout_amount',
            'status',
            'status_display',
            'payout_status',
            'payout_status_display',
            'transfer_memo',
            'user_email',
            'user_name',
            'unlocked_address',
            'unlocked_provider_email',
            'unlocked_sim_data',
            'customer_transferred_at',
            'booked_at',
            'paid_at',
            'payout_at',
            'refunded_at',
            'refund_reason',
            'cancelled_at'
        ]
        read_only_fields = fields


class ContactRequestSerializer(serializers.ModelSerializer):
    service_id = serializers.IntegerField(source='service.id', read_only=True)
    service_title = serializers.CharField(source='service.title', read_only=True)
    service_type = serializers.CharField(source='service.service_type', read_only=True)
    service_price = serializers.DecimalField(source='service.price', max_digits=12, decimal_places=2, read_only=True)
    deposit_amount = serializers.SerializerMethodField()
    min_lease_months = serializers.SerializerMethodField()
    region_name = serializers.SerializerMethodField()
    provider_id = serializers.IntegerField(source='service.provider.id', read_only=True)
    provider_business_name = serializers.CharField(source='service.provider.business_name', read_only=True)
    user_name = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    request_type_display = serializers.CharField(source='get_request_type_display', read_only=True)
    primary_image = serializers.SerializerMethodField()
    is_contact_unlocked = serializers.SerializerMethodField()
    phone = serializers.SerializerMethodField()
    email = serializers.SerializerMethodField()

    def get_user_name(self, obj):
        profile = getattr(obj.user, 'foreigner_profile', None)
        return (profile.full_name if profile and profile.full_name else '') or obj.user.username or obj.user.email

    def get_primary_image(self, obj):
        if obj.service:
            media = obj.service.media_files.first()
            if media:
                return media.file_url
        return None

    def get_deposit_amount(self, obj):
        if obj.service and hasattr(obj.service, 'listing_detail') and obj.service.listing_detail:
            dep = obj.service.listing_detail.deposit_amount
            if dep is not None:
                return str(dep)
        return str(obj.service.price) if obj.service else '0'

    def get_min_lease_months(self, obj):
        if obj.service and hasattr(obj.service, 'listing_detail') and obj.service.listing_detail:
            return obj.service.listing_detail.min_lease_months or 1
        return 1

    def get_region_name(self, obj):
        if obj.service and obj.service.region:
            return obj.service.region.name
        return ''

    def _check_unlocked(self, obj):
        """
        Thông tin liên hệ (SĐT/Email) chỉ mở khóa khi:
        1. Yêu cầu là nộp hồ sơ ứng tuyển việc làm ('job_application') để Nhà tuyển dụng liên hệ phỏng vấn.
        2. Yêu cầu đã chuyển sang trạng thái 'converted' (Đã chốt cọc/thuê/trúng tuyển), HOẶC
        3. Khách hàng đã có đơn đặt cọc (Booking) ở trạng thái CONFIRMED / COMPLETED cho dịch vụ này.
        """
        if obj.request_type == 'job_application':
            return True
        if obj.status == 'converted':
            return True
        if obj.user_id and obj.service_id:
            from django.db.models import Q
            return Booking.objects.filter(
                user_id=obj.user_id,
                status__in=[BookingStatus.CONFIRMED, BookingStatus.COMPLETED]
            ).filter(
                Q(service_id=obj.service_id) | Q(tour_departure__tour_detail__service_id=obj.service_id)
            ).exists()
        return False

    def get_is_contact_unlocked(self, obj):
        return self._check_unlocked(obj)

    def get_phone(self, obj):
        if self._check_unlocked(obj):
            return obj.phone
        return mask_phone_number(obj.phone)

    def get_email(self, obj):
        if self._check_unlocked(obj):
            return obj.email or (obj.user.email if obj.user else '')
        raw_email = obj.email or (obj.user.email if obj.user else '')
        return mask_email_address(raw_email)

    class Meta:
        from apps.interactions.models import ContactRequest
        model = ContactRequest
        fields = [
            'id', 'service_id', 'service_title', 'service_type',
            'service_price', 'deposit_amount', 'min_lease_months', 'region_name',
            'provider_id', 'provider_business_name',
            'user', 'user_name',
            'request_type', 'request_type_display',
            'is_contact_unlocked', 'phone', 'email',
            'move_in_date', 'lease_months',
            'message', 'provider_note',
            'status', 'status_display',
            'primary_image', 'created_at', 'updated_at'
        ]
        read_only_fields = ['id', 'user', 'created_at', 'updated_at']


class ContactRequestCreateSerializer(serializers.ModelSerializer):
    service_id = serializers.IntegerField(write_only=True)

    class Meta:
        from apps.interactions.models import ContactRequest
        model = ContactRequest
        fields = [
            'service_id', 'request_type', 'phone', 'email',
            'move_in_date', 'lease_months', 'message'
        ]
        extra_kwargs = {
            'phone': {'required': False, 'allow_blank': True},
            'email': {'required': False, 'allow_blank': True},
        }

    def validate_service_id(self, value):
        from apps.services.models import Service, ServiceStatus
        try:
            Service.objects.get(pk=value, status=ServiceStatus.PUBLISHED)
        except Service.DoesNotExist:
            raise serializers.ValidationError("Dịch vụ không tồn tại hoặc chưa được xuất bản.")
        return value

    def validate_message(self, value):
        return sanitize_in_app_message(value)

    def validate(self, attrs):
        move_in = attrs.get('move_in_date')
        if move_in and move_in < timezone.now().date():
            raise serializers.ValidationError({"move_in_date": "Ngày dự kiến nhận nhà không được ở trong quá khứ."})
        return attrs


class NotificationSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị thông báo trên Chuông thông báo (Notification Bell).
    """
    type_display = serializers.CharField(source='get_type_display', read_only=True)
    is_reminder = serializers.SerializerMethodField()

    class Meta:
        model = Notification
        fields = [
            'id',
            'type',
            'type_display',
            'title',
            'content',
            'action_url',
            'dedup_key',
            'is_reminder',
            'is_read',
            'scheduled_at',
            'sent_at'
        ]
        read_only_fields = fields

    def get_is_reminder(self, obj):
        return bool(obj.dedup_key) or obj.type in ('tour_reminder', 'visa_reminder', 'lease_reminder')


class BookingPaymentQRSerializer(serializers.Serializer):
    """
    Serializer sinh thông tin thanh toán VietQR theo mô hình Trung gian giữ tiền (Escrow).
    """
    booking_id = serializers.IntegerField()
    status = serializers.CharField()
    tour_title = serializers.CharField()
    departure_date = serializers.DateField()
    quantity = serializers.IntegerField()
    total_amount = serializers.DecimalField(max_digits=12, decimal_places=2)

    # Thông tin Ngân hàng thụ hưởng của Nền tảng Vietual
    bank_code = serializers.CharField()
    bank_account_no = serializers.CharField()
    bank_account_holder = serializers.CharField()
    transfer_content = serializers.CharField()
    qr_url = serializers.CharField()
    escrow_notice = serializers.CharField()


class WalletTransactionSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị chi tiết biến động số dư Ví.
    """
    tx_type_display = serializers.CharField(source='get_tx_type_display', read_only=True)
    booking_id = serializers.IntegerField(source='booking.id', read_only=True, allow_null=True)

    class Meta:
        from apps.interactions.models import WalletTransaction
        model = WalletTransaction
        fields = [
            'id',
            'amount',
            'balance_after',
            'tx_type',
            'tx_type_display',
            'description',
            'booking_id',
            'created_at'
        ]
        read_only_fields = fields


class DepositRequestSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị yêu cầu nạp tiền vào ví.
    """
    user_email = serializers.CharField(source='user.email', read_only=True)
    user_name = serializers.SerializerMethodField()
    channel_display = serializers.CharField(source='get_channel_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    amount_usd = serializers.SerializerMethodField()
    qr_url = serializers.SerializerMethodField()
    bank_info = serializers.SerializerMethodField()

    def get_user_name(self, obj):
        profile = getattr(obj.user, 'foreigner_profile', None)
        return (profile.full_name if profile and profile.full_name else '') or obj.user.username or obj.user.email

    def get_amount_usd(self, obj):
        from apps.interactions.services.exchange_rate import convert_vnd_to_usd
        return str(convert_vnd_to_usd(obj.amount))

    def get_bank_info(self, obj):
        return {
            'bank_code': getattr(settings, 'PLATFORM_BANK_CODE', 'MB'),
            'bank_account_no': getattr(settings, 'PLATFORM_BANK_ACCOUNT_NO', '0358967246'),
            'bank_account_holder': getattr(settings, 'PLATFORM_BANK_ACCOUNT_HOLDER', 'LE VAN TRI'),
        }

    def get_qr_url(self, obj):
        if obj.channel == 'vietqr_bank' and obj.status == 'pending':
            bank_code = getattr(settings, 'PLATFORM_BANK_CODE', 'MB')
            acc_no = getattr(settings, 'PLATFORM_BANK_ACCOUNT_NO', '0358967246')
            acc_name = getattr(settings, 'PLATFORM_BANK_ACCOUNT_HOLDER', 'LE VAN TRI')
            memo = obj.transfer_memo or f"VIETUAL NAP {obj.id}"
            encoded_memo = urllib.parse.quote(memo)
            encoded_name = urllib.parse.quote(acc_name)
            amount_int = int(obj.amount)
            return f"https://img.vietqr.io/image/{bank_code}-{acc_no}-compact2.png?amount={amount_int}&addInfo={encoded_memo}&accountName={encoded_name}"
        return None

    class Meta:
        from apps.interactions.models import DepositRequest
        model = DepositRequest
        fields = [
            'id',
            'user_email',
            'user_name',
            'amount',
            'amount_usd',
            'channel',
            'channel_display',
            'status',
            'status_display',
            'transfer_memo',
            'stripe_payment_id',
            'qr_url',
            'bank_info',
            'created_at',
            'approved_at',
            'admin_note'
        ]
        read_only_fields = fields


class DepositCreateSerializer(serializers.Serializer):
    """
    Serializer nhận yêu cầu nạp tiền (qua Thẻ quốc tế hoặc VietQR).
    """
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal('10000.00'), required=True)
    channel = serializers.ChoiceField(choices=['stripe_card', 'vietqr_bank'], default='stripe_card')
    card_number = serializers.CharField(required=False, allow_blank=True, max_length=20)
    card_exp = serializers.CharField(required=False, allow_blank=True, max_length=10)
    card_cvc = serializers.CharField(required=False, allow_blank=True, max_length=5)


class WithdrawalRequestSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị yêu cầu rút tiền của Provider.
    """
    provider_name = serializers.SerializerMethodField()
    provider_email = serializers.CharField(source='provider.email', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)

    def get_provider_name(self, obj):
        provider_profile = getattr(obj.provider, 'provider_profile', None)
        return (provider_profile.business_name if provider_profile else '') or obj.provider.username

    class Meta:
        from apps.interactions.models import WithdrawalRequest
        model = WithdrawalRequest
        fields = [
            'id',
            'provider_name',
            'provider_email',
            'amount',
            'status',
            'status_display',
            'bank_code',
            'bank_account_no',
            'bank_account_holder',
            'created_at',
            'completed_at',
            'admin_note'
        ]
        read_only_fields = fields


class WithdrawalCreateSerializer(serializers.Serializer):
    """
    Serializer yêu cầu rút tiền về tài khoản ngân hàng.
    """
    amount = serializers.DecimalField(max_digits=14, decimal_places=2, min_value=Decimal('50000.00'), required=True)
    bank_code = serializers.CharField(max_length=50, required=True)
    bank_account_no = serializers.CharField(max_length=50, required=True)
    bank_account_holder = serializers.CharField(max_length=255, required=True)
