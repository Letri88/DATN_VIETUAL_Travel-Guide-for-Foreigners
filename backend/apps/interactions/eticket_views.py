"""
API Xuất Vé điện tử / Hóa đơn PDF kèm mã QR & Check-in bằng QR cho Provider:
- GET  /api/bookings/<int:pk>/e-ticket/
- POST /api/provider/bookings/qr-checkin/
"""
from django.db import transaction
from django.http import HttpResponse
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.interactions.eticket_pdf import (
    generate_booking_eticket_pdf,
    parse_qr_payload,
    verify_eticket_signature,
)
from apps.interactions.models import Booking, BookingStatus

ELIGIBLE_ETICKET_STATUSES = (BookingStatus.CONFIRMED, BookingStatus.COMPLETED)


class BookingETicketPDFView(APIView):
    """
    GET /api/bookings/<pk>/e-ticket/
    Trả về file PDF Vé điện tử kèm mã QR cho đơn đã thanh toán (confirmed / completed).
    Cho phép chủ đơn hàng, Provider sở hữu dịch vụ, hoặc Admin tải về.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        booking = (
            Booking.objects.select_related(
                'user__foreigner_profile',
                'service__region',
                'service__provider__user',
                'service__tour_detail',
                'service__listing_detail',
                'tour_departure__tour_detail__service__region',
                'tour_departure__tour_detail__service__provider__user',
            )
            .filter(pk=pk)
            .first()
        )
        if not booking:
            return Response(
                {'status': 'error', 'message': 'Không tìm thấy đơn đặt dịch vụ.'},
                status=status.HTTP_404_NOT_FOUND,
            )

        # Kiểm tra phân quyền truy cập
        svc = booking.service
        if not svc and booking.tour_departure_id and booking.tour_departure and booking.tour_departure.tour_detail:
            svc = booking.tour_departure.tour_detail.service

        is_owner = booking.user_id == request.user.id
        is_provider_owner = bool(svc and svc.provider_id and svc.provider.user_id == request.user.id)
        is_admin = request.user.is_staff or getattr(request.user, 'role', '') in ('admin', 'superadmin')

        if not (is_owner or is_provider_owner or is_admin):
            return Response(
                {'status': 'error', 'message': 'Bạn không có quyền tải vé điện tử của đơn hàng này.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if booking.status not in ELIGIBLE_ETICKET_STATUSES:
            return Response(
                {
                    'status': 'error',
                    'message': 'Chỉ xuất được Vé điện tử PDF cho các đơn đã thanh toán thành công.',
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        pdf_bytes = generate_booking_eticket_pdf(booking)
        response = HttpResponse(pdf_bytes, content_type='application/pdf')
        response['Content-Disposition'] = f'attachment; filename="Vietual_ETicket_{booking.id}.pdf"'
        response['Cache-Control'] = 'no-store'
        return response


class ProviderQRCheckInView(APIView):
    """
    POST /api/provider/bookings/qr-checkin/
    Body: { "qr_payload": "VIETUAL-ETICKET|ID:...|SIG:..." }
    Provider quét camera, tải ảnh QR hoặc dán chuỗi QR để xác thực chữ ký HMAC-SHA256
    và đánh dấu khách đã check-in (checked_in_at).
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        user = request.user
        is_admin = user.is_staff or getattr(user, 'role', '') in ('admin', 'superadmin')
        is_provider = getattr(user, 'role', '') == 'provider' or hasattr(user, 'provider_profile')
        if not (is_provider or is_admin):
            return Response(
                {'status': 'error', 'message': 'Chỉ Nhà cung cấp (Provider) hoặc Quản trị viên mới có quyền Check-in vé.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        qr_payload = request.data.get('qr_payload', '')
        try:
            parsed = parse_qr_payload(qr_payload)
        except ValueError as exc:
            return Response(
                {'status': 'error', 'code': 'INVALID_QR', 'message': str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        booking = (
            Booking.objects.select_for_update()
            .select_related(
                'user__foreigner_profile',
                'service__region',
                'service__provider__user',
                'tour_departure__tour_detail__service__region',
                'tour_departure__tour_detail__service__provider__user',
            )
            .filter(pk=parsed['booking_id'])
            .first()
        )
        if not booking:
            return Response(
                {'status': 'error', 'code': 'NOT_FOUND', 'message': f"Không tìm thấy đơn đặt #{parsed['booking_id']}."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # Kiểm tra quyền sở hữu dịch vụ của Provider
        svc = booking.service
        if not svc and booking.tour_departure_id and booking.tour_departure and booking.tour_departure.tour_detail:
            svc = booking.tour_departure.tour_detail.service

        is_provider_owner = bool(svc and svc.provider_id and svc.provider.user_id == user.id)
        if not (is_provider_owner or is_admin):
            return Response(
                {
                    'status': 'error',
                    'code': 'WRONG_PROVIDER',
                    'message': 'Vé điện tử này thuộc dịch vụ của Nhà cung cấp khác.',
                },
                status=status.HTTP_403_FORBIDDEN,
            )

        # Xác thực chữ ký chống giả mạo
        if parsed['kind'] == 'checkin':
            if not verify_eticket_signature(booking, parsed.get('sig')):
                return Response(
                    {
                        'status': 'error',
                        'code': 'INVALID_SIGNATURE',
                        'message': 'Chữ ký xác thực trên mã QR không khớp! Vé có dấu hiệu bị chỉnh sửa hoặc giả mạo.',
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        elif parsed['kind'] == 'esim_lpa':
            if booking.booking_type != 'sim_purchase':
                return Response(
                    {
                        'status': 'error',
                        'code': 'INVALID_QR',
                        'message': 'Mã QR eSIM không khớp với loại dịch vụ của đơn hàng.',
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # Kiểm tra trạng thái thanh toán của đơn
        if booking.status not in ELIGIBLE_ETICKET_STATUSES:
            return Response(
                {
                    'status': 'error',
                    'code': 'NOT_PAID',
                    'message': f'Đơn #{booking.id} hiện ở trạng thái "{booking.get_status_display()}", không hợp lệ để Check-in.',
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        already_checked_in = bool(booking.checked_in_at)
        if not already_checked_in:
            booking.checked_in_at = timezone.now()
            booking.checked_in_by = user
            booking.save(update_fields=['checked_in_at', 'checked_in_by'])

        prof = getattr(booking.user, 'foreigner_profile', None) if booking.user else None
        customer_name = (prof.full_name if prof and prof.full_name else '') or (booking.user.username if booking.user else 'Khách hàng')
        customer_nationality = (prof.nationality if prof and prof.nationality else 'International')

        departure_display = None
        if booking.tour_departure_id and booking.tour_departure:
            d_date = booking.tour_departure.departure_date
            d_time = booking.tour_departure.get_effective_departure_time()
            departure_display = f"{d_date.strftime('%d/%m/%Y')} • {d_time.strftime('%H:%M') if d_time else '08:00'}"
        elif booking.move_in_date:
            departure_display = booking.move_in_date.strftime('%d/%m/%Y')

        return Response(
            {
                'status': 'success',
                'already_checked_in': already_checked_in,
                'message': (
                    f'Vé #{booking.id} đã được Check-in trước đó.'
                    if already_checked_in
                    else f'Check-in thành công cho đơn #{booking.id}!'
                ),
                'booking': {
                    'id': booking.id,
                    'booking_type': booking.booking_type,
                    'status': booking.status,
                    'service_title': svc.title if svc else f'Dịch vụ #{booking.id}',
                    'customer_name': customer_name,
                    'customer_email': booking.user.email if booking.user else '',
                    'customer_nationality': customer_nationality,
                    'quantity': booking.quantity,
                    'adult_quantity': booking.adult_quantity,
                    'child_quantity': booking.child_quantity,
                    'free_child_quantity': booking.free_child_quantity,
                    'total_amount': float(booking.total_amount or 0),
                    'departure_display': departure_display,
                    'checked_in_at': booking.checked_in_at.isoformat() if booking.checked_in_at else None,
                    'is_checked_in': True,
                },
            },
            status=status.HTTP_200_OK,
        )
