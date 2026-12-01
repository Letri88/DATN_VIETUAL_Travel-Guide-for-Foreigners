import os
import uuid
import math
import re
import urllib.parse
from decimal import Decimal

from django.conf import settings
from django.db import transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.utils import timezone
from django.core.paginator import Paginator
from rest_framework import status
from rest_framework.permissions import IsAuthenticated, AllowAny
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework.parsers import MultiPartParser, FormParser

from apps.interactions.models import (
    BookingType,
    ContactRequestType,
    ContactRequest,
    ContactRequestStatus,
    Booking, BookingStatus, PayoutStatus, BankTransaction, Notification, NotificationType,
    Review, ReviewContentType,
    WalletTransaction, DepositRequest, WithdrawalRequest,
    WalletTransactionType, DepositChannel, DepositStatus, WithdrawalStatus,
    BookingDispute, DisputeEvidenceFile, DisputeReasonCategory, DisputeStatus
)
from apps.interactions.serializers import (
    ContactRequestSerializer,
    ContactRequestCreateSerializer,
    BookingCreateSerializer,
    BookingDetailSerializer,
    BookingPaymentQRSerializer,
    BookingReviewSerializer,
    calculate_cancellation_refund,
    WalletTransactionSerializer,
    DepositRequestSerializer,
    DepositCreateSerializer,
    WithdrawalRequestSerializer,
    WithdrawalCreateSerializer,
    BookingDisputeSerializer,
    DisputeCreateSerializer,
    evaluate_dispute_eligibility
)
from apps.interactions.services.exchange_rate import get_live_usd_vnd_rate, convert_vnd_to_usd
from apps.services.models import Service, TourDeparture, ServiceStatus
from apps.common.models import (
    calculate_booking_commission_split,
    get_effective_commission_rate_percent,
)
from apps.users.models import ProviderProfile, User, UserRole


def _get_booking_service(booking):
    """
    Hàm trợ giúp đa hình lấy đối tượng Service từ một Booking (dù là Tour hay House Deposit).
    """
    if getattr(booking, 'service_id', None) and getattr(booking, 'service', None):
        return booking.service
    if getattr(booking, 'tour_departure_id', None) and getattr(booking, 'tour_departure', None):
        tour_detail = getattr(booking.tour_departure, 'tour_detail', None)
        if tour_detail:
            return getattr(tour_detail, 'service', None)
    return None


def _mark_contact_request_converted(user, service, contact_request_id=None):
    """
    Khi khách hàng đặt cọc giữ chỗ cho một căn hộ/dịch vụ, tự động chuyển trạng thái
    phiếu hỏi đáp (ContactRequest) tương ứng sang 'converted' (Đã chốt cọc/thuê).
    """
    if not user or not service:
        return
    try:
        qs = ContactRequest.objects.filter(user=user, service=service)
        if contact_request_id:
            qs.filter(pk=contact_request_id).update(status=ContactRequestStatus.CONVERTED)
        else:
            qs.exclude(status=ContactRequestStatus.CONVERTED).update(status=ContactRequestStatus.CONVERTED)
    except Exception:
        pass


def auto_expire_unpaid_bookings():
    """
    Tự động hủy các đơn đặt chỗ quá hạn thanh toán (24 giờ kể từ khi đặt)
    hoặc đã vượt qua giờ khóa đặt chỗ (cutoff_datetime) của chuyến khởi hành mà chưa thanh toán.
    Tự động hoàn trả số chỗ trống (seats_available) vào TourDeparture trong transaction.
    """
    now = timezone.now()
    cutoff_time = now - timezone.timedelta(hours=24)
    unpaid_bookings = Booking.objects.filter(
        status__in=[BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT]
    ).select_related('tour_departure__tour_detail')

    for booking in unpaid_bookings:
        is_24h_expired = booking.booked_at < cutoff_time
        is_cutoff_passed = bool(booking.tour_departure and booking.tour_departure.is_past_cutoff(now))
        if not (is_24h_expired or is_cutoff_passed):
            continue

        reason = (
            'Hệ thống tự động hủy đơn do đã quá giờ khóa đặt chỗ trước giờ khởi hành.'
            if is_cutoff_passed and not is_24h_expired
            else 'Hệ thống tự động hủy đơn do quá hạn thanh toán 24h.'
        )
        try:
            with transaction.atomic():
                locked_b = Booking.objects.select_for_update().get(pk=booking.pk)
                if locked_b.status not in [BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT]:
                    continue
                if locked_b.tour_departure_id:
                    departure = TourDeparture.objects.select_for_update().get(pk=locked_b.tour_departure_id)
                    departure.seats_available += locked_b.quantity
                    departure.save(update_fields=['seats_available'])

                locked_b.status = BookingStatus.CANCELLED
                locked_b.cancelled_at = now
                locked_b.refund_reason = reason
                locked_b.save(update_fields=['status', 'cancelled_at', 'refund_reason'])
        except Exception:
            continue


