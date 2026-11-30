"""
Mô hình danh mục, địa lý và cấu hình hoa hồng dùng chung trong hệ thống.
"""
from decimal import Decimal
from django.conf import settings
from django.db import models
from django.utils import timezone


class ServiceTypeEnum(models.TextChoices):
    BOOKABLE = 'bookable', 'Dịch vụ đặt chỗ (Bookable)'
    LISTING = 'listing', 'Dịch vụ tin đăng (Listing)'


class Category(models.Model):
    """
    Danh mục phân loại dịch vụ (Bookable như Tour, hoặc Listing như House/Vehicle/SIM/Job).
    """
    name = models.CharField(max_length=150, verbose_name="Tên danh mục")
    service_type = models.CharField(
        max_length=20,
        choices=ServiceTypeEnum.choices,
        verbose_name="Loại hình dịch vụ"
    )
    is_active = models.BooleanField(default=True, verbose_name="Đang hoạt động")

    class Meta:
        verbose_name = "Danh mục dịch vụ"
        verbose_name_plural = "Danh sách danh mục dịch vụ"

    def __str__(self):
        return f"{self.name} ({self.get_service_type_display()})"


class Region(models.Model):
    """
    Khu vực / Tỉnh thành tại Việt Nam phục vụ việc định vị và lọc dịch vụ.
    """
    name = models.CharField(max_length=150, verbose_name="Tên địa phương / Quận huyện")
    province = models.CharField(max_length=150, verbose_name="Tỉnh / Thành phố trực thuộc trung ương")
    is_active = models.BooleanField(default=True, verbose_name="Đang hoạt động")

    class Meta:
        verbose_name = "Khu vực địa lý"
        verbose_name_plural = "Danh sách khu vực địa lý"

    def __str__(self):
        return f"{self.name}, {self.province}"


class CommissionConfig(models.Model):
    """
    Cấu hình tỷ lệ hoa hồng áp dụng theo mốc thời gian cho nền tảng.
    """
    rate_percent = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        verbose_name="Tỷ lệ hoa hồng (%)"
    )
    effective_from = models.DateField(verbose_name="Ngày bắt đầu có hiệu lực")

    class Meta:
        verbose_name = "Cấu hình hoa hồng"
        verbose_name_plural = "Danh sách cấu hình hoa hồng"
        ordering = ['-effective_from']

    def __str__(self):
        return f"{self.rate_percent}% (Từ {self.effective_from})"


def get_effective_commission_rate_percent(target_date=None) -> Decimal:
    """
    Tra cứu tỷ lệ hoa hồng (%) đang có hiệu lực tại ngày target_date (mặc định: hôm nay)
    từ bảng CommissionConfig. Nếu chưa có bản ghi nào, fallback về cấu hình mặc định (10.00%).
    """
    check_date = target_date or timezone.localdate()
    matched = (
        CommissionConfig.objects.filter(effective_from__lte=check_date)
        .order_by('-effective_from', '-id')
        .first()
    )
    if matched is not None:
        return Decimal(str(matched.rate_percent))

    earliest = CommissionConfig.objects.order_by('effective_from', 'id').first()
    if earliest is not None:
        return Decimal(str(earliest.rate_percent))

    default_raw = Decimal(str(getattr(settings, 'PLATFORM_DEFAULT_COMMISSION_RATE', '0.10')))
    if Decimal('0') < default_raw < Decimal('1'):
        return (default_raw * Decimal('100.00')).quantize(Decimal('0.01'))
    return default_raw.quantize(Decimal('0.01'))


def calculate_booking_commission_split(total_amount: Decimal, target_date=None):
    """
    Tính toán đồng bộ (commission_rate_percent, commission_amount, provider_payout_amount)
    cho mọi đơn đặt chỗ Booking theo đúng cấu hình CommissionConfig hiện hành.
    """
    gross = Decimal(str(total_amount or 0))
    rate_pct = get_effective_commission_rate_percent(target_date=target_date)
    if gross <= Decimal('0'):
        return rate_pct, Decimal('0.00'), Decimal('0.00')
    comm_amt = (gross * rate_pct / Decimal('100.00')).quantize(Decimal('1.00'))
    payout_amt = gross - comm_amt
    return rate_pct, comm_amt, payout_amt
