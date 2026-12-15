"""
Mô hình quản lý người dùng và hồ sơ phân quyền (Foreigner / Provider / Admin).
Hỗ trợ xác thực đa kênh: Email/Password, Google OAuth, Facebook OAuth.
"""
from decimal import Decimal
import secrets
from datetime import timedelta
from django.contrib.auth.models import AbstractUser
from django.db import models
from django.utils import timezone


class UserRole(models.TextChoices):
    FOREIGNER = 'foreigner', 'Người nước ngoài (Foreigner)'
    PROVIDER = 'provider', 'Nhà cung cấp dịch vụ (Provider)'
    ADMIN = 'admin', 'Quản trị viên (Admin)'


class AuthProvider(models.TextChoices):
    EMAIL = 'email', 'Email / Mật khẩu'
    GOOGLE = 'google', 'Google'
    FACEBOOK = 'facebook', 'Facebook'


class User(AbstractUser):
    """
    Custom User model với email là duy nhất, phân quyền theo vai trò (Role).
    Hỗ trợ xác thực truyền thống và OAuth (Google, Facebook).
    """
    email = models.EmailField(unique=True, verbose_name="Địa chỉ Email")
    password = models.CharField(max_length=128, blank=True, null=True, verbose_name="password")
    password_hash = models.CharField(max_length=255, blank=True, null=True, verbose_name="Mã băm mật khẩu")

    auth_provider = models.CharField(
        max_length=20,
        choices=AuthProvider.choices,
        default=AuthProvider.EMAIL,
        verbose_name="Phương thức xác thực"
    )
    provider_uid = models.CharField(
        max_length=255,
        blank=True,
        null=True,
        verbose_name="UID từ nhà cung cấp OAuth"
    )

    role = models.CharField(
        max_length=20,
        choices=UserRole.choices,
        default=UserRole.FOREIGNER,
        verbose_name="Vai trò người dùng"
    )
    preferred_language = models.CharField(
        max_length=10,
        default='en',
        verbose_name="Ngôn ngữ ưa thích"
    )
    created_at = models.DateTimeField(default=timezone.now, verbose_name="Thời gian tạo")

    country_of_origin = models.CharField(max_length=100, blank=True, null=True, verbose_name="Quốc gia xuất xứ")
    avatar = models.ImageField(upload_to='avatars/', blank=True, null=True, verbose_name="Ảnh đại diện")
    bio = models.TextField(blank=True, verbose_name="Tiểu sử")
    wallet_balance = models.DecimalField(
        max_digits=14,
        decimal_places=2,
        default=Decimal('0.00'),
        verbose_name="Số dư ví điện tử nội bộ (VND)"
    )
    is_locked_by_admin = models.BooleanField(
        default=False,
        verbose_name="Bị khóa bởi Quản trị viên"
    )

    class Meta:
        verbose_name = "Người dùng"
        verbose_name_plural = "Danh sách người dùng"
        unique_together = ('auth_provider', 'provider_uid')

    def __str__(self):
        return f"{self.username} ({self.get_role_display()} - {self.get_auth_provider_display()})"


class ForeignerProfile(models.Model):
    """
    Hồ sơ chi tiết của người nước ngoài (du khách, chuyên gia, digital nomads).
    Đã loại bỏ passport_no và personal_data_consent theo nguyên tắc tối thiểu hoá dữ liệu cá nhân.
    """
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='foreigner_profile',
        verbose_name="Tài khoản người dùng"
    )
    full_name = models.CharField(max_length=255, blank=True, default='', verbose_name="Họ và tên đầy đủ")
    nationality = models.CharField(max_length=100, blank=True, default='', verbose_name="Quốc tịch")
    visa_expiry_date = models.DateField(blank=True, null=True, verbose_name="Ngày hết hạn thị thực")

    class Meta:
        verbose_name = "Hồ sơ người nước ngoài"
        verbose_name_plural = "Danh sách hồ sơ người nước ngoài"

    def __str__(self):
        return f"{self.full_name or self.user.username} - {self.nationality or 'Foreigner'}"


class ServiceCategoryEnum(models.TextChoices):
    TOUR = 'tour', 'Tour du lịch (Tour)'
    HOUSE = 'house', 'Bất động sản & Nhà ở (House)'
    VEHICLE = 'vehicle', 'Phương tiện di chuyển (Vehicle)'
    SIM = 'sim', 'SIM & Viễn thông (SIM)'
    JOB = 'job', 'Việc làm & Tuyển dụng (Job)'


class VerificationStatusEnum(models.TextChoices):
    PENDING = 'pending', 'Chờ duyệt (Pending)'
    APPROVED = 'approved', 'Đã duyệt (Approved)'
    REJECTED = 'rejected', 'Từ chối (Rejected)'


class ProviderProfile(models.Model):
    """
    Hồ sơ nhà cung cấp dịch vụ (đơn vị lữ hành, môi giới, cho thuê xe, nhà mạng...).
    """
    user = models.OneToOneField(
        User,
        on_delete=models.CASCADE,
        related_name='provider_profile',
        verbose_name="Tài khoản người dùng"
    )
    business_name = models.CharField(max_length=255, verbose_name="Tên đơn vị / Doanh nghiệp")
    verification_document = models.CharField(
        max_length=500,
        blank=True,
        null=True,
        verbose_name="Đường dẫn giấy phép kinh doanh / tài liệu xác thực"
    )
    bank_code = models.CharField(max_length=50, blank=True, null=True, verbose_name="Mã ngân hàng (Napas)")
    bank_account_no = models.CharField(max_length=50, blank=True, null=True, verbose_name="Số tài khoản")
    bank_account_holder = models.CharField(max_length=255, blank=True, null=True, verbose_name="Tên chủ tài khoản")

    class Meta:
        verbose_name = "Hồ sơ nhà cung cấp"
        verbose_name_plural = "Danh sách hồ sơ nhà cung cấp"

    def __str__(self):
        return f"{self.business_name}"

