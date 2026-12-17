"""
Scheduled Tasks (Celery & Celery Beat) cho Chức năng #14: Nhận nhắc nhở tự động.
Tự động quét và khởi tạo thông báo nhắc nhở (Notification) cho:
1. Trước ngày khởi hành Tour (trước 3 ngày, 1 ngày và trong ngày khởi hành).
2. Trước hạn thị thực Visa khai trong hồ sơ ForeignerProfile (trước 30, 14, 7, 3 ngày và ngày hết hạn).
3. Trước hạn hợp đồng thuê nhà dựa trên ngày nhận nhà & kỳ hạn thuê (trước 30, 15, 7 ngày và ngày hết hạn).

Sử dụng cơ chế Threshold Bucket + dedup_key (unique) giúp chống gửi trùng tuyệt đối
và không bỏ sót lời nhắc ngay cả khi người dùng vừa khai báo sát hạn hoặc worker chạy trễ giờ.
"""
import logging
from dateutil.relativedelta import relativedelta
from celery import shared_task
from django.db import IntegrityError
from django.utils import timezone

from apps.users.models import ForeignerProfile
from apps.interactions.models import (
    Booking,
    BookingStatus,
    BookingType,
    Notification,
    NotificationType,
)
from apps.interactions.notification_templates import render_notification

logger = logging.getLogger(__name__)


def _resolve_tour_bucket(days_left: int):
    if days_left < 0 or days_left > 3:
        return None
    if days_left == 0:
        return '0d'
    if days_left == 1:
        return '1d'
    return '3d'


def _resolve_visa_bucket(days_left: int):
    if days_left < 0 or days_left > 30:
        return None
    if days_left == 0:
        return '0d'
    if days_left <= 3:
        return '3d'
    if days_left <= 7:
        return '7d'
    if days_left <= 14:
        return '14d'
    return '30d'


def _resolve_lease_bucket(days_left: int):
    if days_left < 0 or days_left > 30:
        return None
    if days_left == 0:
        return '0d'
    if days_left <= 7:
        return '7d'
    if days_left <= 15:
        return '15d'
    return '30d'


def _build_tour_text(user_lang: str, tour_name: str, departure_date_str: str, days_left: int):
    is_vi = (user_lang or '').lower().startswith('vi')
    if is_vi:
        if days_left == 0:
            title = "Khởi hành hôm nay: Chuẩn bị lên đường!"
            content = f"Nhắc nhở: Tour '{tour_name}' của bạn khởi hành ngay hôm nay ({departure_date_str}). Vui lòng chuẩn bị giấy tờ và có mặt đúng giờ hẹn!"
        elif days_left == 1:
            title = "Nhắc lịch Tour: Khởi hành vào ngày mai"
            content = f"Nhắc nhở: Chỉ còn 1 ngày nữa! Tour '{tour_name}' sẽ khởi hành vào ngày mai ({departure_date_str}). Chúc bạn có chuyến đi tuyệt vời!"
        else:
            title = f"Nhắc lịch Tour: Còn {days_left} ngày khởi hành"
            content = f"Nhắc nhở: Tour '{tour_name}' của bạn sẽ khởi hành sau {days_left} ngày nữa ({departure_date_str}). Hãy kiểm tra lại hành lý và lịch trình nhé!"
        return title, content

    base = render_notification(
        'TOUR_REMINDER',
        {'tour_name': tour_name, 'departure_date': departure_date_str},
        lang=user_lang or 'en',
    )
    if days_left == 0:
        title = "Departing Today: Your Tour Starts!"
    elif days_left == 1:
        title = "Tour Reminder: Departing Tomorrow"
    else:
        title = f"Tour Reminder: {days_left} Days Until Departure"
    return title, base


def _build_visa_text(user_lang: str, expiry_date_str: str, days_left: int):
    is_vi = (user_lang or '').lower().startswith('vi')
    if is_vi:
        if days_left == 0:
            title = "Khẩn cấp: Thị thực (Visa) hết hạn hôm nay!"
            content = f"Cảnh báo quan trọng: Thị thực (Visa) của bạn hết hạn ngay hôm nay ({expiry_date_str}). Vui lòng hoàn tất thủ tục gia hạn hoặc xuất cảnh đúng quy định."
        else:
            title = f"Nhắc hạn Visa: Còn {days_left} ngày hiệu lực"
            content = f"Nhắc nhở: Thị thực (Visa) khai báo trong hồ sơ của bạn sẽ hết hạn vào ngày {expiry_date_str} (còn {days_left} ngày). Vui lòng chủ động chuẩn bị hồ sơ gia hạn."
        return title, content

    base = render_notification(
        'VISA_REMINDER',
        {'expiry_date': expiry_date_str},
        lang=user_lang or 'en',
    )
    title = (
        "Urgent: Visa Expires Today!"
        if days_left == 0
        else f"Visa Expiry Reminder ({days_left} days left)"
    )
    return title, base


