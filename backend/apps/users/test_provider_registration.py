import json
from django.utils import timezone
from datetime import timedelta
from rest_framework.test import APITestCase, APIRequestFactory
from rest_framework.request import Request
from rest_framework import status
from rest_framework.parsers import JSONParser

from apps.users.models import (
    User, UserRole, AuthProvider, 
    ProviderProfile, ProviderServiceCategory, 
    VerificationStatusEnum, ServiceCategoryEnum
)
from apps.users.permissions import IsApprovedForCategory
from apps.users.views import UnifiedLoginView

class ProviderRegistrationAndCategoryTests(APITestCase):
    def setUp(self):
        UnifiedLoginView.throttle_classes = []

        self.register_url = '/api/auth/register/provider/'
        self.categories_url = '/api/provider/categories/'
        self.profile_url = '/api/provider/profile/'
        self.login_url = '/api/auth/login/'

        self.valid_payload = {
            "email": "travel_pro@vietual.com",
            "password": "Password123",
            "business_name": "Viet Discovery Tours",
            "verification_document": "https://drive.google.com/file/d/12345/view",
            "bank_code": "VCB",
            "bank_account_no": "9876543210",
            "bank_account_holder": "VIET DISCOVERY TOURS LLC",
            "categories": ["tour", "house"]
        }

    def test_01_register_provider_with_two_valid_categories(self):
        """
        1. Đăng ký với 2 category hợp lệ (tạo đúng 2 bản ghi pending)
        """
        res = self.client.post(self.register_url, self.valid_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertIn("user_id", res.data)
        self.assertIn("email", res.data)
        self.assertEqual(len(res.data["categories"]), 2)
        self.assertNotIn("access_token", res.data)  # Khong tra token o buoc dang ky

        user = User.objects.get(email="travel_pro@vietual.com")
        self.assertEqual(user.role, UserRole.PROVIDER)
        self.assertTrue(user.is_active)

        profile = ProviderProfile.objects.get(user=user)
        self.assertEqual(profile.business_name, "Viet Discovery Tours")
        self.assertEqual(profile.bank_code, "VCB")

        categories = ProviderServiceCategory.objects.filter(provider=profile).order_by('category')
        self.assertEqual(categories.count(), 2)
        self.assertEqual(categories[0].category, "house")
        self.assertEqual(categories[0].status, VerificationStatusEnum.PENDING)
        self.assertEqual(categories[1].category, "tour")
        self.assertEqual(categories[1].status, VerificationStatusEnum.PENDING)

    def test_02_register_empty_categories_returns_400(self):
        """
        2. Đăng ký với mảng categories rỗng (lỗi 400)
        """
        payload = self.valid_payload.copy()
        payload["email"] = "empty_cat@vietual.com"
        payload["categories"] = []

        res = self.client.post(self.register_url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("categories", res.data)

    def test_03_register_invalid_or_duplicate_categories_returns_400(self):
        """
        3. Đăng ký với category không hợp lệ hoặc trùng lặp trong mảng (lỗi 400)
        """
        # Category khong hop le
        payload1 = self.valid_payload.copy()
        payload1["email"] = "invalid_cat@vietual.com"
        payload1["categories"] = ["tour", "invalid_type"]
        res1 = self.client.post(self.register_url, payload1, format='json')
        self.assertEqual(res1.status_code, status.HTTP_400_BAD_REQUEST)

        # Category bi trung lap trong mang
        payload2 = self.valid_payload.copy()
        payload2["email"] = "dup_cat@vietual.com"
        payload2["categories"] = ["tour", "tour"]
        res2 = self.client.post(self.register_url, payload2, format='json')
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

    def test_04_register_missing_or_invalid_bank_info_returns_400(self):
        """
        4. Đăng ký thiếu thông tin ngân hàng hoặc sai mã Napas / số tài khoản (lỗi 400)
        """
        # Thieu bank_account_no
        payload1 = self.valid_payload.copy()
        payload1["email"] = "no_bank@vietual.com"
        del payload1["bank_account_no"]
        res1 = self.client.post(self.register_url, payload1, format='json')
        self.assertEqual(res1.status_code, status.HTTP_400_BAD_REQUEST)

        # Ma bank khong thuoc Napas
        payload2 = self.valid_payload.copy()
        payload2["email"] = "fake_bank@vietual.com"
        payload2["bank_code"] = "UNKNOWN_BANK_XYZ"
        res2 = self.client.post(self.register_url, payload2, format='json')
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)

        # So tai khoan chua chu cai
        payload3 = self.valid_payload.copy()
        payload3["email"] = "bad_acc@vietual.com"
        payload3["bank_account_no"] = "1234ABC"
        res3 = self.client.post(self.register_url, payload3, format='json')
        self.assertEqual(res3.status_code, status.HTTP_400_BAD_REQUEST)

    def test_05_add_new_category_after_having_approved_category(self):
        """
        5. Gọi API bổ sung category mới sau khi đã có category approved (không ảnh hưởng category cũ)
        """
        # Tao Provider san co category TOUR approved
        provider_user = User.objects.create_user(
            username="provider_5",
            email="provider_5@vietual.com",
            password="Password123",
            role=UserRole.PROVIDER,
            is_active=True
        )
        profile = ProviderProfile.objects.create(
            user=provider_user,
            business_name="Pro 5 Co.",
            verification_document="documents/biz.pdf",
            bank_code="TCB",
            bank_account_no="12345678",
            bank_account_holder="PRO 5"
        )
        cat_tour = ProviderServiceCategory.objects.create(
            provider=profile,
            category=ServiceCategoryEnum.TOUR,
            status=VerificationStatusEnum.APPROVED
        )

        self.client.force_authenticate(user=provider_user)
        # Bo sung category VEHICLE
        res = self.client.post(self.categories_url, {"categories": ["vehicle"]}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        cat_tour.refresh_from_db()
        self.assertEqual(cat_tour.status, VerificationStatusEnum.APPROVED)  # Khong bi anh huong

        new_cat = ProviderServiceCategory.objects.get(provider=profile, category=ServiceCategoryEnum.VEHICLE)
        self.assertEqual(new_cat.status, VerificationStatusEnum.PENDING)

    def test_06_add_category_already_pending_blocked_400(self):
        """
        6. Gọi lại API bổ sung cho category đang pending (bị chặn 400, tránh trùng)
        """
        provider_user = User.objects.create_user(
            username="provider_6",
            email="provider_6@vietual.com",
            password="Password123",
            role=UserRole.PROVIDER,
            is_active=True
        )
        profile = ProviderProfile.objects.create(
            user=provider_user,
            business_name="Pro 6 Co.",
            verification_document="documents/biz.pdf",
            bank_code="MB",
            bank_account_no="12345678",
            bank_account_holder="PRO 6"
        )
        ProviderServiceCategory.objects.create(
            provider=profile,
            category=ServiceCategoryEnum.HOUSE,
            status=VerificationStatusEnum.PENDING
        )

        self.client.force_authenticate(user=provider_user)
        # Goi lai bo sung dung danh muc HOUSE dang pending -> bi chan 400
        res = self.client.post(self.categories_url, {"categories": ["house"]}, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("error", res.data)

    def test_07_reapply_rejected_category_creates_new_pending_and_keeps_old_history(self):
        """
        7. Gọi lại cho category đã bị rejected (tạo bản ghi mới thành công, giữ lịch sử bản ghi cũ)
        """
        provider_user = User.objects.create_user(
            username="provider_7",
            email="provider_7@vietual.com",
            password="Password123",
            role=UserRole.PROVIDER,
            is_active=True
        )
        profile = ProviderProfile.objects.create(
            user=provider_user,
            business_name="Pro 7 Co.",
            verification_document="documents/biz.pdf",
            bank_code="ACB",
            bank_account_no="12345678",
            bank_account_holder="PRO 7"
        )
        # Ban ghi SIM cu bi rejected
        old_record = ProviderServiceCategory.objects.create(
            provider=profile,
            category=ServiceCategoryEnum.SIM,
            status=VerificationStatusEnum.REJECTED,
            rejection_reason="Giấy phép viễn thông thiếu mộc đỏ",
            requested_at=timezone.now() - timedelta(days=2)
        )

        self.client.force_authenticate(user=provider_user)
        # Provider nop lai yeu cau cho SIM
        res = self.client.post(self.categories_url, {"categories": ["sim"]}, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Kiem tra ton tai ca 2 ban ghi trong DB
        all_sim_records = ProviderServiceCategory.objects.filter(provider=profile, category="sim").order_by('requested_at')
        self.assertEqual(all_sim_records.count(), 2)
        self.assertEqual(all_sim_records[0].status, VerificationStatusEnum.REJECTED)
        self.assertEqual(all_sim_records[0].rejection_reason, "Giấy phép viễn thông thiếu mộc đỏ")
        self.assertEqual(all_sim_records[1].status, VerificationStatusEnum.PENDING)

    def test_08_provider_login_returns_categories_and_statuses(self):
        """
        Kiểm tra đăng nhập Provider trả về danh sách categories và status tương ứng
        """
        # Tao Provider voi 1 category approved, 1 category pending
        provider_user = User.objects.create_user(
            username="provider_login",
            email="login_pro@vietual.com",
            password="Password123",
            role=UserRole.PROVIDER,
            is_active=True
        )
        profile = ProviderProfile.objects.create(
            user=provider_user,
            business_name="Login Pro Co.",
            verification_document="documents/biz.pdf",
            bank_code="VCB",
            bank_account_no="12345678",
            bank_account_holder="LOGIN PRO"
        )
        ProviderServiceCategory.objects.create(
            provider=profile,
            category=ServiceCategoryEnum.TOUR,
            status=VerificationStatusEnum.APPROVED
        )
        ProviderServiceCategory.objects.create(
            provider=profile,
            category=ServiceCategoryEnum.JOB,
            status=VerificationStatusEnum.PENDING
        )

        res = self.client.post(self.login_url, {
            "identifier": "login_pro@vietual.com",
            "password": "Password123"
        }, format='json')

        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("categories", res.data)
        categories = res.data["categories"]
        self.assertEqual(len(categories), 2)
        
        cat_map = {c["category"]: c["status"] for c in categories}
        self.assertEqual(cat_map["tour"], "approved")
        self.assertEqual(cat_map["job"], "pending")

    def test_09_permission_is_approved_for_category_distinguishes_messages(self):
        """
        Kiểm tra permission IsApprovedForCategory phân biệt rõ thông báo lỗi:
        - Chưa từng đăng ký danh mục
        - Đang chờ duyệt (pending)
        - Đã bị từ chối (rejected kèm lý do)
        - Đã được duyệt (approved)
        """
        provider_user = User.objects.create_user(
            username="perm_provider",
            email="perm@vietual.com",
            password="Password123",
            role=UserRole.PROVIDER,
            is_active=True
        )
        profile = ProviderProfile.objects.create(
            user=provider_user,
            business_name="Perm Co.",
            verification_document="documents/biz.pdf",
            bank_code="VCB",
            bank_account_no="12345678",
            bank_account_holder="PERM CO"
        )
        # Tao category HOUSE pending, SIM rejected, TOUR approved
        ProviderServiceCategory.objects.create(
            provider=profile,
            category=ServiceCategoryEnum.HOUSE,
            status=VerificationStatusEnum.PENDING
        )
        ProviderServiceCategory.objects.create(
            provider=profile,
            category=ServiceCategoryEnum.SIM,
            status=VerificationStatusEnum.REJECTED,
            rejection_reason="Thiếu giấy phép kinh doanh viễn thông"
        )
        ProviderServiceCategory.objects.create(
            provider=profile,
            category=ServiceCategoryEnum.TOUR,
            status=VerificationStatusEnum.APPROVED
        )

        permission = IsApprovedForCategory()
        factory = APIRequestFactory()

        # 1. Chua tung dang ky (JOB)
        req_job = factory.post('/api/services/', {'category': 'job'}, format='json')
        drf_req_job = Request(req_job, parsers=[JSONParser()])
        drf_req_job.user = provider_user
        drf_req_job._request.user = provider_user
        self.assertFalse(permission.has_permission(drf_req_job, None))
        self.assertIn("chưa từng đăng ký", permission.message.lower())

        # 2. Dang cho duyet (HOUSE)
        req_house = factory.post('/api/services/', {'category': 'house'}, format='json')
        drf_req_house = Request(req_house, parsers=[JSONParser()])
        drf_req_house.user = provider_user
        drf_req_house._request.user = provider_user
        self.assertFalse(permission.has_permission(drf_req_house, None))
        self.assertIn("chờ admin phê duyệt", permission.message.lower())

        # 3. Bi tu choi (SIM)
        req_sim = factory.post('/api/services/', {'category': 'sim'}, format='json')
        drf_req_sim = Request(req_sim, parsers=[JSONParser()])
        drf_req_sim.user = provider_user
        drf_req_sim._request.user = provider_user
        self.assertFalse(permission.has_permission(drf_req_sim, None))
        self.assertIn("từ chối", permission.message.lower())
        self.assertIn("Thiếu giấy phép kinh doanh viễn thông", permission.message)

        # 4. Da duyet (TOUR) -> Cho phep pass
        req_tour = factory.post('/api/services/', {'category': 'tour'}, format='json')
        drf_req_tour = Request(req_tour, parsers=[JSONParser()])
        drf_req_tour.user = provider_user
        drf_req_tour._request.user = provider_user
        self.assertTrue(permission.has_permission(drf_req_tour, None))
