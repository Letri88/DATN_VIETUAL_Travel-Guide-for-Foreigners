import json
from django.utils import timezone
from datetime import timedelta
from rest_framework.test import APITestCase, APIRequestFactory
from rest_framework.request import Request
from rest_framework import status
from apps.users.models import (
    User, UserRole, AuthProvider, 
    ProviderProfile, ProviderServiceCategory, 
    VerificationStatusEnum, ServiceCategoryEnum
)
from apps.users.permissions import IsApprovedForCategory

class AdminProviderVerificationTests(APITestCase):
    def setUp(self):
        # 1. Tao tai khoan Admin
        self.admin_user = User.objects.create_user(
            email="admin_test@vietual.vn",
            username="admintest",
            password="adminpassword123",
            role=UserRole.ADMIN,
            is_active=True,
            is_staff=True
        )

        # 2. Tao tai khoan Foreigner
        self.foreigner_user = User.objects.create_user(
            email="foreigner_test@gmail.com",
            username="foreignertest",
            password="foreignerpassword123",
            role=UserRole.FOREIGNER,
            is_active=True
        )

        # 3. Tao tai khoan Provider
        self.provider_user = User.objects.create_user(
            email="provider_test@vietual.vn",
            username="providertest",
            password="providerpassword123",
            role=UserRole.PROVIDER,
            is_active=True
        )
        self.provider_profile = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name="Vietnam Discovery Travel Co.",
            verification_document="documents/biz_license.pdf",
            bank_code="VCB",
            bank_account_no="1234567890",
            bank_account_holder="VIETNAM DISCOVERY TRAVEL"
        )

    def test_01_admin_login_returns_role_admin(self):
        """
        Test case 1: Admin dang nhap nhan role='admin' trong response
        """
        response = self.client.post('/api/auth/login/', {
            'identifier': 'admin_test@vietual.vn',
            'password': 'adminpassword123'
        }, format='json')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn('role', response.data)
        self.assertEqual(response.data['role'], 'admin')
        self.assertEqual(response.data['data']['user']['role'], 'admin')

    def test_02_foreigner_and_provider_blocked_403_on_admin_api(self):
        """
        Test case 2: Foreigner/Provider co truy cap /api/admin/... bi chan 403
        """
        # Foreigner truy cap bi 403
        self.client.force_authenticate(user=self.foreigner_user)
        response_foreigner = self.client.get('/api/admin/provider-verifications/')
        self.assertEqual(response_foreigner.status_code, status.HTTP_403_FORBIDDEN)

        # Provider truy cap bi 403
        self.client.force_authenticate(user=self.provider_user)
        response_provider = self.client.get('/api/admin/provider-verifications/')
        self.assertEqual(response_provider.status_code, status.HTTP_403_FORBIDDEN)

        # Provider thu PATCH cung bi 403
        response_patch = self.client.patch(
            f'/api/admin/provider-verifications/{self.provider_profile.id}/tour/',
            {'status': 'approved'},
            format='json'
        )
        self.assertEqual(response_patch.status_code, status.HTTP_403_FORBIDDEN)

        # Unauthenticated truy cap bi 401
        self.client.logout()
        response_anon = self.client.get('/api/admin/provider-verifications/')
        self.assertIn(response_anon.status_code, [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])

    def test_03_approve_category_success_and_provider_can_post_services(self):
        """
        Test case 3: Duyet 1 category thanh cong (approved), Provider dang duoc dich vu category do ngay sau do
        """
        # Tao yeu cau category TOUR dang pending
        cat_tour = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.TOUR,
            status=VerificationStatusEnum.PENDING
        )

        self.client.force_authenticate(user=self.admin_user)
        url = f'/api/admin/provider-verifications/{self.provider_profile.id}/tour/'
        response = self.client.patch(url, {'status': 'approved'}, format='json')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        cat_tour.refresh_from_db()
        self.assertEqual(cat_tour.status, VerificationStatusEnum.APPROVED)
        self.assertIsNone(cat_tour.rejection_reason)

        # Kiem tra permission IsApprovedForCategory cho category TOUR
        from rest_framework.parsers import JSONParser
        factory = APIRequestFactory()
        wsgi_req = factory.post('/api/services/', {'category': 'tour'}, format='json')
        drf_req = Request(wsgi_req, parsers=[JSONParser()])
        drf_req._request.user = self.provider_user
        drf_req.user = self.provider_user
        permission = IsApprovedForCategory()
        self.assertTrue(permission.has_permission(drf_req, None))

        # Kiem tra voi category chua duyet (vi du house) se bi tu choi
        wsgi_req_house = factory.post('/api/services/', {'category': 'house'}, format='json')
        drf_req_house = Request(wsgi_req_house, parsers=[JSONParser()])
        drf_req_house._request.user = self.provider_user
        drf_req_house.user = self.provider_user
        self.assertFalse(permission.has_permission(drf_req_house, None))

    def test_04_reject_category_with_reason(self):
        """
        Test case 4: Tu choi 1 category co kem ly do (rejected + rejection_reason)
        """
        cat_sim = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.SIM,
            status=VerificationStatusEnum.PENDING
        )

        self.client.force_authenticate(user=self.admin_user)
        url = f'/api/admin/provider-verifications/{self.provider_profile.id}/sim/'
        reason = "Giấy phép kinh doanh viễn thông đã hết hạn."
        response = self.client.patch(url, {
            'status': 'rejected',
            'rejection_reason': reason
        }, format='json')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        cat_sim.refresh_from_db()
        self.assertEqual(cat_sim.status, VerificationStatusEnum.REJECTED)
        self.assertEqual(cat_sim.rejection_reason, reason)

    def test_05_reject_without_reason_returns_400(self):
        """
        Test case 5: Tu choi khong kem ly do hoac chuoi rong tra ve loi 400
        """
        cat_job = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.JOB,
            status=VerificationStatusEnum.PENDING
        )

        self.client.force_authenticate(user=self.admin_user)
        url = f'/api/admin/provider-verifications/{self.provider_profile.id}/job/'
        
        # Truong hop 1: Khong gui rejection_reason
        res1 = self.client.patch(url, {'status': 'rejected'}, format='json')
        self.assertEqual(res1.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('rejection_reason', res1.data)

        # Truong hop 2: rejection_reason la chuoi khoang trang
        res2 = self.client.patch(url, {'status': 'rejected', 'rejection_reason': '   '}, format='json')
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

    def test_06_approve_single_category_does_not_affect_other_categories(self):
        """
        Test case 6: Duyet 1 category cua Provider co nhieu category khac dang pending, 
        xac nhan cac category khac khong bi anh huong
        """
        cat_tour = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.TOUR,
            status=VerificationStatusEnum.PENDING
        )
        cat_house = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.HOUSE,
            status=VerificationStatusEnum.PENDING
        )
        cat_vehicle = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.VEHICLE,
            status=VerificationStatusEnum.PENDING
        )

        self.client.force_authenticate(user=self.admin_user)
        url = f'/api/admin/provider-verifications/{self.provider_profile.id}/tour/'
        response = self.client.patch(url, {'status': 'approved'}, format='json')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        
        cat_tour.refresh_from_db()
        cat_house.refresh_from_db()
        cat_vehicle.refresh_from_db()

        self.assertEqual(cat_tour.status, VerificationStatusEnum.APPROVED)
        # 2 category con lai van giu nguyen PENDING
        self.assertEqual(cat_house.status, VerificationStatusEnum.PENDING)
        self.assertEqual(cat_vehicle.status, VerificationStatusEnum.PENDING)

    def test_07_process_already_handled_record_returns_409_conflict(self):
        """
        Test case 7: Duyet 1 ban ghi da duoc xu ly truoc do tra ve 409 Conflict
        """
        cat_tour = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.TOUR,
            status=VerificationStatusEnum.APPROVED
        )

        self.client.force_authenticate(user=self.admin_user)
        url = f'/api/admin/provider-verifications/{self.provider_profile.id}/tour/'
        response = self.client.patch(url, {'status': 'approved'}, format='json')

        self.assertEqual(response.status_code, status.HTTP_409_CONFLICT)
        self.assertIn('error', response.data)
        self.assertEqual(response.data['current_status'], 'approved')

    def test_08_view_history_with_old_rejected_and_new_pending_records(self):
        """
        Test case 8: Xem lich su category co ca ban ghi rejected cu va pending moi cua cung 1 category
        """
        # Ban ghi cu da bi reject (nop cach day 5 ngay)
        old_record = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.TOUR,
            status=VerificationStatusEnum.REJECTED,
            rejection_reason="Giấy phép kinh doanh không khớp",
            requested_at=timezone.now() - timedelta(days=5)
        )
        # Ban ghi moi dang pending (nop moi)
        new_record = ProviderServiceCategory.objects.create(
            provider=self.provider_profile,
            category=ServiceCategoryEnum.TOUR,
            status=VerificationStatusEnum.PENDING,
            requested_at=timezone.now()
        )

        self.client.force_authenticate(user=self.admin_user)
        url = f'/api/admin/provider-verifications/{self.provider_profile.id}/'
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        categories = response.data['categories']
        tour_categories = [c for c in categories if c['category'] == 'tour']
        
        # Phai thay ca 2 ban ghi cua cung category tour
        self.assertEqual(len(tour_categories), 2)
        statuses = [c['status'] for c in tour_categories]
        self.assertIn('rejected', statuses)
        self.assertIn('pending', statuses)