def _build_lease_text(user_lang: str, house_title: str, expiry_date_str: str, days_left: int):
    is_vi = (user_lang or '').lower().startswith('vi')
    if is_vi:
        if days_left == 0:
            title = "Hợp đồng thuê nhà đến hạn hôm nay"
            content = f"Nhắc nhở: Hợp đồng thuê '{house_title}' kết thúc vào hôm nay ({expiry_date_str}). Vui lòng liên hệ chủ nhà để gia hạn hoặc làm thủ tục bàn giao."
        else:
            title = f"Nhắc hợp đồng thuê nhà: Còn {days_left} ngày"
            content = f"Nhắc nhở: Hợp đồng thuê '{house_title}' dự kiến hết hạn vào ngày {expiry_date_str} (còn {days_left} ngày). Vui lòng liên hệ chủ nhà nếu bạn có nhu cầu gia hạn."
        return title, content

    base = render_notification(
        'LEASE_REMINDER',
        {'expiry_date': expiry_date_str},
        lang=user_lang or 'en',
    )
    title = (
        "Lease Expires Today"
        if days_left == 0
        else f"Lease Contract Reminder ({days_left} days left)"
    )
    return title, f"[{house_title}] {base}"


def _create_unique_reminder(*, user, notif_type, title, content, action_url, dedup_key, now):
    if Notification.objects.filter(dedup_key=dedup_key).exists():
        return False
    try:
        Notification.objects.create(
            user=user,
            type=notif_type,
            title=title,
            content=content,
            action_url=action_url,
            dedup_key=dedup_key,
            is_read=False,
            scheduled_at=now,
            sent_at=now,
        )
        return True
    except IntegrityError:
        return False


@shared_task(name='apps.interactions.tasks.send_tour_departure_reminders')
def send_tour_departure_reminders(user_id: int = None) -> int:
    """
    Quét các đơn đặt Tour đã xác nhận và tạo nhắc nhở trước ngày khởi hành (3 ngày, 1 ngày, trong ngày).
    """
    now = timezone.now()
    today = timezone.localdate()
    qs = Booking.objects.select_related(
        'user',
        'tour_departure__tour_detail__service',
    ).filter(
        booking_type=BookingType.TOUR,
        status__in=[BookingStatus.CONFIRMED, BookingStatus.COMPLETED],
        tour_departure__isnull=False,
        tour_departure__departure_date__gte=today,
        tour_departure__departure_date__lte=today + relativedelta(days=3),
    )
    if user_id:
        qs = qs.filter(user_id=user_id)

    created_count = 0
    for booking in qs:
        dep_date = booking.tour_departure.departure_date
        days_left = (dep_date - today).days
        bucket = _resolve_tour_bucket(days_left)
        if not bucket:
            continue

        service = booking.tour_departure.tour_detail.service
        user = booking.user
        lang = getattr(user, 'preferred_language', 'vi') or 'vi'
        dep_str = dep_date.strftime('%d/%m/%Y') if lang.startswith('vi') else dep_date.isoformat()

        title, content = _build_tour_text(lang, service.title, dep_str, days_left)
        dedup_key = f"tour_rem:b{booking.id}:{dep_date.isoformat()}:{bucket}"

        if _create_unique_reminder(
            user=user,
            notif_type=NotificationType.TOUR_REMINDER,
            title=title,
            content=content,
            action_url='/my-bookings',
            dedup_key=dedup_key,
            now=now,
        ):
            created_count += 1

    if created_count:
        logger.info("Created %d tour departure reminders.", created_count)
    return created_count


@shared_task(name='apps.interactions.tasks.send_visa_expiry_reminders')
def send_visa_expiry_reminders(user_id: int = None) -> int:
    """
    Quét ForeignerProfile có khai báo visa_expiry_date và nhắc trước 30, 14, 7, 3, 0 ngày.
    """
    now = timezone.now()
    today = timezone.localdate()
    qs = ForeignerProfile.objects.select_related('user').filter(
        user__is_active=True,
        visa_expiry_date__isnull=False,
        visa_expiry_date__gte=today,
        visa_expiry_date__lte=today + relativedelta(days=30),
    )
    if user_id:
        qs = qs.filter(user_id=user_id)

    created_count = 0
    for profile in qs:
        exp_date = profile.visa_expiry_date
        days_left = (exp_date - today).days
        bucket = _resolve_visa_bucket(days_left)
        if not bucket:
            continue

        user = profile.user
        lang = getattr(user, 'preferred_language', 'vi') or 'vi'
        exp_str = exp_date.strftime('%d/%m/%Y') if lang.startswith('vi') else exp_date.isoformat()

        title, content = _build_visa_text(lang, exp_str, days_left)
        dedup_key = f"visa_rem:u{user.id}:{exp_date.isoformat()}:{bucket}"

        if _create_unique_reminder(
            user=user,
            notif_type=NotificationType.VISA_REMINDER,
            title=title,
            content=content,
            action_url='/profile',
            dedup_key=dedup_key,
            now=now,
        ):
            created_count += 1

    if created_count:
        logger.info("Created %d visa expiry reminders.", created_count)
    return created_count