class ProviderServiceCategory(models.Model):
    """
    Quản lý trạng thái duyệt của từng loại hình dịch vụ cho một Provider.
    Một Provider có thể được duyệt nhiều loại hình dịch vụ (tour, house, vehicle...).
    """
    provider = models.ForeignKey(
        ProviderProfile,
        on_delete=models.CASCADE,
        related_name='service_categories',
        verbose_name="Nhà cung cấp"
    )
    category = models.CharField(
        max_length=20,
        choices=ServiceCategoryEnum.choices,
        verbose_name="Loại hình dịch vụ"
    )
    status = models.CharField(
        max_length=20,
        choices=VerificationStatusEnum.choices,
        default=VerificationStatusEnum.PENDING,
        verbose_name="Trạng thái duyệt"
    )
    rejection_reason = models.TextField(blank=True, null=True, verbose_name="Lý do từ chối (nếu có)")
    requested_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày gửi yêu cầu")

    class Meta:
        verbose_name = "Danh mục dịch vụ của Provider"
        verbose_name_plural = "Các danh mục dịch vụ của Provider"
        # Cho phep luu lich su cac lan nop duyet cu va moi
        # unique_together = ('provider', 'category')

    def __str__(self):
        return f"{self.provider.business_name} - {self.get_category_display()} ({self.get_status_display()})"



def default_verification_expiry():
    return timezone.now() + timedelta(hours=24)

def default_verification_token():
    return secrets.token_urlsafe(32)


class EmailVerificationToken(models.Model):
    """
    Mã Token bảo mật dùng cho liên kết xác thực Email khi đăng ký tài khoản.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='verification_tokens',
        verbose_name="Người dùng"
    )
    token = models.CharField(max_length=64, unique=True, default=default_verification_token, verbose_name="Mã xác thực duy nhất")
    is_used = models.BooleanField(default=False, verbose_name="Đã sử dụng")
    expires_at = models.DateTimeField(default=default_verification_expiry, verbose_name="Thời gian hết hạn")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày tạo")

    class Meta:
        verbose_name = "Mã xác thực Email"
        verbose_name_plural = "Danh sách mã xác thực Email"
        indexes = [
            models.Index(fields=['token', 'is_used', 'expires_at'], name='idx_email_verif_token'),
        ]

    def save(self, *args, **kwargs):
        if not self.token:
            self.token = default_verification_token()
        if not self.expires_at:
            self.expires_at = default_verification_expiry()
        super().save(*args, **kwargs)

    @classmethod
    def generate_token(cls, user, hours_valid=24):
        token_str = secrets.token_urlsafe(32)
        expires_at = timezone.now() + timedelta(hours=hours_valid)
        return cls.objects.create(user=user, token=token_str, expires_at=expires_at)

    def is_valid(self):
        return not self.is_used and self.expires_at > timezone.now()

    @property
    def is_expired(self):
        return timezone.now() > self.expires_at


def default_password_reset_expiry():
    return timezone.now() + timedelta(minutes=15)


def default_password_reset_otp():
    return f"{secrets.randbelow(900000) + 100000}"


class PasswordResetToken(models.Model):
    """
    Mã Token + OTP 6 chữ số bảo mật dùng cho luồng Quên mật khẩu & Đặt lại mật khẩu qua Email.
    Hiệu lực mặc định 15 phút, tối đa 5 lần nhập sai OTP.
    """
    user = models.ForeignKey(
        User,
        on_delete=models.CASCADE,
        related_name='password_reset_tokens',
        verbose_name="Người dùng"
    )
    token = models.CharField(
        max_length=64,
        unique=True,
        default=default_verification_token,
        verbose_name="Token đặt lại mật khẩu"
    )
    otp_code = models.CharField(
        max_length=6,
        default=default_password_reset_otp,
        verbose_name="Mã OTP 6 chữ số"
    )
    is_used = models.BooleanField(default=False, verbose_name="Đã sử dụng")
    attempts = models.PositiveSmallIntegerField(default=0, verbose_name="Số lần nhập sai OTP")
    expires_at = models.DateTimeField(default=default_password_reset_expiry, verbose_name="Thời gian hết hạn")
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày tạo")

    class Meta:
        verbose_name = "Mã đặt lại mật khẩu"
        verbose_name_plural = "Danh sách mã đặt lại mật khẩu"
        ordering = ['-created_at']
        indexes = [
            models.Index(fields=['token', 'is_used', 'expires_at'], name='idx_pwd_reset_token'),
            models.Index(fields=['user', 'is_used', 'expires_at'], name='idx_pwd_reset_user'),
        ]

    @property
    def is_expired(self):
        return timezone.now() > self.expires_at

    def is_valid(self):
        return (not self.is_used) and (not self.is_expired) and (self.attempts < 5)
