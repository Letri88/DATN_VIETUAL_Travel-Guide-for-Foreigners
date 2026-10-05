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


class ProviderCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProviderServiceCategory
        fields = ['category', 'status', 'rejection_reason', 'requested_at']

class ProviderRegisterSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    password = serializers.CharField(required=True, write_only=True)
    business_name = serializers.CharField(required=True)
    verification_document = serializers.CharField(required=True)
    bank_code = serializers.CharField(required=True)
    bank_account_no = serializers.CharField(required=True)
    bank_account_holder = serializers.CharField(required=True)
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
        
    def validate_bank_account_no(self, value):
        if not value.isdigit():
            raise serializers.ValidationError(_("Bank account number must contain only digits."))
        if not (6 <= len(value) <= 19):
            raise serializers.ValidationError(_("Bank account number must be between 6 and 19 digits."))
        return value
        
    def validate_verification_document(self, value):
        if not value:
            return value
        import re
        pattern = r'^https?://drive\.google\.com/(?:file/d/|drive/folders/)[-\w]+'
        if not re.match(pattern, value):
            raise serializers.ValidationError(_("Vui lòng cung cấp link Google Drive hợp lệ (phải chứa /file/d/ hoặc /drive/folders/)."))
        return value

    def validate_bank_account_no(self, value):
        if not value.isdigit():
            raise serializers.ValidationError(_("Số tài khoản ngân hàng chỉ được chứa các chữ số."))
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


class ProviderCategorySerializer(serializers.ModelSerializer):
    class Meta:
        model = ProviderServiceCategory
        fields = ['category', 'status', 'rejection_reason', 'requested_at']

class ProviderRegisterSerializer(serializers.Serializer):
    email = serializers.EmailField(required=True)
    password = serializers.CharField(required=True, write_only=True)
    business_name = serializers.CharField(required=True)
    verification_document = serializers.CharField(required=True)
    bank_code = serializers.CharField(required=True)
    bank_account_no = serializers.CharField(required=True)
    bank_account_holder = serializers.CharField(required=True)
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
        
    def validate_bank_account_no(self, value):
        if not value.isdigit():
            raise serializers.ValidationError(_("Bank account number must contain only digits."))
        if not (6 <= len(value) <= 19):
            raise serializers.ValidationError(_("Bank account number must be between 6 and 19 digits."))
        return value
        
    def validate_verification_document(self, value):
        if not value.startswith('http') and 'drive.google.com' not in value:
            raise serializers.ValidationError(_("Vui lòng cung cấp link Google Drive hợp lệ."))
        return value

    def validate_categories(self, value):
        if not value:
            raise serializers.ValidationError(_("At least one category is required."))
        
        valid_categories = [choice[0] for choice in ServiceCategoryEnum.choices]
        unique_categories = set(value)
        
        if len(unique_categories) != len(value):
            raise serializers.ValidationError(_("Categories array contains duplicates."))
            
        for category in unique_categories:
            if category not in valid_categories:
                raise serializers.ValidationError(_(f"Invalid category: {category}. Valid options: {', '.join(valid_categories)}"))
        
        return list(unique_categories)


class ProviderProfileSerializer(serializers.ModelSerializer):
    categories = serializers.SerializerMethodField()
    
    class Meta:
        model = ProviderProfile
        fields = [
            'business_name', 'verification_document', 
            'bank_code', 'bank_account_no', 'bank_account_holder',
            'categories'
        ]
        
    def get_categories(self, obj):
        categories = obj.service_categories.all()
        return ProviderCategorySerializer(categories, many=True).data

class ProviderProfileUpdateSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProviderProfile
        fields = [
            'business_name', 'verification_document', 
            'bank_code', 'bank_account_no', 'bank_account_holder'
        ]
        
class ProviderCategoryAddSerializer(serializers.Serializer):
    categories = serializers.ListField(
        child=serializers.CharField(),
        allow_empty=False,
        required=True
    )
    
    def validate_categories(self, value):
        valid_categories = [choice[0] for choice in ServiceCategoryEnum.choices]
        unique_categories = set(value)
        if len(unique_categories) != len(value):
            raise serializers.ValidationError(_("Categories array contains duplicates."))
        for category in unique_categories:
            if category not in valid_categories:
                raise serializers.ValidationError(_(f"Invalid category: {category}"))
        return list(unique_categories)