@shared_task(name='apps.interactions.tasks.send_lease_expiry_reminders')
def send_lease_expiry_reminders(user_id: int = None) -> int:
    """
    Quét các đơn thuê nhà (house_deposit) đã xác nhận có move_in_date + kỳ hạn thuê,
    tự tính ngày hết hạn hợp đồng và nhắc trước 30, 15, 7, 0 ngày.
    """
    now = timezone.now()
    today = timezone.localdate()
    qs = Booking.objects.select_related(
        'user',
        'service__listing_detail',
    ).filter(
        booking_type=BookingType.HOUSE_DEPOSIT,
        status__in=[BookingStatus.CONFIRMED, BookingStatus.COMPLETED],
        move_in_date__isnull=False,
        service__isnull=False,
    )
    if user_id:
        qs = qs.filter(user_id=user_id)

    created_count = 0
    for booking in qs:
        months = booking.lease_duration_months
        if not months and hasattr(booking.service, 'listing_detail') and booking.service.listing_detail:
            months = booking.service.listing_detail.min_lease_months
        months = int(months or 1)

        lease_end_date = booking.move_in_date + relativedelta(months=months)
        days_left = (lease_end_date - today).days
        bucket = _resolve_lease_bucket(days_left)
        if not bucket:
            continue

        user = booking.user
        lang = getattr(user, 'preferred_language', 'vi') or 'vi'
        end_str = lease_end_date.strftime('%d/%m/%Y') if lang.startswith('vi') else lease_end_date.isoformat()

        title, content = _build_lease_text(lang, booking.service.title, end_str, days_left)
        dedup_key = f"lease_rem:b{booking.id}:{lease_end_date.isoformat()}:{bucket}"

        if _create_unique_reminder(
            user=user,
            notif_type=NotificationType.LEASE_REMINDER,
            title=title,
            content=content,
            action_url='/my-bookings',
            dedup_key=dedup_key,
            now=now,
        ):
            created_count += 1

    if created_count:
        logger.info("Created %d lease contract expiry reminders.", created_count)
    return created_count


@shared_task(name='apps.interactions.tasks.dispatch_all_scheduled_reminders')
def dispatch_all_scheduled_reminders(user_id: int = None) -> dict:
    """
    Chạy đồng thời cả 3 bộ quét nhắc nhở (Tour, Visa, Hợp đồng thuê nhà).
    Trả về thống kê số lượng thông báo mới được khởi tạo.
    """
    tour_cnt = send_tour_departure_reminders(user_id=user_id)
    visa_cnt = send_visa_expiry_reminders(user_id=user_id)
    lease_cnt = send_lease_expiry_reminders(user_id=user_id)
    return {
        'tour_reminders': tour_cnt,
        'visa_reminders': visa_cnt,
        'lease_reminders': lease_cnt,
        'total_created': tour_cnt + visa_cnt + lease_cnt,
    }


@shared_task(name='apps.interactions.tasks.expire_unpaid_bookings_task')
def expire_unpaid_bookings_task() -> dict:
    """
    Tác vụ nền định kỳ (mỗi 1 phút): Tự hủy đơn giữ chỗ quá hạn 15 phút
    hoặc quá giờ khóa đặt chỗ (Cut-off), hoàn trả ghế trống và lượt dùng Voucher.
    """
    from apps.interactions.views import auto_expire_unpaid_bookings

    expired_count = auto_expire_unpaid_bookings() or 0
    if expired_count:
        logger.info("Celery Beat auto-expired %d unpaid booking(s).", expired_count)
    return {'expired_bookings': expired_count}


@shared_task(name='apps.interactions.tasks.auto_complete_bookings_task')
def auto_complete_bookings_task() -> dict:
    """
    Tác vụ nền định kỳ (mỗi 30 phút): Tự hoàn tất đơn sau 2 ngày kể từ khi
    Nhà cung cấp xác nhận hoàn thành dịch vụ mà khách không khiếu nại,
    mở khóa trạng thái giải ngân Escrow.
    """
    from apps.interactions.views import auto_complete_finished_bookings

    completed_count = auto_complete_finished_bookings() or 0
    if completed_count:
        logger.info("Celery Beat auto-completed %d booking(s) after 2 days.", completed_count)
    return {'auto_completed_bookings': completed_count}


@shared_task(name='apps.interactions.tasks.run_all_background_maintenance')
def run_all_background_maintenance() -> dict:
    """
    Chạy tổng hợp toàn bộ tác vụ bảo trì định kỳ trong một lượt.
    """
    exp = expire_unpaid_bookings_task()
    comp = auto_complete_bookings_task()
    rem = dispatch_all_scheduled_reminders()
    return {
        'expired_bookings': exp.get('expired_bookings', 0),
        'auto_completed_bookings': comp.get('auto_completed_bookings', 0),
        'reminders': rem,
    }
