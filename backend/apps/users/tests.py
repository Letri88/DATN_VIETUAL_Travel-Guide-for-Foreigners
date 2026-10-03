from rest_framework import status
from rest_framework.test import APITestCase
from apps.users.models import User, UserRole, EmailVerificationToken


class EnhancedAuthTests(APITestCase):
    def setUp(self):
        from apps.users.views import ForeignerRegisterView, UnifiedLoginView, GoogleLoginView, FacebookLoginView
        ForeignerRegisterView.throttle_classes = []
        UnifiedLoginView.throttle_classes = []
        GoogleLoginView.throttle_classes = []
        FacebookLoginView.throttle_classes = []

        self.register_url = '/api/auth/register/'
        self.login_url = '/api/auth/login/'
        self.verify_url = '/api/auth/verify-email/'
        self.resend_url = '/api/auth/resend-verification/'
        self.google_url = '/api/auth/social/google/'
        self.facebook_url = '/api/auth/social/facebook/'

        self.user_data = {
            'username': 'alex_wanderer',
            'email': 'alex@example.com',
            'password': 'StrongPassword2026',
            'preferred_language': 'en'
        }

    def test_register_and_email_verification_flow(self):
        """1. Đăng ký -> Tài khoản chờ xác thực -> Xác thực bằng token -> Kích hoạt thành công."""
        reg_res = self.client.post(self.register_url, self.user_data, format='json')
        self.assertEqual(reg_res.status_code, status.HTTP_201_CREATED)

        user = User.objects.get(email='alex@example.com')
        self.assertFalse(user.is_active)  # Chưa kích hoạt

        # Thử đăng nhập khi chưa kích hoạt -> 403 Forbidden
        login_res = self.client.post(self.login_url, {
            'identifier': 'alex@example.com',
            'password': 'StrongPassword2026'
        }, format='json')
        self.assertEqual(login_res.status_code, status.HTTP_403_FORBIDDEN)

        # Lấy token xác thực được sinh tự động
        token_obj = EmailVerificationToken.objects.get(user=user)
        self.assertFalse(token_obj.is_used)

        # Kích hoạt tài khoản qua POST /api/auth/verify-email/
        verify_res = self.client.post(self.verify_url, {'token': token_obj.token}, format='json')
        self.assertEqual(verify_res.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', verify_res.data)

        user.refresh_from_db()
        self.assertTrue(user.is_active)

    def test_login_with_email_or_username(self):
        """2. Cho phép đăng nhập bằng cả Email HOẶC Tên đăng nhập (Username)."""
        self.client.post(self.register_url, self.user_data, format='json')
        user = User.objects.get(email='alex@example.com')
        user.is_active = True
        user.save()

        # Đăng nhập bằng Email
        res_email = self.client.post(self.login_url, {
            'identifier': 'alex@example.com',
            'password': 'StrongPassword2026'
        }, format='json')
        self.assertEqual(res_email.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', res_email.data)

        # Đăng nhập bằng Username
        res_username = self.client.post(self.login_url, {
            'identifier': 'alex_wanderer',
            'password': 'StrongPassword2026'
        }, format='json')
        self.assertEqual(res_username.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', res_username.data)

    def test_social_login_google_and_facebook(self):
        """3. Đăng nhập nhanh bằng Google và Facebook."""
        # Google
        google_res = self.client.post(self.google_url, {
            'email': 'traveler.google@gmail.com',
            'full_name': 'Google Traveler',
            'provider_id': 'google_123456789'
        }, format='json')
        self.assertEqual(google_res.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', google_res.data)

        # Facebook
        fb_res = self.client.post(self.facebook_url, {
            'email': 'traveler.fb@gmail.com',
            'full_name': 'Facebook Traveler',
            'provider_id': 'fb_987654321'
        }, format='json')
        self.assertEqual(fb_res.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', fb_res.data)
