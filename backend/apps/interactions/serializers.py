import re
import urllib.parse
from decimal import Decimal
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from apps.interactions.models import (
    Booking,
    BookingStatus,
    BookingType,
    PayoutStatus,
    Notification,
    Review,
    ReviewContentType,
    BookingDispute,
    DisputeEvidenceFile,
    DisputeReasonCategory,
    DisputeStatus,
)
from apps.services.models import TourDeparture, ServiceStatus


CANCELLATION_TIER_LABELS = {
    'flexible': 'Gói Linh hoạt (Trước >= 2 ngày hoàn 100%, trước 1 ngày hoàn 80%)',
    'moderate': 'Gói Tiêu chuẩn (Trước >= 5 ngày hoàn 100%, trước 2-4 ngày hoàn 80%)',
    'strict': 'Gói Nghiêm ngặt (Trước >= 14 ngày hoàn 100%, trước 7-13 ngày hoàn 50%)',
}


def calculate_cancellation_refund(booking, today=None):
    """
    Tính toán tỷ lệ % hoàn tiền, số tiền thực hoàn về Ví khách và khả năng được hủy đơn
    dựa trên Gói chính sách hoàn hủy chuẩn OTA (Airbnb / Booking.com / Klook).
    """
    if today is None:
        today = timezone.localdate()

    total_amount = Decimal(str(booking.total_amount or 0))

    if booking.status in [BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.REFUNDED]:
        return {
            'can_cancel': False,
            'refund_rate': 0,
            'refund_amount': Decimal('0.00'),
            'tier': 'none',
            'tier_label': '',
            'days_until_event': None,
            'reason': f"Đơn đang ở trạng thái '{booking.get_status_display()}', không thể hủy.",
        }

    # Đơn chưa thanh toán -> hủy giữ chỗ tự do, hoàn 0đ vì chưa thu tiền
    if booking.status in [BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT]:
        return {
            'can_cancel': True,
            'refund_rate': 100,
            'refund_amount': Decimal('0.00'),
            'tier': 'unpaid',
            'tier_label': 'Chưa thanh toán (Hủy giữ chỗ miễn phí)',
            'days_until_event': None,
            'reason': 'Đơn chưa thanh toán sẽ được hủy giữ chỗ ngay lập tức.',
        }

    # Đơn eSIM/SIM đã xác nhận thanh toán (đã mở mã QR kích hoạt) -> Khóa hủy theo chuẩn Klook
    if booking.booking_type == BookingType.SIM_PURCHASE:
        return {
            'can_cancel': False,
            'refund_rate': 0,
            'refund_amount': Decimal('0.00'),
            'tier': 'non_refundable',
            'tier_label': 'Không hoàn hủy sau khi xuất mã SIM/eSIM',
            'days_until_event': 0,
            'reason': 'Gói SIM/eSIM đã mở khóa mã QR kích hoạt điện tử nên không hỗ trợ hủy hoàn tiền.',
        }

    # Đơn Đặt cọc nhà / Thuê xe
    if booking.booking_type in [BookingType.HOUSE_DEPOSIT, BookingType.VEHICLE_RENTAL]:
        event_date = booking.move_in_date or today
        days_left = (event_date - today).days
        label = 'nhận nhà' if booking.booking_type == BookingType.HOUSE_DEPOSIT else 'nhận xe'
        if days_left >= 5:
            rate = 100
        elif days_left >= 2:
            rate = 80
        else:
            return {
                'can_cancel': False,
                'refund_rate': 0,
                'refund_amount': Decimal('0.00'),
                'tier': 'moderate',
                'tier_label': CANCELLATION_TIER_LABELS['moderate'],
                'days_until_event': days_left,
                'reason': f"Chính sách hủy cọc giữ chỗ: Chỉ được hủy trước ngày {label} tối thiểu 2 ngày (Ngày hẹn: {event_date.strftime('%d/%m/%Y')}).",
            }
        refund_amt = (total_amount * Decimal(rate) / Decimal(100)).quantize(Decimal('1.00'))
        return {
            'can_cancel': True,
            'refund_rate': rate,
            'refund_amount': refund_amt,
            'tier': 'moderate',
            'tier_label': CANCELLATION_TIER_LABELS['moderate'],
            'days_until_event': days_left,
            'reason': f"Còn {days_left} ngày trước ngày {label}: Hoàn {rate}% trực tiếp về thẻ Visa/Mastercard.",
        }

    # Đơn Tour du lịch: áp dụng theo gói của TourDetail (flexible / moderate / strict)
    dep_date = booking.tour_departure.departure_date if booking.tour_departure else today
    days_left = (dep_date - today).days
    td = getattr(booking.tour_departure, 'tour_detail', None) if booking.tour_departure else None
    tier = getattr(td, 'cancellation_policy_tier', None) or 'moderate'
    tier_label = CANCELLATION_TIER_LABELS.get(tier, CANCELLATION_TIER_LABELS['moderate'])

    if tier == 'flexible':
        if days_left >= 2:
            rate = 100
        elif days_left == 1:
            rate = 80
        else:
            rate = 0
        min_days = 1
    elif tier == 'strict':
        if days_left >= 14:
            rate = 100
        elif days_left >= 7:
            rate = 50
        else:
            rate = 0
        min_days = 7
    else:  # moderate (mặc định)
        if days_left >= 5:
            rate = 100
        elif days_left >= 2:
            rate = 80
        else:
            rate = 0
        min_days = 2

    if rate == 0:
        return {
            'can_cancel': False,
            'refund_rate': 0,
            'refund_amount': Decimal('0.00'),
            'tier': tier,
            'tier_label': tier_label,
            'days_until_event': days_left,
            'reason': (
                f"Chính sách hủy tour: Theo {tier_label}, đơn chỉ được hủy tự động trước ngày khởi hành tối thiểu {min_days} ngày "
                f"(Ngày đi: {dep_date.strftime('%d/%m/%Y')}). Vui lòng liên hệ Hỗ trợ nếu có sự cố bất khả kháng."
            ),
        }

    refund_amt = (total_amount * Decimal(rate) / Decimal(100)).quantize(Decimal('1.00'))
    return {
        'can_cancel': True,
        'refund_rate': rate,
        'refund_amount': refund_amt,
        'tier': tier,
        'tier_label': tier_label,
        'days_until_event': days_left,
        'reason': f"Còn {days_left} ngày trước khởi hành ({tier_label}): Hoàn {rate}% trực tiếp về thẻ Visa/Mastercard.",
    }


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


