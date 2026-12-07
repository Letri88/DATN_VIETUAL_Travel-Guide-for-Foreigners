from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from apps.users.models import User, UserRole


class SafeTokenRefreshTests(APITestCase):
    def setUp(self):
        self.url = reverse('token_refresh')
        self.user = User.objects.create_user(
            username='refresh_tester',
            email='refresh@example.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            is_active=True,
        )

    def test_refresh_token_returns_new_access_for_active_user(self):
        refresh = RefreshToken.for_user(self.user)
        res = self.client.post(self.url, {'refresh': str(refresh)}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('access', res.data)

    def test_refresh_token_rejected_when_user_locked_by_admin(self):
        refresh = RefreshToken.for_user(self.user)
        self.user.is_active = False
        self.user.is_locked_by_admin = True
        self.user.save(update_fields=['is_active', 'is_locked_by_admin'])

        res = self.client.post(self.url, {'refresh': str(refresh)}, format='json')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('detail', res.data)

    def test_invalid_refresh_token_returns_json_401(self):
        res = self.client.post(self.url, {'refresh': 'invalid.jwt.token'}, format='json')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)
        self.assertIn('detail', res.data)
