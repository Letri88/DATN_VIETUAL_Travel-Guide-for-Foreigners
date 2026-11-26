from django.utils.translation import gettext_lazy as _
import re
from rest_framework import serializers
from .models import User, UserRole, AuthProvider, EmailVerificationToken, ForeignerProfile, ProviderProfile, ProviderServiceCategory, ServiceCategoryEnum

ALLOWED_LANGUAGES = ['en', 'zh', 'ko', 'ja', 'vi', 'ru']

# Replaced with Django gettext_lazy


class UserSerializer(serializers.ModelSerializer):
    """
    Standard serializer for returning user profile details.
    """
    avatar_url = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'role', 'auth_provider',
            'preferred_language', 'avatar', 'avatar_url', 'is_active', 
            'created_at'
        ]
        read_only_fields = ['id', 'role', 'auth_provider', 'created_at', 'avatar_url']

    def get_avatar_url(self, obj):
        if obj.avatar:
            request = self.context.get('request')
            if request:
                return request.build_absolute_uri(obj.avatar.url)
            return obj.avatar.url
        return None


class UserProfileUpdateSerializer(serializers.ModelSerializer):
    """
    Serializer for updating user profile information.
    """
    class Meta:
        model = User
        fields = ['username', 'preferred_language', 'avatar', 'bio', 'country_of_origin']

    def validate_preferred_language(self, value):
        if value not in ALLOWED_LANGUAGES:
            raise serializers.ValidationError(
                _("Unsupported language '{lang}'. Supported: {supported}.").format(
                    lang=value,
                    supported=', '.join(ALLOWED_LANGUAGES)
                )
            )
        return value


class ForeignerRegisterSerializer(serializers.Serializer):
    """
    Serializer đăng ký tài khoản cho khách nước ngoài (Foreigner).
    """
    username = serializers.CharField(required=False, allow_blank=True)
    email = serializers.EmailField(required=True)
    password = serializers.CharField(required=True, write_only=True)
    preferred_language = serializers.CharField(required=False, default='en')

    def validate_email(self, value):
        normalized_email = value.strip().lower()
        if User.objects.filter(email__iexact=normalized_email).exists():
            raise serializers.ValidationError(_("Email is already in use."))
        return normalized_email

    def validate_password(self, value):
        if len(value) < 8:
            raise serializers.ValidationError(_("Password must be at least 8 characters long."))
        if not re.search(r'[A-Za-z]', value):
            raise serializers.ValidationError(_("Password must contain at least one letter."))
        if not re.search(r'[0-9]', value):
            raise serializers.ValidationError(_("Password must contain at least one digit."))
        return value

    def validate_preferred_language(self, value):
        if value not in ALLOWED_LANGUAGES:
            raise serializers.ValidationError(
                _("Unsupported language '{lang}'. Supported: {supported}.").format(
                    lang=value,
                    supported=', '.join(ALLOWED_LANGUAGES)
                )
            )
        return value

    def create(self, validated_data):
        email = validated_data['email']
        password = validated_data['password']
        preferred_language = validated_data.get('preferred_language', 'en')
        username = validated_data.get('username')

        if not username or not username.strip():
            base_username = email.split('@')[0]
            username = base_username
            counter = 1
            while User.objects.filter(username__iexact=username).exists():
                username = f"{base_username}_{counter}"
                counter += 1
        else:
            username = username.strip()
            if User.objects.filter(username__iexact=username).exists():
                raise serializers.ValidationError({"username": _("Username is already in use.")})

        role = getattr(UserRole, 'FOREIGNER', 'foreigner')
        user = User(
            username=username,
            email=email,
            preferred_language=preferred_language,
            role=role,
            auth_provider=AuthProvider.EMAIL,
            is_active=False
        )
        user.set_password(password)
        user.save()
        
        ForeignerProfile.objects.get_or_create(user=user)
        return user


class VerifyEmailSerializer(serializers.Serializer):
    token = serializers.CharField(required=True)

EmailVerificationSerializer = VerifyEmailSerializer


class ResendVerificationSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)


