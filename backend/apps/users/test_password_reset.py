from datetime import timedelta
from django.core import mail
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.users.models import AuthProvider, PasswordResetToken, User


class PasswordResetFlowTests(APITestCase):
    def setUp(self):
        self.user = User.objects.create_user(
            username='alice_email',
            email='alice@example.com',
            password='OldPassword123!',
            role='foreigner',
            auth_provider=AuthProvider.EMAIL,
            is_active=True,
        )
        self.google_user = User.objects.create_user(
            username='bob_google',
            email='bob@gmail.com',
            password=None,
            role='foreigner',
            auth_provider=AuthProvider.GOOGLE,
            is_active=True,
        )
        self.google_user.set_unusable_password()
        self.google_user.save()

    def test_forgot_and_reset_password_via_token_and_otp(self):
        # 1. Yêu cầu quên mật khẩu -> gửi email kèm link token & OTP 6 số
        res = self.client.post('/api/auth/forgot-password/', {'email': 'alice@example.com'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(mail.outbox), 1)

        reset_obj = PasswordResetToken.objects.get(user=self.user, is_used=False)
        self.assertIn(reset_obj.otp_code, mail.outbox[0].body)
        self.assertIn(reset_obj.token, mail.outbox[0].body)

        # 2. Đặt lại mật khẩu bằng OTP
        res_reset = self.client.post(
            '/api/auth/reset-password/',
            {
                'email': 'alice@example.com',
                'otp_code': reset_obj.otp_code,
                'new_password': 'NewPassword456!',
                'confirm_password': 'NewPassword456!',
            },
            format='json',
        )
        self.assertEqual(res_reset.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('NewPassword456!'))

        # 3. Không cho dùng lại token đã sử dụng
        res_reuse = self.client.post(
            '/api/auth/reset-password/',
            {
                'token': reset_obj.token,
                'new_password': 'AnotherPassword789!',
                'confirm_password': 'AnotherPassword789!',
            },
            format='json',
        )
        self.assertEqual(res_reuse.status_code, status.HTTP_400_BAD_REQUEST)

    def test_reset_password_via_link_token_and_expired_check(self):
        expired = PasswordResetToken.objects.create(
            user=self.user,
            expires_at=timezone.now() - timedelta(minutes=1),
        )
        res_exp = self.client.post(
            '/api/auth/reset-password/',
            {
                'token': expired.token,
                'new_password': 'NewPassword456!',
                'confirm_password': 'NewPassword456!',
            },
            format='json',
        )
        self.assertEqual(res_exp.status_code, status.HTTP_400_BAD_REQUEST)

        valid = PasswordResetToken.objects.create(user=self.user)
        res_ok = self.client.post(
            '/api/auth/reset-password/',
            {
                'token': valid.token,
                'new_password': 'ValidNewPass999!',
                'confirm_password': 'ValidNewPass999!',
            },
            format='json',
        )
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertTrue(self.user.check_password('ValidNewPass999!'))

    def test_oauth_only_account_rejected_from_forgot_password(self):
        res = self.client.post('/api/auth/forgot-password/', {'email': 'bob@gmail.com'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
