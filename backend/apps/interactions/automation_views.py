"""
API Giám sát & Chạy thủ công tác vụ nền Celery Beat cho Quản trị viên (Admin):
- GET  /api/admin/automation/status/
- POST /api/admin/automation/run-now/
"""
from django.conf import settings
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.interactions.models import Booking, BookingStatus
from apps.interactions.tasks import (
    auto_complete_bookings_task,
    dispatch_all_scheduled_reminders,
    expire_unpaid_bookings_task,
    run_all_background_maintenance,
)

TASK_DESCRIPTIONS = {
    'auto-expire-unpaid-bookings-every-1m': {
        'label': 'Tự hủy đơn giữ chỗ quá hạn 15 phút & trả ghế/voucher',
        'cadence': 'Mỗi 1 phút',
        'category': 'booking_lifecycle',
    },
    'auto-complete-finished-bookings-every-30m': {
        'label': 'Tự hoàn tất đơn sau 2 ngày không khiếu nại & mở giải ngân',
        'cadence': 'Mỗi 30 phút',
        'category': 'escrow_lifecycle',
    },
    'send-tour-departure-reminders-daily': {
        'label': 'Nhắc nhở lịch khởi hành Tour sắp diễn ra',
        'cadence': 'Hàng ngày lúc 07:30',
        'category': 'reminders',
    },
    'send-visa-expiry-reminders-daily': {
        'label': 'Nhắc nhở hạn Visa / Thị thực cho khách nước ngoài',
        'cadence': 'Hàng ngày lúc 08:00',
        'category': 'reminders',
    },
    'send-lease-expiry-reminders-daily': {
        'label': 'Nhắc nhở hạn hợp đồng thuê căn hộ',
        'cadence': 'Hàng ngày lúc 08:30',
        'category': 'reminders',
    },
    'periodic-reminder-sweep-every-6h': {
        'label': 'Quét tổng hợp toàn bộ nhắc nhở lịch trình & Visa',
        'cadence': 'Mỗi 6 giờ',
        'category': 'reminders',
    },
}


def _is_admin(user):
    return bool(user and user.is_authenticated and (user.is_staff or getattr(user, 'role', '') in ('admin', 'superadmin')))


class AdminAutomationStatusView(APIView):
    """
    GET /api/admin/automation/status/
    Trả về cấu hình lịch Celery Beat và thống kê tức thời các đơn đang chờ tác vụ nền xử lý.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if not _is_admin(request.user):
            return Response(
                {'status': 'error', 'message': 'Chỉ Quản trị viên mới có quyền xem trạng thái tác vụ nền.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        now = timezone.now()
        cutoff_15m = now - timezone.timedelta(minutes=15)
        cutoff_2d = now - timezone.timedelta(days=2)

        pending_unpaid_total = Booking.objects.filter(
            status__in=[BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT]
        ).count()
        overdue_15m_count = Booking.objects.filter(
            status__in=[BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT],
            booked_at__lt=cutoff_15m,
        ).count()
        awaiting_2d_total = Booking.objects.filter(
            status=BookingStatus.CONFIRMED,
            provider_completed=True,
            is_disputed=False,
        ).count()
        ready_auto_complete_count = Booking.objects.filter(
            status=BookingStatus.CONFIRMED,
            provider_completed=True,
            is_disputed=False,
            provider_completed_at__lte=cutoff_2d,
        ).count()

        beat_schedule = getattr(settings, 'CELERY_BEAT_SCHEDULE', {}) or {}
        jobs = []
        for key, cfg in beat_schedule.items():
            meta = TASK_DESCRIPTIONS.get(key, {})
            jobs.append({
                'key': key,
                'task': cfg.get('task', ''),
                'label': meta.get('label', key),
                'cadence': meta.get('cadence', str(cfg.get('schedule', ''))),
                'category': meta.get('category', 'system'),
                'schedule_repr': str(cfg.get('schedule', '')),
            })

        return Response({
            'status': 'success',
            'data': {
                'timezone': getattr(settings, 'CELERY_TIMEZONE', 'Asia/Ho_Chi_Minh'),
                'broker_configured': bool(getattr(settings, 'CELERY_BROKER_URL', '')),
                'jobs': jobs,
                'metrics': {
                    'pending_unpaid_total': pending_unpaid_total,
                    'overdue_15m_count': overdue_15m_count,
                    'awaiting_2d_total': awaiting_2d_total,
                    'ready_auto_complete_count': ready_auto_complete_count,
                },
                'checked_at': now.isoformat(),
            },
        })


class AdminAutomationRunNowView(APIView):
    """
    POST /api/admin/automation/run-now/
    Body: { "job": "all" | "expire_unpaid" | "auto_complete" | "reminders" }
    Cho phép Admin chạy đồng bộ trực tiếp tác vụ nền ngay lập tức (không phụ thuộc Redis daemon).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if not _is_admin(request.user):
            return Response(
                {'status': 'error', 'message': 'Chỉ Quản trị viên mới có quyền kích hoạt tác vụ nền.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        job = (request.data.get('job') or 'all').strip().lower()
        if job == 'expire_unpaid':
            res = expire_unpaid_bookings_task()
        elif job == 'auto_complete':
            res = auto_complete_bookings_task()
        elif job == 'reminders':
            res = dispatch_all_scheduled_reminders()
        else:
            res = run_all_background_maintenance()

        return Response({
            'status': 'success',
            'message': 'Đã chạy xong tác vụ tự động hóa nền.',
            'job': job,
            'result': res,
            'executed_at': timezone.now().isoformat(),
        })
