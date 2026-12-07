from decimal import Decimal
from django.core.cache import cache
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from apps.users.models import (
    AuthProvider,
    ForeignerProfile,
    ProviderProfile,
    User,
    UserRole,
)


class AdminUserManagementTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.admin = User.objects.create_user(
            username='admin_master',
            email='admin_master@vietual.vn',
            password='Password123!',
            role=UserRole.ADMIN,
            is_staff=True,
            is_active=True,
        )
        self.second_admin = User.objects.create_user(
            username='admin_sub',
            email='admin_sub@vietual.vn',
            password='Password123!',
            role=UserRole.ADMIN,
            is_staff=True,
            is_active=True,
        )
        self.super_admin = User.objects.create_superuser(
            username='root_super',
            email='root_super@vietual.vn',
            password='Password123!',
            role=UserRole.ADMIN,
        )

        self.foreigner = User.objects.create_user(
            username='john_expat',
            email='john@example.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            auth_provider=AuthProvider.GOOGLE,
            provider_uid='google-uid-john',
            country_of_origin='United States',
            wallet_balance=Decimal('999999.00'),
        )
        ForeignerProfile.objects.create(
            user=self.foreigner,
            full_name='Johnathan Doe',
            nationality='American',
        )

        self.provider_user = User.objects.create_user(
            username='danang_tour',
            email='partner@danangtour.vn',
            password='Password123!',
            role=UserRole.PROVIDER,
            is_active=False,
            wallet_balance=Decimal('4500000.00'),
        )
        ProviderProfile.objects.create(
            user=self.provider_user,
            business_name='Da Nang Amazing Tours',
            bank_code='MB',
            bank_account_no='0358967246',
            bank_account_holder='LE VAN TRI',
        )

        self.list_url = reverse('admin_panel:admin-user-list')

    def test_non_admin_cannot_access_user_management(self):
        self.client.force_authenticate(user=self.foreigner)
        res = self.client.get(self.list_url)
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.provider_user)
        res_prov = self.client.get(self.list_url)
        self.assertEqual(res_prov.status_code, status.HTTP_403_FORBIDDEN)

    def test_list_users_with_summary_and_filters(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.get(self.list_url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['summary']['total'], 5)
        self.assertEqual(res.data['summary']['foreigners'], 1)
        self.assertEqual(res.data['summary']['providers'], 1)
        self.assertEqual(res.data['summary']['admins'], 3)
        self.assertEqual(res.data['summary']['inactive'], 1)

        # Filter by role & search
        res_search = self.client.get(self.list_url, {'role': 'foreigner', 'search': 'Johnathan'})
        self.assertEqual(res_search.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_search.data['results']), 1)
        self.assertEqual(res_search.data['results'][0]['email'], 'john@example.com')

        # Filter by inactive
        res_inactive = self.client.get(self.list_url, {'is_active': 'false'})
        self.assertEqual(len(res_inactive.data['results']), 1)
        self.assertEqual(res_inactive.data['results'][0]['username'], 'danang_tour')

        # Filter by auth_provider
        res_google = self.client.get(self.list_url, {'auth_provider': 'google'})
        self.assertEqual(len(res_google.data['results']), 1)
        self.assertEqual(res_google.data['results'][0]['username'], 'john_expat')

    def test_user_detail_hides_foreigner_wallet_but_shows_provider_revenue_wallet(self):
        self.client.force_authenticate(user=self.admin)

        foreigner_url = reverse('admin_panel:admin-user-detail', args=[self.foreigner.id])
        res_f = self.client.get(foreigner_url)
        self.assertEqual(res_f.status_code, status.HTTP_200_OK)
        self.assertNotIn('wallet_balance', res_f.data)
        self.assertIsNone(res_f.data['provider_profile'])
        self.assertEqual(res_f.data['foreigner_profile']['full_name'], 'Johnathan Doe')

        provider_url = reverse('admin_panel:admin-user-detail', args=[self.provider_user.id])
        res_p = self.client.get(provider_url)
        self.assertEqual(res_p.status_code, status.HTTP_200_OK)
        self.assertEqual(res_p.data['provider_profile']['business_name'], 'Da Nang Amazing Tours')
        self.assertEqual(res_p.data['provider_profile']['revenue_wallet_balance'], '4500000.00')

    def test_toggle_active_locks_and_unlocks_regular_users(self):
        self.client.force_authenticate(user=self.admin)

        # Lock foreigner
        toggle_f_url = reverse('admin_panel:admin-user-toggle-active', args=[self.foreigner.id])
        res_lock = self.client.post(toggle_f_url)
        self.assertEqual(res_lock.status_code, status.HTTP_200_OK)
        self.foreigner.refresh_from_db()
        self.assertFalse(self.foreigner.is_active)

        # Unlock provider
        toggle_p_url = reverse('admin_panel:admin-user-toggle-active', args=[self.provider_user.id])
        res_unlock = self.client.post(toggle_p_url)
        self.assertEqual(res_unlock.status_code, status.HTTP_200_OK)
        self.provider_user.refresh_from_db()
        self.assertTrue(self.provider_user.is_active)

    def test_cannot_lock_self_or_superuser_or_last_active_admin(self):
        self.client.force_authenticate(user=self.admin)

        # Cannot lock self
        self_toggle_url = reverse('admin_panel:admin-user-toggle-active', args=[self.admin.id])
        res_self = self.client.post(self_toggle_url)
        self.assertEqual(res_self.status_code, status.HTTP_400_BAD_REQUEST)

        # Cannot demote self via PATCH
        self_detail_url = reverse('admin_panel:admin-user-detail', args=[self.admin.id])
        res_demote = self.client.patch(self_detail_url, {'role': 'foreigner'}, format='json')
        self.assertEqual(res_demote.status_code, status.HTTP_400_BAD_REQUEST)

        # Cannot lock superuser
        super_toggle_url = reverse('admin_panel:admin-user-toggle-active', args=[self.super_admin.id])
        res_super = self.client.post(super_toggle_url)
        self.assertEqual(res_super.status_code, status.HTTP_400_BAD_REQUEST)

    def test_patch_update_user_profile_and_role(self):
        self.client.force_authenticate(user=self.admin)
        detail_url = reverse('admin_panel:admin-user-detail', args=[self.foreigner.id])

        res = self.client.patch(
            detail_url,
            {
                'full_name': 'Johnathan Updated',
                'nationality': 'Canadian',
                'preferred_language': 'en',
                'role': UserRole.PROVIDER,
                'business_name': 'John Expat Consulting',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.foreigner.refresh_from_db()
        self.assertEqual(self.foreigner.role, UserRole.PROVIDER)
        self.assertEqual(self.foreigner.provider_profile.business_name, 'John Expat Consulting')
        self.assertEqual(self.foreigner.foreigner_profile.full_name, 'Johnathan Updated')

    def test_locked_user_cannot_bypass_via_verify_or_resend_email(self):
        from apps.users.models import EmailVerificationToken

        # Create a pending token BEFORE admin locks the account
        old_token = EmailVerificationToken.objects.create(user=self.foreigner)

        # Admin locks the account
        self.client.force_authenticate(user=self.admin)
        toggle_url = reverse('admin_panel:admin-user-toggle-active', args=[self.foreigner.id])
        res_lock = self.client.post(toggle_url)
        self.assertEqual(res_lock.status_code, status.HTTP_200_OK)

        self.foreigner.refresh_from_db()
        self.assertFalse(self.foreigner.is_active)
        self.assertTrue(self.foreigner.is_locked_by_admin)

        # Unauthenticated attacker tries to bypass lock
        self.client.force_authenticate(user=None)

        # 1. Login returns ACCOUNT_LOCKED (403), not unverified prompt
        res_login = self.client.post(
            '/api/auth/login/',
            {'identifier': 'john@example.com', 'password': 'Password123!'},
            format='json',
        )
        self.assertEqual(res_login.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res_login.data.get('code'), 'ACCOUNT_LOCKED')

        # 2. Resend verification email is blocked with 403 ACCOUNT_LOCKED
        res_resend = self.client.post(
            '/api/auth/resend-verification/',
            {'email': 'john@example.com'},
            format='json',
        )
        self.assertEqual(res_resend.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res_resend.data.get('code'), 'ACCOUNT_LOCKED')

        # 3. Verify email with pre-existing token is blocked with 403 ACCOUNT_LOCKED
        res_verify = self.client.post(
            '/api/auth/verify-email/',
            {'token': old_token.token},
            format='json',
        )
        self.assertEqual(res_verify.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res_verify.data.get('code'), 'ACCOUNT_LOCKED')

        self.foreigner.refresh_from_db()
        self.assertFalse(self.foreigner.is_active)

        # 4. Admin unlocks the account -> Login works again
        self.client.force_authenticate(user=self.admin)
        res_unlock = self.client.post(toggle_url)
        self.assertEqual(res_unlock.status_code, status.HTTP_200_OK)

        self.client.force_authenticate(user=None)
        res_login_ok = self.client.post(
            '/api/auth/login/',
            {'identifier': 'john@example.com', 'password': 'Password123!'},
            format='json',
        )
        self.assertEqual(res_login_ok.status_code, status.HTTP_200_OK)

    def test_patch_other_admin_display_name_without_creating_foreigner_profile(self):
        self.client.force_authenticate(user=self.admin)
        sub_admin_url = reverse('admin_panel:admin-user-detail', args=[self.second_admin.id])

        res = self.client.patch(
            sub_admin_url,
            {'full_name': 'Sub Admin Vietual', 'country_of_origin': 'Vietnam'},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['user']['display_name'], 'Sub Admin Vietual')
        self.second_admin.refresh_from_db()
        self.assertEqual(self.second_admin.first_name, 'Sub Admin Vietual')
        self.assertFalse(hasattr(self.second_admin, 'foreigner_profile'))
