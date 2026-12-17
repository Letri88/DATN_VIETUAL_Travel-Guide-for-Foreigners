"""
Hệ thống Mã giảm giá / Khuyến mãi (Voucher / Promo Code) cho Sàn (Admin), Nhà cung cấp (Provider)
và Khách hàng (Foreigner):
- GET  /api/vouchers/available/
- POST /api/vouchers/validate/
- GET/POST    /api/provider/vouchers/
- PATCH/DELETE /api/provider/vouchers/<id>/
- GET/POST    /api/admin/vouchers/
- PATCH/DELETE /api/admin/vouchers/<id>/
"""
from decimal import Decimal

from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.interactions.models import (
    Booking,
    BookingStatus,
    Voucher,
    VoucherBookingScope,
    VoucherDiscountType,
    VoucherIssuerType,
)
from apps.services.models import Service


def _normalize_code(code: str) -> str:
    return ''.join((code or '').strip().upper().split())


def validate_and_compute_voucher(
    code: str,
    user,
    service,
    booking_type: str,
    original_amount: Decimal,
    lock_for_update: bool = False,
    exclude_booking_id: int = None,
):
    """
    Kiểm tra toàn bộ điều kiện áp dụng Voucher và tính toán (voucher, discount_amount, final_amount).
    Raise ValueError với thông điệp tiếng Việt rõ ràng nếu mã không hợp lệ.
    """
    norm_code = _normalize_code(code)
    if not norm_code:
        raise ValueError('Vui lòng nhập mã giảm giá.')

    qs = Voucher.objects.select_related('provider', 'applicable_service')
    if lock_for_update:
        qs = qs.select_for_update()

    voucher = qs.filter(code=norm_code).first()
    if not voucher:
        raise ValueError(f'Mã giảm giá "{norm_code}" không tồn tại.')

    if not voucher.is_active:
        raise ValueError(f'Mã giảm giá "{norm_code}" hiện đang tạm ngưng.')

    now = timezone.now()
    if voucher.start_at and now < voucher.start_at:
        raise ValueError(f'Mã giảm giá "{norm_code}" chưa đến thời gian áp dụng.')
    if voucher.end_at and now > voucher.end_at:
        raise ValueError(f'Mã giảm giá "{norm_code}" đã hết hạn sử dụng.')

    if voucher.usage_limit is not None and voucher.used_count >= voucher.usage_limit:
        raise ValueError(f'Mã giảm giá "{norm_code}" đã hết lượt sử dụng.')

    if user and getattr(user, 'is_authenticated', False) and voucher.per_user_limit:
        user_usage_qs = Booking.objects.filter(
            user=user,
            voucher=voucher,
        ).exclude(status=BookingStatus.CANCELLED)
        if exclude_booking_id:
            user_usage_qs = user_usage_qs.exclude(pk=exclude_booking_id)
        if user_usage_qs.count() >= voucher.per_user_limit:
            raise ValueError(
                f'Bạn đã sử dụng hết giới hạn ({voucher.per_user_limit} lần) của mã "{norm_code}".'
            )

    if voucher.applicable_booking_type != VoucherBookingScope.ALL and booking_type:
        if voucher.applicable_booking_type != booking_type:
            raise ValueError(
                f'Mã "{norm_code}" chỉ áp dụng cho dịch vụ loại "{voucher.get_applicable_booking_type_display()}".'
            )

    if voucher.issuer_type == VoucherIssuerType.PROVIDER:
        if not service or service.provider_id != voucher.provider_id:
            prov_name = voucher.provider.business_name if voucher.provider else 'Nhà cung cấp khác'
            raise ValueError(f'Mã "{norm_code}" chỉ áp dụng cho dịch vụ của "{prov_name}".')

    if voucher.applicable_service_id:
        if not service or service.id != voucher.applicable_service_id:
            svc_title = voucher.applicable_service.title if voucher.applicable_service else ''
            raise ValueError(f'Mã "{norm_code}" chỉ áp dụng riêng cho dịch vụ "{svc_title}".')

    orig = Decimal(str(original_amount or 0))
    if orig < (voucher.min_order_amount or Decimal('0')):
        min_fmt = f"{int(voucher.min_order_amount):,} VND".replace(',', '.')
        raise ValueError(f'Đơn hàng cần tối thiểu {min_fmt} để áp dụng mã "{norm_code}".')

    if voucher.discount_type == VoucherDiscountType.PERCENT:
        raw_discount = (orig * voucher.discount_value) / Decimal('100')
        if voucher.max_discount_amount is not None and raw_discount > voucher.max_discount_amount:
            raw_discount = voucher.max_discount_amount
        discount = Decimal(int(raw_discount))
    else:
        discount = Decimal(int(voucher.discount_value))

    if discount < Decimal('0'):
        discount = Decimal('0')
    if discount > orig:
        discount = orig

    final_amount = orig - discount
    return voucher, discount, final_amount


