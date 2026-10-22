"""
Mô hình danh mục, địa lý và cấu hình hoa hồng dùng chung trong hệ thống.
"""
from django.db import models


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
