from django.utils.translation import gettext as _, gettext_lazy
import re
"""
API Views cho phân hệ người dùng (Users): Đăng ký, kích hoạt email, đăng nhập,
đăng nhập mạng xã hội OAuth (Google & Facebook), quản lý thông tin tài khoản.
"""
import requests
from django.conf import settings
from django.contrib.auth import authenticate
from django.db import transaction
from django.utils import timezone
from django.core.mail import send_mail

from rest_framework import status
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.throttling import AnonRateThrottle
from rest_framework_simplejwt.exceptions import TokenError
from rest_framework_simplejwt.tokens import RefreshToken

from google.oauth2 import id_token
from google.auth.transport import requests as google_requests

from .models import (
    User,
    UserRole,
    AuthProvider,
    ForeignerProfile,
    EmailVerificationToken,
    PasswordResetToken,
    ProviderProfile,
    ProviderServiceCategory,
    VerificationStatusEnum,
)
from .serializers import (
    ProviderRegisterSerializer, ProviderProfileSerializer, ProviderProfileUpdateSerializer, ProviderCategoryAddSerializer,
    ProviderCategorySerializer,
    UserSerializer,
    UserProfileUpdateSerializer,
    ForeignerRegisterSerializer,
    VerifyEmailSerializer,
    ResendVerificationSerializer,
    UnifiedLoginSerializer,
    GoogleAuthSerializer,
    FacebookAuthSerializer,
    ForeignerProfileSerializer,
    ForeignerProfileUpdateSerializer,
)


class RegisterRateThrottle(AnonRateThrottle):
    rate = '3/minute'


class LoginRateThrottle(AnonRateThrottle):
    rate = '10/minute'


class ResendRateThrottle(AnonRateThrottle):
    rate = '2/minute'


def get_tokens_for_user(user):
    """Tạo JWT access và refresh tokens cho người dùng."""
    refresh = RefreshToken.for_user(user)
    refresh['role'] = user.role
    refresh['email'] = user.email
    refresh['username'] = user.username
    refresh['auth_provider'] = user.auth_provider
    return {
        'refresh': str(refresh),
        'access': str(refresh.access_token),
    }