def evaluate_dispute_eligibility(booking, now=None):
    """
    Kiểm tra quyền bấm Khiếu nại / Báo cáo hoàn tiền của khách hàng theo 2 quy tắc thời gian chuẩn Sàn:
    1. Chỉ mở quyền khiếu nại SAU GIỜ KHỞI HÀNH / BÀN GIAO DỊCH VỤ (now >= service_start_at).
    2. Khi Nhà cung cấp bấm Hoàn thành dịch vụ, khách hàng có ĐÚNG 2 NGÀY (48 giờ) để khiếu nại.
       Nếu khách đã chủ động bấm Hoàn thành chuyến đi, hoặc quá 2 ngày (hệ thống tự động hoàn tất),
       quyền khiếu nại sẽ đóng lại để mở khóa Giải ngân cho Admin.
    """
    if now is None:
        now = timezone.now()

    if booking.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
        return (
            False,
            f"Chỉ có thể khiếu nại đơn đã thanh toán. Đơn hiện tại ở trạng thái '{booking.get_status_display()}'."
        )

    if booking.is_disputed or booking.dispute_status == DisputeStatus.PENDING:
        return (
            False,
            "Đơn đặt chỗ này đã có một khiếu nại đang chờ Admin thẩm định và xử lý."
        )

    if booking.dispute_status == DisputeStatus.RESOLVED_REFUNDED:
        return (
            False,
            "Đơn đặt chỗ này đã được giải quyết hoàn tiền trước đó."
        )

    if booking.payout_status == PayoutStatus.PAID:
        return (
            False,
            "Đơn đặt chỗ này đã hoàn tất quyết toán giải ngân cho Nhà cung cấp."
        )

    start_dt = booking.get_service_start_datetime()
    if start_dt and now < start_dt:
        local_start = timezone.localtime(start_dt)
        return (
            False,
            f"Chuyến đi / Dịch vụ chưa bắt đầu (Giờ khởi hành: {local_start.strftime('%H:%M ngày %d/%m/%Y')}). "
            f"Quyền bấm khiếu nại báo cáo hoàn tiền chỉ mở sau giờ khởi hành."
        )

    if booking.status == BookingStatus.COMPLETED and booking.customer_completed_at and not booking.customer_auto_completed:
        return (
            False,
            "Bạn đã xác nhận hoàn thành chuyến đi cho đơn này nên thời hạn khiếu nại đã kết thúc."
        )

    if booking.customer_auto_completed:
        return (
            False,
            "Đã hết thời hạn 2 ngày (48 giờ) khiếu nại sau khi dịch vụ hoàn thành. Chuyến đi đã tự động hoàn tất."
        )

    deadline = booking.get_dispute_deadline()
    if deadline and now > deadline:
        local_dl = timezone.localtime(deadline)
        return (
            False,
            f"Đã hết thời hạn 2 ngày (48 giờ) khiếu nại kể từ khi dịch vụ hoàn thành (Hạn chót: {local_dl.strftime('%H:%M ngày %d/%m/%Y')})."
        )

    return True, ""


