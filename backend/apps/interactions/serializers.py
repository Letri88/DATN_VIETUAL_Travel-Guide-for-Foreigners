import urllib.parse
from decimal import Decimal
from django.conf import settings
from django.utils import timezone
from rest_framework import serializers

from apps.interactions.models import Booking, BookingStatus, PayoutStatus
from apps.services.models import TourDeparture, ServiceStatus


class BookingCreateSerializer(serializers.Serializer):
    """
    Serializer nhận yêu cầu đặt chỗ Tour từ khách hàng.
    """
    tour_departure_id = serializers.IntegerField(required=True)
    quantity = serializers.IntegerField(min_value=1, required=True)

    def validate_tour_departure_id(self, value):
        try:
            departure = TourDeparture.objects.select_related(
                'tour_detail__service__provider'
            ).get(pk=value)
        except TourDeparture.DoesNotExist:
            raise serializers.ValidationError("Chuyến khởi hành không tồn tại.")

        service = departure.tour_detail.service
        if service.status != ServiceStatus.PUBLISHED:
            raise serializers.ValidationError("Dịch vụ Tour này hiện chưa được xuất bản hoặc đang tạm khóa.")

        if departure.departure_date < timezone.now().date():
            raise serializers.ValidationError("Chuyến khởi hành này đã qua thời gian đăng ký.")

        return value


class BookingDetailSerializer(serializers.ModelSerializer):
    """
    Serializer hiển thị chi tiết Đơn đặt Tour (Booking).
    """
    tour_id = serializers.IntegerField(source='tour_departure.tour_detail.service.id', read_only=True)
    tour_title = serializers.CharField(source='tour_departure.tour_detail.service.title', read_only=True)
    tour_region_name = serializers.CharField(source='tour_departure.tour_detail.service.region.name', read_only=True)
    provider_business_name = serializers.CharField(source='tour_departure.tour_detail.service.provider.business_name', read_only=True)
    provider_id = serializers.IntegerField(source='tour_departure.tour_detail.service.provider.id', read_only=True)
    provider_bank_code = serializers.CharField(source='tour_departure.tour_detail.service.provider.bank_code', read_only=True)
    provider_bank_account_no = serializers.CharField(source='tour_departure.tour_detail.service.provider.bank_account_no', read_only=True)
    provider_bank_account_holder = serializers.CharField(source='tour_departure.tour_detail.service.provider.bank_account_holder', read_only=True)
    departure_date = serializers.DateField(source='tour_departure.departure_date', read_only=True)
    unit_price = serializers.DecimalField(source='tour_departure.tour_detail.service.price', max_digits=12, decimal_places=2, read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    payout_status_display = serializers.CharField(source='get_payout_status_display', read_only=True)
    user_email = serializers.CharField(source='user.email', read_only=True)
    user_name = serializers.SerializerMethodField()
    tour_image = serializers.SerializerMethodField()
    transfer_memo = serializers.SerializerMethodField()

    def get_transfer_memo(self, obj):
        return f"VIETUAL BOOKING {obj.id}"

    def get_user_name(self, obj):
        profile = getattr(obj.user, 'foreigner_profile', None)
        return (profile.full_name if profile and profile.full_name else '') or obj.user.username or obj.user.email

    def get_tour_image(self, obj):
        try:
            service = obj.tour_departure.tour_detail.service
            primary = service.media_files.filter(is_primary=True).first() or service.media_files.first()
            if primary and primary.file:
                return primary.file.url
        except Exception:
            pass
        return None

    class Meta:
        model = Booking
        fields = [
            'id',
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
            'unit_price',
            'quantity',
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
            'customer_transferred_at',
            'booked_at',
            'paid_at',
            'payout_at',
            'refunded_at',
            'refund_reason',
            'cancelled_at'
        ]
        read_only_fields = fields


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