def release_voucher_usage(booking):
    """
    Hoàn trả 1 lượt sử dụng của Voucher khi đơn giữ chỗ chưa thanh toán bị hủy / hết hạn 15 phút.
    Gọi bên trong @transaction.atomic.
    """
    if not getattr(booking, 'voucher_id', None):
        return
    locked_v = Voucher.objects.select_for_update().filter(pk=booking.voucher_id).first()
    if locked_v and locked_v.used_count > 0:
        locked_v.used_count = max(0, locked_v.used_count - 1)
        locked_v.save(update_fields=['used_count'])


class VoucherSerializer(serializers.ModelSerializer):
    provider_name = serializers.SerializerMethodField()
    applicable_service_title = serializers.SerializerMethodField()
    is_expired = serializers.SerializerMethodField()
    remaining_uses = serializers.SerializerMethodField()

    class Meta:
        model = Voucher
        fields = [
            'id',
            'code',
            'title',
            'description',
            'issuer_type',
            'provider',
            'provider_name',
            'applicable_service',
            'applicable_service_title',
            'applicable_booking_type',
            'discount_type',
            'discount_value',
            'max_discount_amount',
            'min_order_amount',
            'usage_limit',
            'per_user_limit',
            'used_count',
            'remaining_uses',
            'start_at',
            'end_at',
            'is_active',
            'is_expired',
            'created_at',
        ]
        read_only_fields = ['id', 'issuer_type', 'provider', 'used_count', 'created_at']

    def get_provider_name(self, obj):
        return obj.provider.business_name if obj.provider_id and obj.provider else 'Sàn Vietual'

    def get_applicable_service_title(self, obj):
        return obj.applicable_service.title if obj.applicable_service_id and obj.applicable_service else None

    def get_is_expired(self, obj):
        return bool(obj.end_at and timezone.now() > obj.end_at)

    def get_remaining_uses(self, obj):
        if obj.usage_limit is None:
            return None
        return max(0, obj.usage_limit - obj.used_count)

    def validate(self, attrs):
        discount_type = attrs.get('discount_type', getattr(self.instance, 'discount_type', VoucherDiscountType.PERCENT))
        discount_value = attrs.get('discount_value', getattr(self.instance, 'discount_value', Decimal('0')))
        if discount_value is None or discount_value <= 0:
            raise serializers.ValidationError({'discount_value': 'Giá trị giảm giá phải lớn hơn 0.'})
        if discount_type == VoucherDiscountType.PERCENT and discount_value > 100:
            raise serializers.ValidationError({'discount_value': 'Phần trăm giảm giá không được vượt quá 100%.'})

        start_at = attrs.get('start_at', getattr(self.instance, 'start_at', timezone.now()))
        end_at = attrs.get('end_at', getattr(self.instance, 'end_at', None))
        if start_at and end_at and end_at <= start_at:
            raise serializers.ValidationError({'end_at': 'Thời gian hết hạn phải sau thời gian bắt đầu.'})

        if 'code' in attrs and attrs['code']:
            norm = _normalize_code(attrs['code'])
            if len(norm) < 3:
                raise serializers.ValidationError({'code': 'Mã giảm giá phải có ít nhất 3 ký tự.'})
            qs = Voucher.objects.filter(code=norm)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({'code': f'Mã giảm giá "{norm}" đã tồn tại.'})
            attrs['code'] = norm

        return attrs


