import math
import re
import urllib.parse
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.interactions.models import Booking, BookingStatus, PayoutStatus, BankTransaction
from apps.interactions.serializers import (
    BookingCreateSerializer,
    BookingDetailSerializer,
    BookingPaymentQRSerializer
)
from apps.services.models import TourDeparture, ServiceStatus
from apps.users.models import ProviderProfile


def auto_expire_unpaid_bookings():
    """
    Tự động hủy các đơn đặt tour quá hạn thanh toán (24 giờ kể từ khi đặt)
    hoặc đã qua ngày khởi hành mà chưa được xác nhận thanh toán.
    Tự động hoàn trả số chỗ trống (seats_available) vào TourDeparture trong transaction.
    """
    cutoff_time = timezone.now() - timezone.timedelta(hours=24)
    expired_bookings = Booking.objects.filter(
        status__in=[BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT],
        booked_at__lt=cutoff_time
    ).select_related('tour_departure')

    for booking in expired_bookings:
        try:
            with transaction.atomic():
                departure = TourDeparture.objects.select_for_update().get(pk=booking.tour_departure_id)
                departure.seats_available += booking.quantity
                departure.save(update_fields=['seats_available'])

                booking.status = BookingStatus.CANCELLED
                booking.cancelled_at = timezone.now()
                booking.refund_reason = 'Hệ thống tự động hủy đơn do quá hạn thanh toán 24h.'
                booking.save(update_fields=['status', 'cancelled_at', 'refund_reason'])
        except Exception:
            continue


