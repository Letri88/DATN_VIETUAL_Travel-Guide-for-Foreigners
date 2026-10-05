from django.urls import path
from .views import (
    ProviderRegisterView, ProviderProfileView, ProviderCategoryView,
    ForeignerRegisterView,
    VerifyEmailView,
    ResendVerificationView,
    UnifiedLoginView,
    GoogleLoginView,
    FacebookLoginView,
    UserProfileView,
    ForeignerProfileDetailView,
)

app_name = 'users'

urlpatterns = [
    path('auth/register/provider/', ProviderRegisterView.as_view(), name='provider_register'),
    path('provider/profile/', ProviderProfileView.as_view(), name='provider_profile'),
    path('provider/categories/', ProviderCategoryView.as_view(), name='provider_categories'),
    # Auth endpoints
    path('register/', ForeignerRegisterView.as_view(), name='register'),
    path('verify-email/', VerifyEmailView.as_view(), name='verify_email'),
    path('resend-verification/', ResendVerificationView.as_view(), name='resend_verification'),
    path('login/', UnifiedLoginView.as_view(), name='login'),

    # Foreigner Profile CRUD (Chuc nang #2)
    path('profile/', ForeignerProfileDetailView.as_view(), name='foreigner_profile'),

    # Legacy user profile (account settings - username, avatar, language)
    path('account/', UserProfileView.as_view(), name='user_account'),

    # OAuth Endpoints
    path('google/', GoogleLoginView.as_view(), name='google_auth'),
    path('facebook/', FacebookLoginView.as_view(), name='facebook_auth'),
    path('social/google/', GoogleLoginView.as_view(), name='google_login_legacy'),
    path('social/facebook/', FacebookLoginView.as_view(), name='facebook_login_legacy'),
]