class AvailableVouchersView(APIView):
    """
    GET /api/vouchers/available/?service_id=&booking_type=&amount=
    Trả về danh sách mã giảm giá đang khả dụng để gợi ý cho khách ở màn hình đặt dịch vụ.
    """
    permission_classes = [AllowAny]

    def get(self, request):
        service_id = request.query_params.get('service_id')
        booking_type = request.query_params.get('booking_type', '')
        amount_str = request.query_params.get('amount', '0')
        try:
            amount = Decimal(str(amount_str or '0'))
        except Exception:
            amount = Decimal('0')

        service = None
        if service_id and str(service_id).isdigit():
            service = Service.objects.select_related('provider').filter(pk=int(service_id)).first()

        now = timezone.now()
        qs = Voucher.objects.select_related('provider', 'applicable_service').filter(
            is_active=True,
            start_at__lte=now,
            end_at__gte=now,
        )

        if service:
            qs = qs.filter(
                Q(issuer_type=VoucherIssuerType.PLATFORM)
                | Q(issuer_type=VoucherIssuerType.PROVIDER, provider_id=service.provider_id)
            ).filter(
                Q(applicable_service__isnull=True) | Q(applicable_service_id=service.id)
            )
        else:
            qs = qs.filter(issuer_type=VoucherIssuerType.PLATFORM, applicable_service__isnull=True)

        if booking_type:
            qs = qs.filter(
                Q(applicable_booking_type=VoucherBookingScope.ALL)
                | Q(applicable_booking_type=booking_type)
            )

        results = []
        for v in qs[:20]:
            if v.usage_limit is not None and v.used_count >= v.usage_limit:
                continue
            item = VoucherSerializer(v).data
            item['eligible_for_amount'] = amount <= 0 or amount >= (v.min_order_amount or Decimal('0'))
            results.append(item)

        return Response({'status': 'success', 'data': results})


