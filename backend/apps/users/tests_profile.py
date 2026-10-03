"""
Unit tests cho Chức năng #2: CRUD hồ sơ cá nhân Foreigner (GET/PATCH /api/auth/profile/).
Đã loại bỏ hoàn toàn passport_no và personal_data_consent theo nguyên tắc tối thiểu hoá dữ liệu cá nhân.

Kiểm tra:
- GET /api/auth/profile/: không còn trả về passport_no, personal_data_consent
- PATCH /api/auth/profile/: cập nhật họ tên, quốc tịch, hạn visa
- PATCH /api/auth/profile/: trả lỗi rõ ràng 400 (unknown field) nếu client gửi passport_no hoặc personal_data_consent
- Ràng buộc hạn visa không được ở quá khứ
- Bảo mật JWT không xem/sửa hồ sơ của người khác
"""
import datetime
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.users.models import User, ForeignerProfile

PROFILE_URL = '/api/auth/profile/'


def make_foreigner(email='foreigner@example.com', password='Password123!'):
    """Helper: tạo user role=foreigner đã kích hoạt."""
    user = User.objects.create_user(
        username=email.split('@')[0],
        email=email,
        password=password,
        role='foreigner',
        is_active=True,
    )
    return user


def client_for(user):
    """Helper: trả về APIClient đã set JWT Bearer token của user."""
    refresh = RefreshToken.for_user(user)
    c = APIClient()
    c.credentials(HTTP_AUTHORIZATION=f'Bearer {str(refresh.access_token)}')
    return c


class ProfileGetTest(TestCase):
    """TC01-TC02: GET /api/auth/profile/"""

    def setUp(self):
        self.user = make_foreigner()
        self.client = client_for(self.user)

    def test_tc01_get_profile_returns_200_without_passport_or_consent(self):
        """TC01: GET trả về 200, KHÔNG chứa passport_no hay personal_data_consent."""
        resp = self.client.get(PROFILE_URL)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['status'], 'success')
        data = resp.data['data']

        # Các trường phải có
        for field in ['full_name', 'nationality', 'visa_expiry_date', 'preferred_language']:
            self.assertIn(field, data)

        # Các trường đã bị loại bỏ tuyệt đối không được xuất hiện trong response
        self.assertNotIn('passport_no', data)
        self.assertNotIn('personal_data_consent', data)
        self.assertIsNone(data['visa_expiry_date'])

    def test_tc02_get_unauthenticated_returns_401(self):
        """TC02: Truy cập hồ sơ khi chưa đăng nhập -> 401."""
        anon = APIClient()
        resp = anon.get(PROFILE_URL)
        self.assertIn(resp.status_code,
                      [status.HTTP_401_UNAUTHORIZED, status.HTTP_403_FORBIDDEN])


