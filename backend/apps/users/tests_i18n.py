from django.test import TestCase, RequestFactory, override_settings
from django.http import HttpResponse
from django.utils import translation
from rest_framework import status
from rest_framework.test import APIClient
from apps.users.models import User, UserRole, AuthProvider
from apps.users.views import RegisterRateThrottle
from apps.common.middleware import UserPreferredLanguageMiddleware
from apps.interactions.notification_templates import render_notification
import json


@override_settings(
    LANGUAGE_CODE='en',
    REST_FRAMEWORK={
        'DEFAULT_AUTHENTICATION_CLASSES': (
            'rest_framework_simplejwt.authentication.JWTAuthentication',
        ),
        'DEFAULT_THROTTLE_CLASSES': [],
        'DEFAULT_THROTTLE_RATES': {},
    }
)
class MultiLanguageI18nTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.factory = RequestFactory()
        self.middleware = UserPreferredLanguageMiddleware(lambda req: HttpResponse("OK"))

        # Bypass rate limiter for register tests
        self.orig_allow = RegisterRateThrottle.allow_request
        RegisterRateThrottle.allow_request = lambda s, req, v: True

        # Create test users with different preferred_language
        self.user_vi = User.objects.create_user(
            username='user_vi',
            email='user_vi@example.com',
            password='Password123',
            preferred_language='vi',
            is_active=True
        )
        self.user_ja = User.objects.create_user(
            username='user_ja',
            email='user_ja@example.com',
            password='Password123',
            preferred_language='ja',
            is_active=True
        )
        self.user_zh = User.objects.create_user(
            username='user_zh',
            email='user_zh@example.com',
            password='Password123',
            preferred_language='zh',
            is_active=True
        )
        self.user_ru = User.objects.create_user(
            username='user_ru',
            email='user_ru@example.com',
            password='Password123',
            preferred_language='ru',
            is_active=True
        )

    def tearDown(self):
        RegisterRateThrottle.allow_request = self.orig_allow

    def test_unauthenticated_fallback_to_english(self):
        """Unauthenticated requests without lang params must fallback to 'en'."""
        request = self.factory.get('/api/auth/register/')
        self.middleware(request)
        self.assertEqual(request.LANGUAGE_CODE, 'en')

    def test_unauthenticated_query_param_lang(self):
        """Unauthenticated request with ?lang=ko must activate 'ko'."""
        request = self.factory.get('/api/auth/register/?lang=ko')
        self.middleware(request)
        self.assertEqual(request.LANGUAGE_CODE, 'ko')

    def test_unauthenticated_accept_language_header(self):
        """Unauthenticated request with Accept-Language: ru must activate 'ru'."""
        request = self.factory.get('/api/auth/register/', HTTP_ACCEPT_LANGUAGE='ru,en;q=0.9')
        self.middleware(request)
        self.assertEqual(request.LANGUAGE_CODE, 'ru')

    def test_authenticated_user_preferred_language(self):
        """Authenticated request must activate user.preferred_language."""
        request = self.factory.get('/api/profile/')
        request.user = self.user_ja
        self.middleware(request)
        self.assertEqual(request.LANGUAGE_CODE, 'ja')

    def test_authenticated_user_zh_mapped_to_zh_hans(self):
        """User preferred_language 'zh' must map to 'zh-hans' in gettext."""
        request = self.factory.get('/api/profile/')
        request.user = self.user_zh
        self.middleware(request)
        self.assertEqual(request.LANGUAGE_CODE, 'zh-hans')

    def test_duplicate_email_error_translated_per_language(self):
        """Registering with duplicate email must translate error message according to ?lang= or user lang."""
        # Test with ja
        res_ja = self.client.post('/api/auth/register/?lang=ja', {
            'email': self.user_vi.email,
            'password': 'Password123',
            'preferred_language': 'ja',
        })
        self.assertEqual(res_ja.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("このメールアドレスは既に使用されています。", str(res_ja.data))

        # Test with ru
        res_ru = self.client.post('/api/auth/register/?lang=ru', {
            'email': self.user_vi.email,
            'password': 'Password123',
            'preferred_language': 'ru',
        })
        self.assertEqual(res_ru.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Этот адрес электронной почты уже используется.", str(res_ru.data))

        # Test with default fallback en
        res_en = self.client.post('/api/auth/register/', {
            'email': self.user_vi.email,
            'password': 'Password123',
            'preferred_language': 'en',
        })
        self.assertEqual(res_en.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Email is already in use.", str(res_en.data))

    def test_invalid_preferred_language_input_rejected_with_400(self):
        """Invalid preferred_language input must return 400 (no silent fallback)."""
        res = self.client.post('/api/auth/register/', {
            'email': 'new_user@example.com',
            'password': 'Password123',
            'preferred_language': 'unsupported_lang_xyz',
        })
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('preferred_language', res.data.get('errors', {}))

    def test_notification_template_rendering(self):
        """Notification templates must render accurately across languages."""
        rendered_vi = render_notification(
            'VISA_REMINDER',
            {'expiry_date': '2026-12-31'},
            lang='vi'
        )
        self.assertIn("Nhắc nhở: Thị thực của bạn sẽ hết hạn vào ngày 2026-12-31", rendered_vi)

        rendered_en = render_notification(
            'VISA_REMINDER',
            {'expiry_date': '2026-12-31'},
            lang='en'
        )
        self.assertIn("Reminder: Your visa will expire on 2026-12-31", rendered_en)

        rendered_zh = render_notification(
            'VISA_REMINDER',
            {'expiry_date': '2026-12-31'},
            lang='zh'
        )
        self.assertIn("提醒：您的签证将于 2026-12-31 到期", rendered_zh)
