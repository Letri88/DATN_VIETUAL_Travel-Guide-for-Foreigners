import json
from unittest.mock import patch, MagicMock
from django.test import TestCase
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APIClient

from apps.users.models import User, UserRole, AuthProvider, ForeignerProfile


class OAuthAuthenticationTests(TestCase):
    """
    Bộ test case toàn diện cho chức năng xác thực Google & Facebook OAuth:
    1. Đăng nhập Google lần đầu (tạo mới user role=foreigner, profile, token JWT).
    2. Đăng nhập Google lần 2 (không tạo trùng user).
    3. Đăng nhập Google với email đã có tài khoản email/password (gộp đúng auth_provider & provider_uid).
    4. Token Google giả mạo / không hợp lệ bị từ chối (HTTP 400).
    5. Tài khoản bị khoá (is_active=False) không đăng nhập được qua Google OAuth (HTTP 403).
    6. Đăng nhập Facebook lần đầu (tạo mới).
    7. Đăng nhập Facebook lần 2 (không tạo trùng).
    8. Đăng nhập Facebook với email đã có tài khoản email/password (gộp đúng).
    9. Facebook không trả về email -> báo lỗi HTTP 400 rõ ràng.
    10. Tài khoản bị khoá không đăng nhập được qua Facebook OAuth (HTTP 403).
    """

    def setUp(self):
        self.client = APIClient()
        self.google_url = '/api/auth/google/'
        self.facebook_url = '/api/auth/facebook/'
        # Tạm thời vô hiệu hóa rate limit để chạy toàn bộ 10 test case liên tiếp trong < 1s
        from apps.users.views import GoogleLoginView, FacebookLoginView
        self._orig_google_throttle = GoogleLoginView.throttle_classes
        self._orig_fb_throttle = FacebookLoginView.throttle_classes
        GoogleLoginView.throttle_classes = []
        FacebookLoginView.throttle_classes = []

    def tearDown(self):
        from apps.users.views import GoogleLoginView, FacebookLoginView
        GoogleLoginView.throttle_classes = self._orig_google_throttle
        FacebookLoginView.throttle_classes = self._orig_fb_throttle

    # --------------------------------------------------------------------------
    # 1. GOOGLE OAUTH TESTS
    # --------------------------------------------------------------------------

    @patch('apps.users.views.id_token.verify_oauth2_token')
    def test_01_google_login_first_time_creates_new_user(self, mock_verify):
        """1. Đăng nhập Google lần đầu: tạo mới User với role='foreigner', active, và ForeignerProfile."""
        mock_verify.return_value = {
            'sub': 'google_uid_12345',
            'email': 'newexpat@gmail.com',
            'name': 'John Doe Expat',
        }

        response = self.client.post(
            self.google_url,
            {'id_token': 'valid_mock_id_token_123'},
            format='json'
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', response.data)
        self.assertIn('refresh_token', response.data)
        self.assertEqual(response.data['status'], 'success')

        # Kiểm tra database
        user = User.objects.filter(email='newexpat@gmail.com').first()
        self.assertIsNotNone(user)
        self.assertEqual(user.auth_provider, AuthProvider.GOOGLE)
        self.assertEqual(user.provider_uid, 'google_uid_12345')
        self.assertEqual(user.role, UserRole.FOREIGNER)
        self.assertTrue(user.is_active)
        self.assertEqual(user.preferred_language, 'en')

        # Kiểm tra ForeignerProfile
        self.assertTrue(hasattr(user, 'foreigner_profile'))
        self.assertEqual(user.foreigner_profile.full_name, 'John Doe Expat')

    @patch('apps.users.views.id_token.verify_oauth2_token')
    def test_02_google_login_second_time_does_not_duplicate(self, mock_verify):
        """2. Đăng nhập Google lần 2: đăng nhập thành công, không tạo trùng user."""
        mock_verify.return_value = {
            'sub': 'google_uid_99999',
            'email': 'returning_traveler@gmail.com',
            'name': 'Alice Traveler',
        }

        # Lần 1
        r1 = self.client.post(self.google_url, {'id_token': 'token_round_1'}, format='json')
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        count_after_first = User.objects.filter(email='returning_traveler@gmail.com').count()
        self.assertEqual(count_after_first, 1)

        # Lần 2
        r2 = self.client.post(self.google_url, {'id_token': 'token_round_2'}, format='json')
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        count_after_second = User.objects.filter(email='returning_traveler@gmail.com').count()
        self.assertEqual(count_after_second, 1)

    @patch('apps.users.views.id_token.verify_oauth2_token')
    def test_03_google_login_merges_existing_email_account(self, mock_verify):
        """3. Đăng nhập Google với email đã có tài khoản email/password: gộp đúng auth_provider và provider_uid."""
        # Tạo trước tài khoản qua email/password
        existing_user = User.objects.create(
            username='native_resident',
            email='native_resident@example.com',
            auth_provider=AuthProvider.EMAIL,
            role=UserRole.FOREIGNER,
            is_active=True
        )
        existing_user.set_password('SecretP@ss123')
        existing_user.save()
        ForeignerProfile.objects.create(user=existing_user, full_name='Resident Name')

        mock_verify.return_value = {
            'sub': 'google_merge_uid_777',
            'email': 'native_resident@example.com',
            'name': 'Resident Name Updated',
        }

        response = self.client.post(
            self.google_url,
            {'id_token': 'google_merge_token'},
            format='json'
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(User.objects.filter(email='native_resident@example.com').count(), 1)

        # Kiểm tra bản ghi đã được cập nhật
        existing_user.refresh_from_db()
        self.assertEqual(existing_user.auth_provider, AuthProvider.GOOGLE)
        self.assertEqual(existing_user.provider_uid, 'google_merge_uid_777')

    @patch('apps.users.views.id_token.verify_oauth2_token')
    def test_04_google_fake_or_expired_token_rejected(self, mock_verify):
        """4. Token Google giả mạo hoặc không hợp lệ: bị từ chối với HTTP 400."""
        mock_verify.side_effect = ValueError('Invalid token signature or expired')

        response = self.client.post(
            self.google_url,
            {'id_token': 'fake_malicious_token_abc'},
            format='json'
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response.data['status'], 'error')
        self.assertIn('không hợp lệ', response.data['message'])

    @patch('apps.users.views.id_token.verify_oauth2_token')
    def test_05_google_inactive_account_blocked(self, mock_verify):
        """5. Tài khoản bị khoá (is_active=False): không thể đăng nhập qua OAuth (HTTP 403)."""
        User.objects.create(
            username='banned_traveler',
            email='banned@baduser.com',
            auth_provider=AuthProvider.EMAIL,
            role=UserRole.FOREIGNER,
            is_active=False  # Đã bị khóa
        )

        mock_verify.return_value = {
            'sub': 'google_banned_uid',
            'email': 'banned@baduser.com',
            'name': 'Banned User',
        }

        response = self.client.post(
            self.google_url,
            {'id_token': 'token_for_banned_user'},
            format='json'
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data['code'], 'ACCOUNT_INACTIVE')

    # --------------------------------------------------------------------------
    # 2. FACEBOOK OAUTH TESTS
    # --------------------------------------------------------------------------

    @patch('apps.users.views.requests.get')
    def test_06_facebook_login_first_time_creates_user(self, mock_get):
        """6. Đăng nhập Facebook lần đầu: tạo mới tài khoản Foreigner và trả JWT tokens."""
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            'id': 'fb_uid_987654',
            'name': 'Sarah Connor',
            'email': 'sarah.connor@facebook.com'
        }
        mock_get.return_value = mock_response

        response = self.client.post(
            self.facebook_url,
            {'access_token': 'valid_fb_access_token_123'},
            format='json'
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('access_token', response.data)
        self.assertEqual(response.data['status'], 'success')

        user = User.objects.filter(email='sarah.connor@facebook.com').first()
        self.assertIsNotNone(user)
        self.assertEqual(user.auth_provider, AuthProvider.FACEBOOK)
        self.assertEqual(user.provider_uid, 'fb_uid_987654')
        self.assertEqual(user.role, UserRole.FOREIGNER)
        self.assertTrue(user.is_active)

    @patch('apps.users.views.requests.get')
    def test_07_facebook_login_second_time_no_duplicate(self, mock_get):
        """7. Đăng nhập Facebook lần 2: không tạo thêm user trùng lặp."""
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            'id': 'fb_repeat_uid',
            'name': 'Repeat User',
            'email': 'repeat_fb@example.com'
        }
        mock_get.return_value = mock_response

        # Lần 1
        r1 = self.client.post(self.facebook_url, {'access_token': 'fb_tok_1'}, format='json')
        self.assertEqual(r1.status_code, status.HTTP_200_OK)

        # Lần 2
        r2 = self.client.post(self.facebook_url, {'access_token': 'fb_tok_2'}, format='json')
        self.assertEqual(r2.status_code, status.HTTP_200_OK)

        self.assertEqual(User.objects.filter(email='repeat_fb@example.com').count(), 1)

    @patch('apps.users.views.requests.get')
    def test_08_facebook_login_merges_with_email_account(self, mock_get):
        """8. Đăng nhập Facebook với email đã có tài khoản: gộp chính xác thông tin."""
        existing = User.objects.create(
            username='fb_merge_user',
            email='merge_test@facebook.com',
            auth_provider=AuthProvider.EMAIL,
            is_active=True
        )

        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            'id': 'fb_merge_uid_555',
            'name': 'Merged FB User',
            'email': 'merge_test@facebook.com'
        }
        mock_get.return_value = mock_response

        response = self.client.post(
            self.facebook_url,
            {'access_token': 'fb_merge_token'},
            format='json'
        )

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        existing.refresh_from_db()
        self.assertEqual(existing.auth_provider, AuthProvider.FACEBOOK)
        self.assertEqual(existing.provider_uid, 'fb_merge_uid_555')

    @patch('apps.users.views.requests.get')
    def test_09_facebook_missing_email_returns_400_error(self, mock_get):
        """9. Facebook không trả về email: trả lỗi 400 rõ ràng theo đặc tả."""
        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            'id': 'fb_no_email_uid',
            'name': 'No Email Person'
            # Không có trường 'email'
        }
        mock_get.return_value = mock_response

        response = self.client.post(
            self.facebook_url,
            {'access_token': 'fb_no_email_token'},
            format='json'
        )

        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(
            response.data['message'],
            "Không thể lấy email từ tài khoản này, vui lòng đăng ký bằng email."
        )

    @patch('apps.users.views.requests.get')
    def test_10_facebook_inactive_account_blocked(self, mock_get):
        """10. Tài khoản bị khoá không đăng nhập được qua Facebook OAuth (HTTP 403)."""
        User.objects.create(
            username='locked_fb_user',
            email='locked_fb@example.com',
            is_active=False
        )

        mock_response = MagicMock()
        mock_response.status_code = 200
        mock_response.json.return_value = {
            'id': 'fb_locked_uid',
            'name': 'Locked User',
            'email': 'locked_fb@example.com'
        }
        mock_get.return_value = mock_response

        response = self.client.post(
            self.facebook_url,
            {'access_token': 'fb_locked_token'},
            format='json'
        )

        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(response.data['code'], 'ACCOUNT_INACTIVE')