class ProfilePatchTest(TestCase):
    """TC03-TC10: PATCH /api/auth/profile/"""

    def setUp(self):
        self.user = make_foreigner()
        self.client = client_for(self.user)

    def test_tc03_update_valid_profile(self):
        """TC03: Cập nhật hợp lệ họ tên và quốc tịch -> 200."""
        resp = self.client.patch(PROFILE_URL, {
            'full_name': 'John Doe',
            'nationality': 'American',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['data']['full_name'], 'John Doe')
        self.assertEqual(resp.data['data']['nationality'], 'American')
        self.assertNotIn('passport_no', resp.data['data'])
        self.assertNotIn('personal_data_consent', resp.data['data'])

    def test_tc04_sending_passport_no_returns_400_unknown_field(self):
        """TC04: Client cũ gửi passport_no -> trả lỗi rõ ràng 400 (unknown field)."""
        resp = self.client.patch(PROFILE_URL, {
            'full_name': 'John Doe',
            'nationality': 'American',
            'passport_no': 'A12345678',
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(resp.data['status'], 'error')
        self.assertIn('passport_no', resp.data.get('errors', {}))

    def test_tc05_sending_personal_data_consent_returns_400_unknown_field(self):
        """TC05: Client cũ gửi personal_data_consent -> trả lỗi rõ ràng 400 (unknown field)."""
        resp = self.client.patch(PROFILE_URL, {
            'full_name': 'John Doe',
            'nationality': 'American',
            'personal_data_consent': True,
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(resp.data['status'], 'error')
        self.assertIn('personal_data_consent', resp.data.get('errors', {}))

    def test_tc06_past_visa_date_returns_400(self):
        """TC06: visa_expiry_date là ngày quá khứ -> lỗi 400."""
        yesterday = (timezone.localdate() - datetime.timedelta(days=1)).isoformat()
        resp = self.client.patch(PROFILE_URL, {
            'full_name': 'John Doe',
            'nationality': 'American',
            'visa_expiry_date': yesterday,
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('visa_expiry_date', resp.data.get('errors', {}))

    def test_tc07_future_visa_date_succeeds(self):
        """TC07: visa_expiry_date tương lai -> 200, lưu chính xác."""
        future = (timezone.localdate() + datetime.timedelta(days=180)).isoformat()
        resp = self.client.patch(PROFILE_URL, {
            'full_name': 'John Doe',
            'nationality': 'American',
            'visa_expiry_date': future,
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['data']['visa_expiry_date'], future)

    def test_tc08_null_visa_date_succeeds(self):
        """TC08: visa_expiry_date=null -> hợp lệ (xóa hạn visa)."""
        resp = self.client.patch(PROFILE_URL, {
            'full_name': 'John Doe',
            'nationality': 'American',
            'visa_expiry_date': None,
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIsNone(resp.data['data']['visa_expiry_date'])

    def test_tc09_empty_full_name_or_nationality_returns_400(self):
        """TC09: Để trống họ tên hoặc quốc tịch -> 400."""
        r1 = self.client.patch(PROFILE_URL, {'full_name': '   ', 'nationality': 'American'}, format='json')
        self.assertEqual(r1.status_code, status.HTTP_400_BAD_REQUEST)

        r2 = self.client.patch(PROFILE_URL, {'full_name': 'Valid Name', 'nationality': ''}, format='json')
        self.assertEqual(r2.status_code, status.HTTP_400_BAD_REQUEST)

    def test_tc10_cannot_access_other_user_profile(self):
        """TC10 (Bảo mật): Không thể xem/sửa hồ sơ của user khác qua JWT của mình."""
        other = make_foreigner('other@example.com', 'OtherPass1!')
        other_profile, _ = ForeignerProfile.objects.get_or_create(user=other)
        other_profile.full_name = 'Other Person'
        other_profile.nationality = 'British'
        other_profile.save()

        # User 1 GET -> chỉ thấy profile của mình
        resp = self.client.get(PROFILE_URL)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertNotEqual(resp.data['data']['full_name'], 'Other Person')

        # Cố inject user id của người khác trong body -> chỉ sửa của mình
        resp2 = self.client.patch(PROFILE_URL, {
            'full_name': 'Hacker',
            'nationality': 'HackerNation',
            'user': other.id,
        }, format='json')
        if resp2.status_code == status.HTTP_200_OK:
            other_profile.refresh_from_db()
            self.assertEqual(other_profile.full_name, 'Other Person')


class ProfileFullFlowTest(TestCase):
    """TC11: Toàn bộ luồng Foreigner Profile: xem rỗng -> cập nhật -> xem lại."""

    def test_tc11_full_foreigner_profile_flow(self):
        user = make_foreigner('flow@test.com', 'FlowPass1!')
        c = client_for(user)

        # B1: GET hồ sơ rỗng
        r1 = c.get(PROFILE_URL)
        self.assertEqual(r1.status_code, 200)
        self.assertNotIn('passport_no', r1.data['data'])
        self.assertNotIn('personal_data_consent', r1.data['data'])

        # B2: Cập nhật thông tin hợp lệ
        future = (timezone.localdate() + datetime.timedelta(days=365)).isoformat()
        r2 = c.patch(PROFILE_URL, {
            'full_name': 'Flow Tester',
            'nationality': 'Vietnamese',
            'visa_expiry_date': future,
        }, format='json')
        self.assertEqual(r2.status_code, 200)
        self.assertEqual(r2.data['data']['full_name'], 'Flow Tester')
        self.assertEqual(r2.data['data']['nationality'], 'Vietnamese')
        self.assertEqual(r2.data['data']['visa_expiry_date'], future)

        # B3: GET lại kiểm tra tính toàn vẹn
        r3 = c.get(PROFILE_URL)
        self.assertEqual(r3.status_code, 200)
        self.assertEqual(r3.data['data']['full_name'], 'Flow Tester')
        self.assertEqual(r3.data['data']['nationality'], 'Vietnamese')
        self.assertEqual(r3.data['data']['visa_expiry_date'], future)
        self.assertNotIn('passport_no', r3.data['data'])
        self.assertNotIn('personal_data_consent', r3.data['data'])