class BookingListCreateView(APIView):
    """
    API Quản lý Đơn đặt Tour (Booking) của người dùng:
    - POST /api/bookings/: Đặt vé Tour với cơ chế Transaction Locking (Chống Overbooking).
    - GET  /api/bookings/: Xem danh sách đơn đặt chỗ của chính mình hoặc toàn hệ thống (Admin).
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        serializer = BookingCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "message": next(iter(serializer.errors.values()))[0] if serializer.errors else "Dữ liệu không hợp lệ.",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        departure_id = serializer.validated_data['tour_departure_id']
        quantity = serializer.validated_data['quantity']

        # Khóa dòng TourDeparture bằng SELECT FOR UPDATE để loại bỏ triệt để Race Condition
        try:
            departure = TourDeparture.objects.select_for_update().select_related(
                'tour_detail__service__provider'
            ).get(pk=departure_id)
        except TourDeparture.DoesNotExist:
            return Response({
                "status": "error",
                "message": "Chuyến khởi hành không tồn tại."
            }, status=status.HTTP_404_NOT_FOUND)

        service = departure.tour_detail.service
        if service.status != ServiceStatus.PUBLISHED:
            return Response({
                "status": "error",
                "message": "Tour du lịch này hiện không mở nhận đặt chỗ."
            }, status=status.HTTP_400_BAD_REQUEST)

        if departure.departure_date < timezone.now().date():
            return Response({
                "status": "error",
                "message": "Chuyến khởi hành này đã quá hạn đặt vé."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra tồn kho chỗ ngồi
        if departure.seats_available < quantity:
            return Response({
                "status": "error",
                "message": f"Rất tiếc, chuyến khởi hành chỉ còn lại {departure.seats_available} chỗ trống.",
                "seats_available": departure.seats_available
            }, status=status.HTTP_400_BAD_REQUEST)

        # 1. Trừ số lượng chỗ còn lại trong database
        departure.seats_available -= quantity
        departure.save(update_fields=['seats_available'])

        # 2. Tính toán tài chính theo mô hình Escrow (Sàn giữ tiền trung gian)
        unit_price = Decimal(str(service.price or 0))
        total_amount = unit_price * Decimal(quantity)
        commission_rate = Decimal(str(getattr(settings, 'PLATFORM_DEFAULT_COMMISSION_RATE', 0.10)))
        commission_amount = (total_amount * commission_rate).quantize(Decimal('1.00'))
        provider_payout_amount = total_amount - commission_amount

        # 3. Tạo bản ghi Booking với trạng thái khởi tạo PENDING
        booking = Booking.objects.create(
            user=request.user,
            tour_departure=departure,
            quantity=quantity,
            status=BookingStatus.PENDING,
            total_amount=total_amount,
            commission_rate=commission_rate,
            commission_amount=commission_amount,
            provider_payout_amount=provider_payout_amount,
            payout_status=PayoutStatus.PENDING
        )

        return Response({
            "status": "success",
            "message": "Đặt tour giữ chỗ thành công. Vui lòng thanh toán qua mã VietQR để hoàn tất.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_201_CREATED)

    def get(self, request):
        from django.db.models import Q, Sum
        # Tự động hủy đơn quá hạn 24h
        auto_expire_unpaid_bookings()

        status_param = request.query_params.get('status', '').strip().lower()
        search_param = request.query_params.get('search', '').strip()
        scope_param = request.query_params.get('scope', '').strip().lower()
        provider_id_param = request.query_params.get('provider_id', '').strip()

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page = 1

        try:
            page_size = min(max(1, int(request.query_params.get('page_size', 10))), 50)
        except (ValueError, TypeError):
            page_size = 10

        is_admin = getattr(request.user, 'role', '') == 'admin'
        provider_debt_summary = None
        providers_list = []

        if is_admin and scope_param == 'all':
            base_qs = Booking.objects.all().select_related(
                'user',
                'tour_departure__tour_detail__service__region',
                'tour_departure__tour_detail__service__provider'
            ).prefetch_related('tour_departure__tour_detail__service__media_files')

            # Trích xuất danh sách Provider có đơn để làm bộ lọc cho Admin
            distinct_providers = base_qs.values(
                'tour_departure__tour_detail__service__provider__id',
                'tour_departure__tour_detail__service__provider__business_name',
                'tour_departure__tour_detail__service__provider__bank_code',
                'tour_departure__tour_detail__service__provider__bank_account_no',
                'tour_departure__tour_detail__service__provider__bank_account_holder',
            ).distinct()

            for p in distinct_providers:
                if p['tour_departure__tour_detail__service__provider__id']:
                    providers_list.append({
                        "id": p['tour_departure__tour_detail__service__provider__id'],
                        "business_name": p['tour_departure__tour_detail__service__provider__business_name'],
                        "bank_code": p['tour_departure__tour_detail__service__provider__bank_code'],
                        "bank_account_no": p['tour_departure__tour_detail__service__provider__bank_account_no'],
                        "bank_account_holder": p['tour_departure__tour_detail__service__provider__bank_account_holder'],
                    })

            # Lọc theo Nhà cung cấp cụ thể
            if provider_id_param and provider_id_param.isdigit():
                p_id = int(provider_id_param)
                base_qs = base_qs.filter(tour_departure__tour_detail__service__provider__id=p_id)

                # Tính công nợ sàn đang còn nợ nhà cung cấp này
                confirmed_p_qs = base_qs.filter(status__in=[BookingStatus.CONFIRMED, BookingStatus.COMPLETED])
                unpaid_amount = sum(b.provider_payout_amount for b in confirmed_p_qs.filter(payout_status=PayoutStatus.ELIGIBLE))
                paid_amount = sum(b.provider_payout_amount for b in confirmed_p_qs.filter(payout_status=PayoutStatus.PAID))
                total_revenue = sum(b.total_amount for b in confirmed_p_qs)

                matched_provider = next((item for item in providers_list if item["id"] == p_id), None)
                provider_debt_summary = {
                    "provider_id": p_id,
                    "provider_info": matched_provider,
                    "unpaid_amount": unpaid_amount,
                    "paid_amount": paid_amount,
                    "total_revenue": total_revenue,
                }
        else:
            base_qs = Booking.objects.filter(user=request.user).select_related(
                'tour_departure__tour_detail__service__region',
                'tour_departure__tour_detail__service__provider'
            ).prefetch_related('tour_departure__tour_detail__service__media_files')

        counts = {
            'all': base_qs.count(),
            'pending': base_qs.filter(status=BookingStatus.PENDING).count(),
            'awaiting_payment': base_qs.filter(status=BookingStatus.AWAITING_PAYMENT).count(),
            'confirmed': base_qs.filter(status=BookingStatus.CONFIRMED).count(),
            'cancelled': base_qs.filter(status=BookingStatus.CANCELLED).count(),
            'refunded': base_qs.filter(status=BookingStatus.REFUNDED).count(),
        }

        queryset = base_qs
        if status_param and status_param in BookingStatus.values:
            queryset = queryset.filter(status=status_param)

        if search_param:
            if search_param.isdigit():
                queryset = queryset.filter(
                    Q(id=int(search_param)) |
                    Q(tour_departure__tour_detail__service__title__icontains=search_param) |
                    Q(user__email__icontains=search_param)
                )
            else:
                queryset = queryset.filter(
                    Q(tour_departure__tour_detail__service__title__icontains=search_param) |
                    Q(user__email__icontains=search_param)
                )

        queryset = queryset.order_by('-booked_at')

        total_count = queryset.count()
        total_pages = math.ceil(total_count / page_size) if total_count > 0 else 1

        start = (page - 1) * page_size
        end = start + page_size
        items = queryset[start:end]

        return Response({
            "status": "success",
            "count": total_count,
            "counts": counts,
            "total_pages": total_pages,
            "current_page": page,
            "page_size": page_size,
            "providers_list": providers_list,
            "provider_debt_summary": provider_debt_summary,
            "results": BookingDetailSerializer(items, many=True).data
        }, status=status.HTTP_200_OK)


class BookingDetailView(APIView):
    """
    API Xem chi tiết & Hủy đơn đặt Tour:
    - GET   /api/bookings/<id>/: Xem chi tiết đơn đặt vé.
    - PATCH /api/bookings/<id>/cancel/: Hủy đơn và tự động hoàn trả số chỗ vào TourDeparture.
    """
    permission_classes = [IsAuthenticated]

    def get_object(self, pk, user):
        booking = get_object_or_404(
            Booking.objects.select_related(
                'tour_departure__tour_detail__service__region',
                'tour_departure__tour_detail__service__provider'
            ),
            pk=pk
        )
        if booking.user != user and getattr(user, 'role', '') != 'admin':
            return None
        return booking

    def get(self, request, pk):
        booking = self.get_object(pk, request.user)
        if not booking:
            return Response({
                "status": "error",
                "message": "Bạn không có quyền truy cập đơn đặt tour này."
            }, status=status.HTTP_403_FORBIDDEN)

        return Response({
            "status": "success",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)

    @transaction.atomic
    def patch(self, request, pk):
        """Hủy đơn và hoàn trả chỗ ngồi"""
        booking = self.get_object(pk, request.user)
        if not booking:
            return Response({
                "status": "error",
                "message": "Bạn không có quyền thao tác trên đơn này."
            }, status=status.HTTP_403_FORBIDDEN)

        if booking.status in [BookingStatus.COMPLETED, BookingStatus.CANCELLED]:
            return Response({
                "status": "error",
                "message": f"Không thể hủy đơn đặt tour đang ở trạng thái '{booking.get_status_display()}'."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Hoàn lại số chỗ trống cho chuyến khởi hành
        departure = TourDeparture.objects.select_for_update().get(pk=booking.tour_departure_id)
        departure.seats_available += booking.quantity
        departure.save(update_fields=['seats_available'])

        booking.status = BookingStatus.CANCELLED
        booking.cancelled_at = timezone.now()
        if booking.status == BookingStatus.CONFIRMED:
            booking.payout_status = PayoutStatus.REFUNDED
        booking.save()

        return Response({
            "status": "success",
            "message": "Đã hủy đơn đặt tour và hoàn lại số chỗ thành công.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class BookingPaymentQRView(APIView):
    """
    API GET /api/bookings/<id>/payment-qr/
    Sinh URL mã QR VietQR theo mô hình Trung gian giữ tiền (Escrow):
    - Tiền chuyển về Tài khoản Ngân hàng của Hệ thống Vietual.
    - Tự động chuyển trạng thái Booking từ PENDING sang AWAITING_PAYMENT khi được gọi lần đầu.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        booking = get_object_or_404(
            Booking.objects.select_related(
                'tour_departure__tour_detail__service__region',
                'tour_departure__tour_detail__service__provider'
            ),
            pk=pk
        )

        # Kiểm tra bảo mật: Chỉ chính chủ đơn đặt (hoặc admin) mới được lấy mã thanh toán
        if booking.user != request.user and getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Bạn không có quyền truy cập mã thanh toán của đơn này."
            }, status=status.HTTP_403_FORBIDDEN)

        # 1. Chuyển trạng thái sang AWAITING_PAYMENT khi được gọi lần đầu
        if booking.status == BookingStatus.PENDING:
            booking.status = BookingStatus.AWAITING_PAYMENT
            booking.save(update_fields=['status'])

        # 2. Thông tin ngân hàng của Sàn trung gian (Escrow Account)
        bank_code = getattr(settings, 'PLATFORM_BANK_CODE', 'MB')
        bank_account_no = getattr(settings, 'PLATFORM_BANK_ACCOUNT_NO', '0358967246')
        bank_account_holder = getattr(settings, 'PLATFORM_ACCOUNT_HOLDER', 'CONG TY CO PHAN VIETUAL VIET NAM')

        # 3. Nội dung chuyển khoản chuẩn hóa
        transfer_content = f"VIETUAL BOOKING {booking.id}"
        amount_int = int(booking.total_amount)

        # 4. Sinh URL mã QR VietQR động (chuẩn Napas)
        encoded_content = urllib.parse.quote(transfer_content)
        encoded_holder = urllib.parse.quote(bank_account_holder)
        qr_url = (
            f"https://img.vietqr.io/image/{bank_code}-{bank_account_no}-compact2.png"
            f"?amount={amount_int}&addInfo={encoded_content}&accountName={encoded_holder}"
        )

        data = {
            "booking_id": booking.id,
            "status": booking.status,
            "tour_title": booking.tour_departure.tour_detail.service.title,
            "departure_date": booking.tour_departure.departure_date,
            "quantity": booking.quantity,
            "total_amount": booking.total_amount,
            "bank_code": bank_code,
            "bank_account_no": bank_account_no,
            "bank_account_holder": bank_account_holder,
            "transfer_content": transfer_content,
            "qr_url": qr_url,
            "escrow_notice": (
                "Khoản thanh toán của bạn được Nền tảng Vietual tạm giữ an toàn (Escrow). "
                "Tiền chỉ được giải ngân cho Đơn vị tổ chức sau khi chuyến tour kết thúc thuận lợi."
            )
        }

        serializer = BookingPaymentQRSerializer(data)
        return Response({
            "status": "success",
            "data": serializer.data
        }, status=status.HTTP_200_OK)


