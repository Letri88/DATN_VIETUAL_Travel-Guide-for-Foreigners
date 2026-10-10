import json
from decimal import Decimal
from django.utils import timezone
from datetime import timedelta
from rest_framework.test import APITestCase
from rest_framework import status

from apps.users.models import (
    User, UserRole, ProviderProfile, 
    ProviderServiceCategory, VerificationStatusEnum
)
from apps.common.models import Category, Region, ServiceTypeEnum
from apps.services.models import (
    Service, ServiceType, ServiceStatus,
    TourDetail, TourDeparture, ListingDetail, ServiceMedia
)

class ProviderServiceCRUDTests(APITestCase):
    def setUp(self):
        # 1. Tao Danh muc va Khu vuc
        self.category_tour = Category.objects.create(name="Tour du lịch", service_type=ServiceTypeEnum.BOOKABLE)
        self.category_house = Category.objects.create(name="Nhà ở & Căn hộ", service_type=ServiceTypeEnum.LISTING)
        self.region_hn = Region.objects.create(name="Hoàn Kiếm", province="Hà Nội")

        # 2. Tao Provider 1 (Owner)
        self.user_p1 = User.objects.create_user(
            username="provider_one",
            email="p1@vietual.com",
            password="Password123",
            role=UserRole.PROVIDER,
            is_active=True
        )
        self.profile1 = ProviderProfile.objects.create(
            user=self.user_p1,
            business_name="Vietnam Travel Co.",
            verification_document="documents/biz1.pdf",
            bank_code="VCB",
            bank_account_no="1111222233",
            bank_account_holder="VIETNAM TRAVEL CO"
        )
        # Provider 1: TOUR approved, HOUSE pending, VEHICLE rejected
        ProviderServiceCategory.objects.create(
            provider=self.profile1,
            category=ServiceType.TOUR,
            status=VerificationStatusEnum.APPROVED
        )
        ProviderServiceCategory.objects.create(
            provider=self.profile1,
            category=ServiceType.HOUSE,
            status=VerificationStatusEnum.PENDING
        )
        ProviderServiceCategory.objects.create(
            provider=self.profile1,
            category=ServiceType.VEHICLE,
            status=VerificationStatusEnum.REJECTED,
            rejection_reason="Giấy phép kinh doanh không khớp loại hình xe"
        )

        # 3. Tao Provider 2 (Other Provider)
        self.user_p2 = User.objects.create_user(
            username="provider_two",
            email="p2@vietual.com",
            password="Password123",
            role=UserRole.PROVIDER,
            is_active=True
        )
        self.profile2 = ProviderProfile.objects.create(
            user=self.user_p2,
            business_name="Saigon Rental Hub",
            verification_document="documents/biz2.pdf",
            bank_code="TCB",
            bank_account_no="4444555566",
            bank_account_holder="SAIGON RENTAL"
        )
        ProviderServiceCategory.objects.create(
            provider=self.profile2,
            category=ServiceType.HOUSE,
            status=VerificationStatusEnum.APPROVED
        )

        # 4. Tao Foreigner (Khách nước ngoài / user thường)
        self.user_foreigner = User.objects.create_user(
            username="john_doe",
            email="john@example.com",
            password="Password123",
            role=UserRole.FOREIGNER,
            is_active=True
        )

    def test_01_create_service_approved_category_success_status_pending_review(self):
        """Provider tạo dịch vụ với danh mục đã approved -> thành công, status=pending_review"""
        self.client.force_authenticate(user=self.user_p1)
        url = "/api/provider/services/"
        payload = {
            "category": self.category_tour.id,
            "region": self.region_hn.id,
            "service_type": "tour",
            "title": "Hanoi Old Quarter Walking Food Tour",
            "description": "Experience Hanoi street food with local guides.",
            "price": "450000.00",
            "tour_detail": {
                "itinerary": [
                    {"time": "08:00", "title": "Meet at Dong Kinh Nghia Thuc Square"},
                    {"time": "09:30", "title": "Taste Pho & Egg Coffee"}
                ],
                "max_seats_per_departure": 15,
                "departures": [
                    {
                        "departure_date": (timezone.now() + timedelta(days=2)).date().isoformat(),
                        "seats_available": 15
                    }
                ]
            },
            "media_files": [
                {
                    "media_type": "image",
                    "file_url": "https://cdn.vietmate.vn/tour/hanoi_street_food_1.jpg",
                    "thumbnail_url": "https://cdn.vietmate.vn/tour/thumb_1.jpg",
                    "order_index": 0
                }
            ]
        }
        response = self.client.post(url, data=payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.data
        self.assertEqual(data['status'], ServiceStatus.PENDING_REVIEW)
        self.assertEqual(data['service_type'], 'tour')
        self.assertEqual(data['provider'], self.profile1.id)
        self.assertIsNotNone(data['tour_detail'])
        self.assertEqual(len(data['tour_detail']['departures']), 1)
        self.assertEqual(len(data['media_files']), 1)

        # Kiểm tra trực tiếp DB
        created_service = Service.objects.get(id=data['id'])
        self.assertEqual(created_service.status, ServiceStatus.PENDING_REVIEW)
        self.assertEqual(created_service.tour_detail.max_seats_per_departure, 15)

    def test_02_create_service_unapproved_category_fails_403(self):
        """Provider tạo dịch vụ với category chưa approved (pending, rejected hoặc chưa đăng ký) -> 403 Forbidden"""
        self.client.force_authenticate(user=self.user_p1)
        url = "/api/provider/services/"

        # 1. Test với category đang PENDING (HOUSE)
        payload_house = {
            "category": self.category_house.id,
            "region": self.region_hn.id,
            "service_type": "house",
            "title": "Cozy Studio near Hoan Kiem",
            "description": "Fully furnished studio apartment.",
            "price": "8000000.00"
        }
        res_house = self.client.post(url, data=payload_house, format='json')
        self.assertEqual(res_house.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("đang chờ Admin phê duyệt", res_house.data.get('detail', ''))

        # 2. Test với category đã bị REJECTED (VEHICLE)
        payload_vehicle = {
            "category": self.category_house.id,
            "region": self.region_hn.id,
            "service_type": "vehicle",
            "title": "Motorbike Rental",
            "description": "Honda Lead 125cc",
            "price": "150000.00"
        }
        res_vehicle = self.client.post(url, data=payload_vehicle, format='json')
        self.assertEqual(res_vehicle.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("bị từ chối", res_vehicle.data.get('detail', ''))

        # 3. Test với category CHƯA TỪNG ĐĂNG KÝ (SIM)
        payload_sim = {
            "category": self.category_house.id,
            "region": self.region_hn.id,
            "service_type": "sim",
            "title": "Viettel Tourist eSIM 30 Days",
            "description": "High speed data eSIM",
            "price": "250000.00"
        }
        res_sim = self.client.post(url, data=payload_sim, format='json')
        self.assertEqual(res_sim.status_code, status.HTTP_403_FORBIDDEN)
        self.assertIn("chưa từng đăng ký danh mục", res_sim.data.get('detail', ''))

    def test_03_provider_list_own_services_only(self):
        """Provider chỉ nhìn thấy danh sách dịch vụ của chính mình"""
        # Tạo 1 service cho p1 và 1 service cho p2
        s1 = Service.objects.create(
            provider=self.profile1,
            category=self.category_tour,
            region=self.region_hn,
            service_type=ServiceType.TOUR,
            title="P1 Tour Service",
            description="Tour by P1",
            price=Decimal("100000"),
            status=ServiceStatus.PENDING_REVIEW
        )
        s2 = Service.objects.create(
            provider=self.profile2,
            category=self.category_house,
            region=self.region_hn,
            service_type=ServiceType.HOUSE,
            title="P2 House Service",
            description="House by P2",
            price=Decimal("5000000"),
            status=ServiceStatus.PUBLISHED
        )

        self.client.force_authenticate(user=self.user_p1)
        res = self.client.get("/api/provider/services/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        service_ids = [s['id'] for s in res.data]
        self.assertIn(s1.id, service_ids)
        self.assertNotIn(s2.id, service_ids)

    def test_04_update_service_resets_status_to_pending_review(self):
        """QUY TẮC CỐT LÕI: Dịch vụ đang PUBLISHED, khi Provider chỉnh sửa (PUT/PATCH) phải tự động chuyển về PENDING_REVIEW"""
        service = Service.objects.create(
            provider=self.profile1,
            category=self.category_tour,
            region=self.region_hn,
            service_type=ServiceType.TOUR,
            title="Published Tour",
            description="Active Tour",
            price=Decimal("200000"),
            status=ServiceStatus.PUBLISHED
        )
        TourDetail.objects.create(service=service, itinerary=[], max_seats_per_departure=10)

        self.client.force_authenticate(user=self.user_p1)
        url = f"/api/provider/services/{service.id}/"
        patch_payload = {
            "title": "Published Tour (Updated Title)",
            "price": "250000.00"
        }
        res = self.client.patch(url, data=patch_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['status'], ServiceStatus.PENDING_REVIEW)
        self.assertEqual(res.data['title'], "Published Tour (Updated Title)")

        service.refresh_from_db()
        self.assertEqual(service.status, ServiceStatus.PENDING_REVIEW)
        self.assertEqual(service.price, Decimal("250000.00"))

    def test_05_update_or_delete_other_provider_service_forbidden(self):
        """Provider 1 không thể sửa hoặc xóa dịch vụ của Provider 2"""
        s2 = Service.objects.create(
            provider=self.profile2,
            category=self.category_house,
            region=self.region_hn,
            service_type=ServiceType.HOUSE,
            title="P2 Private House",
            description="Luxury Villa",
            price=Decimal("15000000"),
            status=ServiceStatus.PUBLISHED
        )

        self.client.force_authenticate(user=self.user_p1)
        url = f"/api/provider/services/{s2.id}/"

        # Thử PATCH
        res_patch = self.client.patch(url, data={"title": "Hacked Title"}, format='json')
        self.assertIn(res_patch.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])

        # Thử DELETE
        res_del = self.client.delete(url)
        self.assertIn(res_del.status_code, [status.HTTP_403_FORBIDDEN, status.HTTP_404_NOT_FOUND])

        # Kiểm tra DB không bị thay đổi
        s2.refresh_from_db()
        self.assertEqual(s2.title, "P2 Private House")

    def test_06_delete_own_service_success(self):
        """Provider xóa dịch vụ của chính mình -> thành công 204"""
        service = Service.objects.create(
            provider=self.profile1,
            category=self.category_tour,
            region=self.region_hn,
            service_type=ServiceType.TOUR,
            title="Tour to Delete",
            description="Temp",
            price=Decimal("100000"),
            status=ServiceStatus.PENDING_REVIEW
        )

        self.client.force_authenticate(user=self.user_p1)
        url = f"/api/provider/services/{service.id}/"
        res = self.client.delete(url)
        self.assertEqual(res.status_code, status.HTTP_204_NO_CONTENT)
        self.assertFalse(Service.objects.filter(id=service.id).exists())

    def test_07_foreigner_cannot_access_provider_services_crud(self):
        """Người dùng thông thường (Foreigner) không được truy cập API Provider Services"""
        self.client.force_authenticate(user=self.user_foreigner)
        
        # Test GET
        res_get = self.client.get("/api/provider/services/")
        self.assertEqual(res_get.status_code, status.HTTP_403_FORBIDDEN)

        # Test POST
        res_post = self.client.post("/api/provider/services/", data={}, format='json')
        self.assertEqual(res_post.status_code, status.HTTP_403_FORBIDDEN)

    def test_08_provider_service_meta_endpoint(self):
        """Provider có thể lấy thông tin metadata (categories, regions, service_types) để điền form"""
        self.client.force_authenticate(user=self.user_p1)
        res = self.client.get("/api/provider/services/meta/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn("categories", res.data)
        self.assertIn("regions", res.data)
        self.assertIn("service_types", res.data)
        self.assertTrue(len(res.data["service_types"]) >= 5)

    def test_09_upload_service_media_success(self):
        """Provider có thể tải lên tệp ảnh hợp lệ cho dịch vụ"""
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.client.force_authenticate(user=self.user_p1)
        
        # Tạo file ảnh giả lập
        image_content = b"fake_image_binary_data"
        test_file = SimpleUploadedFile("cover.jpg", image_content, content_type="image/jpeg")
        
        response = self.client.post(
            "/api/provider/services/upload-media/",
            data={"file": test_file},
            format="multipart"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("file_url", response.data)
        self.assertTrue(response.data["file_url"].endswith(".jpg"))

    def test_10_upload_service_media_invalid_extension_fails(self):
        """Tải lên tệp không đúng định dạng ảnh bị từ chối 400"""
        from django.core.files.uploadedfile import SimpleUploadedFile
        self.client.force_authenticate(user=self.user_p1)
        
        bad_file = SimpleUploadedFile("script.py", b"print('hack')", content_type="text/plain")
        response = self.client.post(
            "/api/provider/services/upload-media/",
            data={"file": bad_file},
            format="multipart"
        )
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("không được hỗ trợ", response.data.get("error", ""))

    def test_11_service_rejection_reason_displayed_and_cleared_on_update(self):
        """Dịch vụ bị từ chối có rejection_reason; khi Provider sửa lại và gửi duyệt lại thì rejection_reason được xóa và status chuyển về pending_review"""
        service = Service.objects.create(
            provider=self.profile1,
            category=self.category_tour,
            region=self.region_hn,
            service_type=ServiceType.TOUR,
            title="Rejected Tour",
            description="Tour bi tu choi",
            price=Decimal("300000"),
            status=ServiceStatus.REJECTED,
            rejection_reason="Ảnh bìa chưa đạt yêu cầu, vui lòng cập nhật lại."
        )
        TourDetail.objects.create(service=service, itinerary=[], max_seats_per_departure=15)

        self.client.force_authenticate(user=self.user_p1)
        
        # 1. Xem chi tiết -> Có rejection_reason
        res_get = self.client.get(f"/api/provider/services/{service.id}/")
        self.assertEqual(res_get.status_code, status.HTTP_200_OK)
        self.assertEqual(res_get.data["status"], "rejected")
        self.assertEqual(res_get.data["rejection_reason"], "Ảnh bìa chưa đạt yêu cầu, vui lòng cập nhật lại.")

        # 2. Sửa lại và gửi duyệt lại
        patch_payload = {
            "title": "Rejected Tour (Đã sửa lại ảnh)",
            "price": "350000.00"
        }
        res_patch = self.client.patch(f"/api/provider/services/{service.id}/", data=patch_payload, format="json")
        self.assertEqual(res_patch.status_code, status.HTTP_200_OK)
        self.assertEqual(res_patch.data["status"], ServiceStatus.PENDING_REVIEW)
        self.assertIsNone(res_patch.data["rejection_reason"])

        # 3. Kiểm tra DB
        service.refresh_from_db()
        self.assertEqual(service.status, ServiceStatus.PENDING_REVIEW)
        self.assertIsNone(service.rejection_reason)

    def test_12_upload_multiple_service_media_success(self):
        """Test Provider tải lên nhiều ảnh minh họa cùng lúc."""
        self.client.force_authenticate(user=self.user_p1)
        from django.core.files.uploadedfile import SimpleUploadedFile
        f1 = SimpleUploadedFile("img1.png", b"fake image 1", content_type="image/png")
        f2 = SimpleUploadedFile("img2.jpg", b"fake image 2", content_type="image/jpeg")

        response = self.client.post(
            "/api/provider/services/upload-media/",
            {"files": [f1, f2]},
            format="multipart"
        )
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertIn("files", response.data)
        self.assertEqual(len(response.data["files"]), 2)
        self.assertTrue(response.data["files"][0]["file_url"].endswith(".png"))
        self.assertTrue(response.data["files"][1]["file_url"].endswith(".jpg"))

    def test_13_update_service_with_category_id_does_not_fail_permission(self):
        """Test Provider chinh sua dich vu gui category ID khong bi loi 'Chua tung dang ky danh muc X'"""
        service = Service.objects.create(
            provider=self.profile1,
            category=self.category_tour,
            region=self.region_hn,
            service_type=ServiceType.TOUR,
            title="Old Title",
            description="Tour test",
            price=Decimal("300000"),
            status=ServiceStatus.PENDING_REVIEW
        )
        self.client.force_authenticate(user=self.user_p1)
        url = f"/api/provider/services/{service.id}/"
        patch_payload = {
            "title": "Tour Cap Nhat Tieu De",
            "category": self.category_tour.id,
            "price": "350000.00"
        }
        res = self.client.patch(url, data=patch_payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['title'], "Tour Cap Nhat Tieu De")