class ValidateVoucherView(APIView):
    """
    POST /api/vouchers/validate/
    Body: { code, service_id, booking_type, amount }
    """
    permission_classes = [IsAuthenticated]

    def post(self, request):
        code = request.data.get('code', '')
        service_id = request.data.get('service_id')
        booking_type = request.data.get('booking_type', 'tour')
        amount_raw = request.data.get('amount', 0)

        try:
            amount = Decimal(str(amount_raw or 0))
        except Exception:
            return Response(
                {'status': 'error', 'message': 'Số tiền đơn hàng không hợp lệ.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        service = None
        if service_id and str(service_id).isdigit():
            service = Service.objects.select_related('provider').filter(pk=int(service_id)).first()

        try:
            voucher, discount, final_amount = validate_and_compute_voucher(
                code=code,
                user=request.user,
                service=service,
                booking_type=booking_type,
                original_amount=amount,
                lock_for_update=False,
            )
        except ValueError as exc:
            return Response(
                {'status': 'error', 'message': str(exc)},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {
                'status': 'success',
                'message': f'Áp dụng mã {voucher.code} thành công!',
                'data': {
                    'voucher': VoucherSerializer(voucher).data,
                    'original_amount': float(amount),
                    'discount_amount': float(discount),
                    'final_amount': float(final_amount),
                },
            }
        )


class ProviderVoucherListCreateView(APIView):
    """
    GET  /api/provider/vouchers/  -> Danh sách mã giảm giá của Provider hiện tại
    POST /api/provider/vouchers/  -> Provider tạo mã giảm giá cho dịch vụ của mình
    """
    permission_classes = [IsAuthenticated]

    def _get_provider(self, user):
        if getattr(user, 'role', '') != 'provider' or not hasattr(user, 'provider_profile'):
            return None
        return user.provider_profile

    def get(self, request):
        provider = self._get_provider(request.user)
        if not provider:
            return Response(
                {'status': 'error', 'message': 'Chỉ Nhà cung cấp (Provider) mới có quyền truy cập.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        qs = Voucher.objects.filter(
            issuer_type=VoucherIssuerType.PROVIDER,
            provider=provider,
        ).select_related('provider', 'applicable_service')
        return Response({'status': 'success', 'data': VoucherSerializer(qs, many=True).data})

    def post(self, request):
        provider = self._get_provider(request.user)
        if not provider:
            return Response(
                {'status': 'error', 'message': 'Chỉ Nhà cung cấp (Provider) mới có quyền tạo mã giảm giá.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer = VoucherSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({'status': 'error', 'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)

        if not Service.objects.filter(provider=provider).exists():
            return Response(
                {'status': 'error', 'message': 'Bạn cần có ít nhất 1 dịch vụ thuộc sở hữu của mình trước khi phát hành mã giảm giá.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        applicable_service = serializer.validated_data.get('applicable_service')
        if applicable_service and applicable_service.provider_id != provider.id:
            return Response(
                {'status': 'error', 'message': 'Bạn chỉ có thể phát hành mã giảm giá cho dịch vụ thuộc sở hữu của mình.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        scope_to_svc_type = {
            VoucherBookingScope.TOUR: 'tour',
            VoucherBookingScope.HOUSE_DEPOSIT: 'house',
            VoucherBookingScope.VEHICLE_RENTAL: 'vehicle',
            VoucherBookingScope.SIM_PURCHASE: 'sim',
        }
        req_scope = serializer.validated_data.get('applicable_booking_type', VoucherBookingScope.ALL)
        if not applicable_service and req_scope in scope_to_svc_type:
            expected_svc_type = scope_to_svc_type[req_scope]
            if not Service.objects.filter(provider=provider, service_type=expected_svc_type).exists():
                return Response(
                    {
                        'status': 'error',
                        'message': 'Bạn không sở hữu dịch vụ nào thuộc loại đã chọn để phát hành mã giảm giá.',
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # Nếu gắn vào 1 dịch vụ cụ thể, tự động chuẩn hóa applicable_booking_type cho khớp loại dịch vụ
        save_kwargs = {
            'issuer_type': VoucherIssuerType.PROVIDER,
            'provider': provider,
            'created_by': request.user,
        }
        if applicable_service:
            svc_type_map = {
                'tour': VoucherBookingScope.TOUR,
                'house': VoucherBookingScope.HOUSE_DEPOSIT,
                'vehicle': VoucherBookingScope.VEHICLE_RENTAL,
                'sim': VoucherBookingScope.SIM_PURCHASE,
            }
            mapped_scope = svc_type_map.get(getattr(applicable_service, 'service_type', ''), VoucherBookingScope.ALL)
            if mapped_scope != VoucherBookingScope.ALL:
                save_kwargs['applicable_booking_type'] = mapped_scope

        voucher = serializer.save(**save_kwargs)
        return Response(
            {'status': 'success', 'message': f'Đã phát hành mã giảm giá {voucher.code}!', 'data': VoucherSerializer(voucher).data},
            status=status.HTTP_201_CREATED,
        )


class ProviderVoucherDetailView(APIView):
    """
    PATCH  /api/provider/vouchers/<id>/ -> Cập nhật / bật tắt mã của Provider
    DELETE /api/provider/vouchers/<id>/ -> Xóa mã (nếu chưa có ai dùng) hoặc tắt
    """
    permission_classes = [IsAuthenticated]

    def _get_voucher(self, request, pk):
        if getattr(request.user, 'role', '') != 'provider' or not hasattr(request.user, 'provider_profile'):
            return None, Response({'status': 'error', 'message': 'Không có quyền truy cập.'}, status=status.HTTP_403_FORBIDDEN)
        voucher = Voucher.objects.filter(
            pk=pk,
            issuer_type=VoucherIssuerType.PROVIDER,
            provider=request.user.provider_profile,
        ).first()
        if not voucher:
            return None, Response({'status': 'error', 'message': 'Không tìm thấy mã giảm giá.'}, status=status.HTTP_404_NOT_FOUND)
        return voucher, None

    def patch(self, request, pk):
        voucher, err = self._get_voucher(request, pk)
        if err:
            return err
        serializer = VoucherSerializer(voucher, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response({'status': 'error', 'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)
        applicable_service = serializer.validated_data.get('applicable_service')
        if applicable_service and applicable_service.provider_id != request.user.provider_profile.id:
            return Response(
                {'status': 'error', 'message': 'Bạn chỉ có thể gắn mã giảm giá cho dịch vụ thuộc sở hữu của mình.'},
                status=status.HTTP_403_FORBIDDEN,
            )
        serializer.save(
            issuer_type=VoucherIssuerType.PROVIDER,
            provider=request.user.provider_profile,
        )
        return Response({'status': 'success', 'data': serializer.data})

    def delete(self, request, pk):
        voucher, err = self._get_voucher(request, pk)
        if err:
            return err
        if voucher.used_count > 0:
            voucher.is_active = False
            voucher.save(update_fields=['is_active'])
            return Response({'status': 'success', 'message': 'Mã đã có lượt sử dụng nên đã được chuyển sang trạng thái Tạm ngưng.'})
        voucher.delete()
        return Response({'status': 'success', 'message': 'Đã xóa mã giảm giá.'})


class AdminVoucherListCreateView(APIView):
    """
    GET  /api/admin/vouchers/?issuer_type=platform|provider -> Admin xem toàn bộ mã giảm giá
    POST /api/admin/vouchers/ -> Admin phát hành mã giảm giá toàn sàn (platform)
    """
    permission_classes = [IsAuthenticated]

    def _is_admin(self, user):
        return bool(user.is_staff or getattr(user, 'role', '') in ('admin', 'superadmin'))

    def get(self, request):
        if not self._is_admin(request.user):
            return Response({'status': 'error', 'message': 'Chỉ Quản trị viên mới có quyền truy cập.'}, status=status.HTTP_403_FORBIDDEN)
        qs = Voucher.objects.select_related('provider', 'applicable_service').all()
        issuer_type = request.query_params.get('issuer_type')
        if issuer_type in (VoucherIssuerType.PLATFORM, VoucherIssuerType.PROVIDER):
            qs = qs.filter(issuer_type=issuer_type)
        return Response({'status': 'success', 'data': VoucherSerializer(qs, many=True).data})

    def post(self, request):
        if not self._is_admin(request.user):
            return Response({'status': 'error', 'message': 'Chỉ Quản trị viên mới có quyền phát hành mã toàn sàn.'}, status=status.HTTP_403_FORBIDDEN)
        serializer = VoucherSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({'status': 'error', 'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)
        voucher = serializer.save(
            issuer_type=VoucherIssuerType.PLATFORM,
            provider=None,
            created_by=request.user,
        )
        return Response(
            {'status': 'success', 'message': f'Đã phát hành mã toàn sàn {voucher.code}!', 'data': VoucherSerializer(voucher).data},
            status=status.HTTP_201_CREATED,
        )


class AdminVoucherDetailView(APIView):
    """
    PATCH  /api/admin/vouchers/<id>/ -> Admin chỉnh sửa hoặc tắt/bật bất kỳ mã nào
    DELETE /api/admin/vouchers/<id>/ -> Admin xóa hoặc tắt mã
    """
    permission_classes = [IsAuthenticated]

    def _is_admin(self, user):
        return bool(user.is_staff or getattr(user, 'role', '') in ('admin', 'superadmin'))

    def patch(self, request, pk):
        if not self._is_admin(request.user):
            return Response({'status': 'error', 'message': 'Không có quyền truy cập.'}, status=status.HTTP_403_FORBIDDEN)
        voucher = Voucher.objects.filter(pk=pk).first()
        if not voucher:
            return Response({'status': 'error', 'message': 'Không tìm thấy mã giảm giá.'}, status=status.HTTP_404_NOT_FOUND)
        serializer = VoucherSerializer(voucher, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response({'status': 'error', 'errors': serializer.errors}, status=status.HTTP_400_BAD_REQUEST)
        serializer.save()
        return Response({'status': 'success', 'data': serializer.data})

    def delete(self, request, pk):
        if not self._is_admin(request.user):
            return Response({'status': 'error', 'message': 'Không có quyền truy cập.'}, status=status.HTTP_403_FORBIDDEN)
        voucher = Voucher.objects.filter(pk=pk).first()
        if not voucher:
            return Response({'status': 'error', 'message': 'Không tìm thấy mã giảm giá.'}, status=status.HTTP_404_NOT_FOUND)
        if voucher.used_count > 0:
            voucher.is_active = False
            voucher.save(update_fields=['is_active'])
            return Response({'status': 'success', 'message': 'Mã đã có lượt sử dụng nên đã được chuyển sang trạng thái Tạm ngưng.'})
        voucher.delete()
        return Response({'status': 'success', 'message': 'Đã xóa mã giảm giá.'})