def send_verification_email_to_user(user, verification_token, request=None):
    """Gửi email xác thực kèm link token cho người dùng mới đăng ký."""
    frontend_base = getattr(settings, 'FRONTEND_URL', 'http://localhost:5173')
    verify_url = f"{frontend_base}/verify-email?token={verification_token.token}"
    
    subject = "[Vietual] Kích hoạt tài khoản của bạn / Activate your Vietual account"
    message = (
        f"Xin chào {user.username},\n\n"
        f"Cảm ơn bạn đã đăng ký tài khoản tại Vietual.\n"
        f"Vui lòng nhấn vào liên kết dưới đây để kích hoạt tài khoản của bạn:\n{verify_url}\n\n"
        f"Liên kết này sẽ hết hạn trong vòng 24 giờ.\n\n"
        f"Trân trọng,\nĐội ngũ Vietual"
    )
    html_message = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <style>
            body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; }}
            .container {{ max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1); }}
            .header {{ background: linear-gradient(135deg, #1e293b, #0f172a); padding: 32px 24px; text-align: center; }}
            .logo-text {{ font-size: 28px; font-weight: 800; color: #ffffff; letter-spacing: -0.5px; }}
            .logo-accent {{ color: #e11d48; }}
            .content {{ padding: 32px 24px; color: #334155; line-height: 1.6; }}
            .btn-verify {{ display: inline-block; background-color: #e11d48; color: #ffffff !important; font-weight: 600; text-decoration: none; padding: 14px 32px; border-radius: 12px; margin: 24px 0; font-size: 16px; }}
            .footer {{ background-color: #f1f5f9; padding: 20px; text-align: center; font-size: 13px; color: #64748b; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <div class="logo-text">VIET<span class="logo-accent">UAL</span></div>
                <div style="color: #94a3b8; font-size: 14px; margin-top: 4px;">Come Viet. Get Viet.</div>
            </div>
            <div class="content">
                <h2 style="color: #0f172a; margin-top: 0;">Kích hoạt tài khoản Vietual</h2>
                <p>Xin chào <strong>{user.username}</strong>,</p>
                <p>Cảm ơn bạn đã tham gia cộng đồng Vietual - Cẩm nang số dành riêng cho bạn tại Việt Nam. Vui lòng bấm vào nút bên dưới để xác thực địa chỉ email và hoàn tất đăng ký:</p>
                <div style="text-align: center;">
                    <a href="{verify_url}" class="btn-verify" target="_blank">Xác nhận tài khoản / Verify Account</a>
                </div>
                <p style="font-size: 14px; color: #64748b;">Nếu nút phía trên không hoạt động, bạn có thể sao chép liên kết này vào trình duyệt:<br>
                <a href="{verify_url}" style="color: #e11d48; word-break: break-all;">{verify_url}</a></p>
                <p style="font-size: 13px; color: #94a3b8;">Liên kết có hiệu lực trong 24 giờ. Nếu bạn không yêu cầu đăng ký tài khoản này, vui lòng bỏ qua email.</p>
            </div>
            <div class="footer">
                &copy; {timezone.now().year} Vietual. All rights reserved.
            </div>
        </div>
    </body>
    </html>
    """
    
    send_mail(
        subject=subject,
        message=message,
        from_email=getattr(settings, 'DEFAULT_FROM_EMAIL', 'noreply@vietual.com'),
        recipient_list=[user.email],
        html_message=html_message,
        fail_silently=False,
    )


class ForeignerRegisterView(APIView):
    """
    Đăng ký tài khoản Foreigner qua Email & Password.
    """
    permission_classes = [AllowAny]
    throttle_classes = [RegisterRateThrottle]

    @transaction.atomic
    def post(self, request):
        serializer = ForeignerRegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        user = serializer.save()
        verification_token = EmailVerificationToken.objects.create(user=user)

        email_sent = True
        try:
            send_verification_email_to_user(user, verification_token, request)
        except Exception as e:
            print(f"[ERROR] Failed to send verification email to {user.email}: {e}")
            email_sent = False

        return Response({
            "status": "success",
            "message": _("Registration successful! Please check your email to activate your account."),
            "data": {
                "user_id": str(user.id),
                "email": user.email,
                "username": user.username,
                "preferred_language": user.preferred_language,
                "is_active": user.is_active,
                "email_sent": email_sent
            }
        }, status=status.HTTP_201_CREATED)


class VerifyEmailView(APIView):
    """
    Xác thực token kích hoạt tài khoản người dùng từ email.
    """
    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request):
        serializer = VerifyEmailSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        token_str = serializer.validated_data['token']
        try:
            verification_token = EmailVerificationToken.objects.select_for_update().select_related('user').get(token=token_str)
        except EmailVerificationToken.DoesNotExist:
            return Response({
                "status": "error",
                "message": _("Invalid or non-existent verification code.")
            }, status=status.HTTP_400_BAD_REQUEST)

        if verification_token.user.is_locked_by_admin:
            return Response({
                "status": "error",
                "code": "ACCOUNT_LOCKED",
                "message": _("Your account has been locked by administrator. Please contact support.")
            }, status=status.HTTP_403_FORBIDDEN)

        if verification_token.is_used:
            if verification_token.user.is_active:
                tokens = get_tokens_for_user(verification_token.user)
                return Response({
                    "status": "success",
                    "message": _("Your account has been successfully activated!"),
                    "access_token": tokens['access'],
                    "refresh_token": tokens['refresh'],
                    "tokens": tokens,
                    "data": {
                        "user": UserSerializer(verification_token.user).data,
                        "tokens": tokens
                    }
                }, status=status.HTTP_200_OK)
            return Response({
                "status": "error",
                "message": _("This verification code has already been used.")
            }, status=status.HTTP_400_BAD_REQUEST)

        if verification_token.is_expired:
            return Response({
                "status": "error",
                "message": _("Verification code has expired. Please request a new verification email.")
            }, status=status.HTTP_400_BAD_REQUEST)

        verification_token.is_used = True
        verification_token.save(update_fields=['is_used'])

        user = verification_token.user
        user.is_active = True
        user.save(update_fields=['is_active'])

        tokens = get_tokens_for_user(user)

        return Response({
            "status": "success",
            "message": _("Account activated successfully!"),
            "access_token": tokens['access'],
            "refresh_token": tokens['refresh'],
            "tokens": tokens,
            "data": {
                "user": UserSerializer(user).data,
                "tokens": tokens
            }
        }, status=status.HTTP_200_OK)


class ResendVerificationEmailView(APIView):
    """
    Gửi lại email kích hoạt cho tài khoản chưa kích hoạt.
    """
    permission_classes = [AllowAny]
    throttle_classes = [ResendRateThrottle]

    def post(self, request):
        serializer = ResendVerificationSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        email = serializer.validated_data['email'].strip().lower()
        user = User.objects.filter(email__iexact=email).first()

        if not user:
            return Response({
                "status": "error",
                "message": _("Account not found with this email.")
            }, status=status.HTTP_404_NOT_FOUND)

        if user.is_locked_by_admin:
            return Response({
                "status": "error",
                "code": "ACCOUNT_LOCKED",
                "message": _("Your account has been locked by administrator. Please contact support.")
            }, status=status.HTTP_403_FORBIDDEN)

        if user.is_active:
            return Response({
                "status": "error",
                "message": _("This account has already been activated. You can log in directly.")
            }, status=status.HTTP_400_BAD_REQUEST)

        if (
            user.role != UserRole.FOREIGNER
            or user.auth_provider != AuthProvider.EMAIL
            or user.verification_tokens.filter(is_used=True).exists()
        ):
            return Response({
                "status": "error",
                "code": "ACCOUNT_LOCKED",
                "message": _("Your account has been locked or cannot be activated via email. Please contact administrator.")
            }, status=status.HTTP_403_FORBIDDEN)

        verification_token = EmailVerificationToken.objects.create(user=user)
        try:
            send_verification_email_to_user(user, verification_token, request)
        except Exception as e:
            print(f"[ERROR] Resend verification email failed: {e}")
            return Response({
                "status": "error",
                "message": _("Unable to send email at this time. Please try again shortly.")
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

        return Response({
            "status": "success",
            "message": _("Verification email has been resent successfully. Please check your inbox.")
        }, status=status.HTTP_200_OK)


class UnifiedLoginView(APIView):
    """
    Đăng nhập truyền thống bằng Email hoặc Username kèm Mật khẩu.
    """
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    def post(self, request):
        serializer = UnifiedLoginSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        identifier = serializer.validated_data['identifier']
        password = serializer.validated_data['password']

        if '@' in identifier:
            user_obj = User.objects.filter(email__iexact=identifier).first()
        else:
            user_obj = User.objects.filter(username__iexact=identifier).first()

        if not user_obj or not user_obj.check_password(password):
            return Response({
                "status": "error",
                "message": _("Invalid login credentials.")
            }, status=status.HTTP_401_UNAUTHORIZED)

        if not user_obj.is_active:
            if (
                user_obj.is_locked_by_admin
                or user_obj.role != UserRole.FOREIGNER
                or user_obj.auth_provider != AuthProvider.EMAIL
                or user_obj.verification_tokens.filter(is_used=True).exists()
            ):
                return Response({
                    "status": "error",
                    "code": "ACCOUNT_LOCKED",
                    "message": _("Your account has been locked by administrator. Please contact support.")
                }, status=status.HTTP_403_FORBIDDEN)
            return Response({
                "status": "error",
                "code": "ACCOUNT_INACTIVE",
                "message": _("Account is not activated. Please check your email or request a new code.")
            }, status=status.HTTP_403_FORBIDDEN)

        user = user_obj

        tokens = get_tokens_for_user(user)

        categories_data = None
        if user.role == UserRole.PROVIDER and hasattr(user, 'provider_profile'):
            categories_data = ProviderCategorySerializer(
                user.provider_profile.service_categories.all().order_by('-requested_at'),
                many=True
            ).data

        resp_data = {
            "status": "success",
            "message": _("Login successful!"),
            "role": user.role,
            "access_token": tokens['access'],
            "refresh_token": tokens['refresh'],
            "tokens": tokens,
            "data": {
                "user": UserSerializer(user).data,
                "role": user.role,
                "tokens": tokens
            }
        }
        if categories_data is not None:
            resp_data["categories"] = categories_data
            resp_data["data"]["categories"] = categories_data

        return Response(resp_data, status=status.HTTP_200_OK)


class GoogleLoginView(APIView):
    """
    Đăng nhập bằng Google Sign-In SDK (POST /api/auth/google/).
    Xác thực Google id_token, trích xuất email & tên, tự động liên kết / tạo mới tài khoản Foreigner.
    """
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    @transaction.atomic
    def post(self, request):
        token_str = request.data.get('id_token') or request.data.get('token') or request.data.get('credential') or request.data.get('access_token')

        if token_str:
            client_id = getattr(settings, 'GOOGLE_CLIENT_ID', None)
            try:
                id_info = id_token.verify_oauth2_token(
                    token_str,
                    google_requests.Request(),
                    audience=client_id if client_id else None
                )
            except Exception:
                return Response({
                    "status": "error",
                    "message": _("Google login token is invalid or expired.")
                }, status=status.HTTP_400_BAD_REQUEST)

            email = id_info.get('email')
            name = id_info.get('name') or id_info.get('given_name') or ''
            provider_uid = id_info.get('sub')
        else:
            return Response({
                "status": "error",
                "message": _("Please provide id_token from Google Sign-In.")
            }, status=status.HTTP_400_BAD_REQUEST)

        # Trường hợp Google không trả về email
        if not email or not email.strip():
            return Response({
                "status": "error",
                "message": _("Unable to retrieve email from this account, please register with email.")
            }, status=status.HTTP_400_BAD_REQUEST)

        email = email.strip().lower()
        user = User.objects.filter(email__iexact=email).first()

        if user:
            # Không cho phép đăng nhập vào tài khoản đã bị khóa (is_active=False)
            if not user.is_active:
                return Response({
                    "status": "error",
                    "code": "ACCOUNT_INACTIVE",
                    "message": _("Your account has been blocked or is not activated. Please contact administrator.")
                }, status=status.HTTP_403_FORBIDDEN)

            # Nếu email đã tồn tại với auth_provider='email' -> gộp tài khoản
            update_fields = []
            if user.auth_provider == AuthProvider.EMAIL or not user.provider_uid:
                user.auth_provider = AuthProvider.GOOGLE
                user.provider_uid = provider_uid
                update_fields.extend(['auth_provider', 'provider_uid'])
            elif user.auth_provider == AuthProvider.GOOGLE and not user.provider_uid:
                user.provider_uid = provider_uid
                update_fields.append('provider_uid')

            if update_fields:
                user.save(update_fields=update_fields)

            # Cập nhật họ tên trong profile nếu chưa có
            if hasattr(user, 'foreigner_profile') and not user.foreigner_profile.full_name and name:
                user.foreigner_profile.full_name = name
                user.foreigner_profile.save(update_fields=['full_name'])
        else:
            # Tạo User mới: role='foreigner', password=None, password_hash=None, is_active=True
            username_base = email.split('@')[0]
            candidate_username = username_base
            counter = 1
            while User.objects.filter(username__iexact=candidate_username).exists():
                candidate_username = f"{username_base}_{counter}"
                counter += 1

            user = User.objects.create(
                username=candidate_username,
                email=email,
                auth_provider=AuthProvider.GOOGLE,
                provider_uid=provider_uid,
                role=UserRole.FOREIGNER,
                password=None,
                password_hash=None,
                is_active=True,
                preferred_language='en'
            )
            user.set_unusable_password()
            user.save()

            ForeignerProfile.objects.create(
                user=user,
                full_name=name or candidate_username
            )

        tokens = get_tokens_for_user(user)
        return Response({
            "status": "success",
            "message": _("Google login successful!"),
            "access_token": tokens['access'],
            "refresh_token": tokens['refresh'],
            "tokens": tokens,
            "data": {
                "user": UserSerializer(user).data,
                "tokens": tokens
            }
        }, status=status.HTTP_200_OK)


class FacebookLoginView(APIView):
    """
    Đăng nhập bằng Facebook Login SDK (POST /api/auth/facebook/).
    Xác thực Facebook access_token qua Graph API, trích xuất email & tên, tự động liên kết / tạo mới.
    """
    permission_classes = [AllowAny]
    throttle_classes = [LoginRateThrottle]

    @transaction.atomic
    def post(self, request):
        access_token_str = request.data.get('access_token') or request.data.get('token')

        if access_token_str:
            try:
                fb_resp = requests.get(
                    'https://graph.facebook.com/me',
                    params={
                        'fields': 'id,name,email',
                        'access_token': access_token_str
                    },
                    timeout=8
                )
                if fb_resp.status_code != 200:
                    return Response({
                        "status": "error",
                        "message": _("Facebook authentication failed. Token is invalid or expired.")
                    }, status=status.HTTP_400_BAD_REQUEST)
                fb_data = fb_resp.json()
            except Exception:
                return Response({
                    "status": "error",
                    "message": _("Unable to connect to Facebook servers. Please try again later.")
                }, status=status.HTTP_503_SERVICE_UNAVAILABLE)

            email = fb_data.get('email')
            name = fb_data.get('name', '')
            provider_uid = str(fb_data.get('id', ''))
        else:
            return Response({
                "status": "error",
                "message": _("Please provide access_token from Facebook Login.")
            }, status=status.HTTP_400_BAD_REQUEST)

        # Facebook không có email public
        if not email or not email.strip():
            return Response({
                "status": "error",
                "message": _("Unable to retrieve email from this account, please register with email.")
            }, status=status.HTTP_400_BAD_REQUEST)

        email = email.strip().lower()
        user = User.objects.filter(email__iexact=email).first()

        if user:
            # Không cho phép đăng nhập vào tài khoản đã bị khóa (is_active=False)
            if not user.is_active:
                return Response({
                    "status": "error",
                    "code": "ACCOUNT_INACTIVE",
                    "message": _("Your account has been blocked or is not activated. Please contact administrator.")
                }, status=status.HTTP_403_FORBIDDEN)

            # Gộp tài khoản nếu tồn tại với email/password
            update_fields = []
            if user.auth_provider == AuthProvider.EMAIL or not user.provider_uid:
                user.auth_provider = AuthProvider.FACEBOOK
                user.provider_uid = provider_uid
                update_fields.extend(['auth_provider', 'provider_uid'])
            elif user.auth_provider == AuthProvider.FACEBOOK and not user.provider_uid:
                user.provider_uid = provider_uid
                update_fields.append('provider_uid')

            if update_fields:
                user.save(update_fields=update_fields)

            if hasattr(user, 'foreigner_profile') and not user.foreigner_profile.full_name and name:
                user.foreigner_profile.full_name = name
                user.foreigner_profile.save(update_fields=['full_name'])
        else:
            # Tạo User mới với auth_provider='facebook', role='foreigner'
            username_base = name.replace(' ', '_').lower() if name else email.split('@')[0]
            candidate_username = re.sub(r'[^a-zA-Z0-9_]', '', username_base) or 'fb_user'
            counter = 1
            while User.objects.filter(username__iexact=candidate_username).exists():
                candidate_username = f"{username_base}_{counter}"
                counter += 1

            user = User.objects.create(
                username=candidate_username,
                email=email,
                auth_provider=AuthProvider.FACEBOOK,
                provider_uid=provider_uid,
                role=UserRole.FOREIGNER,
                password=None,
                password_hash=None,
                is_active=True,
                preferred_language='en'
            )
            user.set_unusable_password()
            user.save()

            ForeignerProfile.objects.create(
                user=user,
                full_name=name or candidate_username
            )

        tokens = get_tokens_for_user(user)
        return Response({
            "status": "success",
            "message": _("Facebook login successful!"),
            "access_token": tokens['access'],
            "refresh_token": tokens['refresh'],
            "tokens": tokens,
            "data": {
                "user": UserSerializer(user).data,
                "tokens": tokens
            }
        }, status=status.HTTP_200_OK)


class UserProfileView(APIView):
    """
    Truy xuất và cập nhật thông tin hồ sơ của người dùng hiện tại.
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        return Response({
            "status": "success",
            "data": UserSerializer(request.user).data
        }, status=status.HTTP_200_OK)

    def put(self, request):
        serializer = UserProfileUpdateSerializer(request.user, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        user = serializer.save()
        return Response({
            "status": "success",
            "message": _("Profile updated successfully!"),
            "data": UserSerializer(user).data
        }, status=status.HTTP_200_OK)


ResendVerificationView = ResendVerificationEmailView


# =============================================================================
# FOREIGNER PROFILE CRUD (Chức năng #2 - GET & PATCH /api/profile/)
# =============================================================================

class ForeignerProfileDetailView(APIView):
    """
    API quản lý hồ sơ cá nhân Foreigner.

    GET  /api/profile/ — Trả về hồ sơ hiện tại của user đang đăng nhập.
    PATCH /api/profile/ — Cập nhật một phần hồ sơ (partial update).

    Ràng buộc bảo mật & Tối thiểu hoá dữ liệu cá nhân:
    - Endpoint KHÔNG nhận user_id từ client; luôn lấy theo JWT hiện tại
      → không thể truy cập/sửa hồ sơ của người khác dù cố thay đổi request.
    - Đã loại bỏ hoàn toàn passport_no và personal_data_consent theo nguyên tắc tối thiểu hoá dữ liệu cá nhân.
    - visa_expiry_date nếu có → phải >= hôm nay.
    """
    permission_classes = [IsAuthenticated]

    def _get_or_create_profile(self, user):
        """Lấy hoặc tạo ForeignerProfile cho user. Không bao giờ raise 404."""
        profile, _ = ForeignerProfile.objects.get_or_create(user=user)
        return profile

    def get(self, request):
        """
        GET /api/profile/
        Trả về hồ sơ hiện tại, kể cả khi rỗng (chưa từng cập nhật).
        Response 200: { status, data: { full_name, nationality,
                        visa_expiry_date, preferred_language } }
        """
        profile = self._get_or_create_profile(request.user)
        serializer = ForeignerProfileSerializer(profile)
        return Response({
            "status": "success",
            "data": serializer.data
        }, status=status.HTTP_200_OK)

    def patch(self, request):
        """
        PATCH /api/profile/
        Cập nhật hồ sơ. Chỉ các trường được gửi mới bị thay đổi (partial=True).
        Response 200: { status, message, data: { ... } }
        Response 400: { status, errors: { field: [msg] } }
        """
        profile = self._get_or_create_profile(request.user)
        serializer = ForeignerProfileUpdateSerializer(
            profile,
            data=request.data,
            partial=True
        )
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors
            }, status=status.HTTP_400_BAD_REQUEST)

        serializer.save()

        # Tự động kiểm tra và tạo nhắc nhở hạn Visa ngay nếu hạn Visa nằm trong ngưỡng 30 ngày (Chức năng #14)
        if 'visa_expiry_date' in request.data:
            try:
                from apps.interactions.tasks import send_visa_expiry_reminders
                send_visa_expiry_reminders(user_id=request.user.id)
            except Exception:
                pass

        # Đọc lại hồ sơ đã lưu bằng serializer READ (không có extra_kwargs write-only)
        read_serializer = ForeignerProfileSerializer(profile)
        return Response({
            "status": "success",
            "message": _("Profile updated successfully!"),
            "data": read_serializer.data
        }, status=status.HTTP_200_OK)

class ProviderRegisterView(APIView):
    """
    POST /api/auth/register/provider/
    
    Đăng ký tài khoản Nhà cung cấp (Provider):
    - Khai báo thông tin kinh doanh, nộp giấy tờ xác minh, thông tin tài khoản ngân hàng.
    - Chọn một hoặc nhiều loại hình dịch vụ muốn đăng ký cung cấp (tối thiểu 1).
    - Mỗi loại hình được tạo thành 1 bản ghi ProviderServiceCategory riêng với status='pending'.
    
    LƯU Ý KIẾN TRÚC QUAN TRỌNG:
    Không tồn tại khái niệm "Provider được duyệt" ở mức tổng thể, chỉ có "category cụ thể của Provider này đã được duyệt".
    Mọi logic kiểm tra quyền sau này phải luôn gắn với 1 category cụ thể, không được rút gọn thành kiểm tra chung chung.
    """
    permission_classes = [AllowAny]

    def post(self, request):
        serializer = ProviderRegisterSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        email = serializer.validated_data['email']
        password = serializer.validated_data['password']
        business_name = serializer.validated_data['business_name']
        verification_document = serializer.validated_data['verification_document']
        bank_code = serializer.validated_data['bank_code']
        bank_account_no = serializer.validated_data['bank_account_no']
        bank_account_holder = serializer.validated_data['bank_account_holder']
        categories = serializer.validated_data['categories']

        try:
            with transaction.atomic():
                if User.objects.filter(email__iexact=email).exists():
                    return Response(
                        {"error": "Email is already registered."},
                        status=status.HTTP_400_BAD_REQUEST
                    )

                base_username = email.split('@')[0]
                username = f"{base_username}_provider"
                counter = 1
                while User.objects.filter(username__iexact=username).exists():
                    username = f"{base_username}_provider_{counter}"
                    counter += 1

                user = User.objects.create_user(
                    username=username,
                    email=email,
                    password=password,
                    role=UserRole.PROVIDER,
                    is_active=True
                )

                profile = ProviderProfile.objects.create(
                    user=user,
                    business_name=business_name,
                    verification_document=verification_document,
                    bank_code=bank_code,
                    bank_account_no=bank_account_no,
                    bank_account_holder=bank_account_holder
                )

                category_responses = []
                for cat in categories:
                    psc = ProviderServiceCategory.objects.create(
                        provider=profile,
                        category=cat,
                        status=VerificationStatusEnum.PENDING
                    )
                    category_responses.append({
                        "category": psc.category,
                        "status": psc.status
                    })

            return Response({
                "user_id": user.id,
                "email": user.email,
                "categories": category_responses
            }, status=status.HTTP_201_CREATED)

        except Exception as e:
            return Response({"error": str(e)}, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

class ProviderProfileView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != UserRole.PROVIDER:
            return Response({"error": "Unauthorized"}, status=status.HTTP_403_FORBIDDEN)
        
        try:
            profile = request.user.provider_profile
            serializer = ProviderProfileSerializer(profile)
            return Response(serializer.data, status=status.HTTP_200_OK)
        except ProviderProfile.DoesNotExist:
            return Response({"error": "Profile not found"}, status=status.HTTP_404_NOT_FOUND)

    def patch(self, request):
        if request.user.role != UserRole.PROVIDER:
            return Response({"error": "Unauthorized"}, status=status.HTTP_403_FORBIDDEN)
            
        try:
            profile = request.user.provider_profile
            serializer = ProviderProfileUpdateSerializer(profile, data=request.data, partial=True)
            if serializer.is_valid():
                serializer.save()
                if 'phone_number' in request.data:
                    request.user.phone_number = str(request.data['phone_number']).strip()
                    request.user.save(update_fields=['phone_number'])
                return Response(ProviderProfileSerializer(profile).data, status=status.HTTP_200_OK)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        except ProviderProfile.DoesNotExist:
            return Response({"error": "Profile not found"}, status=status.HTTP_404_NOT_FOUND)

class ProviderCategoryView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        if request.user.role != UserRole.PROVIDER:
            return Response({"error": "Unauthorized"}, status=status.HTTP_403_FORBIDDEN)
        try:
            profile = request.user.provider_profile
            # Only get the latest status for each category if there are multiple attempts
            # Or just return all of them. Usually, one category should appear once.
            categories = ProviderServiceCategory.objects.filter(provider=profile).order_by('-requested_at')
            
            # Remove duplicates by category name, keeping only the latest (since we ordered by -requested_at)
            seen = set()
            latest_categories = []
            for cat in categories:
                if cat.category not in seen:
                    seen.add(cat.category)
                    latest_categories.append(cat)
                    
            serializer = ProviderCategorySerializer(latest_categories, many=True)
            return Response(serializer.data, status=status.HTTP_200_OK)
        except ProviderProfile.DoesNotExist:
            return Response({"error": "Profile not found"}, status=status.HTTP_404_NOT_FOUND)

    def post(self, request):
        """
        POST /api/provider/categories/
        Bổ sung category mới hoặc nộp lại category đã bị reject trước đó.
        Chặn 400 nếu category gửi lên đang pending hoặc đã approved.
        """
        if request.user.role != UserRole.PROVIDER:
            return Response({"error": "Unauthorized"}, status=status.HTTP_403_FORBIDDEN)
            
        try:
            profile = request.user.provider_profile
        except ProviderProfile.DoesNotExist:
            return Response({"error": "Profile not found"}, status=status.HTTP_404_NOT_FOUND)

        serializer = ProviderCategoryAddSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        new_categories = serializer.validated_data['categories']

        # Kiem tra validation: khong cho phep gui trung category dang pending hoac da approved
        for cat in new_categories:
            existing = ProviderServiceCategory.objects.filter(
                provider=profile, 
                category=cat
            ).order_by('-requested_at').first()

            if existing:
                if existing.status == VerificationStatusEnum.PENDING:
                    return Response({
                        "error": f"Danh mục '{cat}' đang ở trạng thái chờ duyệt (pending). Không thể gửi yêu cầu trùng lặp."
                    }, status=status.HTTP_400_BAD_REQUEST)
                elif existing.status == VerificationStatusEnum.APPROVED:
                    return Response({
                        "error": f"Danh mục '{cat}' đã được phê duyệt (approved) trước đó."
                    }, status=status.HTTP_400_BAD_REQUEST)

        created_categories = []
        with transaction.atomic():
            for cat in new_categories:
                psc = ProviderServiceCategory.objects.create(
                    provider=profile,
                    category=cat,
                    status=VerificationStatusEnum.PENDING
                )
                created_categories.append({
                    "category": psc.category,
                    "status": psc.status
                })

        return Response({
            "added": created_categories,
            "categories": created_categories
        }, status=status.HTTP_201_CREATED)


class SafeTokenRefreshView(APIView):
    """
    POST /api/auth/token/refresh/
    Gia hạn Access Token từ Refresh Token, đồng thời từ chối nếu tài khoản đã bị khóa hoặc vô hiệu hóa.
    """
    permission_classes = [AllowAny]

    def post(self, request):
        refresh_str = request.data.get('refresh')
        if not refresh_str:
            return Response(
                {'detail': 'Thiếu refresh token.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            refresh_token = RefreshToken(refresh_str)
            user_id = refresh_token.payload.get('user_id')
            user = User.objects.filter(pk=user_id).first()
            if not user or not user.is_active or user.is_locked_by_admin:
                return Response(
                    {'detail': 'Tài khoản đã bị khóa hoặc chưa được kích hoạt. Vui lòng đăng nhập lại.'},
                    status=status.HTTP_401_UNAUTHORIZED,
                )

            access_token = str(refresh_token.access_token)
            return Response({'access': access_token}, status=status.HTTP_200_OK)
        except TokenError:
            return Response(
                {'detail': 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.'},
                status=status.HTTP_401_UNAUTHORIZED,
            )


def send_password_reset_email_to_user(user, reset_token):
    """Gửi email đặt lại mật khẩu chứa cả Link Token lẫn mã OTP 6 chữ số (hiệu lực 15 phút)."""
    frontend_base = getattr(settings, 'FRONTEND_URL', 'http://localhost:5173')
    reset_url = f"{frontend_base}/reset-password?token={reset_token.token}"
    subject = "[Vietual] Yêu cầu đặt lại mật khẩu / Password Reset Request"
    message = (
        f"Xin chào {user.username},\n\n"
        f"Chúng tôi nhận được yêu cầu đặt lại mật khẩu cho tài khoản Vietual của bạn.\n"
        f"- Mã OTP khôi phục (6 chữ số): {reset_token.otp_code}\n"
        f"- Hoặc nhấn vào liên kết sau để đặt lại mật khẩu ngay:\n{reset_url}\n\n"
        f"Mã OTP và liên kết có hiệu lực trong vòng 15 phút.\n"
        f"Nếu bạn không thực hiện yêu cầu này, hãy bỏ qua email.\n\n"
        f"Trân trọng,\nĐội ngũ Vietual"
    )
    html_message = f"""
    <!DOCTYPE html>
    <html>
    <head>
        <meta charset="utf-8">
        <style>
            body {{ font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; background-color: #f8fafc; margin: 0; padding: 0; }}
            .container {{ max-width: 600px; margin: 40px auto; background-color: #ffffff; border-radius: 16px; overflow: hidden; box-shadow: 0 4px 12px rgba(15, 23, 42, 0.08); }}
            .header {{ background: linear-gradient(135deg, #0f172a, #1e293b); padding: 28px 24px; text-align: center; }}
            .logo-text {{ font-size: 26px; font-weight: 800; color: #ffffff; }}
            .logo-accent {{ color: #01b3a7; }}
            .content {{ padding: 30px 24px; color: #334155; line-height: 1.6; }}
            .otp-box {{ margin: 18px auto; padding: 14px 24px; background-color: #f0f9ff; border: 2px dashed #0284c7; border-radius: 12px; text-align: center; font-size: 28px; font-weight: 800; letter-spacing: 6px; color: #0369a1; max-width: 240px; }}
            .btn-reset {{ display: inline-block; background-color: #0284c7; color: #ffffff !important; font-weight: 700; text-decoration: none; padding: 13px 28px; border-radius: 10px; margin: 18px 0; font-size: 15px; }}
            .footer {{ background-color: #f1f5f9; padding: 18px; text-align: center; font-size: 13px; color: #64748b; }}
        </style>
    </head>
    <body>
        <div class="container">
            <div class="header">
                <div class="logo-text">VIET<span class="logo-accent">UAL</span></div>
                <div style="color: #94a3b8; font-size: 13px; margin-top: 4px;">Password Recovery / Khôi phục mật khẩu</div>
            </div>
            <div class="content">
                <h2 style="color: #0f172a; margin-top: 0;">Đặt lại mật khẩu tài khoản</h2>
                <p>Xin chào <strong>{user.username}</strong>,</p>
                <p>Bạn có thể sử dụng mã OTP 6 chữ số bên dưới hoặc bấm trực tiếp vào nút để đặt lại mật khẩu (hiệu lực <strong>15 phút</strong>):</p>
                <div class="otp-box">{reset_token.otp_code}</div>
                <div style="text-align: center;">
                    <a href="{reset_url}" class="btn-reset" target="_blank">Đặt lại mật khẩu / Reset Password</a>
                </div>
                <p style="font-size: 13px; color: #64748b;">Liên kết trực tiếp: <a href="{reset_url}" style="color: #0284c7; word-break: break-all;">{reset_url}</a></p>
                <p style="font-size: 12.5px; color: #94a3b8;">Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.</p>
            </div>
            <div class="footer">&copy; {timezone.now().year} Vietual. All rights reserved.</div>
        </div>
    </body>
    </html>
    """
    send_mail(
        subject=subject,
        message=message,
        from_email=settings.DEFAULT_FROM_EMAIL,
        recipient_list=[user.email],
        html_message=html_message,
        fail_silently=False,
    )


class ForgotPasswordRateThrottle(AnonRateThrottle):
    scope = 'login'


class ForgotPasswordView(APIView):
    """
    POST /api/auth/forgot-password/
    Gửi link đặt lại mật khẩu + mã OTP 6 chữ số qua email cho tài khoản đăng ký bằng Email/Mật khẩu.
    """
    permission_classes = [AllowAny]
    throttle_classes = [ForgotPasswordRateThrottle]

    def post(self, request):
        email = (request.data.get('email') or '').strip().lower()
        if not email or '@' not in email:
            return Response(
                {'status': 'error', 'message': 'Vui lòng nhập địa chỉ email hợp lệ.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = User.objects.filter(email__iexact=email).first()
        if not user:
            # Trả về phản hồi an toàn để không làm lộ danh sách email đã đăng ký
            return Response(
                {
                    'status': 'success',
                    'message': 'Nếu email tồn tại trên hệ thống, liên kết và mã OTP đặt lại mật khẩu đã được gửi tới hộp thư của bạn.',
                },
                status=status.HTTP_200_OK,
            )

        if user.is_locked_by_admin:
            return Response(
                {'status': 'error', 'message': 'Tài khoản này đang bị khóa bởi Quản trị viên. Vui lòng liên hệ bộ phận hỗ trợ.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        if user.auth_provider != AuthProvider.EMAIL and not user.has_usable_password():
            return Response(
                {
                    'status': 'error',
                    'message': f'Tài khoản này đăng ký qua {user.get_auth_provider_display()}. Vui lòng đăng nhập trực tiếp bằng nút {user.get_auth_provider_display()}.',
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        with transaction.atomic():
            PasswordResetToken.objects.filter(user=user, is_used=False).update(is_used=True)
            reset_token = PasswordResetToken.objects.create(user=user)

        try:
            send_password_reset_email_to_user(user, reset_token)
        except Exception as exc:
            return Response(
                {'status': 'error', 'message': f'Không thể gửi email khôi phục lúc này: {exc}'},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

        return Response(
            {
                'status': 'success',
                'message': 'Đã gửi liên kết và mã OTP 6 chữ số đặt lại mật khẩu tới email của bạn (hiệu lực 15 phút).',
            },
            status=status.HTTP_200_OK,
        )


class ResetPasswordView(APIView):
    """
    POST /api/auth/reset-password/
    Đặt lại mật khẩu mới bằng Link Token hoặc cặp (Email + Mã OTP 6 chữ số).
    """
    permission_classes = [AllowAny]

    @transaction.atomic
    def post(self, request):
        token_str = (request.data.get('token') or '').strip()
        email = (request.data.get('email') or '').strip().lower()
        otp_code = (request.data.get('otp_code') or '').strip()
        new_password = request.data.get('new_password') or ''
        confirm_password = request.data.get('confirm_password') or ''

        if len(new_password) < 8:
            return Response(
                {'status': 'error', 'message': 'Mật khẩu mới phải có ít nhất 8 ký tự.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if confirm_password and new_password != confirm_password:
            return Response(
                {'status': 'error', 'message': 'Mật khẩu xác nhận không khớp.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        reset_obj = None
        if token_str:
            reset_obj = (
                PasswordResetToken.objects.select_for_update()
                .select_related('user')
                .filter(token=token_str)
                .first()
            )
            if not reset_obj:
                return Response(
                    {'status': 'error', 'message': 'Liên kết đặt lại mật khẩu không hợp lệ.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        elif email and otp_code:
            user = User.objects.filter(email__iexact=email).first()
            if not user:
                return Response(
                    {'status': 'error', 'message': 'Email hoặc mã OTP không chính xác.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            reset_obj = (
                PasswordResetToken.objects.select_for_update()
                .select_related('user')
                .filter(user=user, is_used=False)
                .order_by('-created_at')
                .first()
            )
            if not reset_obj:
                return Response(
                    {'status': 'error', 'message': 'Không tìm thấy yêu cầu đặt lại mật khẩu hợp lệ. Vui lòng gửi lại mã OTP mới.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if reset_obj.is_expired:
                return Response(
                    {'status': 'error', 'message': 'Mã OTP đã hết hạn (15 phút). Vui lòng yêu cầu gửi lại mã mới.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if reset_obj.attempts >= 5:
                reset_obj.is_used = True
                reset_obj.save(update_fields=['is_used'])
                return Response(
                    {'status': 'error', 'message': 'Bạn đã nhập sai OTP quá 5 lần. Vui lòng yêu cầu mã mới.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if reset_obj.otp_code != otp_code:
                reset_obj.attempts += 1
                if reset_obj.attempts >= 5:
                    reset_obj.is_used = True
                reset_obj.save(update_fields=['attempts', 'is_used'])
                return Response(
                    {'status': 'error', 'message': 'Mã OTP không chính xác. Vui lòng kiểm tra lại email.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            return Response(
                {'status': 'error', 'message': 'Vui lòng cung cấp liên kết token hoặc cặp Email + mã OTP 6 chữ số.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if reset_obj.is_used:
            return Response(
                {'status': 'error', 'message': 'Mã / liên kết đặt lại mật khẩu đã được sử dụng.'},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if reset_obj.is_expired:
            return Response(
                {'status': 'error', 'message': 'Liên kết / mã OTP đã hết hạn (15 phút). Vui lòng yêu cầu lại.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        user = reset_obj.user
        if user.is_locked_by_admin:
            return Response(
                {'status': 'error', 'message': 'Tài khoản này đang bị khóa bởi Quản trị viên.'},
                status=status.HTTP_403_FORBIDDEN,
            )

        user.set_password(new_password)
        user.save(update_fields=['password'])
        reset_obj.is_used = True
        reset_obj.save(update_fields=['is_used'])

        return Response(
            {
                'status': 'success',
                'message': 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập bằng mật khẩu mới ngay bây giờ.',
            },
            status=status.HTTP_200_OK,
        )