class UnifiedLoginSerializer(serializers.Serializer):
    identifier = serializers.CharField(required=False)
    email = serializers.CharField(required=False)
    username = serializers.CharField(required=False)
    password = serializers.CharField(required=True, write_only=True)

    def validate(self, attrs):
        identifier = attrs.get('identifier') or attrs.get('email') or attrs.get('username')
        if not identifier or not identifier.strip():
            raise serializers.ValidationError({"identifier": _("Please enter Email or Username.")})
        attrs['identifier'] = identifier.strip()
        return attrs


class GoogleAuthSerializer(serializers.Serializer):
    """
    Serializer xác thực Google Sign-In với id_token.
    """
    id_token = serializers.CharField(required=False, allow_blank=True)
    token = serializers.CharField(required=False, allow_blank=True)
    access_token = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        raw_token = attrs.get('id_token') or attrs.get('token') or attrs.get('access_token')
        if not raw_token or not raw_token.strip():
            raise serializers.ValidationError({"id_token": _("Please provide id_token from Google Sign-In.")})
        attrs['id_token'] = raw_token.strip()
        return attrs


class FacebookAuthSerializer(serializers.Serializer):
    """
    Serializer xác thực Facebook Login với access_token.
    """
    access_token = serializers.CharField(required=False, allow_blank=True)
    token = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        raw_token = attrs.get('access_token') or attrs.get('token')
        if not raw_token or not raw_token.strip():
            raise serializers.ValidationError({"access_token": _("Please provide access_token from Facebook Login.")})
        attrs['access_token'] = raw_token.strip()
        return attrs


SocialLoginSerializer = GoogleAuthSerializer
SocialAuthSerializer = GoogleAuthSerializer


# =============================================================================
# FOREIGNER PROFILE SERIALIZERS (Chức năng #2 - CRUD hồ sơ cá nhân)
# Đã loại bỏ passport_no và personal_data_consent theo nguyên tắc tối thiểu hoá dữ liệu cá nhân.
# =============================================================================

class ForeignerProfileSerializer(serializers.ModelSerializer):
    """
    Serializer đọc hồ sơ Foreigner (GET /api/profile/).
    Trả về thông tin hồ sơ (full_name, nationality, visa_expiry_date) kèm preferred_language từ User.
    Không còn passport_no và personal_data_consent.
    """
    preferred_language = serializers.CharField(source='user.preferred_language', read_only=True)

    class Meta:
        model = ForeignerProfile
        fields = [
            'full_name',
            'nationality',
            'visa_expiry_date',
            'preferred_language',
        ]
        read_only_fields = ['preferred_language']