class AdminConfirmBookingPaymentView(APIView):
    """
    API POST /api/admin/bookings/<id>/confirm-payment/
    Dành cho Quản trị viên: Xác nhận hệ thống đã nhận được tiền chuyển khoản từ khách hàng.
    Chuyển trạng thái Booking sang CONFIRMED và kích hoạt chế độ sẵn sàng giải ngân cho Provider.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên hệ thống mới có quyền xác nhận thanh toán."
            }, status=status.HTTP_403_FORBIDDEN)

        booking = get_object_or_404(Booking, pk=pk)
        if booking.status == BookingStatus.CONFIRMED:
            return Response({
                "status": "error",
                "message": "Đơn đặt tour này đã được xác nhận thanh toán trước đó."
            }, status=status.HTTP_400_BAD_REQUEST)

        booking.status = BookingStatus.CONFIRMED
        booking.paid_at = timezone.now()
        booking.payout_status = PayoutStatus.ELIGIBLE
        booking.save(update_fields=['status', 'paid_at', 'payout_status'])

        return Response({
            "status": "success",
            "message": f"Đã xác nhận thanh toán thành công cho đơn Booking #{booking.id}.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class BookingMarkTransferredView(APIView):
    """
    API POST /api/bookings/<id>/mark-transferred/
    Khách hàng bấm xác nhận 'Tôi đã chuyển khoản xong' trên popup VietQR.
    Ghi nhận customer_transferred_at và chuyển trạng thái sang AWAITING_PAYMENT.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        booking = get_object_or_404(Booking, pk=pk, user=request.user)
        if booking.status in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.REFUNDED]:
            return Response({
                "status": "error",
                "message": f"Đơn đặt tour đang ở trạng thái '{booking.get_status_display()}', không thể cập nhật."
            }, status=status.HTTP_400_BAD_REQUEST)

        booking.customer_transferred_at = timezone.now()
        if booking.status == BookingStatus.PENDING:
            booking.status = BookingStatus.AWAITING_PAYMENT
        booking.save(update_fields=['customer_transferred_at', 'status'])

        return Response({
            "status": "success",
            "message": "Đã ghi nhận thông tin chuyển khoản! Hệ thống đang tiến hành đối soát biến động số dư.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class AdminPayoutBookingView(APIView):
    """
    API POST /api/admin/bookings/<id>/payout/
    Admin xác nhận đã giải ngân chuyển khoản số tiền (90%) cho Provider sau khi tour hoàn thành.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền thực hiện giải ngân."
            }, status=status.HTTP_403_FORBIDDEN)

        booking = get_object_or_404(
            Booking.objects.select_related('tour_departure__tour_detail__service__provider'),
            pk=pk
        )

        if booking.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return Response({
                "status": "error",
                "message": "Chỉ có thể giải ngân cho đơn tour đã được khách thanh toán xác nhận."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.payout_status == PayoutStatus.PAID:
            return Response({
                "status": "error",
                "message": "Đơn đặt tour này đã được giải ngân cho đối tác trước đó."
            }, status=status.HTTP_400_BAD_REQUEST)

        booking.payout_status = PayoutStatus.PAID
        booking.payout_at = timezone.now()
        booking.status = BookingStatus.COMPLETED
        booking.save(update_fields=['payout_status', 'payout_at', 'status'])

        provider_name = booking.tour_departure.tour_detail.service.provider.business_name
        return Response({
            "status": "success",
            "message": f"Đã giải ngân thành công số tiền {int(booking.provider_payout_amount):,} ₫ cho đối tác {provider_name}.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class AdminRefundBookingView(APIView):
    """
    API POST /api/admin/bookings/<id>/refund/
    Admin xác nhận hoàn tiền cho khách hàng khi có khiếu nại, tranh chấp hoặc hủy chuyến.
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền hoàn tiền."
            }, status=status.HTTP_403_FORBIDDEN)

        booking = get_object_or_404(Booking, pk=pk)
        reason = request.data.get('reason', '').strip()
        if not reason:
            return Response({
                "status": "error",
                "message": "Vui lòng nhập lý do hoàn tiền để lưu vết hồ sơ khiếu nại."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.payout_status == PayoutStatus.REFUNDED or booking.status == BookingStatus.REFUNDED:
            return Response({
                "status": "error",
                "message": "Đơn này đã được hoàn tiền trước đó."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Hoàn trả lại số chỗ trống nếu ngày khởi hành chưa qua
        departure = TourDeparture.objects.select_for_update().get(pk=booking.tour_departure_id)
        if departure.departure_date >= timezone.now().date():
            departure.seats_available += booking.quantity
            departure.save(update_fields=['seats_available'])

        booking.status = BookingStatus.REFUNDED
        booking.payout_status = PayoutStatus.REFUNDED
        booking.refunded_at = timezone.now()
        booking.refund_reason = reason
        booking.save(update_fields=['status', 'payout_status', 'refunded_at', 'refund_reason'])

        return Response({
            "status": "success",
            "message": f"Đã ghi nhận hoàn tiền {int(booking.total_amount):,} ₫ cho khách hàng #{booking.user_id}.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class ProviderBookingListView(APIView):
    """
    API GET /api/provider/bookings/
    Dành cho Nhà cung cấp dịch vụ (Provider): Xem danh sách khách hàng đặt các tour của chính mình,
    danh sách hành khách và báo cáo doanh thu thực nhận sau khi khấu trừ hoa hồng sàn.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        provider = getattr(request.user, 'provider_profile', None)
        if not provider:
            return Response({
                "status": "error",
                "message": "Bạn chưa đăng ký hồ sơ Nhà cung cấp dịch vụ."
            }, status=status.HTTP_403_FORBIDDEN)

        auto_expire_unpaid_bookings()

        status_param = request.query_params.get('status', '').strip().lower()
        tour_id_param = request.query_params.get('tour_id', '').strip()
        departure_date_param = request.query_params.get('departure_date', '').strip()

        queryset = Booking.objects.filter(
            tour_departure__tour_detail__service__provider=provider
        ).select_related(
            'user',
            'tour_departure__tour_detail__service__region',
            'tour_departure__tour_detail__service__provider'
        ).prefetch_related('tour_departure__tour_detail__service__media_files')

        # Thống kê tổng hợp doanh thu cho Provider
        confirmed_qs = queryset.filter(status__in=[BookingStatus.CONFIRMED, BookingStatus.COMPLETED])
        total_revenue_gross = sum(b.total_amount for b in confirmed_qs)
        total_commission_deducted = sum(b.commission_amount for b in confirmed_qs)
        total_payout_eligible = sum(b.provider_payout_amount for b in confirmed_qs.filter(payout_status=PayoutStatus.ELIGIBLE))
        total_payout_paid = sum(b.provider_payout_amount for b in confirmed_qs.filter(payout_status=PayoutStatus.PAID))

        if status_param and status_param in BookingStatus.values:
            queryset = queryset.filter(status=status_param)

        if tour_id_param and tour_id_param.isdigit():
            queryset = queryset.filter(tour_departure__tour_detail__service__id=int(tour_id_param))

        if departure_date_param:
            queryset = queryset.filter(tour_departure__departure_date=departure_date_param)

        queryset = queryset.order_by('-booked_at')

        return Response({
            "status": "success",
            "stats": {
                "total_revenue_gross": total_revenue_gross,
                "total_commission_deducted": total_commission_deducted,
                "unpaid_amount": total_payout_eligible,
                "paid_amount": total_payout_paid,
                "total_bookings": queryset.count()
            },
            "results": BookingDetailSerializer(queryset, many=True).data
        }, status=status.HTTP_200_OK)


class BankWebhookPaymentView(APIView):
    """
    API POST /api/payments/bank-webhook/
    Webhook tự động nhận thông báo biến động số dư từ cổng thanh toán / ngân hàng (SePay, Casso, VietQR...).
    Tự động lưu sổ phụ BankTransaction, trích xuất mã 'VIETUAL BOOKING {id}' và xác nhận thanh toán tức thì.
    """
    permission_classes = [AllowAny]

    def post(self, request):
        payload = request.data
        # Hỗ trợ đa dạng format (SePay, Casso, Open API, hoặc raw json)
        content = (
            payload.get('content') or 
            payload.get('description') or 
            payload.get('transaction_content') or 
            payload.get('memo') or 
            payload.get('order_id') or 
            ''
        )
        amount = (
            payload.get('transferAmount') or 
            payload.get('amount') or 
            payload.get('transfer_amount') or 
            0
        )
        try:
            amount = Decimal(str(amount))
        except Exception:
            amount = Decimal('0')

        ref_code = (
            payload.get('referenceCode') or 
            payload.get('id') or 
            payload.get('transaction_id') or 
            payload.get('reference') or 
            None
        )
        if ref_code:
            ref_code = str(ref_code)

        # Dùng regex tìm 'VIETUAL BOOKING <id>' hoặc 'VIETUAL_BOOKING_<id>'
        match = re.search(r'VIETUAL[\s_]*BOOKING[\s_]*(\d+)', str(content), re.IGNORECASE)
        booking = None
        if match:
            booking_id = int(match.group(1))
            booking = Booking.objects.filter(pk=booking_id).first()
        else:
            booking_id = payload.get('booking_id')
            if booking_id and str(booking_id).isdigit():
                booking = Booking.objects.filter(pk=int(booking_id)).first()

        # 1. Luôn lưu lại vết giao dịch thực tế vào Sổ phụ BankTransaction
        try:
            BankTransaction.objects.create(
                reference_code=ref_code,
                amount=amount,
                content=str(content),
                booking=booking
            )
        except Exception:
            # Bỏ qua nếu trùng reference_code do retry
            pass

        if not booking:
            return Response({
                "status": "ignored",
                "message": "Đã ghi nhận giao dịch vào sổ phụ nhưng không tìm thấy đơn đặt tour khớp mã."
            }, status=status.HTTP_200_OK)

        if booking.status in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return Response({
                "status": "already_confirmed",
                "message": f"Đơn đặt tour #{booking.id} đã được xác nhận thanh toán trước đó."
            }, status=status.HTTP_200_OK)

        if booking.status in [BookingStatus.CANCELLED, BookingStatus.REFUNDED]:
            return Response({
                "status": "error",
                "message": f"Đơn đặt tour #{booking.id} đang ở trạng thái '{booking.get_status_display()}', không thể thanh toán."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra số tiền nếu webhook có gửi amount
        if amount > 0 and amount < booking.total_amount:
            return Response({
                "status": "amount_mismatch",
                "message": f"Số tiền thanh toán ({int(amount):,} ₫) không đủ so với tổng tiền đơn ({int(booking.total_amount):,} ₫)."
            }, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            booking.customer_transferred_at = timezone.now()
            booking.status = BookingStatus.CONFIRMED
            booking.paid_at = timezone.now()
            booking.payout_status = PayoutStatus.ELIGIBLE
            booking.save(update_fields=['customer_transferred_at', 'status', 'paid_at', 'payout_status'])

        return Response({
            "status": "success",
            "message": f"Tự động xác nhận thanh toán thành công cho đơn Booking #{booking.id} qua Webhook Ngân hàng.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class BookingVerifyPaymentView(APIView):
    """
    API POST /api/bookings/<id>/verify-payment/
    Khách hàng chủ động bấm 'Kiểm tra kết quả thanh toán' (tương tự quy trình MoMo).
    Hệ thống kiểm tra xem ngân hàng đã ghi nhận tiền thật vào tài khoản hay chưa:
    - Nếu đã có giao dịch ngân hàng khớp: Duyệt đơn thành công.
    - Nếu chưa có tiền vào tài khoản: Báo lỗi và giữ nguyên trạng thái (không duyệt ảo).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        booking = get_object_or_404(Booking, pk=pk)
        
        # Chỉ người đặt đơn hoặc Admin mới có quyền kiểm tra
        if booking.user != request.user and getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Bạn không có quyền kiểm tra đơn đặt tour này."
            }, status=status.HTTP_403_FORBIDDEN)

        # 1. Nếu đơn đã được Webhook ngân hàng duyệt trước đó
        if booking.status in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return Response({
                "status": "success",
                "message": "Thanh toán đã được ngân hàng xác nhận thành công!",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_200_OK)

        # 2. Tra cứu trong sổ phụ biến động số dư BankTransaction
        tx_match = BankTransaction.objects.filter(
            booking=booking
        ).first() or BankTransaction.objects.filter(
            content__icontains=f"VIETUAL BOOKING {booking.id}"
        ).first() or BankTransaction.objects.filter(
            content__icontains=f"VIETUAL_BOOKING_{booking.id}"
        ).first()

        if tx_match and tx_match.amount >= booking.total_amount:
            with transaction.atomic():
                booking.customer_transferred_at = timezone.now()
                booking.status = BookingStatus.CONFIRMED
                booking.paid_at = timezone.now()
                booking.payout_status = PayoutStatus.ELIGIBLE
                booking.save(update_fields=['customer_transferred_at', 'status', 'paid_at', 'payout_status'])

                if not tx_match.booking:
                    tx_match.booking = booking
                    tx_match.save(update_fields=['booking'])

            return Response({
                "status": "success",
                "message": f"Thanh toán thành công! Sàn đã nhận đủ {int(booking.total_amount):,} ₫ từ ngân hàng.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_200_OK)

        # 3. Chưa có tiền thật vào tài khoản -> Từ chối và không hoàn thành đơn
        return Response({
            "status": "not_paid",
            "message": f"Hệ thống chưa ghi nhận biến động số dư {int(booking.total_amount):,} ₫ cho đơn #{booking.id}. Vui lòng chuyển khoản đúng nội dung trên ứng dụng ngân hàng rồi thử lại."
        }, status=status.HTTP_400_BAD_REQUEST)



class AdminProviderBatchPayoutView(APIView):
    """
    API POST /api/admin/providers/<int:provider_id>/batch-payout/
    Quản trị viên giải ngân gộp toàn bộ công nợ cho một Nhà cung cấp dịch vụ (Provider).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, provider_id):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền thực hiện giải ngân."
            }, status=status.HTTP_403_FORBIDDEN)

        provider = get_object_or_404(ProviderProfile, pk=provider_id)

        eligible_bookings = Booking.objects.filter(
            tour_departure__tour_detail__service__provider=provider,
            status__in=[BookingStatus.CONFIRMED, BookingStatus.COMPLETED],
            payout_status=PayoutStatus.ELIGIBLE
        )

        count = eligible_bookings.count()
        if count == 0:
            return Response({
                "status": "error",
                "message": f"Hiện không có đơn nào đang chờ giải ngân cho đối tác {provider.business_name}."
            }, status=status.HTTP_400_BAD_REQUEST)

        total_payout = sum(b.provider_payout_amount for b in eligible_bookings)
        now = timezone.now()

        with transaction.atomic():
            eligible_bookings.update(
                payout_status=PayoutStatus.PAID,
                payout_at=now,
                status=BookingStatus.COMPLETED
            )

        return Response({
            "status": "success",
            "message": f"Đã giải ngân gộp thành công {int(total_payout):,} ₫ cho {count} đơn đặt tour của đối tác {provider.business_name}.",
            "data": {
                "provider_id": provider.id,
                "provider_name": provider.business_name,
                "total_payout": total_payout,
                "bookings_count": count,
                "payout_at": now
            }
        }, status=status.HTTP_200_OK)