class BookingCreateSerializer(serializers.Serializer):
    """
    Serializer nhận yêu cầu đặt chỗ Tour, Đặt cọc giữ nhà hoặc Thuê xe / Mua SIM.
    """
    booking_type = serializers.ChoiceField(choices=['tour', 'house_deposit', 'vehicle_rental', 'sim_purchase'], default='tour', required=False)
    # Tour fields
    tour_departure_id = serializers.IntegerField(required=False, allow_null=True)
    quantity = serializers.IntegerField(min_value=1, default=1, required=False)
    adult_quantity = serializers.IntegerField(min_value=0, required=False, allow_null=True)
    child_quantity = serializers.IntegerField(min_value=0, default=0, required=False)
    free_child_quantity = serializers.IntegerField(min_value=0, default=0, required=False)
    customer_pickup_address = serializers.CharField(required=False, allow_blank=True, default='')
    # House deposit & Vehicle rental fields
    service_id = serializers.IntegerField(required=False, allow_null=True)
    move_in_date = serializers.DateField(required=False, allow_null=True)
    check_out_date = serializers.DateField(required=False, allow_null=True)
    rental_days = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    rental_mode = serializers.CharField(required=False, allow_blank=True, default='')
    lease_duration_months = serializers.IntegerField(min_value=1, required=False, allow_null=True)
    # SIM package fields
    sim_days = serializers.IntegerField(min_value=1, max_value=90, required=False, allow_null=True)
    sim_data_plan = serializers.ChoiceField(
        choices=['1gb', '2gb', '3gb', '5gb', 'unlimited'],
        required=False,
        allow_blank=True,
        allow_null=True
    )
    contact_request_id = serializers.IntegerField(required=False, allow_null=True)
    note = serializers.CharField(required=False, allow_blank=True, default='')
    # Stripe card payment fields
    card_number = serializers.CharField(required=False, allow_blank=True, max_length=25, default='')
    card_exp = serializers.CharField(required=False, allow_blank=True, max_length=10, default='')
    card_cvc = serializers.CharField(required=False, allow_blank=True, max_length=6, default='')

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
            now = timezone.now()
            if departure.departure_date < timezone.localdate():
                raise serializers.ValidationError("Chuyến khởi hành này đã qua thời gian đăng ký.")
            if departure.is_past_cutoff(now):
                cutoff_dt = timezone.localtime(departure.get_cutoff_datetime())
                dep_dt = timezone.localtime(departure.get_departure_datetime())
                cutoff_h = departure.get_cutoff_hours()
                raise serializers.ValidationError(
                    f"Chuyến khởi hành lúc {dep_dt.strftime('%H:%M ngày %d/%m/%Y')} đã đóng cổng nhận đặt chỗ "
                    f"(Hệ thống khóa đặt chỗ trước {cutoff_h} giờ, hạn chót đặt là {cutoff_dt.strftime('%H:%M %d/%m/%Y')})."
                )
            pickup_type = getattr(departure.tour_detail, 'pickup_type', 'meeting_point')
            cust_addr = (attrs.get('customer_pickup_address') or '').strip()
            if pickup_type == 'customer_location' and len(cust_addr) < 5:
                raise serializers.ValidationError({
                    "customer_pickup_address": "Tour này đón khách tận nơi. Vui lòng nhập địa chỉ khách sạn / điểm đón của bạn (tối thiểu 5 ký tự)."
                })
            attrs['customer_pickup_address'] = cust_addr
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
            if move_in < timezone.localdate():
                raise serializers.ValidationError({"move_in_date": "Ngày nhận nhà không được ở trong quá khứ."})
            if getattr(service, 'listing_detail', None) and service.listing_detail.is_past_cutoff(move_in):
                ld = service.listing_detail
                cutoff_dt = timezone.localtime(ld.get_cutoff_datetime(move_in))
                handover_dt = timezone.localtime(ld.get_handover_datetime(move_in))
                raise serializers.ValidationError({
                    "move_in_date": (
                        f"Đã qua giờ khóa đặt chỗ trong ngày cho lịch nhận nhà {handover_dt.strftime('%H:%M %d/%m/%Y')} "
                        f"(Hệ thống khóa đặt trước {ld.booking_cutoff_hours} giờ, hạn chót {cutoff_dt.strftime('%H:%M %d/%m/%Y')}). Vui lòng chọn ngày tiếp theo."
                    )
                })
            
            check_out = attrs.get('check_out_date')
            ld = getattr(service, 'listing_detail', None)
            allows_st = bool(getattr(ld, 'allows_short_term', False)) if ld else False
            daily_price = Decimal(str(getattr(ld, 'daily_price', 0) or 0)) if ld else Decimal('0')
            monthly_price = Decimal(str(service.price or 0))
            min_days = int(getattr(ld, 'min_lease_days', 1) or 1) if ld else 1
            min_lease = int(getattr(ld, 'min_lease_months', 1) or 1) if ld else 1

            if check_out:
                if check_out <= move_in:
                    raise serializers.ValidationError({
                        "check_out_date": "Ngày trả nhà (kết thúc thuê) phải sau ngày nhận nhà ít nhất 1 ngày."
                    })
                r_days = (check_out - move_in).days
                if r_days < 30:
                    if not allows_st or daily_price <= 0:
                        raise serializers.ValidationError({
                            "check_out_date": f"Căn hộ này không nhận thuê ngắn ngày theo ngày (thời hạn tối thiểu {min_lease} tháng)."
                        })
                    if r_days < min_days:
                        raise serializers.ValidationError({
                            "check_out_date": f"Số ngày thuê ngắn hạn tối thiểu của căn hộ này là {min_days} ngày."
                        })
                    computed_amount = (daily_price * Decimal(r_days)).quantize(Decimal('1.00'))
                    attrs['rental_mode'] = 'daily'
                    attrs['rental_days'] = r_days
                    attrs['lease_duration_months'] = 1
                else:
                    full_months = r_days // 30
                    rem_days = r_days % 30
                    if not allows_st and full_months < min_lease:
                        raise serializers.ValidationError({
                            "check_out_date": f"Thời hạn thuê tối thiểu của căn hộ này là {min_lease} tháng ({min_lease * 30} ngày)."
                        })
                    eff_daily = daily_price if daily_price > 0 else (monthly_price / Decimal(30)).quantize(Decimal('1.00'))
                    computed_amount = ((monthly_price * Decimal(full_months)) + (eff_daily * Decimal(rem_days))).quantize(Decimal('1.00'))
                    attrs['rental_mode'] = 'monthly'
                    attrs['rental_days'] = r_days
                    attrs['lease_duration_months'] = max(1, full_months)

                # Kiểm tra trùng lịch theo khoảng ngày [move_in, check_out)
                overlapping = Booking.objects.filter(
                    booking_type=BookingType.HOUSE_DEPOSIT,
                    service=service,
                    status__in=[BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT, BookingStatus.CONFIRMED],
                    check_out_date__isnull=False,
                    move_in_date__lt=check_out,
                    check_out_date__gt=move_in,
                ).exists()
                if overlapping:
                    raise serializers.ValidationError({
                        "check_out_date": "Căn hộ đã có lịch đặt trùng trong khoảng ngày bạn chọn. Vui lòng chọn khoảng ngày khác."
                    })
                attrs['computed_house_amount'] = computed_amount
            else:
                lease_months = attrs.get('lease_duration_months') or 1
                if lease_months < min_lease:
                    raise serializers.ValidationError({
                        "lease_duration_months": f"Thời hạn thuê tối thiểu của căn hộ này là {min_lease} tháng."
                    })
                dep_amt = getattr(ld, 'deposit_amount', None) if ld else None
                if dep_amt is None:
                    dep_amt = monthly_price
                attrs['computed_house_amount'] = Decimal(str(dep_amt or 0))
                attrs['rental_mode'] = 'monthly'
                attrs['rental_days'] = lease_months * 30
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
            if pickup_date < timezone.localdate():
                raise serializers.ValidationError({"move_in_date": "Ngày nhận xe không được ở trong quá khứ."})
            if getattr(service, 'listing_detail', None) and service.listing_detail.is_past_cutoff(pickup_date):
                ld = service.listing_detail
                cutoff_dt = timezone.localtime(ld.get_cutoff_datetime(pickup_date))
                handover_dt = timezone.localtime(ld.get_handover_datetime(pickup_date))
                raise serializers.ValidationError({
                    "move_in_date": (
                        f"Đã qua giờ khóa đặt xe trong ngày cho lịch nhận xe {handover_dt.strftime('%H:%M %d/%m/%Y')} "
                        f"(Hệ thống khóa đặt trước {ld.booking_cutoff_hours} giờ, hạn chót {cutoff_dt.strftime('%H:%M %d/%m/%Y')}). Vui lòng chọn ngày tiếp theo."
                    )
                })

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

            sim_days = attrs.get('sim_days')
            sim_data_plan = attrs.get('sim_data_plan')
            sim_plan_daily_prices = {
                '1gb': 25000,
                '2gb': 35000,
                '3gb': 48000,
                '5gb': 65000,
                'unlimited': 85000,
            }
            if sim_days and sim_data_plan in sim_plan_daily_prices:
                safe_days = max(1, int(sim_days))
                if safe_days >= 30:
                    discount = 0.75
                elif safe_days >= 15:
                    discount = 0.82
                elif safe_days >= 10:
                    discount = 0.88
                elif safe_days >= 7:
                    discount = 0.92
                else:
                    discount = 1.0
                single_sim_price = Decimal(int(round((sim_plan_daily_prices[sim_data_plan] * safe_days * discount) / 1000.0) * 1000))
                attrs['computed_sim_amount'] = single_sim_price * Decimal(qty)
                attrs['sim_days_effective'] = safe_days
            else:
                attrs['computed_sim_amount'] = Decimal(str(service.price or 0)) * Decimal(qty)
                attrs['sim_days_effective'] = int(sim_days or 1)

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
    departure_time = serializers.SerializerMethodField()
    service_start_at = serializers.SerializerMethodField()
    dispute_deadline_at = serializers.SerializerMethodField()
    payment_expires_at = serializers.SerializerMethodField()
    move_in_date = serializers.DateField(read_only=True)
    check_out_date = serializers.DateField(read_only=True)
    rental_days = serializers.IntegerField(read_only=True)
    rental_mode = serializers.CharField(read_only=True)
    lease_duration_months = serializers.IntegerField(read_only=True)
    adult_quantity = serializers.IntegerField(read_only=True)
    child_quantity = serializers.IntegerField(read_only=True)
    free_child_quantity = serializers.IntegerField(read_only=True)
    payment_channel = serializers.CharField(read_only=True)
    stripe_payment_id = serializers.CharField(read_only=True)
    customer_pickup_address = serializers.CharField(read_only=True)
    unit_price = serializers.SerializerMethodField()
    child_price = serializers.SerializerMethodField()
    tour_category = serializers.SerializerMethodField()
    duration_display = serializers.SerializerMethodField()
    pickup_type = serializers.SerializerMethodField()
    meeting_point = serializers.SerializerMethodField()
    pickup_location = serializers.SerializerMethodField()
    cancellation_policy_tier = serializers.SerializerMethodField()
    refund_policy = serializers.SerializerMethodField()
    refund_amount = serializers.DecimalField(max_digits=12, decimal_places=2, read_only=True)
    refund_preview = serializers.SerializerMethodField()
    review = serializers.SerializerMethodField()
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    payout_status_display = serializers.CharField(source='get_payout_status_display', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    user_name = serializers.SerializerMethodField()
    tour_image = serializers.SerializerMethodField()
    transfer_memo = serializers.SerializerMethodField()
    unlocked_address = serializers.SerializerMethodField()
    unlocked_provider_email = serializers.SerializerMethodField()
    unlocked_sim_data = serializers.SerializerMethodField()
    dispute_status_display = serializers.CharField(source='get_dispute_status_display', read_only=True)
    can_provider_complete = serializers.SerializerMethodField()
    can_customer_complete = serializers.SerializerMethodField()
    can_dispute = serializers.SerializerMethodField()
    can_dispute_reason = serializers.SerializerMethodField()
    can_admin_payout = serializers.SerializerMethodField()
    admin_payout_lock_reason = serializers.SerializerMethodField()
    latest_dispute = serializers.SerializerMethodField()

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

    def get_departure_time(self, obj):
        if obj.tour_departure:
            return obj.tour_departure.get_effective_departure_time().strftime('%H:%M')
        if obj.service and hasattr(obj.service, 'listing_detail') and obj.service.listing_detail:
            if obj.booking_type in [BookingType.HOUSE_DEPOSIT, BookingType.VEHICLE_RENTAL]:
                return obj.service.listing_detail.get_handover_time().strftime('%H:%M')
        return None

    def get_service_start_at(self, obj):
        dt = obj.get_service_start_datetime()
        return timezone.localtime(dt).isoformat() if dt else None

    def get_dispute_deadline_at(self, obj):
        dl = obj.get_dispute_deadline()
        return timezone.localtime(dl).isoformat() if dl else None

    def get_payment_expires_at(self, obj):
        if obj.status not in [BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT] or not obj.booked_at:
            return None
        expires_at = obj.booked_at + timezone.timedelta(minutes=15)
        if obj.tour_departure:
            cutoff_dt = obj.tour_departure.get_cutoff_datetime()
            if cutoff_dt and cutoff_dt < expires_at:
                expires_at = cutoff_dt
        return timezone.localtime(expires_at).isoformat()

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

    def get_pickup_type(self, obj):
        td = self._get_tour_detail(obj)
        return getattr(td, 'pickup_type', 'meeting_point') if td else None

    def get_meeting_point(self, obj):
        td = self._get_tour_detail(obj)
        if not td:
            return None
        if getattr(td, 'pickup_type', 'meeting_point') == 'customer_location':
            return obj.customer_pickup_address or 'Đón tận nơi theo địa chỉ khách cung cấp'
        addr = (getattr(td, 'meeting_point_address', '') or '').strip()
        if addr:
            return addr
        # Fallback điểm hẹn đầu tiên trong itinerary hoặc tên khu vực
        itin = getattr(td, 'itinerary', None) or []
        if isinstance(itin, list) and len(itin) > 0 and isinstance(itin[0], dict):
            first_loc = (itin[0].get('location_name') or '').strip()
            if first_loc:
                return first_loc
        s = self._get_service(obj)
        return f"Điểm tập kết trung tâm {s.region.name}" if (s and s.region) else ''

    def get_pickup_location(self, obj):
        """
        Địa chỉ chuẩn để mở Google Maps chỉ đường hai chiều:
        - Nếu Tour đón khách tận nơi (customer_location) -> chỉ đường thẳng tới địa chỉ khách cung cấp!
        - Nếu Tour đón tập trung (meeting_point) -> chỉ đường tới địa chỉ điểm hẹn tập trung của Tour!
        - Nếu Nhà / Xe -> chỉ đường tới địa chỉ bàn giao!
        """
        td = self._get_tour_detail(obj)
        if td:
            if getattr(td, 'pickup_type', 'meeting_point') == 'customer_location' and obj.customer_pickup_address:
                return obj.customer_pickup_address
            return self.get_meeting_point(obj)
        return self.get_unlocked_address(obj)

    def get_cancellation_policy_tier(self, obj):
        td = self._get_tour_detail(obj)
        return getattr(td, 'cancellation_policy_tier', 'moderate') if td else 'moderate'

    def get_refund_policy(self, obj):
        td = self._get_tour_detail(obj)
        return td.refund_policy if td else ''

    def get_refund_preview(self, obj):
        info = calculate_cancellation_refund(obj)
        return {
            'can_cancel': info['can_cancel'],
            'refund_rate': info['refund_rate'],
            'refund_amount': float(info['refund_amount']),
            'tier': info['tier'],
            'tier_label': info['tier_label'],
            'days_until_event': info['days_until_event'],
            'reason': info['reason'],
        }

    def get_review(self, obj):
        rev = Review.objects.filter(
            content_type=ReviewContentType.BOOKING,
            object_id=obj.id,
        ).first()
        if not rev:
            return None
        return {
            'id': rev.id,
            'rating': rev.rating,
            'comment': rev.comment or '',
            'created_at': rev.created_at,
        }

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

    def get_can_provider_complete(self, obj):
        if obj.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return False
        if obj.provider_completed:
            return False
        today = timezone.localdate()
        if obj.tour_departure:
            dep_date = obj.tour_departure.departure_date
            td = getattr(obj.tour_departure, 'tour_detail', None)
            dur = max(1, int(getattr(td, 'duration_days', 1) or 1))
            end_date = dep_date + timezone.timedelta(days=dur - 1)
            return today > end_date
        if obj.move_in_date:
            return today > obj.move_in_date
        return True

    def get_can_customer_complete(self, obj):
        return (
            obj.status == BookingStatus.CONFIRMED and
            obj.provider_completed and
            not obj.is_disputed
        )

    def get_can_dispute(self, obj):
        ok, _ = evaluate_dispute_eligibility(obj)
        return ok

    def get_can_dispute_reason(self, obj):
        _, reason = evaluate_dispute_eligibility(obj)
        return reason

    def get_can_admin_payout(self, obj):
        if not obj.provider_completed:
            return False
        if obj.is_disputed or obj.dispute_status == DisputeStatus.PENDING:
            return False
        if obj.payout_status not in [PayoutStatus.PENDING, PayoutStatus.ELIGIBLE]:
            return False
        return (
            obj.status == BookingStatus.COMPLETED or
            obj.dispute_status == DisputeStatus.REJECTED
        )

    def get_admin_payout_lock_reason(self, obj):
        if obj.payout_status == PayoutStatus.PAID:
            return "Đã giải ngân"
        if obj.status == BookingStatus.REFUNDED or obj.payout_status == PayoutStatus.REFUNDED:
            return "Đơn đã hoàn tiền"
        if obj.is_disputed or obj.dispute_status == DisputeStatus.PENDING:
            return "Đơn đang có khiếu nại chờ xử lý"
        if not obj.provider_completed:
            return "Chờ NCC hoàn thành"
        if obj.status != BookingStatus.COMPLETED and obj.dispute_status != DisputeStatus.REJECTED:
            dl = obj.get_dispute_deadline()
            if dl:
                now = timezone.now()
                rem_seconds = max(0, (dl - now).total_seconds())
                rem_hours = int(rem_seconds // 3600)
                rem_mins = int((rem_seconds % 3600) // 60)
                if rem_hours > 0:
                    return f"Chờ hạn khiếu nại 2 ngày (còn {rem_hours}h {rem_mins}p)"
                return f"Chờ hạn khiếu nại 2 ngày (còn {rem_mins} phút)"
            return "Chờ khách xác nhận hoàn thành"
        return ""

    def get_latest_dispute(self, obj):
        d = obj.disputes.order_by('-created_at').first()
        if not d:
            return None
        evidence_files = DisputeEvidenceFileSerializer(
            d.evidence_files.all(), many=True, context=self.context
        ).data
        return {
            'id': d.id,
            'reason_category': d.reason_category,
            'reason_category_display': d.get_reason_category_display(),
            'title': d.title,
            'description': d.description,
            'evidence_images': d.evidence_images,
            'evidence_files': evidence_files,
            'requested_refund_amount': float(d.requested_refund_amount),
            'status': d.status,
            'status_display': d.get_status_display(),
            'actual_refund_amount': float(d.actual_refund_amount),
            'admin_resolution_note': d.admin_resolution_note,
            'created_at': d.created_at,
            'resolved_at': d.resolved_at,
        }

    is_checked_in = serializers.SerializerMethodField()

    def get_is_checked_in(self, obj):
        return bool(obj.checked_in_at)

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
            'departure_time',
            'service_start_at',
            'dispute_deadline_at',
            'move_in_date',
            'check_out_date',
            'rental_days',
            'rental_mode',
            'lease_duration_months',
            'unit_price',
            'child_price',
            'quantity',
            'adult_quantity',
            'child_quantity',
            'free_child_quantity',
            'payment_channel',
            'stripe_payment_id',
            'customer_pickup_address',
            'tour_category',
            'duration_display',
            'pickup_type',
            'meeting_point',
            'pickup_location',
            'cancellation_policy_tier',
            'refund_policy',
            'refund_amount',
            'refund_preview',
            'review',
            'voucher_code',
            'original_amount',
            'discount_amount',
            'total_amount',
            'commission_rate',
            'commission_amount',
            'provider_payout_amount',
            'status',
            'status_display',
            'payout_status',
            'payout_status_display',
            'provider_completed',
            'provider_completed_at',
            'customer_completed_at',
            'customer_auto_completed',
            'is_disputed',
            'dispute_status',
            'dispute_status_display',
            'can_provider_complete',
            'can_customer_complete',
            'can_dispute',
            'can_dispute_reason',
            'can_admin_payout',
            'admin_payout_lock_reason',
            'latest_dispute',
            'transfer_memo',
            'user_email',
            'user_name',
            'unlocked_address',
            'unlocked_provider_email',
            'unlocked_sim_data',
            'customer_transferred_at',
            'booked_at',
            'payment_expires_at',
            'paid_at',
            'payout_at',
            'refunded_at',
            'refund_reason',
            'cancelled_at',
            'checked_in_at',
            'is_checked_in'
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


class BookingReviewSerializer(serializers.ModelSerializer):
    """
    Serializer tạo & hiển thị đánh giá sau khi Booking chuyển sang trạng thái COMPLETED (Chức năng #9).
    """
    rating = serializers.IntegerField(min_value=1, max_value=5)
    comment = serializers.CharField(required=False, allow_blank=True, default='')
    user_name = serializers.SerializerMethodField(read_only=True)

    class Meta:
        model = Review
        fields = ['id', 'user_name', 'rating', 'comment', 'created_at']
        read_only_fields = ['id', 'user_name', 'created_at']

    def get_user_name(self, obj):
        profile = getattr(obj.user, 'foreigner_profile', None)
        return (profile.full_name if profile and profile.full_name else '') or obj.user.username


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


class DisputeEvidenceFileSerializer(serializers.ModelSerializer):
    file_url = serializers.SerializerMethodField()

    class Meta:
        model = DisputeEvidenceFile
        fields = ['id', 'file', 'file_url', 'uploaded_at']

    def get_file_url(self, obj):
        if not obj.file:
            return ''
        url = obj.file.url
        request = self.context.get('request') if hasattr(self, 'context') else None
        if request and url.startswith('/'):
            return request.build_absolute_uri(url)
        return url


class BookingDisputeSerializer(serializers.ModelSerializer):
    reason_category_display = serializers.CharField(source='get_reason_category_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    user_name = serializers.SerializerMethodField()
    user_email = serializers.CharField(source='user.email', read_only=True)
    service_title = serializers.SerializerMethodField()
    booking_total_amount = serializers.DecimalField(source='booking.total_amount', max_digits=12, decimal_places=2, read_only=True)
    provider_name = serializers.SerializerMethodField()
    provider_id = serializers.SerializerMethodField()
    evidence_files = DisputeEvidenceFileSerializer(many=True, read_only=True)

    class Meta:
        model = BookingDispute
        fields = [
            'id',
            'booking',
            'user',
            'user_name',
            'user_email',
            'service_title',
            'provider_id',
            'provider_name',
            'booking_total_amount',
            'reason_category',
            'reason_category_display',
            'title',
            'description',
            'evidence_images',
            'evidence_files',
            'requested_refund_amount',
            'status',
            'status_display',
            'admin_resolver',
            'actual_refund_amount',
            'admin_resolution_note',
            'created_at',
            'resolved_at',
        ]
        read_only_fields = ['id', 'user', 'status', 'admin_resolver', 'actual_refund_amount', 'created_at', 'resolved_at']

    def get_user_name(self, obj):
        profile = getattr(obj.user, 'foreigner_profile', None)
        return (profile.full_name if profile and profile.full_name else '') or obj.user.username or obj.user.email

    def _get_service(self, obj):
        b = obj.booking
        if b.service:
            return b.service
        if b.tour_departure and hasattr(b.tour_departure, 'tour_detail'):
            return b.tour_departure.tour_detail.service
        return None

    def get_service_title(self, obj):
        s = self._get_service(obj)
        return s.title if s else ''

    def get_provider_name(self, obj):
        s = self._get_service(obj)
        return s.provider.business_name if s and s.provider else ''

    def get_provider_id(self, obj):
        s = self._get_service(obj)
        return s.provider.id if s and s.provider else None


class DisputeCreateSerializer(serializers.Serializer):
    """
    Serializer nhận thông tin gửi khiếu nại / báo cáo dịch vụ từ khách hàng.
    """
    reason_category = serializers.ChoiceField(
        choices=DisputeReasonCategory.choices,
        default=DisputeReasonCategory.NOT_AS_DESCRIBED,
        required=False
    )
    title = serializers.CharField(max_length=255, required=False, allow_blank=True, default='')
    description = serializers.CharField(min_length=10, required=True)
    requested_refund_amount = serializers.DecimalField(
        max_digits=12,
        decimal_places=2,
        min_value=Decimal('0.00'),
        required=False,
        default=Decimal('0.00')
    )
    evidence_images = serializers.ListField(
        child=serializers.CharField(max_length=1000),
        required=False,
        default=list
    )
