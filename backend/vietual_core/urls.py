"""
URL Configuration for Vietual project.
"""
from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView, SpectacularRedocView
from apps.users.views import (
    ForeignerRegisterView,
    VerifyEmailView,
    ResendVerificationView,
    UnifiedLoginView,
    SafeTokenRefreshView,
    ForgotPasswordView,
    ResetPasswordView,
    GoogleLoginView,
    FacebookLoginView,
    ForeignerProfileDetailView,
    ProviderRegisterView,
    ProviderProfileView,
    ProviderCategoryView,
)

urlpatterns = [
    # Admin Interface
    path('admin/', admin.site.urls),

    # API Documentation (Swagger / OpenAPI 3.0)
    path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
    path('api/docs/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
    path('api/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),

    # Direct Auth Endpoints
    path('api/auth/register/', ForeignerRegisterView.as_view(), name='auth_register'),
    path('api/auth/verify-email/', VerifyEmailView.as_view(), name='auth_verify_email'),
    path('api/auth/resend-verification/', ResendVerificationView.as_view(), name='auth_resend_verification'),
    path('api/auth/login/', UnifiedLoginView.as_view(), name='auth_login'),
    path('api/auth/token/refresh/', SafeTokenRefreshView.as_view(), name='token_refresh'),
    path('api/auth/forgot-password/', ForgotPasswordView.as_view(), name='auth_forgot_password'),
    path('api/auth/reset-password/', ResetPasswordView.as_view(), name='auth_reset_password'),
    path('api/auth/register/provider/', ProviderRegisterView.as_view(), name='provider_register'),
    path('api/provider/profile/', ProviderProfileView.as_view(), name='provider_profile'),
    path('api/provider/categories/', ProviderCategoryView.as_view(), name='provider_categories'),
    
    # OAuth Endpoints (POST /api/auth/google/ & POST /api/auth/facebook/)
    path('api/auth/google/', GoogleLoginView.as_view(), name='auth_google'),
    path('api/auth/facebook/', FacebookLoginView.as_view(), name='auth_facebook'),
    path('api/auth/social/google/', GoogleLoginView.as_view(), name='auth_google_alias'),
    path('api/auth/social/facebook/', FacebookLoginView.as_view(), name='auth_facebook_alias'),

    # Foreigner Profile CRUD (Chuc nang #2)
    path('api/auth/profile/', ForeignerProfileDetailView.as_view(), name='auth_foreigner_profile'),

    # AI Chatbot Endpoints (POST /api/chat/ & GET /api/chat/history/)
    path('api/chat/', include('apps.chatbot.urls')),

    # Admin Panel Endpoints
    path('api/admin/', include('apps.admin_panel.urls')),
    path('api/common/', include('apps.common.urls')),

    # Service Endpoints (Chuc nang #17 CRUD dich vu Provider)
    path('api/', include('apps.services.urls')),

    # Interactions & Booking Endpoints (Chuc nang #8 Dat Tour & Thanh toan VietQR)
    path('api/', include('apps.interactions.urls')),

    # Business App Endpoints
    path('api/v1/core/', include('apps.core.urls')),
    path('api/v1/users/', include('apps.users.urls')),
    path('api/v1/handbook/', include('apps.handbook.urls')),
    path('api/v1/videos/', include('apps.videos.urls')),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
    urlpatterns += static(settings.STATIC_URL, document_root=settings.STATIC_ROOT)