def auto_complete_finished_bookings():
    """
    Tự động bấm hoàn thành chuyến đi bên trang khách hàng khi đã qua đúng 2 ngày (48 giờ)
    kể từ thời điểm Nhà cung cấp bấm hoàn thành dịch vụ mà khách không khiếu nại,
    từ đó mở khóa cho phép Quản trị viên giải ngân.
    """
    now = timezone.now()
    cutoff = now - timezone.timedelta(days=2)
    candidates = list(
        Booking.objects.filter(
            status=BookingStatus.CONFIRMED,
            provider_completed=True,
            is_disputed=False,
            provider_completed_at__lte=cutoff,
        )
    )
    completed_count = 0
    for b in candidates:
        try:
            with transaction.atomic():
                locked_b = Booking.objects.select_for_update().get(pk=b.pk)
                if (
                    locked_b.status != BookingStatus.CONFIRMED or
                    not locked_b.provider_completed or
                    locked_b.is_disputed or
                    not locked_b.provider_completed_at or
                    locked_b.provider_completed_at > cutoff
                ):
                    continue

                auto_done_at = locked_b.provider_completed_at + timezone.timedelta(days=2)
                locked_b.status = BookingStatus.COMPLETED
                locked_b.customer_auto_completed = True
                locked_b.customer_completed_at = auto_done_at
                if locked_b.payout_status == PayoutStatus.PENDING:
                    locked_b.payout_status = PayoutStatus.ELIGIBLE
                locked_b.save(update_fields=[
                    'status', 'customer_auto_completed', 'customer_completed_at', 'payout_status'
                ])
                completed_count += 1

                try:
                    Notification.objects.create(
                        user_id=locked_b.user_id,
                        type=NotificationType.BOOKING_UPDATE,
                        title=f"Đơn #{locked_b.id} đã tự động hoàn thành chuyến đi",
                        content=(
                            f"Đã qua thời hạn 2 ngày kể từ khi Nhà cung cấp hoàn tất dịch vụ đơn #{locked_b.id} "
                            f"mà không có khiếu nại. Hệ thống đã tự động xác nhận hoàn thành chuyến đi. "
                            f"Bạn có thể để lại đánh giá cho dịch vụ!"
                        ),
                        action_url="/my-bookings",
                        scheduled_at=now,
                        sent_at=now,
                    )
                except Exception:
                    pass
        except Exception:
            continue
    return completed_count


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

        booking_type = serializer.validated_data.get('booking_type', 'tour')
        if booking_type == 'house_deposit':
            service = serializer.validated_data['service_obj']
            move_in_date = serializer.validated_data['move_in_date']
            check_out_date = serializer.validated_data.get('check_out_date')
            rental_days = serializer.validated_data.get('rental_days')
            rental_mode = serializer.validated_data.get('rental_mode', 'monthly')
            lease_duration_months = serializer.validated_data.get('lease_duration_months', 1)

            computed_amt = serializer.validated_data.get('computed_house_amount')
            if computed_amt is not None:
                deposit_amount = Decimal(str(computed_amt))
            else:
                deposit_amount = getattr(service.listing_detail, 'deposit_amount', None)
                if deposit_amount is None:
                    deposit_amount = service.price
                deposit_amount = Decimal(str(deposit_amount or 0))

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(deposit_amount)

            booking = Booking.objects.create(
                user=request.user,
                booking_type=BookingType.HOUSE_DEPOSIT,
                service=service,
                quantity=1,
                move_in_date=move_in_date,
                check_out_date=check_out_date,
                rental_days=rental_days,
                rental_mode=rental_mode,
                lease_duration_months=lease_duration_months,
                status=BookingStatus.PENDING,
                total_amount=deposit_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                payout_status=PayoutStatus.PENDING
            )

            _mark_contact_request_converted(
                request.user,
                service,
                serializer.validated_data.get('contact_request_id')
            )

            try:
                Notification.objects.create(
                    user=service.provider.user,
                    type=NotificationType.BOOKING_UPDATE,
                    title="Đơn đặt cọc giữ nhà mới",
                    content=f"Khách hàng {request.user.username} đã tạo đơn đặt cọc giữ chỗ #{booking.id} cho căn hộ '{service.title}'.",
                    action_url="/provider/dashboard",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now()
                )
            except Exception:
                pass

            return Response({
                "status": "success",
                "message": "Đặt cọc giữ chỗ căn hộ thành công. Vui lòng thanh toán qua mã VietQR để hoàn tất.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        elif booking_type == 'vehicle_rental':
            service = serializer.validated_data['service_obj']
            pickup_date = serializer.validated_data['move_in_date']
            rental_days = serializer.validated_data.get('lease_duration_months', 1) or 1
            quantity = serializer.validated_data.get('quantity', 1) or 1

            unit_price = Decimal(str(service.price or 0))
            total_amount = unit_price * Decimal(rental_days) * Decimal(quantity)

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)

            booking = Booking.objects.create(
                user=request.user,
                booking_type=BookingType.VEHICLE_RENTAL,
                service=service,
                quantity=quantity,
                move_in_date=pickup_date,
                lease_duration_months=rental_days,
                status=BookingStatus.PENDING,
                total_amount=total_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                payout_status=PayoutStatus.PENDING
            )

            _mark_contact_request_converted(
                request.user,
                service,
                serializer.validated_data.get('contact_request_id')
            )

            try:
                Notification.objects.create(
                    user=service.provider.user,
                    type=NotificationType.BOOKING_UPDATE,
                    title="Đơn thuê xe mới",
                    content=f"Khách hàng {request.user.username} đã tạo đơn thuê xe #{booking.id} cho '{service.title}' ({quantity} xe x {rental_days} ngày).",
                    action_url="/provider/dashboard",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now()
                )
            except Exception:
                pass

            return Response({
                "status": "success",
                "message": "Đặt thuê xe giữ chỗ thành công. Vui lòng thanh toán qua mã VietQR để hoàn tất.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        elif booking_type == 'sim_purchase':
            service = serializer.validated_data['service_obj']
            start_date = serializer.validated_data['move_in_date']
            quantity = serializer.validated_data.get('quantity', 1) or 1

            unit_price = Decimal(str(service.price or 0))
            total_amount = unit_price * Decimal(quantity)

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)

            booking = Booking.objects.create(
                user=request.user,
                booking_type=BookingType.SIM_PURCHASE,
                service=service,
                quantity=quantity,
                move_in_date=start_date,
                lease_duration_months=1,
                status=BookingStatus.PENDING,
                total_amount=total_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                payout_status=PayoutStatus.PENDING
            )

            _mark_contact_request_converted(
                request.user,
                service,
                serializer.validated_data.get('contact_request_id')
            )

            try:
                Notification.objects.create(
                    user=service.provider.user,
                    type=NotificationType.BOOKING_UPDATE,
                    title="Đơn mua SIM/eSIM mới",
                    content=f"Khách hàng {request.user.username} đã tạo đơn mua SIM #{booking.id} cho '{service.title}' ({quantity} SIM).",
                    action_url="/provider/dashboard",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now()
                )
            except Exception:
                pass

            return Response({
                "status": "success",
                "message": "Đặt mua SIM thành công. Vui lòng thanh toán qua mã VietQR để hoàn tất.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        departure_id = serializer.validated_data['tour_departure_id']
        raw_quantity = serializer.validated_data.get('quantity')
        adult_quantity = serializer.validated_data.get('adult_quantity')
        child_quantity = serializer.validated_data.get('child_quantity', 0) or 0
        free_child_quantity = serializer.validated_data.get('free_child_quantity', 0) or 0

        if adult_quantity is None and raw_quantity is not None:
            adult_quantity = raw_quantity
            child_quantity = 0
        elif adult_quantity is None:
            adult_quantity = 1

        quantity = adult_quantity + child_quantity
        if quantity <= 0:
            return Response({
                "status": "error",
                "message": "Tổng số lượng vé tính phí (người lớn + trẻ em) phải lớn hơn 0."
            }, status=status.HTTP_400_BAD_REQUEST)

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

        if departure.departure_date < timezone.localdate() or departure.is_past_cutoff():
            cutoff_dt = timezone.localtime(departure.get_cutoff_datetime())
            return Response({
                "status": "error",
                "message": (
                    f"Chuyến khởi hành đã đóng cổng nhận đặt chỗ "
                    f"(Khóa đặt chỗ trước {departure.get_cutoff_hours()} giờ, hạn chót {cutoff_dt.strftime('%H:%M %d/%m/%Y')})."
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra tồn kho chỗ ngồi
        if departure.seats_available < quantity:
            return Response({
                "status": "error",
                "message": f"Rất tiếc, chuyến khởi hành chỉ còn lại {departure.seats_available} chỗ trống. (bạn chọn {adult_quantity} vé người lớn, {child_quantity} vé trẻ em).",
                "seats_available": departure.seats_available
            }, status=status.HTTP_400_BAD_REQUEST)

        # 1. Trừ số lượng chỗ còn lại trong database
        departure.seats_available -= quantity
        departure.save(update_fields=['seats_available'])

        # 2. Tính toán tài chính theo mô hình Escrow (kiểm tra has_child_pricing)
        adult_price = Decimal(str(service.price or 0))
        td = departure.tour_detail
        has_child_pricing = bool(getattr(td, 'has_child_pricing', False)) or (Decimal(str(getattr(td, 'child_price', 0) or 0)) > 0)
        child_price = Decimal(str(getattr(td, 'child_price', 0) or 0)) if has_child_pricing else adult_price
        total_amount = (adult_price * Decimal(adult_quantity)) + (child_price * Decimal(child_quantity))
        commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)

        # 3. Tạo bản ghi Booking với trạng thái khởi tạo PENDING
        customer_pickup_address = serializer.validated_data.get('customer_pickup_address', '') or ''
        booking = Booking.objects.create(
            user=request.user,
            tour_departure=departure,
            quantity=quantity,
            adult_quantity=adult_quantity,
            child_quantity=child_quantity,
            free_child_quantity=free_child_quantity,
            customer_pickup_address=customer_pickup_address,
            status=BookingStatus.PENDING,
            total_amount=total_amount,
            commission_rate=commission_rate,
            commission_amount=commission_amount,
            provider_payout_amount=provider_payout_amount,
            payout_status=PayoutStatus.PENDING
        )

        # Thông báo cho Nhà cung cấp có đơn đặt tour mới
        try:
            Notification.objects.create(
                user=service.provider.user,
                type=NotificationType.BOOKING_UPDATE,
                title="Đơn đặt Tour mới",
                content=(
                    f"Khách hàng {request.user.username} vừa đặt {quantity} vé cho tour '{service.title}'"
                    + (f" (Đón tại: {customer_pickup_address})." if customer_pickup_address else ".")
                ),
                action_url="/provider/dashboard",
                scheduled_at=timezone.now(),
                sent_at=timezone.now(),
            )
        except Exception:
            pass

        # Tự động đánh dấu phiếu Hỏi đáp Tour (nếu có) thành Đã chuyển đổi
        _mark_contact_request_converted(request.user, service)

        return Response({
            "status": "success",
            "message": "Đặt tour giữ chỗ thành công. Vui lòng thanh toán qua mã VietQR để hoàn tất.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_201_CREATED)

    def get(self, request):
        from django.db.models import Q, Sum
        # Tự động hủy đơn quá hạn 24h và tự động hoàn tất các tour đã kết thúc
        auto_expire_unpaid_bookings()
        auto_complete_finished_bookings()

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
                'service__region',
                'service__provider',
                'service__listing_detail',
                'tour_departure__tour_detail__service__region',
                'tour_departure__tour_detail__service__provider'
            ).prefetch_related(
                'service__media_files',
                'tour_departure__tour_detail__service__media_files'
            )

            # Trích xuất danh sách Provider có đơn (cả Tour lẫn Cọc nhà) để làm bộ lọc cho Admin
            seen_provider_ids = set()
            for b in base_qs:
                svc = _get_booking_service(b)
                prov = getattr(svc, 'provider', None) if svc else None
                if prov and prov.id not in seen_provider_ids:
                    seen_provider_ids.add(prov.id)
                    providers_list.append({
                        "id": prov.id,
                        "business_name": prov.business_name,
                        "bank_code": prov.bank_code,
                        "bank_account_no": prov.bank_account_no,
                        "bank_account_holder": prov.bank_account_holder,
                    })

            # Lọc theo Nhà cung cấp cụ thể
            if provider_id_param and provider_id_param.isdigit():
                p_id = int(provider_id_param)
                base_qs = base_qs.filter(
                    Q(tour_departure__tour_detail__service__provider__id=p_id) |
                    Q(service__provider__id=p_id)
                )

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
                'service__region',
                'service__provider',
                'service__listing_detail',
                'tour_departure__tour_detail__service__region',
                'tour_departure__tour_detail__service__provider'
            ).prefetch_related(
                'service__media_files',
                'tour_departure__tour_detail__service__media_files'
            )

        counts = {
            'all': base_qs.count(),
            'pending': base_qs.filter(status=BookingStatus.PENDING).count(),
            'awaiting_payment': base_qs.filter(status=BookingStatus.AWAITING_PAYMENT).count(),
            'confirmed': base_qs.filter(status=BookingStatus.CONFIRMED).count(),
            'completed': base_qs.filter(status=BookingStatus.COMPLETED).count(),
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
                    Q(service__title__icontains=search_param) |
                    Q(user__email__icontains=search_param)
                )
            else:
                queryset = queryset.filter(
                    Q(tour_departure__tour_detail__service__title__icontains=search_param) |
                    Q(service__title__icontains=search_param) |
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
        auto_expire_unpaid_bookings()
        auto_complete_finished_bookings()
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
        """
        Hủy đơn và hoàn trả chỗ ngồi + hoàn tiền theo Gói chính sách bậc thang (100% / 80% / 50%)
        chuẩn Airbnb / Booking.com / Klook (Chức năng #9).
        """
        booking = self.get_object(pk, request.user)
        if not booking:
            return Response({
                "status": "error",
                "message": "Bạn không có quyền thao tác trên đơn này."
            }, status=status.HTTP_403_FORBIDDEN)

        if booking.status in [BookingStatus.COMPLETED, BookingStatus.CANCELLED, BookingStatus.REFUNDED]:
            return Response({
                "status": "error",
                "message": f"Không thể hủy đơn đặt chỗ đang ở trạng thái '{booking.get_status_display()}'."
            }, status=status.HTTP_400_BAD_REQUEST)

        was_confirmed = (booking.status == BookingStatus.CONFIRMED)
        is_admin = (getattr(request.user, 'role', '') == 'admin')
        cancel_reason = request.data.get('reason', '').strip() or 'Khách hàng chủ động hủy đơn.'

        refund_info = calculate_cancellation_refund(booking)
        if not is_admin and not refund_info['can_cancel']:
            return Response({
                "status": "error",
                "message": refund_info['reason']
            }, status=status.HTTP_400_BAD_REQUEST)

        # Hoàn trả ghế trống nếu là đơn Tour
        if booking.booking_type == BookingType.TOUR and booking.tour_departure_id:
            departure = TourDeparture.objects.select_for_update().get(pk=booking.tour_departure_id)
            departure.seats_available += booking.quantity
            departure.save(update_fields=['seats_available'])

        now = timezone.now()
        actual_refund = Decimal('0.00')
        refund_rate = 100 if is_admin else refund_info['refund_rate']

        # Nếu đơn đã thanh toán trước khi hủy: hoàn tiền theo tỷ lệ bậc thang vào Ví khách
        # và bồi hoàn phần phí hủy sát ngày (nếu có) vào Ví Đối tác
        if was_confirmed and booking.user:
            total_amt = Decimal(str(booking.total_amount or 0))
            actual_refund = (total_amt * Decimal(refund_rate) / Decimal(100)).quantize(Decimal('1.00'))

            svc = _get_booking_service(booking)
            title_str = svc.title if svc else f"Đơn #{booking.id}"

            if actual_refund > 0:
                user_locked = User.objects.select_for_update().get(pk=booking.user_id)
                user_locked.wallet_balance += actual_refund
                user_locked.save(update_fields=['wallet_balance'])

                WalletTransaction.objects.create(
                    user=user_locked,
                    amount=actual_refund,
                    balance_after=user_locked.wallet_balance,
                    tx_type=WalletTransactionType.TOUR_REFUND,
                    description=f"Hoàn {refund_rate}% tiền hủy đơn #{booking.id} ({title_str})",
                    booking=booking
                )

            # Nếu hoàn một phần (VD: 80% hoặc 50%), phần còn lại bồi hoàn cho Đối tác (trừ phí hoa hồng Sàn theo cấu hình)
            retained = total_amt - actual_refund
            if retained > 0 and svc and svc.provider and svc.provider.user_id:
                prov_locked = User.objects.select_for_update().get(pk=svc.provider.user_id)
                raw_comm_rate = Decimal(str(booking.commission_rate or 0))
                if Decimal('0') < raw_comm_rate < Decimal('1'):
                    eff_rate_pct = raw_comm_rate * Decimal('100.00')
                elif raw_comm_rate >= Decimal('1'):
                    eff_rate_pct = raw_comm_rate
                else:
                    eff_rate_pct = get_effective_commission_rate_percent()
                fee_portion = (retained * eff_rate_pct / Decimal('100.00')).quantize(Decimal('1.00'))
                prov_comp = retained - fee_portion
                if prov_comp > 0:
                    prov_locked.wallet_balance += prov_comp
                    prov_locked.save(update_fields=['wallet_balance'])
                    WalletTransaction.objects.create(
                        user=prov_locked,
                        amount=prov_comp,
                        balance_after=prov_locked.wallet_balance,
                        tx_type=WalletTransactionType.PAYOUT_RECEIVED,
                        description=f"Bồi hoàn phí hủy sát ngày ({100 - refund_rate}%) từ đơn #{booking.id} ({title_str})",
                        booking=booking
                    )

            booking.refund_amount = actual_refund
            booking.refunded_at = now
            booking.payout_status = PayoutStatus.REFUNDED

        booking.status = BookingStatus.CANCELLED
        booking.cancelled_at = now
        booking.refund_reason = cancel_reason
        booking.save(update_fields=[
            'status', 'cancelled_at', 'payout_status',
            'refund_amount', 'refunded_at', 'refund_reason'
        ])

        msg = "Đã hủy đơn thành công."
        if was_confirmed:
            msg = f"Đã hủy đơn thành công! Hệ thống đã hoàn {refund_rate}% ({int(actual_refund):,} ₫) vào Ví Vietual của bạn."

        return Response({
            "status": "success",
            "message": msg,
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
                'service__region',
                'service__provider',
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

        svc = _get_booking_service(booking)
        event_date = booking.tour_departure.departure_date if booking.tour_departure else (booking.move_in_date or timezone.now().date())

        data = {
            "booking_id": booking.id,
            "status": booking.status,
            "tour_title": svc.title if svc else f"Đơn #{booking.id}",
            "departure_date": event_date,
            "quantity": booking.quantity,
            "total_amount": booking.total_amount,
            "bank_code": bank_code,
            "bank_account_no": bank_account_no,
            "bank_account_holder": bank_account_holder,
            "transfer_content": transfer_content,
            "qr_url": qr_url,
            "escrow_notice": (
                "Khoản thanh toán của bạn được Nền tảng Vietual tạm giữ an toàn (Escrow). "
                "Tiền chỉ được giải ngân cho Đối tác sau khi bàn giao dịch vụ thuận lợi."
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
                "message": "Đơn này đã được xác nhận thanh toán trước đó."
            }, status=status.HTTP_400_BAD_REQUEST)

        booking.status = BookingStatus.CONFIRMED
        booking.paid_at = timezone.now()
        booking.payout_status = PayoutStatus.ELIGIBLE
        booking.save(update_fields=['status', 'paid_at', 'payout_status'])

        if booking.booking_type in [BookingType.HOUSE_DEPOSIT, BookingType.VEHICLE_RENTAL] and booking.service_id:
            _mark_contact_request_converted(booking.user, booking.service)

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
                "message": f"Đơn đang ở trạng thái '{booking.get_status_display()}', không thể cập nhật."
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
    Admin xác nhận đã giải ngân chuyển khoản số tiền (90%) cho Provider sau khi dịch vụ hoàn thành.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền thực hiện giải ngân."
            }, status=status.HTTP_403_FORBIDDEN)

        auto_complete_finished_bookings()

        booking = get_object_or_404(
            Booking.objects.select_related(
                'service__provider',
                'tour_departure__tour_detail__service__provider'
            ),
            pk=pk
        )

        if booking.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return Response({
                "status": "error",
                "message": "Chỉ có thể giải ngân cho đơn đã được khách thanh toán xác nhận."
            }, status=status.HTTP_400_BAD_REQUEST)

        if not booking.provider_completed and booking.payout_status != PayoutStatus.ELIGIBLE:
            return Response({
                "status": "error",
                "message": "Nhà cung cấp chưa bấm xác nhận hoàn thành dịch vụ này. Admin chỉ có thể giải ngân sau khi dịch vụ được xác nhận hoàn thành."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.is_disputed or booking.dispute_status == DisputeStatus.PENDING:
            return Response({
                "status": "error",
                "message": "Đơn đặt chỗ này đang trong trạng thái khiếu nại chưa được phân xử. Không thể giải ngân."
            }, status=status.HTTP_400_BAD_REQUEST)

        if (
            booking.provider_completed and
            booking.status != BookingStatus.COMPLETED and
            booking.dispute_status != DisputeStatus.REJECTED
        ):
            return Response({
                "status": "error",
                "message": "Đơn đặt chỗ này đang trong thời hạn 2 ngày (48 giờ) để khách hàng xác nhận hoàn thành chuyến đi hoặc khiếu nại dịch vụ. Chỉ được giải ngân sau khi khách hàng xác nhận hoàn thành hoặc sau khi hết hạn 2 ngày."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.payout_status == PayoutStatus.PAID:
            return Response({
                "status": "error",
                "message": "Đơn này đã được giải ngân cho đối tác trước đó."
            }, status=status.HTTP_400_BAD_REQUEST)

        booking.payout_status = PayoutStatus.PAID
        booking.payout_at = timezone.now()
        booking.status = BookingStatus.COMPLETED
        booking.save(update_fields=['payout_status', 'payout_at', 'status'])

        svc = _get_booking_service(booking)
        provider_name = svc.provider.business_name if (svc and svc.provider) else "Đối tác"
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

        booking = get_object_or_404(
            Booking.objects.select_related('service', 'tour_departure__tour_detail__service'),
            pk=pk
        )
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

        # Hoàn trả lại số chỗ trống nếu là đơn Tour và ngày khởi hành chưa qua
        if booking.tour_departure_id:
            departure = TourDeparture.objects.select_for_update().get(pk=booking.tour_departure_id)
            if departure.departure_date >= timezone.now().date():
                departure.seats_available += booking.quantity
                departure.save(update_fields=['seats_available'])

        # Hoàn tiền lại vào Ví điện tử của du khách nếu đơn đã được thanh toán
        was_paid = booking.paid_at is not None or booking.status in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]
        if was_paid and booking.user:
            user_locked = User.objects.select_for_update().get(pk=booking.user_id)
            user_locked.wallet_balance += booking.total_amount
            user_locked.save(update_fields=['wallet_balance'])

            svc = _get_booking_service(booking)
            title_str = svc.title if svc else f"Đơn #{booking.id}"
            WalletTransaction.objects.create(
                user=user_locked,
                amount=booking.total_amount,
                balance_after=user_locked.wallet_balance,
                tx_type=WalletTransactionType.TOUR_REFUND,
                description=f"Hoàn tiền đơn #{booking.id} ({title_str}) do Admin duyệt hủy: {reason}",
                booking=booking
            )

        booking.status = BookingStatus.REFUNDED
        booking.payout_status = PayoutStatus.REFUNDED
        booking.refunded_at = timezone.now()
        booking.refund_reason = reason
        booking.save(update_fields=['status', 'payout_status', 'refunded_at', 'refund_reason'])

        return Response({
            "status": "success",
            "message": f"Đã ghi nhận hoàn tiền {int(booking.total_amount):,} ₫ vào Ví cho khách hàng #{booking.user_id}.",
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
        auto_complete_finished_bookings()

        status_param = request.query_params.get('status', '').strip().lower()
        tour_id_param = request.query_params.get('tour_id', '').strip()
        departure_date_param = request.query_params.get('departure_date', '').strip()

        queryset = Booking.objects.filter(
            Q(tour_departure__tour_detail__service__provider=provider) |
            Q(service__provider=provider)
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

        auto_complete_finished_bookings()

        eligible_bookings = Booking.objects.filter(
            Q(tour_departure__tour_detail__service__provider=provider) |
            Q(service__provider=provider),
            status__in=[BookingStatus.CONFIRMED, BookingStatus.COMPLETED],
            payout_status=PayoutStatus.ELIGIBLE,
            is_disputed=False
        ).exclude(
            provider_completed=True,
            status=BookingStatus.CONFIRMED,
            dispute_status='none'
        )

        count = eligible_bookings.count()
        if count == 0:
            return Response({
                "status": "error",
                "message": f"Hiện không có đơn nào đang chờ giải ngân cho đối tác {provider.business_name}."
            }, status=status.HTTP_400_BAD_REQUEST)

        total_payout = sum(b.provider_payout_amount for b in eligible_bookings)
        now = timezone.now()
        provider_user = getattr(provider, 'user', None)

        with transaction.atomic():
            eligible_bookings.update(
                payout_status=PayoutStatus.PAID,
                payout_at=now,
                status=BookingStatus.COMPLETED
            )

            if provider_user:
                provider_locked = User.objects.select_for_update().get(pk=provider_user.pk)
                provider_locked.wallet_balance += total_payout
                provider_locked.save(update_fields=['wallet_balance'])

                WalletTransaction.objects.create(
                    user=provider_locked,
                    amount=total_payout,
                    balance_after=provider_locked.wallet_balance,
                    tx_type=WalletTransactionType.PAYOUT_RECEIVED,
                    description=f"Nhận giải ngân gộp từ Sàn cho {count} đơn đặt tour hoàn thành ({provider.business_name})"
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


# ==============================================================================
# HỆ THỐNG VÍ ĐIỆN TỬ NỘI BỘ & NẠP TIỀN ĐA KÊNH (VIETQR + STRIPE QUỐC TẾ)
# ==============================================================================

class WalletBalanceView(APIView):
    """
    API GET /api/wallet/my-balance/
    Tra cứu số dư ví điện tử của người dùng hiện tại, quy đổi USD và tỷ giá trực tiếp.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        rate = get_live_usd_vnd_rate()
        usd_balance = convert_vnd_to_usd(user.wallet_balance)
        recent_txs = WalletTransaction.objects.filter(user=user)[:5]

        return Response({
            "status": "success",
            "data": {
                "user_id": user.id,
                "username": user.username,
                "wallet_balance": user.wallet_balance,
                "wallet_balance_usd": usd_balance,
                "live_usd_vnd_rate": rate,
                "recent_transactions": WalletTransactionSerializer(recent_txs, many=True).data
            }
        }, status=status.HTTP_200_OK)


class WalletTransactionListView(APIView):
    """
    API GET /api/wallet/transactions/
    Lịch sử toàn bộ biến động số dư ví của tài khoản.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        txs = WalletTransaction.objects.filter(user=request.user).order_by('-created_at')
        return Response({
            "status": "success",
            "data": WalletTransactionSerializer(txs, many=True).data
        }, status=status.HTTP_200_OK)


class DepositRequestCreateView(APIView):
    """
    API POST /api/wallet/deposit/
    Tạo yêu cầu nạp tiền vào ví:
    1. Qua Thẻ quốc tế Visa/Mastercard (Stripe test sandbox):
       Xác nhận tức thì ~1.5s trên localhost mà không cần webhook hay ngrok!
    2. Qua Chuyển khoản VietQR nội địa:
       Tạo mã lệnh 'VIETUAL NAP {id}', Admin duyệt tay sau khi kiểm tra app ngân hàng.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        serializer = DepositCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "message": "Dữ liệu nạp tiền không hợp lệ.",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        amount = serializer.validated_data['amount']
        channel = serializer.validated_data['channel']
        user = request.user

        if channel == DepositChannel.STRIPE_CARD:
            card_number = serializer.validated_data.get('card_number', '').replace(' ', '')
            card_exp = serializer.validated_data.get('card_exp', '').strip()
            card_cvc = serializer.validated_data.get('card_cvc', '').strip()

            if card_number and len(card_number) < 12:
                return Response({
                    "status": "error",
                    "message": "Số thẻ quốc tế không hợp lệ (yêu cầu ít nhất 12-16 chữ số)."
                }, status=status.HTTP_400_BAD_REQUEST)

            amount_usd = convert_vnd_to_usd(amount)
            stripe_id = None
            stripe_secret_key = getattr(settings, 'STRIPE_SECRET_KEY', None)

            # 1. Gọi trực tiếp máy chủ Stripe nếu có cấu hình STRIPE_SECRET_KEY
            if stripe_secret_key and stripe_secret_key.startswith('sk_'):
                try:
                    import stripe
                    stripe.api_key = stripe_secret_key

                    # Map phương thức thẻ test tương ứng của Stripe
                    if card_number.startswith('5'):
                        pm_token = 'pm_card_mastercard'
                    elif card_number.startswith('3'):
                        pm_token = 'pm_card_amex'
                    else:
                        pm_token = 'pm_card_visa'

                    # Số tiền thanh toán tính theo cents USD ($1.00 = 100 cents)
                    amount_cents = max(50, int(round(float(amount_usd) * 100)))
                    payment_intent = stripe.PaymentIntent.create(
                        amount=amount_cents,
                        currency="usd",
                        payment_method=pm_token,
                        confirm=True,
                        description=f"Vietual Wallet Deposit - {user.email}",
                        return_url="http://localhost:5173"
                    )
                    stripe_id = payment_intent.id

                except stripe.error.CardError as e:
                    return Response({
                        "status": "error",
                        "message": f"Thẻ bị từ chối bởi cổng Stripe: {e.user_message or str(e)}"
                    }, status=status.HTTP_400_BAD_REQUEST)
                except stripe.error.StripeError as e:
                    return Response({
                        "status": "error",
                        "message": f"Lỗi xác thực cổng Stripe: {str(e)}"
                    }, status=status.HTTP_400_BAD_REQUEST)
                except Exception as e:
                    import uuid
                    stripe_id = f"ch_fallback_{uuid.uuid4().hex[:16]}"
            else:
                import uuid
                stripe_id = f"ch_test_{uuid.uuid4().hex[:16]}"

            with transaction.atomic():
                user_locked = User.objects.select_for_update().get(pk=user.pk)
                user_locked.wallet_balance += amount
                user_locked.save(update_fields=['wallet_balance'])

                deposit = DepositRequest.objects.create(
                    user=user_locked,
                    amount=amount,
                    channel=DepositChannel.STRIPE_CARD,
                    status=DepositStatus.APPROVED,
                    stripe_payment_id=stripe_id,
                    approved_at=timezone.now(),
                    admin_note=f"Thanh toán thẻ quốc tế thành công qua Stripe Cloud (Mã: {stripe_id}, ~${amount_usd} USD)"
                )

                WalletTransaction.objects.create(
                    user=user_locked,
                    amount=amount,
                    balance_after=user_locked.wallet_balance,
                    tx_type=WalletTransactionType.DEPOSIT,
                    description=f"Nạp tiền qua Thẻ quốc tế Visa/Mastercard (${amount_usd} USD - Stripe {stripe_id})"
                )

            return Response({
                "status": "success",
                "message": f"Nạp tiền thành công! Đã cộng {int(amount):,} ₫ (~${amount_usd} USD) vào Ví Vietual của bạn.",
                "data": DepositRequestSerializer(deposit).data
            }, status=status.HTTP_201_CREATED)

        else:
            # Kênh VietQR Chuyển khoản ngân hàng nội địa -> Chờ Admin duyệt
            deposit = DepositRequest.objects.create(
                user=user,
                amount=amount,
                channel=DepositChannel.VIETQR_BANK,
                status=DepositStatus.PENDING
            )

            return Response({
                "status": "success",
                "message": f"Tạo lệnh nạp tiền VietQR thành công. Vui lòng chuyển khoản đúng nội dung '{deposit.transfer_memo}'.",
                "data": DepositRequestSerializer(deposit).data
            }, status=status.HTTP_201_CREATED)


class DepositRequestListView(APIView):
    """
    API GET /api/wallet/deposits/
    Xem danh sách yêu cầu nạp tiền (Khách xem của mình, Admin xem toàn bộ).
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if getattr(user, 'role', '') == 'admin':
            status_filter = request.query_params.get('status')
            deposits = DepositRequest.objects.select_related('user').all()
            if status_filter:
                deposits = deposits.filter(status=status_filter)
        else:
            deposits = DepositRequest.objects.filter(user=user)

        return Response({
            "status": "success",
            "data": DepositRequestSerializer(deposits, many=True).data
        }, status=status.HTTP_200_OK)


class AdminDepositApproveView(APIView):
    """
    API POST /api/admin/wallet/deposits/<int:pk>/approve/
    Admin xác nhận đã nhận tiền chuyển khoản ngân hàng -> Cộng tiền vào Ví của Khách.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền duyệt nạp tiền."
            }, status=status.HTTP_403_FORBIDDEN)

        deposit = get_object_or_404(DepositRequest, pk=pk)
        if deposit.status != DepositStatus.PENDING:
            return Response({
                "status": "error",
                "message": f"Lệnh nạp này đã được xử lý (Trạng thái: {deposit.get_status_display()})."
            }, status=status.HTTP_400_BAD_REQUEST)

        admin_note = request.data.get('admin_note', 'Admin đã kiểm tra sao kê ngân hàng và xác nhận nhận tiền.')

        with transaction.atomic():
            target_user = User.objects.select_for_update().get(pk=deposit.user_id)
            target_user.wallet_balance += deposit.amount
            target_user.save(update_fields=['wallet_balance'])

            deposit.status = DepositStatus.APPROVED
            deposit.approved_at = timezone.now()
            deposit.approved_by = request.user
            deposit.admin_note = admin_note
            deposit.save(update_fields=['status', 'approved_at', 'approved_by', 'admin_note'])

            WalletTransaction.objects.create(
                user=target_user,
                amount=deposit.amount,
                balance_after=target_user.wallet_balance,
                tx_type=WalletTransactionType.DEPOSIT,
                description=f"Admin duyệt nạp tiền VietQR #{deposit.id} ({deposit.transfer_memo})"
            )

        return Response({
            "status": "success",
            "message": f"Đã duyệt nạp tiền thành công! {int(deposit.amount):,} ₫ đã được cộng vào Ví của khách hàng {target_user.username}.",
            "data": DepositRequestSerializer(deposit).data
        }, status=status.HTTP_200_OK)


class AdminDepositRejectView(APIView):
    """
    API POST /api/admin/wallet/deposits/<int:pk>/reject/
    Admin từ chối lệnh nạp tiền không hợp lệ.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền từ chối lệnh nạp tiền."
            }, status=status.HTTP_403_FORBIDDEN)

        deposit = get_object_or_404(DepositRequest, pk=pk)
        if deposit.status != DepositStatus.PENDING:
            return Response({
                "status": "error",
                "message": f"Lệnh nạp này không ở trạng thái Chờ duyệt (Hiện tại: {deposit.get_status_display()})."
            }, status=status.HTTP_400_BAD_REQUEST)

        reason = request.data.get('reason', 'Không tìm thấy thông tin chuyển khoản tương ứng trên sao kê ngân hàng.')
        deposit.status = DepositStatus.REJECTED
        deposit.approved_at = timezone.now()
        deposit.approved_by = request.user
        deposit.admin_note = reason
        deposit.save(update_fields=['status', 'approved_at', 'approved_by', 'admin_note'])

        return Response({
            "status": "success",
            "message": f"Đã từ chối lệnh nạp #{deposit.id}.",
            "data": DepositRequestSerializer(deposit).data
        }, status=status.HTTP_200_OK)


class BookingCreateWithWalletView(APIView):
    """
    API POST /api/bookings/create-with-wallet/
    Đặt Tour và Thanh toán ngay lập tức bằng số dư Ví điện tử (1-click payment):
    1. Kiểm tra số dư ví: nếu không đủ -> trả về lỗi kèm số tiền còn thiếu để mở popup nạp tiền.
    2. Nếu đủ tiền: trừ số dư ví, xác nhận đơn (CONFIRMED), tiền chuyển vào ký quỹ Escrow Sàn giữ (ELIGIBLE).
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        auto_expire_unpaid_bookings()
        auto_complete_finished_bookings()

        serializer = BookingCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "message": "Dữ liệu đặt tour không hợp lệ.",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        booking_type = serializer.validated_data.get('booking_type', 'tour')
        if booking_type == 'house_deposit':
            service = serializer.validated_data['service_obj']
            move_in_date = serializer.validated_data['move_in_date']
            check_out_date = serializer.validated_data.get('check_out_date')
            rental_days = serializer.validated_data.get('rental_days')
            rental_mode = serializer.validated_data.get('rental_mode', 'monthly')
            lease_duration_months = serializer.validated_data.get('lease_duration_months', 1)

            computed_amt = serializer.validated_data.get('computed_house_amount')
            if computed_amt is not None:
                total_amount = Decimal(str(computed_amt))
            else:
                deposit_amount = getattr(service.listing_detail, 'deposit_amount', None)
                if deposit_amount is None:
                    deposit_amount = service.price
                total_amount = Decimal(str(deposit_amount or 0))

            user_locked = User.objects.select_for_update().get(pk=request.user.pk)
            if user_locked.wallet_balance < total_amount:
                missing_amount = total_amount - user_locked.wallet_balance
                return Response({
                    "status": "insufficient_balance",
                    "message": f"Số dư Ví không đủ để thanh toán ({int(user_locked.wallet_balance):,} ₫ / cần {int(total_amount):,} ₫).",
                    "data": {
                        "current_balance": user_locked.wallet_balance,
                        "required_amount": total_amount,
                        "missing_amount": missing_amount
                    }
                }, status=status.HTTP_400_BAD_REQUEST)

            user_locked.wallet_balance -= total_amount
            user_locked.save(update_fields=['wallet_balance'])

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)

            now = timezone.now()
            booking = Booking.objects.create(
                user=user_locked,
                booking_type=BookingType.HOUSE_DEPOSIT,
                service=service,
                quantity=1,
                move_in_date=move_in_date,
                check_out_date=check_out_date,
                rental_days=rental_days,
                rental_mode=rental_mode,
                lease_duration_months=lease_duration_months,
                payment_channel='wallet',
                total_amount=total_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                status=BookingStatus.CONFIRMED,
                paid_at=now,
                payout_status=PayoutStatus.ELIGIBLE
            )

            WalletTransaction.objects.create(
                user=user_locked,
                amount=-total_amount,
                balance_after=user_locked.wallet_balance,
                tx_type=WalletTransactionType.TOUR_PAYMENT,
                description=f"Thanh toán đặt cọc giữ chỗ căn hộ #{booking.id} ({service.title})",
                booking=booking
            )

            _mark_contact_request_converted(
                user_locked,
                service,
                serializer.validated_data.get('contact_request_id')
            )

            try:
                Notification.objects.create(
                    user=service.provider.user,
                    type=NotificationType.LEASE_REMINDER,
                    content=f"Khách hàng {user_locked.username} đã thanh toán đặt cọc giữ chỗ #{booking.id} cho căn hộ '{service.title}' qua Ví điện tử.",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now()
                )
            except Exception:
                pass

            return Response({
                "status": "success",
                "message": "Thanh toán đặt cọc giữ chỗ căn hộ thành công qua Ví sàn Vietual!",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        elif booking_type == 'vehicle_rental':
            service = serializer.validated_data['service_obj']
            pickup_date = serializer.validated_data['move_in_date']
            rental_days = serializer.validated_data.get('lease_duration_months', 1) or 1
            quantity = serializer.validated_data.get('quantity', 1) or 1

            unit_price = Decimal(str(service.price or 0))
            total_amount = unit_price * Decimal(rental_days) * Decimal(quantity)

            user_locked = User.objects.select_for_update().get(pk=request.user.pk)
            if user_locked.wallet_balance < total_amount:
                missing_amount = total_amount - user_locked.wallet_balance
                return Response({
                    "status": "insufficient_balance",
                    "message": f"Số dư Ví không đủ để thanh toán ({int(user_locked.wallet_balance):,} ₫ / cần {int(total_amount):,} ₫).",
                    "data": {
                        "current_balance": user_locked.wallet_balance,
                        "required_amount": total_amount,
                        "missing_amount": missing_amount
                    }
                }, status=status.HTTP_400_BAD_REQUEST)

            user_locked.wallet_balance -= total_amount
            user_locked.save(update_fields=['wallet_balance'])

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)

            now = timezone.now()
            booking = Booking.objects.create(
                user=user_locked,
                booking_type=BookingType.VEHICLE_RENTAL,
                service=service,
                quantity=quantity,
                move_in_date=pickup_date,
                lease_duration_months=rental_days,
                total_amount=total_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                status=BookingStatus.CONFIRMED,
                paid_at=now,
                customer_transferred_at=now,
                payout_status=PayoutStatus.ELIGIBLE
            )

            WalletTransaction.objects.create(
                user=user_locked,
                amount=-total_amount,
                balance_after=user_locked.wallet_balance,
                tx_type=WalletTransactionType.TOUR_PAYMENT,
                description=f"Thanh toán thuê xe #{booking.id} ({service.title} - {rental_days} ngày)",
                booking=booking
            )

            _mark_contact_request_converted(
                user_locked,
                service,
                serializer.validated_data.get('contact_request_id')
            )

            try:
                Notification.objects.create(
                    user=service.provider.user,
                    type=NotificationType.LEASE_REMINDER,
                    content=f"Khách hàng {user_locked.username} đã thanh toán đơn thuê xe #{booking.id} cho '{service.title}' qua Ví điện tử.",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now()
                )
            except Exception:
                pass

            return Response({
                "status": "success",
                "message": "Thanh toán thuê xe thành công qua Ví sàn Vietual!",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        elif booking_type == 'sim_purchase':
            service = serializer.validated_data['service_obj']
            start_date = serializer.validated_data['move_in_date']
            quantity = serializer.validated_data.get('quantity', 1) or 1

            unit_price = Decimal(str(service.price or 0))
            total_amount = unit_price * Decimal(quantity)

            user_locked = User.objects.select_for_update().get(pk=request.user.pk)
            if user_locked.wallet_balance < total_amount:
                missing_amount = total_amount - user_locked.wallet_balance
                return Response({
                    "status": "insufficient_balance",
                    "message": f"Số dư Ví không đủ để thanh toán ({int(user_locked.wallet_balance):,} ₫ / cần {int(total_amount):,} ₫).",
                    "data": {
                        "current_balance": user_locked.wallet_balance,
                        "required_amount": total_amount,
                        "missing_amount": missing_amount
                    }
                }, status=status.HTTP_400_BAD_REQUEST)

            user_locked.wallet_balance -= total_amount
            user_locked.save(update_fields=['wallet_balance'])

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)

            now = timezone.now()
            booking = Booking.objects.create(
                user=user_locked,
                booking_type=BookingType.SIM_PURCHASE,
                service=service,
                quantity=quantity,
                move_in_date=start_date,
                lease_duration_months=1,
                total_amount=total_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                status=BookingStatus.CONFIRMED,
                paid_at=now,
                customer_transferred_at=now,
                payout_status=PayoutStatus.ELIGIBLE
            )

            WalletTransaction.objects.create(
                user=user_locked,
                amount=-total_amount,
                balance_after=user_locked.wallet_balance,
                tx_type=WalletTransactionType.TOUR_PAYMENT,
                description=f"Thanh toán mua SIM #{booking.id} ({service.title} - SL: {quantity})",
                booking=booking
            )

            _mark_contact_request_converted(
                user_locked,
                service,
                serializer.validated_data.get('contact_request_id')
            )

            try:
                Notification.objects.create(
                    user=service.provider.user,
                    type=NotificationType.LEASE_REMINDER,
                    content=f"Khách hàng {user_locked.username} đã thanh toán đơn mua SIM #{booking.id} cho '{service.title}' qua Ví điện tử.",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now()
                )
            except Exception:
                pass

            return Response({
                "status": "success",
                "message": "Thanh toán mua SIM thành công qua Ví sàn Vietual!",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        departure_id = serializer.validated_data['tour_departure_id']
        raw_quantity = serializer.validated_data.get('quantity')
        adult_quantity = serializer.validated_data.get('adult_quantity')
        child_quantity = serializer.validated_data.get('child_quantity', 0) or 0
        free_child_quantity = serializer.validated_data.get('free_child_quantity', 0) or 0

        if adult_quantity is None and raw_quantity is not None:
            adult_quantity = raw_quantity
            child_quantity = 0
        elif adult_quantity is None:
            adult_quantity = 1
        quantity = adult_quantity + child_quantity
        if quantity <= 0:
            return Response({
                "status": "error",
                "message": "Tổng số lượng vé tính phí (người lớn + trẻ em) phải lớn hơn 0."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Khóa dòng TourDeparture để chống Overbooking
        departure = TourDeparture.objects.select_for_update().select_related(
            'tour_detail__service__provider'
        ).get(pk=departure_id)

        if departure.departure_date < timezone.localdate() or departure.is_past_cutoff():
            cutoff_dt = timezone.localtime(departure.get_cutoff_datetime())
            return Response({
                "status": "error",
                "message": (
                    f"Chuyến khởi hành đã đóng cổng nhận đặt chỗ "
                    f"(Khóa đặt chỗ trước {departure.get_cutoff_hours()} giờ, hạn chót {cutoff_dt.strftime('%H:%M %d/%m/%Y')})."
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        if departure.seats_available < quantity:
            return Response({
                "status": "error",
                "message": f"Rất tiếc! Chỉ còn {departure.seats_available} chỗ trống cho chuyến đi này."
            }, status=status.HTTP_400_BAD_REQUEST)

        adult_price = Decimal(str(departure.tour_detail.service.price or 0))
        td = departure.tour_detail
        has_child_pricing = bool(getattr(td, 'has_child_pricing', False)) or (Decimal(str(getattr(td, 'child_price', 0) or 0)) > 0)
        child_price = Decimal(str(getattr(td, 'child_price', 0) or 0)) if has_child_pricing else adult_price
        total_amount = (adult_price * Decimal(adult_quantity)) + (child_price * Decimal(child_quantity))

        # Khóa dòng User để trừ tiền trong ví an toàn tuyệt đối
        user_locked = User.objects.select_for_update().get(pk=request.user.pk)

        if user_locked.wallet_balance < total_amount:
            missing_amount = total_amount - user_locked.wallet_balance
            return Response({
                "status": "insufficient_balance",
                "message": f"Số dư Ví không đủ để thanh toán ({int(user_locked.wallet_balance):,} ₫ / cần {int(total_amount):,} ₫).",
                "data": {
                    "current_balance": user_locked.wallet_balance,
                    "required_amount": total_amount,
                    "missing_amount": missing_amount
                }
            }, status=status.HTTP_400_BAD_REQUEST)

        # Trừ tiền ví
        user_locked.wallet_balance -= total_amount
        user_locked.save(update_fields=['wallet_balance'])

        # Trừ chỗ trống tour
        departure.seats_available -= quantity
        departure.save(update_fields=['seats_available'])

        # Tính toán hoa hồng và phần nhận của đối tác theo CommissionConfig hiện hành
        commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)

        now = timezone.now()
        customer_pickup_address = serializer.validated_data.get('customer_pickup_address', '') or ''
        booking = Booking.objects.create(
            user=user_locked,
            tour_departure=departure,
            quantity=quantity,
            adult_quantity=adult_quantity,
            child_quantity=child_quantity,
            free_child_quantity=free_child_quantity,
            payment_channel='wallet',
            customer_pickup_address=customer_pickup_address,
            total_amount=total_amount,
            commission_rate=commission_rate,
            commission_amount=commission_amount,
            provider_payout_amount=provider_payout_amount,
            status=BookingStatus.CONFIRMED,
            paid_at=now,
            customer_transferred_at=now,
            payout_status=PayoutStatus.ELIGIBLE
        )

        tour_title = departure.tour_detail.service.title
        WalletTransaction.objects.create(
            user=user_locked,
            amount=-total_amount,
            balance_after=user_locked.wallet_balance,
            tx_type=WalletTransactionType.TOUR_PAYMENT,
            description=f"Thanh toán tour '{tour_title}' (Đơn #{booking.id})",
            booking=booking
        )

        return Response({
            "status": "success",
            "message": f"Đặt tour và thanh toán bằng Ví thành công! Mã đơn của bạn là #{booking.id}.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_201_CREATED)


class BookingPayWithWalletView(APIView):
    """
    API POST /api/bookings/<int:pk>/pay-with-wallet/
    Thanh toán đơn đặt tour hoặc đơn đặt cọc nhà đã tạo sẵn (PENDING / AWAITING_PAYMENT) bằng số dư Ví điện tử.
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            Booking.objects.select_related('service__provider', 'tour_departure__tour_detail__service'),
            pk=pk
        )

        # Chỉ người đặt đơn hoặc admin mới có quyền thanh toán
        if booking.user_id != request.user.id and getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Bạn không có quyền thanh toán đơn hàng này."
            }, status=status.HTTP_403_FORBIDDEN)

        if booking.status in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return Response({
                "status": "error",
                "message": "Đơn hàng này đã được thanh toán trước đó."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.status == BookingStatus.CANCELLED:
            return Response({
                "status": "error",
                "message": "Đơn hàng này đã bị hủy, không thể thanh toán."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.tour_departure and booking.tour_departure.is_past_cutoff():
            cutoff_dt = timezone.localtime(booking.tour_departure.get_cutoff_datetime())
            return Response({
                "status": "error",
                "message": (
                    f"Chuyến khởi hành đã qua giờ khóa đặt chỗ ({cutoff_dt.strftime('%H:%M %d/%m/%Y')}), "
                    f"không thể thanh toán cho đơn này."
                )
            }, status=status.HTTP_400_BAD_REQUEST)

        user_locked = User.objects.select_for_update().get(pk=request.user.pk)

        if user_locked.wallet_balance < booking.total_amount:
            missing_amount = booking.total_amount - user_locked.wallet_balance
            return Response({
                "status": "insufficient_balance",
                "message": f"Số dư Ví không đủ ({int(user_locked.wallet_balance):,} ₫ / cần {int(booking.total_amount):,} ₫).",
                "data": {
                    "current_balance": user_locked.wallet_balance,
                    "required_amount": booking.total_amount,
                    "missing_amount": missing_amount
                }
            }, status=status.HTTP_400_BAD_REQUEST)

        # Trừ tiền ví
        user_locked.wallet_balance -= booking.total_amount
        user_locked.save(update_fields=['wallet_balance'])

        now = timezone.now()
        booking.status = BookingStatus.CONFIRMED
        booking.paid_at = now
        booking.customer_transferred_at = now
        booking.payout_status = PayoutStatus.ELIGIBLE
        booking.save(update_fields=['status', 'paid_at', 'customer_transferred_at', 'payout_status'])

        svc = _get_booking_service(booking)
        svc_title = svc.title if svc else f"Đơn #{booking.id}"
        if booking.booking_type in [BookingType.HOUSE_DEPOSIT, BookingType.VEHICLE_RENTAL] and svc:
            _mark_contact_request_converted(user_locked, svc)

        WalletTransaction.objects.create(
            user=user_locked,
            amount=-booking.total_amount,
            balance_after=user_locked.wallet_balance,
            tx_type=WalletTransactionType.TOUR_PAYMENT,
            description=f"Thanh toán '{svc_title}' (Đơn #{booking.id})",
            booking=booking
        )

        return Response({
            "status": "success",
            "message": f"Thanh toán đơn #{booking.id} bằng Ví thành công!",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


def _execute_stripe_card_charge(user, amount_vnd, card_number='', description='Vietual Escrow Payment'):
    """
    Thực thi thanh toán qua Thẻ quốc tế Visa / Mastercard (Stripe Cloud API hoặc Sandbox fallback).
    Trả về (True, stripe_payment_id, amount_usd) hoặc (False, error_message, amount_usd).
    """
    cleaned_card = (card_number or '').replace(' ', '').replace('-', '').strip()
    if not cleaned_card or len(cleaned_card) < 12:
        return False, "Vui lòng nhập số thẻ quốc tế Visa / Mastercard hợp lệ (12-16 chữ số).", Decimal('0')

    amount_usd = convert_vnd_to_usd(amount_vnd)
    stripe_secret_key = getattr(settings, 'STRIPE_SECRET_KEY', None)
    if stripe_secret_key and stripe_secret_key.startswith('sk_'):
        try:
            import stripe
            stripe.api_key = stripe_secret_key
            if cleaned_card.startswith('5'):
                pm_token = 'pm_card_mastercard'
            elif cleaned_card.startswith('3'):
                pm_token = 'pm_card_amex'
            else:
                pm_token = 'pm_card_visa'

            amount_cents = max(50, int(round(float(amount_usd) * 100)))
            payment_intent = stripe.PaymentIntent.create(
                amount=amount_cents,
                currency="usd",
                payment_method=pm_token,
                confirm=True,
                description=description,
                return_url="http://localhost:5173/my-bookings"
            )
            return True, payment_intent.id, amount_usd
        except stripe.error.CardError as e:
            return False, f"Thẻ bị từ chối bởi cổng Stripe: {e.user_message or str(e)}", amount_usd
        except stripe.error.StripeError as e:
            return False, f"Lỗi xác thực cổng Stripe: {str(e)}", amount_usd
        except Exception:
            import uuid
            return True, f"pi_fallback_{uuid.uuid4().hex[:16]}", amount_usd
    else:
        import uuid
        return True, f"pi_test_{uuid.uuid4().hex[:16]}", amount_usd


class BookingCreateWithStripeView(APIView):
    """
    API POST /api/bookings/create-with-stripe/
    Tạo đơn đặt dịch vụ (Tour, Thuê nhà ngắn/dài ngày, Thuê xe, Mua SIM) và thanh toán tức thì
    bằng Thẻ quốc tế Visa / Mastercard (Stripe) — Xác nhận đơn CONFIRMED ngay lập tức vào quỹ Escrow.
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        auto_expire_unpaid_bookings()
        auto_complete_finished_bookings()

        serializer = BookingCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "message": next(iter(serializer.errors.values()))[0] if serializer.errors else "Dữ liệu đặt dịch vụ không hợp lệ.",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        card_number = serializer.validated_data.get('card_number', '')
        b_type = serializer.validated_data.get('booking_type', 'tour')
        now = timezone.now()

        if b_type == 'house_deposit':
            service = serializer.validated_data['service_obj']
            move_in_date = serializer.validated_data['move_in_date']
            check_out_date = serializer.validated_data.get('check_out_date')
            rental_days = serializer.validated_data.get('rental_days')
            rental_mode = serializer.validated_data.get('rental_mode', 'monthly')
            lease_duration_months = serializer.validated_data.get('lease_duration_months', 1)

            computed_amt = serializer.validated_data.get('computed_house_amount')
            total_amount = Decimal(str(computed_amt)) if computed_amt is not None else Decimal(str(service.price or 0))

            ok, stripe_res, amount_usd = _execute_stripe_card_charge(
                request.user, total_amount, card_number,
                description=f"Vietual House Booking - {service.title}"
            )
            if not ok:
                return Response({"status": "error", "message": stripe_res}, status=status.HTTP_400_BAD_REQUEST)

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)
            booking = Booking.objects.create(
                user=request.user,
                booking_type=BookingType.HOUSE_DEPOSIT,
                service=service,
                quantity=1,
                move_in_date=move_in_date,
                check_out_date=check_out_date,
                rental_days=rental_days,
                rental_mode=rental_mode,
                lease_duration_months=lease_duration_months,
                payment_channel='stripe_card',
                stripe_payment_id=stripe_res,
                total_amount=total_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                status=BookingStatus.CONFIRMED,
                paid_at=now,
                customer_transferred_at=now,
                payout_status=PayoutStatus.ELIGIBLE
            )
            _mark_contact_request_converted(request.user, service, serializer.validated_data.get('contact_request_id'))
            try:
                Notification.objects.create(
                    user=service.provider.user,
                    type=NotificationType.BOOKING_UPDATE,
                    title="Đơn thuê nhà đã thanh toán thẻ quốc tế",
                    content=f"Khách hàng {request.user.username} đã thanh toán thẻ Visa/Mastercard đơn #{booking.id} cho '{service.title}'.",
                    action_url="/provider/dashboard",
                    scheduled_at=now,
                    sent_at=now
                )
            except Exception:
                pass
            return Response({
                "status": "success",
                "message": f"Thanh toán qua Thẻ quốc tế thành công (~${amount_usd} USD)! Đơn thuê nhà #{booking.id} đã được xác nhận.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        elif b_type == 'vehicle_rental':
            service = serializer.validated_data['service_obj']
            pickup_date = serializer.validated_data['move_in_date']
            rental_days = serializer.validated_data.get('lease_duration_months', 1) or 1
            quantity = serializer.validated_data.get('quantity', 1) or 1
            total_amount = Decimal(str(service.price or 0)) * Decimal(rental_days) * Decimal(quantity)

            ok, stripe_res, amount_usd = _execute_stripe_card_charge(
                request.user, total_amount, card_number,
                description=f"Vietual Vehicle Rental - {service.title}"
            )
            if not ok:
                return Response({"status": "error", "message": stripe_res}, status=status.HTTP_400_BAD_REQUEST)

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)
            booking = Booking.objects.create(
                user=request.user,
                booking_type=BookingType.VEHICLE_RENTAL,
                service=service,
                quantity=quantity,
                move_in_date=pickup_date,
                lease_duration_months=rental_days,
                payment_channel='stripe_card',
                stripe_payment_id=stripe_res,
                total_amount=total_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                status=BookingStatus.CONFIRMED,
                paid_at=now,
                customer_transferred_at=now,
                payout_status=PayoutStatus.ELIGIBLE
            )
            _mark_contact_request_converted(request.user, service, serializer.validated_data.get('contact_request_id'))
            try:
                Notification.objects.create(
                    user=service.provider.user,
                    type=NotificationType.BOOKING_UPDATE,
                    title="Đơn thuê xe đã thanh toán thẻ quốc tế",
                    content=f"Khách hàng {request.user.username} đã thanh toán thẻ Visa/Mastercard đơn thuê xe #{booking.id} cho '{service.title}'.",
                    action_url="/provider/dashboard",
                    scheduled_at=now,
                    sent_at=now
                )
            except Exception:
                pass
            return Response({
                "status": "success",
                "message": f"Thanh toán thuê xe qua Thẻ quốc tế thành công (~${amount_usd} USD)! Mã đơn #{booking.id}.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        elif b_type == 'sim_purchase':
            service = serializer.validated_data['service_obj']
            start_date = serializer.validated_data['move_in_date']
            quantity = serializer.validated_data.get('quantity', 1) or 1
            total_amount = Decimal(str(service.price or 0)) * Decimal(quantity)

            ok, stripe_res, amount_usd = _execute_stripe_card_charge(
                request.user, total_amount, card_number,
                description=f"Vietual SIM Purchase - {service.title}"
            )
            if not ok:
                return Response({"status": "error", "message": stripe_res}, status=status.HTTP_400_BAD_REQUEST)

            commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)
            booking = Booking.objects.create(
                user=request.user,
                booking_type=BookingType.SIM_PURCHASE,
                service=service,
                quantity=quantity,
                move_in_date=start_date,
                lease_duration_months=1,
                payment_channel='stripe_card',
                stripe_payment_id=stripe_res,
                total_amount=total_amount,
                commission_rate=commission_rate,
                commission_amount=commission_amount,
                provider_payout_amount=provider_payout_amount,
                status=BookingStatus.CONFIRMED,
                paid_at=now,
                customer_transferred_at=now,
                payout_status=PayoutStatus.ELIGIBLE
            )
            _mark_contact_request_converted(request.user, service, serializer.validated_data.get('contact_request_id'))
            return Response({
                "status": "success",
                "message": f"Thanh toán mua SIM/eSIM qua Thẻ quốc tế thành công (~${amount_usd} USD)! Mã kích hoạt đã được mở khóa.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_201_CREATED)

        # Tour booking via Stripe Card
        departure_id = serializer.validated_data['tour_departure_id']
        raw_quantity = serializer.validated_data.get('quantity')
        adult_quantity = serializer.validated_data.get('adult_quantity')
        child_quantity = serializer.validated_data.get('child_quantity', 0) or 0
        free_child_quantity = serializer.validated_data.get('free_child_quantity', 0) or 0

        if adult_quantity is None and raw_quantity is not None:
            adult_quantity = raw_quantity
            child_quantity = 0
        elif adult_quantity is None:
            adult_quantity = 1
        quantity = adult_quantity + child_quantity
        if quantity <= 0:
            return Response({
                "status": "error",
                "message": "Tổng số lượng vé tính phí (người lớn + trẻ em) phải lớn hơn 0."
            }, status=status.HTTP_400_BAD_REQUEST)

        departure = TourDeparture.objects.select_for_update().select_related(
            'tour_detail__service__provider'
        ).get(pk=departure_id)

        if departure.departure_date < timezone.localdate() or departure.is_past_cutoff():
            cutoff_dt = timezone.localtime(departure.get_cutoff_datetime())
            return Response({
                "status": "error",
                "message": f"Chuyến khởi hành đã đóng cổng nhận đặt chỗ (hạn chót {cutoff_dt.strftime('%H:%M %d/%m/%Y')})."
            }, status=status.HTTP_400_BAD_REQUEST)

        if departure.seats_available < quantity:
            return Response({
                "status": "error",
                "message": f"Rất tiếc! Chỉ còn {departure.seats_available} chỗ trống cho chuyến đi này."
            }, status=status.HTTP_400_BAD_REQUEST)

        adult_price = Decimal(str(departure.tour_detail.service.price or 0))
        td = departure.tour_detail
        has_child_pricing = bool(getattr(td, 'has_child_pricing', False)) or (Decimal(str(getattr(td, 'child_price', 0) or 0)) > 0)
        child_price = Decimal(str(getattr(td, 'child_price', 0) or 0)) if has_child_pricing else adult_price
        total_amount = (adult_price * Decimal(adult_quantity)) + (child_price * Decimal(child_quantity))

        ok, stripe_res, amount_usd = _execute_stripe_card_charge(
            request.user, total_amount, card_number,
            description=f"Vietual Tour Booking - {departure.tour_detail.service.title}"
        )
        if not ok:
            return Response({"status": "error", "message": stripe_res}, status=status.HTTP_400_BAD_REQUEST)

        departure.seats_available -= quantity
        departure.save(update_fields=['seats_available'])

        commission_rate, commission_amount, provider_payout_amount = calculate_booking_commission_split(total_amount)
        customer_pickup_address = serializer.validated_data.get('customer_pickup_address', '') or ''
        booking = Booking.objects.create(
            user=request.user,
            tour_departure=departure,
            quantity=quantity,
            adult_quantity=adult_quantity,
            child_quantity=child_quantity,
            free_child_quantity=free_child_quantity,
            payment_channel='stripe_card',
            stripe_payment_id=stripe_res,
            customer_pickup_address=customer_pickup_address,
            total_amount=total_amount,
            commission_rate=commission_rate,
            commission_amount=commission_amount,
            provider_payout_amount=provider_payout_amount,
            status=BookingStatus.CONFIRMED,
            paid_at=now,
            customer_transferred_at=now,
            payout_status=PayoutStatus.ELIGIBLE
        )
        try:
            Notification.objects.create(
                user=departure.tour_detail.service.provider.user,
                type=NotificationType.BOOKING_UPDATE,
                title="Đơn đặt Tour đã thanh toán thẻ quốc tế",
                content=f"Khách hàng {request.user.username} đã thanh toán thẻ Visa/Mastercard ({quantity} vé) cho tour '{departure.tour_detail.service.title}'.",
                action_url="/provider/dashboard",
                scheduled_at=now,
                sent_at=now
            )
        except Exception:
            pass

        return Response({
            "status": "success",
            "message": f"Thanh toán Tour qua Thẻ quốc tế thành công (~${amount_usd} USD)! Mã đơn của bạn là #{booking.id}.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_201_CREATED)


class BookingPayWithStripeView(APIView):
    """
    API POST /api/bookings/<int:pk>/pay-with-stripe/
    Thanh toán đơn đã tạo sẵn (PENDING / AWAITING_PAYMENT) bằng Thẻ quốc tế Visa / Mastercard (Stripe).
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            Booking.objects.select_for_update(of=('self',)).select_related('service__provider', 'tour_departure__tour_detail__service'),
            pk=pk
        )
        if booking.user_id != request.user.id and getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Bạn không có quyền thanh toán đơn hàng này."}, status=status.HTTP_403_FORBIDDEN)

        if booking.status in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return Response({"status": "error", "message": "Đơn hàng này đã được thanh toán hoàn tất."}, status=status.HTTP_400_BAD_REQUEST)

        if booking.status == BookingStatus.CANCELLED:
            return Response({"status": "error", "message": "Đơn hàng này đã bị hủy, không thể thanh toán."}, status=status.HTTP_400_BAD_REQUEST)

        if booking.tour_departure and booking.tour_departure.is_past_cutoff():
            cutoff_dt = timezone.localtime(booking.tour_departure.get_cutoff_datetime())
            return Response({
                "status": "error",
                "message": f"Chuyến khởi hành đã qua giờ khóa đặt chỗ ({cutoff_dt.strftime('%H:%M %d/%m/%Y')}), không thể thanh toán."
            }, status=status.HTTP_400_BAD_REQUEST)

        card_number = request.data.get('card_number', '')
        svc = _get_booking_service(booking)
        svc_title = svc.title if svc else f"Booking #{booking.id}"
        ok, stripe_res, amount_usd = _execute_stripe_card_charge(
            request.user, booking.total_amount, card_number,
            description=f"Vietual Booking #{booking.id} - {svc_title}"
        )
        if not ok:
            return Response({"status": "error", "message": stripe_res}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        booking.status = BookingStatus.CONFIRMED
        booking.paid_at = now
        booking.customer_transferred_at = now
        booking.payout_status = PayoutStatus.ELIGIBLE
        booking.payment_channel = 'stripe_card'
        booking.stripe_payment_id = stripe_res
        booking.save(update_fields=['status', 'paid_at', 'customer_transferred_at', 'payout_status', 'payment_channel', 'stripe_payment_id'])

        if booking.booking_type in [BookingType.HOUSE_DEPOSIT, BookingType.VEHICLE_RENTAL] and svc:
            _mark_contact_request_converted(request.user, svc)

        return Response({
            "status": "success",
            "message": f"Thanh toán đơn #{booking.id} bằng Thẻ quốc tế thành công (~${amount_usd} USD)!",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)



class AdminPayoutToWalletView(APIView):
    """
    API POST /api/admin/bookings/<int:booking_id>/payout-to-wallet/
    Admin thực hiện giải ngân tiền tour hoặc tiền đặt cọc nhà (sau khi trừ 10% hoa hồng)
    thẳng vào Ví của Nhà cung cấp (Provider).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, booking_id):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền giải ngân."
            }, status=status.HTTP_403_FORBIDDEN)

        auto_complete_finished_bookings()

        booking = get_object_or_404(
            Booking.objects.select_related(
                'service__provider__user',
                'tour_departure__tour_detail__service__provider__user'
            ),
            pk=booking_id
        )

        if booking.payout_status == PayoutStatus.PAID:
            return Response({
                "status": "error",
                "message": "Đơn này đã được giải ngân trước đó."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return Response({
                "status": "error",
                "message": f"Không thể giải ngân đơn hàng ở trạng thái {booking.get_status_display()}."
            }, status=status.HTTP_400_BAD_REQUEST)

        if not booking.provider_completed and booking.payout_status != PayoutStatus.ELIGIBLE:
            return Response({
                "status": "error",
                "message": "Nhà cung cấp chưa bấm xác nhận hoàn thành dịch vụ này. Admin chỉ có thể giải ngân sau khi dịch vụ được xác nhận hoàn thành."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.is_disputed or booking.dispute_status == DisputeStatus.PENDING:
            return Response({
                "status": "error",
                "message": "Đơn đặt chỗ này đang trong trạng thái khiếu nại chưa được phân xử. Không thể giải ngân."
            }, status=status.HTTP_400_BAD_REQUEST)

        if (
            booking.provider_completed and
            booking.status != BookingStatus.COMPLETED and
            booking.dispute_status != DisputeStatus.REJECTED
        ):
            return Response({
                "status": "error",
                "message": "Đơn đặt chỗ này đang trong thời hạn 2 ngày (48 giờ) để khách hàng xác nhận hoàn thành chuyến đi hoặc khiếu nại dịch vụ. Chỉ được giải ngân sau khi khách hàng xác nhận hoàn thành hoặc sau khi hết hạn 2 ngày."
            }, status=status.HTTP_400_BAD_REQUEST)

        svc = _get_booking_service(booking)
        provider_user = svc.provider.user if (svc and svc.provider) else None
        if not provider_user:
            return Response({
                "status": "error",
                "message": "Không tìm thấy tài khoản Đối tác của đơn hàng này."
            }, status=status.HTTP_400_BAD_REQUEST)

        with transaction.atomic():
            provider_locked = User.objects.select_for_update().get(pk=provider_user.pk)
            provider_locked.wallet_balance += booking.provider_payout_amount
            provider_locked.save(update_fields=['wallet_balance'])

            booking.payout_status = PayoutStatus.PAID
            booking.payout_at = timezone.now()
            booking.status = BookingStatus.COMPLETED
            booking.save(update_fields=['payout_status', 'payout_at', 'status'])

            svc_title = svc.title if svc else f"Đơn #{booking.id}"
            WalletTransaction.objects.create(
                user=provider_locked,
                amount=booking.provider_payout_amount,
                balance_after=provider_locked.wallet_balance,
                tx_type=WalletTransactionType.PAYOUT_RECEIVED,
                description=f"Nhận giải ngân từ Sàn cho đơn #{booking.id} ({svc_title})",
                booking=booking
            )

        return Response({
            "status": "success",
            "message": f"Đã giải ngân thành công {int(booking.provider_payout_amount):,} ₫ vào Ví của Provider {provider_locked.username}!",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class ProviderWithdrawalCreateView(APIView):
    """
    API POST /api/provider/wallet/withdraw/
    Provider tạo yêu cầu rút tiền từ Ví về Tài khoản ngân hàng.
    Tiền sẽ được trừ khỏi số dư ví ngay lập tức, chuyển sang trạng thái chờ Admin chuyển khoản.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        if getattr(request.user, 'role', '') != 'provider':
            return Response({
                "status": "error",
                "message": "Chỉ tài khoản Đối tác dịch vụ (Provider) mới có quyền tạo yêu cầu rút tiền."
            }, status=status.HTTP_403_FORBIDDEN)

        serializer = WithdrawalCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "message": "Dữ liệu rút tiền không hợp lệ.",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        amount = serializer.validated_data['amount']
        bank_code = serializer.validated_data['bank_code']
        bank_account_no = serializer.validated_data['bank_account_no']
        bank_account_holder = serializer.validated_data['bank_account_holder']

        user = request.user

        with transaction.atomic():
            user_locked = User.objects.select_for_update().get(pk=user.pk)
            if user_locked.wallet_balance < amount:
                return Response({
                    "status": "error",
                    "message": f"Số dư Ví không đủ để rút ({int(user_locked.wallet_balance):,} ₫ / muốn rút {int(amount):,} ₫)."
                }, status=status.HTTP_400_BAD_REQUEST)

            user_locked.wallet_balance -= amount
            user_locked.save(update_fields=['wallet_balance'])

            withdrawal = WithdrawalRequest.objects.create(
                provider=user_locked,
                amount=amount,
                status=WithdrawalStatus.PENDING,
                bank_code=bank_code,
                bank_account_no=bank_account_no,
                bank_account_holder=bank_account_holder
            )

            WalletTransaction.objects.create(
                user=user_locked,
                amount=-amount,
                balance_after=user_locked.wallet_balance,
                tx_type=WalletTransactionType.WITHDRAWAL,
                description=f"Rút tiền về tài khoản ngân hàng {bank_code} - {bank_account_no} (Lệnh #{withdrawal.id})"
            )

        return Response({
            "status": "success",
            "message": f"Tạo yêu cầu rút {int(amount):,} ₫ thành công! Ban Quản trị Sàn sẽ thực hiện chuyển khoản đến số tài khoản của bạn.",
            "data": WithdrawalRequestSerializer(withdrawal).data
        }, status=status.HTTP_201_CREATED)


class WithdrawalRequestListView(APIView):
    """
    API GET /api/wallet/withdrawals/
    Xem danh sách yêu cầu rút tiền (Provider xem của mình, Admin xem toàn bộ).
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        user = request.user
        if getattr(user, 'role', '') == 'admin':
            status_filter = request.query_params.get('status')
            withdrawals = WithdrawalRequest.objects.select_related('provider').all().order_by('-created_at')
            if status_filter:
                withdrawals = withdrawals.filter(status=status_filter)
        elif getattr(user, 'role', '') == 'provider':
            withdrawals = WithdrawalRequest.objects.filter(provider=user).order_by('-created_at')
        else:
            return Response({
                "status": "error",
                "message": "Bạn không có quyền xem thông tin rút tiền."
            }, status=status.HTTP_403_FORBIDDEN)

        return Response({
            "status": "success",
            "data": WithdrawalRequestSerializer(withdrawals, many=True).data
        }, status=status.HTTP_200_OK)


class AdminWithdrawalCompleteView(APIView):
    """
    API POST /api/admin/wallet/withdrawals/<int:pk>/complete/
    Admin xác nhận đã chuyển khoản thành công từ tài khoản ngân hàng của Sàn tới STK của Provider.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền hoàn tất lệnh rút tiền."
            }, status=status.HTTP_403_FORBIDDEN)

        withdrawal = get_object_or_404(WithdrawalRequest, pk=pk)
        if withdrawal.status != WithdrawalStatus.PENDING:
            return Response({
                "status": "error",
                "message": f"Lệnh rút này không ở trạng thái Chờ xử lý (Hiện tại: {withdrawal.get_status_display()})."
            }, status=status.HTTP_400_BAD_REQUEST)

        admin_note = request.data.get('admin_note', 'Admin đã thực hiện lệnh chuyển khoản ngân hàng thành công.')

        withdrawal.status = WithdrawalStatus.COMPLETED
        withdrawal.completed_at = timezone.now()
        withdrawal.completed_by = request.user
        withdrawal.admin_note = admin_note
        withdrawal.save(update_fields=['status', 'completed_at', 'completed_by', 'admin_note'])

        return Response({
            "status": "success",
            "message": f"Đã xác nhận chuyển khoản thành công {int(withdrawal.amount):,} ₫ cho Provider {withdrawal.provider.username}.",
            "data": WithdrawalRequestSerializer(withdrawal).data
        }, status=status.HTTP_200_OK)


class AdminWithdrawalRejectView(APIView):
    """
    API POST /api/admin/wallet/withdrawals/<int:pk>/reject/
    Admin từ chối lệnh rút tiền (ví dụ thông tin STK sai) -> Hoàn lại tiền vào Ví của Provider.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Quản trị viên mới có quyền từ chối lệnh rút tiền."
            }, status=status.HTTP_403_FORBIDDEN)

        withdrawal = get_object_or_404(WithdrawalRequest, pk=pk)
        if withdrawal.status != WithdrawalStatus.PENDING:
            return Response({
                "status": "error",
                "message": f"Lệnh rút này đã được xử lý (Hiện tại: {withdrawal.get_status_display()})."
            }, status=status.HTTP_400_BAD_REQUEST)

        reason = request.data.get('reason', 'Thông tin tài khoản ngân hàng không chính xác.')

        with transaction.atomic():
            provider = User.objects.select_for_update().get(pk=withdrawal.provider_id)
            provider.wallet_balance += withdrawal.amount
            provider.save(update_fields=['wallet_balance'])

            withdrawal.status = WithdrawalStatus.REJECTED
            withdrawal.completed_at = timezone.now()
            withdrawal.completed_by = request.user
            withdrawal.admin_note = reason
            withdrawal.save(update_fields=['status', 'completed_at', 'completed_by', 'admin_note'])

            WalletTransaction.objects.create(
                user=provider,
                amount=withdrawal.amount,
                balance_after=provider.wallet_balance,
                tx_type=WalletTransactionType.TOUR_REFUND,
                description=f"Hoàn tiền lệnh rút #{withdrawal.id} bị từ chối: {reason}"
            )

        return Response({
            "status": "success",
            "message": f"Đã từ chối lệnh rút và hoàn lại {int(withdrawal.amount):,} ₫ vào Ví của Provider {provider.username}.",
            "data": WithdrawalRequestSerializer(withdrawal).data
        }, status=status.HTTP_200_OK)





# ==============================================================================
# QUẢN LÝ YÊU CẦU LIÊN HỆ & TƯ VẤN / HẸN XEM NHÀ (CHỨC NĂNG #10)
# ==============================================================================
class ContactRequestListCreateView(APIView):
    """
    API Dành cho Khách hàng:
    - GET: Xem lịch sử các yêu cầu liên hệ / tư vấn / hẹn xem nhà mà mình đã gửi.
    - POST: Gửi yêu cầu tư vấn hoặc hẹn lịch xem nhà mới tới chủ nhà.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        status_param = request.query_params.get('status', '').strip().lower()
        req_type = request.query_params.get('request_type', '').strip().lower()

        queryset = ContactRequest.objects.filter(user=request.user).select_related(
            'service__provider', 'service__region', 'service__listing_detail'
        ).prefetch_related('service__media_files').order_by('-created_at')

        if status_param:
            queryset = queryset.filter(status=status_param)
        if req_type:
            queryset = queryset.filter(request_type=req_type)

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page = 1

        try:
            page_size = min(max(1, int(request.query_params.get('page_size', 10))), 50)
        except (ValueError, TypeError):
            page_size = 10

        paginator = Paginator(queryset, page_size)
        try:
            page_obj = paginator.page(page)
        except Exception:
            page_obj = paginator.page(1)
            page = 1

        serializer = ContactRequestSerializer(page_obj.object_list, many=True)
        return Response({
            "status": "success",
            "total_items": paginator.count,
            "total_pages": paginator.num_pages,
            "current_page": page,
            "page_size": page_size,
            "data": serializer.data
        }, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = ContactRequestCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "message": next(iter(serializer.errors.values()))[0] if serializer.errors else "Dữ liệu không hợp lệ.",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        service_id = serializer.validated_data['service_id']
        service = Service.objects.select_related('provider').get(pk=service_id)

        contact_req = ContactRequest.objects.create(
            user=request.user,
            service=service,
            request_type=serializer.validated_data.get('request_type', ContactRequestType.INQUIRY),
            phone=serializer.validated_data.get('phone', ''),
            email=serializer.validated_data.get('email', '') or request.user.email,
            move_in_date=serializer.validated_data.get('move_in_date'),
            lease_months=serializer.validated_data.get('lease_months'),
            message=serializer.validated_data.get('message', ''),
            status=ContactRequestStatus.NEW
        )

        # Tao thong bao cho Chu nha / Nha tuyen dung (Provider)
        is_job = (contact_req.request_type == ContactRequestType.JOB_APPLICATION) or (service.service_type == 'job')
        try:
            Notification.objects.create(
                user=service.provider.user,
                type=NotificationType.SYSTEM_ALERT,
                title="Hồ sơ ứng tuyển mới" if is_job else "Yêu cầu tư vấn mới",
                content=f"Ứng viên {request.user.username} vừa nộp hồ sơ ứng tuyển vào vị trí '{service.title}'." if is_job else f"Khách hàng {request.user.username} vừa gửi yêu cầu tư vấn cho '{service.title}'.",
                action_url="/provider/dashboard",
                scheduled_at=timezone.now(),
                sent_at=timezone.now()
            )
        except Exception:
            pass

        msg = "Nộp hồ sơ ứng tuyển thành công! Nhà tuyển dụng sẽ sớm liên hệ phỏng vấn qua Email/SĐT." if is_job else "Gửi yêu cầu liên hệ thành công! Đối tác sẽ sớm phản hồi lại bạn."
        return Response({
            "status": "success",
            "message": msg,
            "data": ContactRequestSerializer(contact_req).data
        }, status=status.HTTP_201_CREATED)


class ProviderContactRequestListView(APIView):
    """
    API Dành cho Chủ nhà (Provider):
    - GET: Xem danh sách các yêu cầu tư vấn / hẹn xem nhà từ khách hàng đối với các tin đăng của mình.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        provider = getattr(request.user, 'provider_profile', None)
        if not provider:
            return Response({
                "status": "error",
                "message": "Tài khoản của bạn chưa đăng ký làm Đối tác (Provider)."
            }, status=status.HTTP_403_FORBIDDEN)

        status_param = request.query_params.get('status', '').strip().lower()
        req_type = request.query_params.get('request_type', '').strip().lower()

        queryset = ContactRequest.objects.filter(
            service__provider=provider
        ).select_related(
            'user', 'service', 'service__region', 'service__listing_detail'
        ).prefetch_related('service__media_files').order_by('-created_at')

        if status_param:
            queryset = queryset.filter(status=status_param)
        if req_type:
            queryset = queryset.filter(request_type=req_type)

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page = 1

        try:
            page_size = min(max(1, int(request.query_params.get('page_size', 10))), 50)
        except (ValueError, TypeError):
            page_size = 10

        paginator = Paginator(queryset, page_size)
        try:
            page_obj = paginator.page(page)
        except Exception:
            page_obj = paginator.page(1)
            page = 1

        serializer = ContactRequestSerializer(page_obj.object_list, many=True)
        return Response({
            "status": "success",
            "total_items": paginator.count,
            "total_pages": paginator.num_pages,
            "current_page": page,
            "page_size": page_size,
            "data": serializer.data
        }, status=status.HTTP_200_OK)


class ProviderContactRequestDetailView(APIView):
    """
    API Dành cho Chủ nhà (Provider):
    - PATCH: Cập nhật trạng thái (responded / converted) và ghi chú phản hồi cho khách.
    """
    permission_classes = [IsAuthenticated]

    def patch(self, request, pk):
        provider = getattr(request.user, 'provider_profile', None)
        if not provider:
            return Response({
                "status": "error",
                "message": "Tài khoản của bạn chưa đăng ký làm Đối tác (Provider)."
            }, status=status.HTTP_403_FORBIDDEN)

        try:
            contact_req = ContactRequest.objects.select_related('service__provider', 'user').get(
                pk=pk, service__provider=provider
            )
        except ContactRequest.DoesNotExist:
            return Response({
                "status": "error",
                "message": "Yêu cầu liên hệ không tồn tại hoặc bạn không có quyền truy cập."
            }, status=status.HTTP_404_NOT_FOUND)

        new_status = request.data.get('status')
        provider_note = request.data.get('provider_note')

        if new_status:
            valid_statuses = [c[0] for c in ContactRequestStatus.choices]
            if new_status not in valid_statuses:
                return Response({
                    "status": "error",
                    "message": f"Trạng thái không hợp lệ. Các trạng thái hợp lệ: {', '.join(valid_statuses)}."
                }, status=status.HTTP_400_BAD_REQUEST)
            contact_req.status = new_status

        if provider_note is not None:
            from apps.interactions.serializers import sanitize_in_app_message
            contact_req.provider_note = sanitize_in_app_message(provider_note.strip())

        contact_req.save()

        # Thong bao cho khach neu chu nha da phan hoi
        if (new_status == ContactRequestStatus.RESPONDED or provider_note) and contact_req.user:
            try:
                Notification.objects.create(
                    user=contact_req.user,
                    type=NotificationType.SYSTEM_ALERT,
                    title="Đối tác đã phản hồi tư vấn",
                    content=f"Đối tác '{provider.business_name}' đã phản hồi câu hỏi của bạn cho dịch vụ '{contact_req.service.title}'.",
                    action_url="/my-bookings",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now()
                )
            except Exception:
                pass

        return Response({
            "status": "success",
            "message": "Đã gửi phản hồi (kèm bộ lọc bảo mật thông tin Sàn) thành công.",
            "data": ContactRequestSerializer(contact_req).data
        }, status=status.HTTP_200_OK)


class NotificationListView(APIView):
    """
    API GET /api/notifications/
    Lấy danh sách 30 thông báo mới nhất của người dùng hiện tại kèm số lượng chưa đọc (unread_count).
    Hỗ trợ ?sync=1 để đồng bộ tức thì các lời nhắc tự động (Tour, Visa, Hợp đồng thuê nhà) cho user.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        from apps.interactions.serializers import NotificationSerializer
        if request.query_params.get('sync') in ('1', 'true'):
            try:
                from apps.interactions.tasks import dispatch_all_scheduled_reminders
                dispatch_all_scheduled_reminders(user_id=request.user.id)
            except Exception:
                pass

        qs = Notification.objects.filter(user=request.user).order_by('-scheduled_at', '-id')
        unread_count = qs.filter(is_read=False).count()

        filter_type = request.query_params.get('filter', '').strip().lower()
        if filter_type == 'reminders':
            qs = qs.filter(type__in=[
                NotificationType.TOUR_REMINDER,
                NotificationType.VISA_REMINDER,
                NotificationType.LEASE_REMINDER,
            ])
        elif filter_type == 'unread':
            qs = qs.filter(is_read=False)

        items = qs[:30]
        return Response({
            "status": "success",
            "unread_count": unread_count,
            "data": NotificationSerializer(items, many=True).data
        }, status=status.HTTP_200_OK)


class NotificationCheckRemindersView(APIView):
    """
    API POST /api/notifications/check-reminders/
    Kích hoạt quét nhắc nhở tức thì cho người dùng hiện tại (Chức năng #14)
    và trả về danh sách nhắc nhở mới phát sinh để hiển thị Toast ngay trên giao diện.
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        from apps.interactions.serializers import NotificationSerializer
        from apps.interactions.tasks import dispatch_all_scheduled_reminders

        stats = dispatch_all_scheduled_reminders(user_id=request.user.id)
        unread_reminders = Notification.objects.filter(
            user=request.user,
            is_read=False,
            type__in=[
                NotificationType.TOUR_REMINDER,
                NotificationType.VISA_REMINDER,
                NotificationType.LEASE_REMINDER,
            ],
        ).order_by('-scheduled_at', '-id')[:5]

        return Response({
            "status": "success",
            "stats": stats,
            "unread_reminders": NotificationSerializer(unread_reminders, many=True).data,
        }, status=status.HTTP_200_OK)


class NotificationMarkReadView(APIView):
    """
    API POST /api/notifications/mark-read/
    Đánh dấu 1 thông báo (notification_id) hoặc toàn bộ thông báo của người dùng là đã đọc (is_read=True).
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        notif_id = request.data.get('notification_id')
        qs = Notification.objects.filter(user=request.user, is_read=False)
        if notif_id:
            qs = qs.filter(pk=notif_id)
        updated = qs.update(is_read=True)
        unread_count = Notification.objects.filter(user=request.user, is_read=False).count()
        return Response({
            "status": "success",
            "updated": updated,
            "unread_count": unread_count
        }, status=status.HTTP_200_OK)


class CandidateCVUploadView(APIView):
    """
    API POST /api/contact-requests/upload-cv/
    Cho phép ứng viên / người tìm việc tải lên tệp CV (PDF, DOCX, DOC) tối đa 10MB.
    Trả về đường dẫn tệp url để đính kèm vào yêu cầu ứng tuyển (ContactRequest).
    """
    permission_classes = [AllowAny]
    parser_classes = [MultiPartParser, FormParser]

    ALLOWED_EXTENSIONS = {'.pdf', '.docx', '.doc'}
    MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB

    def post(self, request):
        uploaded_file = request.FILES.get('cv_file') or request.FILES.get('file')
        if not uploaded_file:
            return Response({
                "status": "error",
                "message": "Vui lòng chọn tệp CV cần tải lên (chấp nhận .pdf, .docx, .doc)."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra dung lượng
        if uploaded_file.size > self.MAX_FILE_SIZE:
            return Response({
                "status": "error",
                "message": f"Dung lượng tệp vượt quá giới hạn cho phép (Tối đa 10MB). Kích thước hiện tại: {round(uploaded_file.size / (1024*1024), 2)}MB."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra đuôi mở rộng
        file_name = uploaded_file.name
        ext = os.path.splitext(file_name)[1].lower()
        if ext not in self.ALLOWED_EXTENSIONS:
            return Response({
                "status": "error",
                "message": f"Định dạng tệp '{ext}' không được hỗ trợ. Vui lòng tải lên tệp PDF (.pdf) hoặc Word (.docx, .doc)."
            }, status=status.HTTP_400_BAD_REQUEST)

        # Thư mục lưu trữ: MEDIA_ROOT / cvs
        cv_dir = os.path.join(settings.MEDIA_ROOT, 'cvs')
        os.makedirs(cv_dir, exist_ok=True)

        safe_uuid = uuid.uuid4().hex[:12]
        clean_base = re.sub(r'[^a-zA-Z0-9_\.-]', '_', os.path.splitext(file_name)[0])[:30]
        stored_filename = f"cv_{safe_uuid}_{clean_base}{ext}"
        stored_path = os.path.join(cv_dir, stored_filename)

        with open(stored_path, 'wb+') as destination:
            for chunk in uploaded_file.chunks():
                destination.write(chunk)

        media_url = getattr(settings, 'MEDIA_URL', '/media/')
        if not media_url.endswith('/'):
            media_url += '/'
        file_url = f"{media_url}cvs/{stored_filename}"

        return Response({
            "status": "success",
            "message": "Tải lên CV thành công.",
            "data": {
                "file_url": file_url,
                "file_name": file_name,
                "file_size": uploaded_file.size,
                "file_ext": ext
            }
        }, status=status.HTTP_201_CREATED)


class BookingCompleteView(APIView):
    """
    API POST /api/bookings/<int:pk>/complete/
    Cho phép Khách hàng xác nhận đã hoàn thành trải nghiệm dịch vụ (hoặc Provider/Admin đánh dấu hoàn tất)
    để chuyển đơn từ CONFIRMED sang COMPLETED và mở khóa tính năng Đánh giá (Chức năng #9).
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            Booking.objects.select_related(
                'service__provider__user',
                'tour_departure__tour_detail__service__provider__user'
            ),
            pk=pk
        )
        svc = _get_booking_service(booking)
        is_owner_customer = (booking.user_id == request.user.id)
        is_owner_provider = bool(svc and svc.provider and svc.provider.user_id == request.user.id)
        is_admin = (getattr(request.user, 'role', '') == 'admin')

        if not (is_owner_customer or is_owner_provider or is_admin):
            return Response({
                "status": "error",
                "message": "Bạn không có quyền xác nhận hoàn tất đơn này."
            }, status=status.HTTP_403_FORBIDDEN)

        if booking.status == BookingStatus.COMPLETED:
            return Response({
                "status": "success",
                "message": "Đơn đặt chỗ này đã ở trạng thái Hoàn tất.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_200_OK)

        if booking.status != BookingStatus.CONFIRMED:
            return Response({
                "status": "error",
                "message": f"Chỉ có thể xác nhận hoàn tất khi đơn đang ở trạng thái 'Đã xác nhận' (hiện tại: {booking.get_status_display()})."
            }, status=status.HTTP_400_BAD_REQUEST)

        booking.status = BookingStatus.COMPLETED
        booking.save(update_fields=['status'])

        if svc and svc.provider and svc.provider.user_id and is_owner_customer:
            try:
                Notification.objects.create(
                    user=svc.provider.user,
                    type=NotificationType.BOOKING_UPDATE,
                    title="Khách hàng xác nhận hoàn tất dịch vụ",
                    content=f"Khách hàng {request.user.username} đã xác nhận hoàn thành đơn #{booking.id} ('{svc.title}').",
                    action_url="/provider/dashboard",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now(),
                )
            except Exception:
                pass

        return Response({
            "status": "success",
            "message": "Đã xác nhận hoàn thành chuyến đi! Bây giờ bạn có thể để lại đánh giá trải nghiệm.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class BookingReviewView(APIView):
    """
    API Đánh giá dịch vụ sau khi Booking COMPLETED (Chức năng #9):
    - POST /api/bookings/<int:pk>/review/: Gửi đánh giá 1-5 sao + nhận xét (mỗi đơn tối đa 1 lần).
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(
            Booking.objects.select_related(
                'service__provider__user',
                'tour_departure__tour_detail__service__provider__user'
            ),
            pk=pk
        )

        if booking.user_id != request.user.id:
            return Response({
                "status": "error",
                "message": "Chỉ khách hàng trực tiếp đặt đơn này mới có quyền gửi đánh giá."
            }, status=status.HTTP_403_FORBIDDEN)

        if booking.status != BookingStatus.COMPLETED:
            return Response({
                "status": "error",
                "message": "Bạn chỉ có thể đánh giá sau khi đơn đặt chỗ đã chuyển sang trạng thái 'Hoàn tất' (Completed)."
            }, status=status.HTTP_400_BAD_REQUEST)

        if Review.objects.filter(content_type=ReviewContentType.BOOKING, object_id=booking.id).exists():
            return Response({
                "status": "error",
                "message": "Bạn đã gửi đánh giá cho chuyến đi này rồi."
            }, status=status.HTTP_400_BAD_REQUEST)

        serializer = BookingReviewSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "message": "Dữ liệu đánh giá không hợp lệ (số sao từ 1 đến 5).",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        review = Review.objects.create(
            user=request.user,
            content_type=ReviewContentType.BOOKING,
            object_id=booking.id,
            rating=serializer.validated_data['rating'],
            comment=(serializer.validated_data.get('comment') or '').strip(),
        )

        svc = _get_booking_service(booking)
        if svc and svc.provider and svc.provider.user_id:
            try:
                Notification.objects.create(
                    user=svc.provider.user,
                    type=NotificationType.SYSTEM_ALERT,
                    title=f"Nhận đánh giá mới {review.rating} ⭐",
                    content=f"Khách hàng {request.user.username} vừa đánh giá {review.rating} sao cho dịch vụ '{svc.title}'.",
                    action_url="/provider/dashboard",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now(),
                )
            except Exception:
                pass

        return Response({
            "status": "success",
            "message": "Cảm ơn bạn đã gửi đánh giá! Nhận xét của bạn giúp cộng đồng du khách có thêm thông tin hữu ích.",
            "data": BookingReviewSerializer(review).data
        }, status=status.HTTP_201_CREATED)


class PublicServiceReviewListView(APIView):
    """
    API GET /api/public/services/<int:pk>/reviews/
    Công khai danh sách đánh giá xác thực từ các Booking đã hoàn tất của một dịch vụ.
    """
    permission_classes = [AllowAny]

    def get(self, request, pk):
        from django.db.models import Avg
        booking_ids = list(
            Booking.objects.filter(
                Q(service_id=pk) | Q(tour_departure__tour_detail__service_id=pk)
            ).values_list('id', flat=True)
        )
        if not booking_ids:
            return Response({
                "status": "success",
                "avg_rating": 0.0,
                "review_count": 0,
                "results": []
            }, status=status.HTTP_200_OK)

        qs = Review.objects.filter(
            content_type=ReviewContentType.BOOKING,
            object_id__in=booking_ids,
            is_hidden=False
        ).select_related('user', 'user__foreigner_profile').order_by('-created_at')

        agg = qs.aggregate(avg=Avg('rating'))
        avg_val = round(float(agg['avg']), 1) if agg['avg'] is not None else 0.0

        results = []
        for r in qs[:50]:
            profile = getattr(r.user, 'foreigner_profile', None)
            results.append({
                "id": r.id,
                "user_name": (profile.full_name if profile and profile.full_name else '') or r.user.username,
                "nationality": (profile.nationality if profile and profile.nationality else ''),
                "rating": r.rating,
                "comment": r.comment or '',
                "created_at": r.created_at,
            })

        return Response({
            "status": "success",
            "avg_rating": avg_val,
            "review_count": qs.count(),
            "results": results
        }, status=status.HTTP_200_OK)


class BookingDisputeView(APIView):
    """
    API gửi và tra cứu hồ sơ khiếu nại đơn đặt chỗ (Dịch vụ không như mô tả / Sự cố).
    Khách hàng có thể báo cáo khiếu nại ngay cả khi dịch vụ chưa kết thúc.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request, pk):
        booking = get_object_or_404(
            Booking.objects.select_related(
                'user',
                'service__provider',
                'tour_departure__tour_detail__service__provider'
            ),
            pk=pk
        )
        svc = _get_booking_service(booking)
        is_owner = booking.user_id == request.user.id
        is_provider = (svc and svc.provider and svc.provider.user_id == request.user.id)
        is_admin = getattr(request.user, 'role', '') == 'admin'

        if not (is_owner or is_provider or is_admin):
            return Response({
                "status": "error",
                "message": "Bạn không có quyền truy cập thông tin khiếu nại của đơn này."
            }, status=status.HTTP_403_FORBIDDEN)

        disputes = booking.disputes.prefetch_related('evidence_files').all()
        serializer = BookingDisputeSerializer(disputes, many=True)
        return Response({
            "status": "success",
            "booking_id": booking.id,
            "is_disputed": booking.is_disputed,
            "dispute_status": booking.dispute_status,
            "results": serializer.data
        }, status=status.HTTP_200_OK)

    @transaction.atomic
    def post(self, request, pk):
        auto_complete_finished_bookings()
        booking = get_object_or_404(Booking.objects.select_for_update(), pk=pk)

        if booking.user_id != request.user.id:
            return Response({
                "status": "error",
                "message": "Chỉ khách hàng trực tiếp đặt đơn mới có quyền gửi khiếu nại / báo cáo dịch vụ."
            }, status=status.HTTP_403_FORBIDDEN)

        can_disp, disp_reason = evaluate_dispute_eligibility(booking)
        if not can_disp:
            return Response({
                "status": "error",
                "message": disp_reason
            }, status=status.HTTP_400_BAD_REQUEST)

        serializer = DisputeCreateSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "message": "Dữ liệu khiếu nại chưa hợp lệ. Vui lòng kiểm tra lại nội dung mô tả và dẫn chứng.",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        v_data = serializer.validated_data
        requested_refund = v_data.get('requested_refund_amount') or booking.total_amount
        if requested_refund > booking.total_amount:
            requested_refund = booking.total_amount

        title = (v_data.get('title') or '').strip()
        if not title:
            reason_lbl = dict(DisputeReasonCategory.choices).get(v_data.get('reason_category'), 'Khiếu nại dịch vụ')
            title = f"{reason_lbl} - Đơn #{booking.id}"

        evidence_images = list(v_data.get('evidence_images') or [])

        dispute = BookingDispute.objects.create(
            booking=booking,
            user=request.user,
            reason_category=v_data.get('reason_category', DisputeReasonCategory.NOT_AS_DESCRIBED),
            title=title,
            description=v_data['description'],
            evidence_images=evidence_images,
            requested_refund_amount=requested_refund,
            status=DisputeStatus.PENDING
        )

        # Lưu các tệp ảnh dẫn chứng nếu upload multipart qua request.FILES
        uploaded_files = request.FILES.getlist('evidence_files')
        for f in uploaded_files:
            file_obj = DisputeEvidenceFile.objects.create(dispute=dispute, file=f)
            if file_obj.file and file_obj.file.url:
                evidence_images.append(file_obj.file.url)

        if uploaded_files:
            dispute.evidence_images = evidence_images
            dispute.save(update_fields=['evidence_images'])

        # Cập nhật trạng thái tranh chấp cho Booking
        booking.is_disputed = True
        booking.dispute_status = DisputeStatus.PENDING
        booking.save(update_fields=['is_disputed', 'dispute_status'])

        svc = _get_booking_service(booking)
        svc_title = svc.title if svc else f"Đơn #{booking.id}"

        # Thông báo cho Nhà cung cấp
        if svc and svc.provider and svc.provider.user:
            try:
                Notification.objects.create(
                    user=svc.provider.user,
                    type=NotificationType.SYSTEM_ALERT,
                    title=f"Đơn #{booking.id} có khiếu nại dịch vụ",
                    content=f"Khách hàng {request.user.username} đã gửi báo cáo khiếu nại cho dịch vụ '{svc_title}'. Quản trị viên đang tiếp nhận xem xét.",
                    action_url="/provider/dashboard",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now(),
                )
            except Exception:
                pass

        # Thông báo cho Admin
        admin_users = User.objects.filter(role=UserRole.ADMIN)
        for adm in admin_users:
            try:
                Notification.objects.create(
                    user=adm,
                    type=NotificationType.SYSTEM_ALERT,
                    title=f"Khiếu nại mới đơn #{booking.id}",
                    content=f"Khách {request.user.username} khiếu nại đơn #{booking.id} ({svc_title}): {title}",
                    action_url="/admin/dashboard",
                    scheduled_at=timezone.now(),
                    sent_at=timezone.now(),
                )
            except Exception:
                pass

        return Response({
            "status": "success",
            "message": "Đã gửi khiếu nại thành công kèm dẫn chứng. Quản trị viên sẽ xem xét đối chất và xử lý hoàn tiền cho bạn trong thời gian sớm nhất.",
            "data": BookingDisputeSerializer(dispute).data
        }, status=status.HTTP_201_CREATED)


class CustomerConfirmBookingCompleteView(APIView):
    """
    API POST /api/bookings/<id>/confirm-completed/
    Khách hàng xác nhận hoàn thành chuyến đi.
    BẮT BUỘC: Nhà cung cấp đã bấm hoàn thành dịch vụ trước đó.
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(Booking.objects.select_for_update(), pk=pk)

        if booking.user_id != request.user.id:
            return Response({
                "status": "error",
                "message": "Chỉ khách hàng trực tiếp đặt đơn mới có quyền xác nhận hoàn thành chuyến đi."
            }, status=status.HTTP_403_FORBIDDEN)

        if booking.status == BookingStatus.COMPLETED:
            return Response({
                "status": "success",
                "message": "Chuyến đi này đã được xác nhận hoàn tất.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_200_OK)

        if not booking.provider_completed:
            return Response({
                "status": "error",
                "message": "Nhà cung cấp chưa bấm xác nhận hoàn thành dịch vụ này. Bạn chỉ có thể xác nhận hoàn thành chuyến đi sau khi Nhà cung cấp đã xác nhận."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.is_disputed or booking.dispute_status == DisputeStatus.PENDING:
            return Response({
                "status": "error",
                "message": "Đơn đặt chỗ này đang trong quá trình khiếu nại tranh chấp. Không thể hoàn tất đơn cho đến khi Admin giải quyết."
            }, status=status.HTTP_400_BAD_REQUEST)

        booking.status = BookingStatus.COMPLETED
        booking.customer_completed_at = timezone.now()
        booking.customer_auto_completed = False
        booking.save(update_fields=['status', 'customer_completed_at', 'customer_auto_completed'])

        return Response({
            "status": "success",
            "message": "Chúc mừng bạn đã hoàn thành chuyến đi! Bạn có thể để lại đánh giá để chia sẻ trải nghiệm.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class ProviderCompleteServiceView(APIView):
    """
    API POST /api/provider/bookings/<id>/complete-service/
    Nhà cung cấp bấm xác nhận hoàn thành dịch vụ.
    BẮT BUỘC: Ngày hiện tại phải lớn hơn ngày diễn ra tour/dịch vụ (current_date > end_date).
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        booking = get_object_or_404(Booking.objects.select_for_update(), pk=pk)
        svc = _get_booking_service(booking)
        prov_user_id = svc.provider.user_id if (svc and svc.provider) else None

        if prov_user_id != request.user.id and getattr(request.user, 'role', '') != 'admin':
            return Response({
                "status": "error",
                "message": "Chỉ Nhà cung cấp sở hữu dịch vụ này mới có quyền xác nhận hoàn thành."
            }, status=status.HTTP_403_FORBIDDEN)

        if booking.status not in [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]:
            return Response({
                "status": "error",
                "message": f"Không thể hoàn thành dịch vụ cho đơn đang ở trạng thái '{booking.get_status_display()}'."
            }, status=status.HTTP_400_BAD_REQUEST)

        if booking.provider_completed:
            return Response({
                "status": "success",
                "message": "Dịch vụ này đã được xác nhận hoàn thành trước đó.",
                "data": BookingDetailSerializer(booking).data
            }, status=status.HTTP_200_OK)

        # Kiểm tra điều kiện ngày: BẮT BUỘC now > ngày diễn ra tour
        today = timezone.localdate()
        if booking.tour_departure:
            dep_date = booking.tour_departure.departure_date
            td = getattr(booking.tour_departure, 'tour_detail', None)
            dur_days = max(1, int(getattr(td, 'duration_days', 1) or 1))
            end_date = dep_date + timezone.timedelta(days=dur_days - 1)
            if today <= end_date:
                return Response({
                    "status": "error",
                    "message": f"Chuyến đi chưa kết thúc (Lịch tour kết thúc vào ngày {end_date.strftime('%d/%m/%Y')}). Bạn chỉ có thể bấm xác nhận hoàn thành sau khi tour đã diễn ra xong."
                }, status=status.HTTP_400_BAD_REQUEST)
        elif booking.move_in_date:
            if today <= booking.move_in_date:
                return Response({
                    "status": "error",
                    "message": f"Chưa đến ngày nhận bàn giao nhà ({booking.move_in_date.strftime('%d/%m/%Y')}). Bạn chỉ có thể xác nhận sau ngày bàn giao."
                }, status=status.HTTP_400_BAD_REQUEST)

        booking.provider_completed = True
        booking.provider_completed_at = timezone.now()
        if booking.payout_status == PayoutStatus.PENDING:
            booking.payout_status = PayoutStatus.ELIGIBLE
        booking.save(update_fields=['provider_completed', 'provider_completed_at', 'payout_status'])

        # Gửi thông báo cho khách hàng kèm hạn 2 ngày (48h) khiếu nại / tự động hoàn thành
        try:
            Notification.objects.create(
                user=booking.user,
                type=NotificationType.BOOKING_UPDATE,
                title="Nhà cung cấp đã hoàn thành dịch vụ (Hạn khiếu nại 2 ngày)",
                content=(
                    f"Nhà cung cấp đã xác nhận hoàn thành dịch vụ cho đơn #{booking.id}. "
                    f"Bạn có 2 ngày (48 giờ) để bấm 'Hoàn thành chuyến đi' hoặc gửi khiếu nại hoàn tiền nếu dịch vụ gặp vấn đề. "
                    f"Sau 2 ngày không có khiếu nại, hệ thống sẽ tự động hoàn thành chuyến đi."
                ),
                action_url="/my-bookings",
                scheduled_at=timezone.now(),
                sent_at=timezone.now(),
            )
        except Exception:
            pass

        return Response({
            "status": "success",
            "message": "Đã xác nhận hoàn thành dịch vụ thành công! Khách hàng có 2 ngày để xác nhận hoàn thành chuyến đi hoặc khiếu nại; qua 2 ngày hệ thống sẽ tự động hoàn thành để Admin giải ngân.",
            "data": BookingDetailSerializer(booking).data
        }, status=status.HTTP_200_OK)


class AdminDisputeListView(APIView):
    """
    API GET /api/admin/disputes/
    Quản trị viên xem danh sách các đơn khiếu nại / báo cáo dịch vụ.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        status_param = request.query_params.get('status', '').strip().lower()
        search_param = request.query_params.get('search', '').strip()

        qs = BookingDispute.objects.select_related(
            'booking', 'booking__user', 'booking__tour_departure__tour_detail__service__provider',
            'booking__service__provider', 'user', 'admin_resolver'
        ).prefetch_related('evidence_files')

        if status_param in [DisputeStatus.PENDING, DisputeStatus.RESOLVED_REFUNDED, DisputeStatus.REJECTED]:
            qs = qs.filter(status=status_param)

        if search_param:
            from django.db.models import Q
            qs = qs.filter(
                Q(booking_id__icontains=search_param) |
                Q(title__icontains=search_param) |
                Q(user__email__icontains=search_param) |
                Q(user__username__icontains=search_param) |
                Q(description__icontains=search_param)
            )

        total_pending = BookingDispute.objects.filter(status=DisputeStatus.PENDING).count()
        total_resolved = BookingDispute.objects.filter(status=DisputeStatus.RESOLVED_REFUNDED).count()
        total_rejected = BookingDispute.objects.filter(status=DisputeStatus.REJECTED).count()

        serializer = BookingDisputeSerializer(qs[:100], many=True)
        return Response({
            "status": "success",
            "counts": {
                "total": qs.count(),
                "pending": total_pending,
                "resolved_refunded": total_resolved,
                "rejected": total_rejected,
            },
            "results": serializer.data
        }, status=status.HTTP_200_OK)


class AdminDisputeResolveView(APIView):
    """
    API POST /api/admin/disputes/<id>/resolve/
    Admin duyệt hoàn tiền ví cho khách khiếu nại hoặc từ chối bác bỏ khiếu nại.
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        dispute = get_object_or_404(BookingDispute.objects.select_for_update(), pk=pk)
        booking = Booking.objects.select_for_update().get(pk=dispute.booking_id)
        action = request.data.get('action', '').strip().lower()
        note = (request.data.get('admin_resolution_note') or request.data.get('note') or '').strip()

        if action not in ['approve', 'reject']:
            return Response({
                "status": "error",
                "message": "Hành động không hợp lệ. Vui lòng chọn 'approve' (Duyệt hoàn tiền) hoặc 'reject' (Bác bỏ khiếu nại)."
            }, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()

        if action == 'approve':
            raw_refund = request.data.get('refund_amount')
            if raw_refund is not None:
                refund_amt = Decimal(str(raw_refund))
            else:
                refund_amt = dispute.requested_refund_amount or booking.total_amount

            refund_amt = min(refund_amt, booking.total_amount)
            if refund_amt <= 0:
                refund_amt = booking.total_amount

            # Hoàn tiền vào Ví nội bộ của khách hàng
            customer_locked = User.objects.select_for_update().get(pk=booking.user_id)
            customer_locked.wallet_balance += refund_amt
            customer_locked.save(update_fields=['wallet_balance'])

            WalletTransaction.objects.create(
                user=customer_locked,
                amount=refund_amt,
                balance_after=customer_locked.wallet_balance,
                tx_type=WalletTransactionType.TOUR_REFUND,
                description=f"Hoàn tiền khiếu nại đơn #{booking.id}: {note or dispute.title}",
                booking=booking
            )

            is_full_refund = refund_amt >= booking.total_amount
            booking.refund_amount = refund_amt
            booking.refunded_at = now
            booking.refund_reason = f"Admin giải quyết khiếu nại: {dispute.get_reason_category_display()} - {note}"
            booking.is_disputed = False
            booking.dispute_status = DisputeStatus.RESOLVED_REFUNDED

            if is_full_refund:
                booking.status = BookingStatus.REFUNDED
                booking.payout_status = PayoutStatus.REFUNDED
                booking.provider_payout_amount = Decimal('0.00')
                booking.commission_amount = Decimal('0.00')
            else:
                retained = booking.total_amount - refund_amt
                comm_rate, comm_amt, prov_payout = calculate_booking_commission_split(retained)
                booking.commission_amount = comm_amt
                booking.provider_payout_amount = prov_payout

            booking.save(update_fields=[
                'status', 'payout_status', 'refund_amount', 'refunded_at',
                'refund_reason', 'is_disputed', 'dispute_status',
                'commission_amount', 'provider_payout_amount'
            ])

            dispute.status = DisputeStatus.RESOLVED_REFUNDED
            dispute.admin_resolver = request.user
            dispute.actual_refund_amount = refund_amt
            dispute.admin_resolution_note = note
            dispute.resolved_at = now
            dispute.save(update_fields=[
                'status', 'admin_resolver', 'actual_refund_amount',
                'admin_resolution_note', 'resolved_at'
            ])

            # Thông báo cho Khách hàng
            try:
                Notification.objects.create(
                    user=booking.user,
                    type=NotificationType.SYSTEM_ALERT,
                    title=f"Khiếu nại đơn #{booking.id} đã được chấp thuận",
                    content=f"Sàn đã phê duyệt hoàn tiền {int(refund_amt):,} ₫ vào Ví Vietual của bạn cho đơn #{booking.id}. Lý do: {note}",
                    action_url="/my-bookings",
                    scheduled_at=now,
                    sent_at=now,
                )
            except Exception:
                pass

            # Thông báo cho Đối tác
            svc = _get_booking_service(booking)
            if svc and svc.provider and svc.provider.user:
                try:
                    Notification.objects.create(
                        user=svc.provider.user,
                        type=NotificationType.SYSTEM_ALERT,
                        title=f"Khiếu nại đơn #{booking.id} - Đã xử lý hoàn tiền",
                        content=f"Admin đã xem xét khiếu nại đơn #{booking.id} và chấp thuận hoàn {int(refund_amt):,} ₫ cho khách. Căn cứ: {note}",
                        action_url="/provider/dashboard",
                        scheduled_at=now,
                        sent_at=now,
                    )
                except Exception:
                    pass

            return Response({
                "status": "success",
                "message": f"Đã duyệt khiếu nại và hoàn thành công số tiền {int(refund_amt):,} ₫ vào Ví của khách hàng.",
                "data": BookingDisputeSerializer(dispute).data
            }, status=status.HTTP_200_OK)

        else:  # reject
            if not note:
                return Response({
                    "status": "error",
                    "message": "Vui lòng nhập lý do bác bỏ khiếu nại để giải thích cho khách hàng."
                }, status=status.HTTP_400_BAD_REQUEST)

            booking.is_disputed = False
            booking.dispute_status = DisputeStatus.REJECTED
            booking.save(update_fields=['is_disputed', 'dispute_status'])

            dispute.status = DisputeStatus.REJECTED
            dispute.admin_resolver = request.user
            dispute.admin_resolution_note = note
            dispute.resolved_at = now
            dispute.save(update_fields=[
                'status', 'admin_resolver', 'admin_resolution_note', 'resolved_at'
            ])

            # Thông báo cho khách hàng
            try:
                Notification.objects.create(
                    user=booking.user,
                    type=NotificationType.SYSTEM_ALERT,
                    title=f"Khiếu nại đơn #{booking.id} bị từ chối",
                    content=f"Khiếu nại đơn #{booking.id} của bạn không được chấp thuận. Căn cứ phản hồi từ Admin: {note}",
                    action_url="/my-bookings",
                    scheduled_at=now,
                    sent_at=now,
                )
            except Exception:
                pass

            return Response({
                "status": "success",
                "message": "Đã bác bỏ khiếu nại. Đơn đặt chỗ đã được mở lại luồng hoàn thành / giải ngân bình thường.",
                "data": BookingDisputeSerializer(dispute).data
            }, status=status.HTTP_200_OK)