class ForeignerProfileUpdateSerializer(serializers.ModelSerializer):
    """
    Serializer cập nhật hồ sơ Foreigner (PATCH /api/profile/).
    Chỉ cho phép cập nhật: full_name, nationality, visa_expiry_date.
    Nếu client gửi passport_no hoặc personal_data_consent lên, trả lỗi 400 (unknown field).
    """
    preferred_language = serializers.CharField(source='user.preferred_language', read_only=True)

    class Meta:
        model = ForeignerProfile
        fields = [
            'full_name',
            'nationality',
            'visa_expiry_date',
            'preferred_language',
        ]
        extra_kwargs = {
            'full_name': {'required': True},
            'nationality': {'required': True},
            'visa_expiry_date': {'required': False, 'allow_null': True},
        }

    def to_internal_value(self, data):
        # Kiểm tra client cũ gửi passport_no hoặc personal_data_consent (unknown field)
        errors = {}
        for removed_field in ('passport_no', 'personal_data_consent'):
            if removed_field in data:
                errors[removed_field] = _("Field '{field}' is invalid or has been removed from the system.").format(field=removed_field)
        if errors:
            raise serializers.ValidationError(errors)
        return super().to_internal_value(data)

    def validate_full_name(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError(_("Full name cannot be blank."))
        return value.strip()

    def validate_nationality(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError(_("Nationality cannot be blank."))
        return value.strip()

    def validate_visa_expiry_date(self, value):
        if value is None:
            return value
        from django.utils import timezone as tz
        today = tz.localdate()
        if value < today:
            raise serializers.ValidationError(_("Visa expiry date cannot be in the past."))
        return value

    def update(self, instance, validated_data):
        # preferred_language nằm ở User, không ở ForeignerProfile
        validated_data.pop('user', None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        return instance


# =============================================================================
# PROVIDER SERIALIZERS (Chuc nang #16/#34 - Dang ky va xac minh Provider)
# =============================================================================

NAPAS_BANKS = {
    'VCB', 'VIETCOMBANK', 'CTG', 'VIETINBANK', 'BIDV', 'AGRIBANK', 'VBA',
    'TCB', 'TECHCOMBANK', 'MB', 'MBBANK', 'ACB', 'VPB', 'VPBANK', 'TPB', 'TPBANK',
    'VIB', 'HDB', 'HDBANK', 'SHB', 'STB', 'SACOMBANK', 'MSB', 'LPB', 'LIENVIETPOSTBANK',
    'SSB', 'SEABANK', 'OCB', 'SCB', 'BAB', 'BACABANK', 'NVB', 'NCB', 'BVB', 'BAOVIETBANK',
    'PGB', 'PGBANK', 'GPB', 'GPBANK', 'VAB', 'VIETABANK', 'KLB', 'KIENLONGBANK', 'ABB', 'ABBANK',
    'VCCB', 'VIETCAPITALBANK', 'BVBANK', 'WOORI', 'SHINHAN', 'PBVN', 'PUBLICBANK'
}


class ProviderCategorySerializer(serializers.ModelSerializer):
    """
    Serializer thong tin 1 danh muc dich vu cua Provider kem trang thai duyet va ly do tu choi.
    """
    category_display = serializers.CharField(source='get_category_display', read_only=True)

    class Meta:
        model = ProviderServiceCategory
        fields = ['id', 'category', 'category_display', 'status', 'rejection_reason', 'requested_at']


class ProviderRegisterSerializer(serializers.Serializer):
    """
    Serializer dang ky tai khoan Nha cung cap (Provider).
    Yeu cau day du thong tin doanh nghiep, giay to xac minh (anh/PDF <= 5MB hoac link),
    thong tin ngan hang (ma Napas, so TK 6-19 so, ten chu TK) va it nhat 1 category.
    """
    email = serializers.EmailField(required=True)
    password = serializers.CharField(required=True, write_only=True)
    business_name = serializers.CharField(required=True, allow_blank=False)
    verification_document = serializers.CharField(required=True, allow_blank=False)
    bank_code = serializers.CharField(required=True, allow_blank=False)
    bank_account_no = serializers.CharField(required=True, allow_blank=False)
    bank_account_holder = serializers.CharField(required=True, allow_blank=False)
    categories = serializers.ListField(
        child=serializers.CharField(),
        allow_empty=False,
        required=True
    )

    def validate_email(self, value):
        normalized_email = value.strip().lower()
        if User.objects.filter(email__iexact=normalized_email).exists():
            raise serializers.ValidationError(_("Email is already in use."))
        return normalized_email

    def validate_password(self, value):
        if len(value) < 8:
            raise serializers.ValidationError(_("Password must be at least 8 characters long."))
        if not re.search(r'[A-Za-z]', value):
            raise serializers.ValidationError(_("Password must contain at least one letter."))
        if not re.search(r'[0-9]', value):
            raise serializers.ValidationError(_("Password must contain at least one digit."))
        return value

    def validate_business_name(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError(_("Tên doanh nghiệp / đơn vị không được để trống."))
        return value.strip()

    def validate_bank_code(self, value):
        code = value.strip().upper()
        if code not in NAPAS_BANKS:
            raise serializers.ValidationError(_(
                f"Mã ngân hàng '{value}' không hợp lệ. Vui lòng cung cấp mã ngân hàng hợp lệ theo chuẩn Napas (ví dụ: VCB, BIDV, CTG, TCB, MB, ACB...)."
            ))
        return code

    def validate_bank_account_no(self, value):
        val = value.strip()
        if not val.isdigit():
            raise serializers.ValidationError(_("Số tài khoản ngân hàng chỉ được chứa các chữ số."))
        if not (6 <= len(val) <= 19):
            raise serializers.ValidationError(_("Số tài khoản ngân hàng phải có độ dài từ 6 đến 19 chữ số."))
        return val

    def validate_bank_account_holder(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError(_("Tên chủ tài khoản ngân hàng không được để trống."))
        return value.strip()

    def validate_verification_document(self, value):
        val = str(value).strip()
        if not val:
            raise serializers.ValidationError(_("Tài liệu xác minh là bắt buộc."))
        
        val_lower = val.lower()
        allowed_extensions = ('.jpg', '.jpeg', '.png', '.pdf')
        is_drive_link = 'drive.google.com' in val_lower
        has_valid_ext = any(val_lower.endswith(ext) or f"{ext}?" in val_lower for ext in allowed_extensions)
        
        if not is_drive_link and not has_valid_ext and not val_lower.startswith('documents/'):
            raise serializers.ValidationError(_(
                "Tài liệu xác minh phải là file ảnh hoặc PDF (.jpg, .png, .pdf) hoặc liên kết Google Drive hợp lệ."
            ))
        return val

    def validate_categories(self, value):
        if not value:
            raise serializers.ValidationError(_("Danh sách danh mục dịch vụ không được rỗng (tối thiểu 1 danh mục)."))

        valid_categories = [choice[0] for choice in ServiceCategoryEnum.choices]
        unique_categories = set(value)

        if len(unique_categories) != len(value):
            raise serializers.ValidationError(_("Danh sách danh mục không được chứa phần tử trùng lặp."))

        for category in value:
            if category not in valid_categories:
                raise serializers.ValidationError(_(
                    f"Danh mục '{category}' không hợp lệ. Các lựa chọn hợp lệ: {', '.join(valid_categories)}."
                ))

        return list(value)


class ProviderProfileSerializer(serializers.ModelSerializer):
    """
    Serializer tra ve ProviderProfile day du kem danh sach categories:
    [{ category, status, rejection_reason, requested_at }].
    """
    categories = serializers.SerializerMethodField()
    user_email = serializers.EmailField(source='user.email', read_only=True)
    username = serializers.CharField(source='user.username', read_only=True)
    phone_number = serializers.CharField(source='user.phone_number', read_only=True)

    class Meta:
        model = ProviderProfile
        fields = [
            'id', 'business_name', 'verification_document',
            'bank_code', 'bank_account_no', 'bank_account_holder',
            'user_email', 'username', 'phone_number',
            'categories'
        ]

    def get_categories(self, obj):
        categories = obj.service_categories.all().order_by('-requested_at')
        return ProviderCategorySerializer(categories, many=True).data


class ProviderProfileUpdateSerializer(serializers.ModelSerializer):
    """
    Serializer cap nhat ho so Provider (PATCH /api/provider/profile/).
    Cho phep cap nhat: business_name, verification_document, bank_code, bank_account_no, bank_account_holder.
    TUYET DOI KHONG cho phep cap nhat categories qua endpoint nay.
    """
    class Meta:
        model = ProviderProfile
        fields = [
            'business_name', 'verification_document',
            'bank_code', 'bank_account_no', 'bank_account_holder'
        ]

    def validate_bank_code(self, value):
        code = value.strip().upper()
        if code not in NAPAS_BANKS:
            raise serializers.ValidationError(_(
                f"Mã ngân hàng '{value}' không hợp lệ theo chuẩn Napas."
            ))
        return code

    def validate_bank_account_no(self, value):
        val = value.strip()
        if not val.isdigit():
            raise serializers.ValidationError(_("Số tài khoản ngân hàng chỉ được chứa các chữ số."))
        if not (6 <= len(val) <= 19):
            raise serializers.ValidationError(_("Số tài khoản ngân hàng phải có độ dài từ 6 đến 19 chữ số."))
        return val


class ProviderCategoryAddSerializer(serializers.Serializer):
    """
    Serializer bo sung loai hinh dich vu moi cho Provider (POST /api/provider/categories/).
    """
    categories = serializers.ListField(
        child=serializers.CharField(),
        allow_empty=False,
        required=True
    )

    def validate_categories(self, value):
        if not value:
            raise serializers.ValidationError(_("Danh sách danh mục không được rỗng."))

        valid_categories = [choice[0] for choice in ServiceCategoryEnum.choices]
        unique_categories = set(value)

        if len(unique_categories) != len(value):
            raise serializers.ValidationError(_("Danh sách danh mục không được chứa phần tử trùng lặp."))

        for category in value:
            if category not in valid_categories:
                raise serializers.ValidationError(_(
                    f"Danh mục '{category}' không hợp lệ. Các lựa chọn hợp lệ: {', '.join(valid_categories)}."
                ))

        return list(value)
