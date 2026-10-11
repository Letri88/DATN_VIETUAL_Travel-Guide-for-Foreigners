from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from apps.users.models import UserRole, ProviderProfile, ForeignerProfile
from apps.common.models import Category, Region, ServiceTypeEnum
from apps.services.models import (
    Service, ServiceType, ServiceStatus,
    TourDetail, TourDeparture, ListingDetail, ServiceMedia, MediaTypeEnum
)

User = get_user_model()

class AdminServiceModerationTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

        # 1. Tao User Admin
        self.admin_user = User.objects.create_user(
            username='admin_moderator',
            email='admin@vietual.com',
            password='AdminPassword123!',
            role=UserRole.ADMIN
        )

        # 2. Tao User Provider
        self.provider_user = User.objects.create_user(
            username='provider_travel',
            email='provider@vietual.com',
            password='ProviderPassword123!',
            role=UserRole.PROVIDER
        )
        self.provider_profile = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name="Vietual Travel Co.",
            bank_code="NCB",
            bank_account_no="123456789",
            bank_account_holder="VIETUAL TRAVEL"
        )

        # 3. Tao User Foreigner (Khong co quyen admin)
        self.foreigner_user = User.objects.create_user(
            username='foreigner_john',
            email='john@gmail.com',
            password='JohnPassword123!',
            role=UserRole.FOREIGNER
        )

        # 4. Master Data
        self.cat_tour = Category.objects.create(name="Tour du lịch", service_type=ServiceTypeEnum.BOOKABLE)
        self.cat_vehicle = Category.objects.create(name="Thuê xe", service_type=ServiceTypeEnum.LISTING)
        self.region_hanoi = Region.objects.create(name="Hà Nội", province="Hà Nội")
        self.region_danang = Region.objects.create(name="Hải Châu", province="Đà Nẵng")

        # 5. Dịch vụ Tour (Pending Review)
        self.tour_service = Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_tour,
            region=self.region_hanoi,
            service_type=ServiceType.TOUR,
            title="Tour Hạ Long 2N1Đ Sang Trọng",
            description="Khám phá vịnh Hạ Long tuyệt đẹp với du thuyền 5 sao.",
            price=2500000.00,
            status=ServiceStatus.PENDING_REVIEW
        )
        self.tour_detail = TourDetail.objects.create(
            service=self.tour_service,
            max_seats_per_departure=15,
            itinerary=[
                {"day": 1, "location_name": "Hà Nội", "lat": 21.0285, "lng": 105.8542, "description": "Đón khách"},
                {"day": 2, "location_name": "Vịnh Hạ Long", "lat": 20.9101, "lng": 107.1839, "description": "Chèo kayak"}
            ]
        )
        TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date="2026-11-01",
            seats_available=15
        )
        ServiceMedia.objects.create(
            service=self.tour_service,
            media_type=MediaTypeEnum.IMAGE,
            file_url="https://res.cloudinary.com/demo/image/upload/halong.jpg",
            order_index=0
        )

        # 6. Dịch vụ Xe (Pending Review) với extra_attributes thông số xe
        self.vehicle_service = Service.objects.create(
            provider=self.provider_profile,
            category=self.cat_vehicle,
            region=self.region_danang,
            service_type=ServiceType.VEHICLE,
            title="Cho thuê xe máy Honda Air Blade 125cc",
            description="Xe máy mới 100%, bảo dưỡng định kỳ, giao xe tận nơi.",
            price=150000.00,
            status=ServiceStatus.PENDING_REVIEW
        )
        self.vehicle_detail = ListingDetail.objects.create(
            service=self.vehicle_service,
            extra_attributes={
                "vehicle_type": "Xe máy tay ga (Scooter)",
                "brand_model": "Honda Air Blade 125",
                "engine_capacity": "125cc",
                "transmission": "Tự động (AT)",
                "seats": 2,
                "fuel_type": "Xăng",
                "helmet_included": True,
                "phone_holder": True,
                "delivery_supported": True,
                "detailed_address": "123 Trần Phú, Hải Châu, Đà Nẵng"
            }
        )

    def test_01_non_admin_cannot_access_moderation(self):
        """Foreigner va Provider khong the truy cap API kiem duyet (403/401)"""
        # Unauthenticated
        res = self.client.get('/api/admin/services/')
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

        # Foreigner
        self.client.force_authenticate(user=self.foreigner_user)
        res = self.client.get('/api/admin/services/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Provider
        self.client.force_authenticate(user=self.provider_user)
        res = self.client.get('/api/admin/services/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        # Action approve
        res = self.client.post(f'/api/admin/services/{self.tour_service.id}/approve/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_02_admin_list_services_and_counts(self):
        """Admin lay danh sach dich vu cho duyet kem thong ke counts va pagination"""
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.get('/api/admin/services/?status=pending_review')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertIn('counts', res.data)
        self.assertIn('results', res.data)
        self.assertIn('pagination', res.data)
        self.assertEqual(res.data['counts']['pending_review'], 2)
        self.assertEqual(len(res.data['results']), 2)
        self.assertEqual(res.data['pagination']['total_items'], 2)

    def test_03_admin_filter_by_service_type_and_search(self):
        """Admin loc theo service_type=vehicle: counts va results linh hoat theo loai hinh"""
        self.client.force_authenticate(user=self.admin_user)
        
        # Loc xe
        res_vehicle = self.client.get('/api/admin/services/?service_type=vehicle')
        self.assertEqual(res_vehicle.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_vehicle.data['results']), 1)
        self.assertEqual(res_vehicle.data['results'][0]['id'], self.vehicle_service.id)
        # Counts linh hoạt phản ánh xe
        self.assertEqual(res_vehicle.data['counts']['all'], 1)
        self.assertEqual(res_vehicle.data['counts']['pending_review'], 1)

        # Tim kiem theo tu khoa
        res_search = self.client.get('/api/admin/services/?search=Hạ Long')
        self.assertEqual(res_search.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res_search.data['results']), 1)
        self.assertEqual(res_search.data['results'][0]['id'], self.tour_service.id)

    def test_04_admin_get_service_detail(self):
        """Admin xem chi tiet day du Tour va Xe (itinerary, extra_attributes, provider info)"""
        self.client.force_authenticate(user=self.admin_user)
        
        # Chi tiet Tour
        res_tour = self.client.get(f'/api/admin/services/{self.tour_service.id}/')
        self.assertEqual(res_tour.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res_tour.data['tour_detail'])
        self.assertEqual(len(res_tour.data['tour_detail']['itinerary']), 2)
        self.assertEqual(res_tour.data['provider_info']['business_name'], "Vietual Travel Co.")
        self.assertEqual(len(res_tour.data['media_files']), 1)

        # Chi tiet Xe
        res_vehicle = self.client.get(f'/api/admin/services/{self.vehicle_service.id}/')
        self.assertEqual(res_vehicle.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res_vehicle.data['listing_detail'])
        specs = res_vehicle.data['listing_detail']['extra_attributes']
        self.assertEqual(specs['brand_model'], "Honda Air Blade 125")
        self.assertEqual(specs['engine_capacity'], "125cc")

    def test_05_admin_approve_service_success(self):
        """Admin phe duyet dich vu: status chuyen sang published va reset rejection_reason"""
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.post(f'/api/admin/services/{self.tour_service.id}/approve/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['success'])
        self.assertEqual(res.data['status'], ServiceStatus.PUBLISHED)

        # Kiem tra trong Database
        self.tour_service.refresh_from_db()
        self.assertEqual(self.tour_service.status, ServiceStatus.PUBLISHED)
        self.assertIsNone(self.tour_service.rejection_reason)
        self.assertEqual(self.tour_service.reviewed_by, self.admin_user)
        self.assertIsNotNone(self.tour_service.reviewed_at)

    def test_06_admin_reject_and_unpublish_service(self):
        """Admin tu choi / go bo bai dang vi pham kem ly do"""
        self.client.force_authenticate(user=self.admin_user)
        payload = {
            "rejection_reason": "Hình ảnh xe bị mờ và không đúng dòng xe đã đăng ký."
        }
        res = self.client.post(f'/api/admin/services/{self.vehicle_service.id}/reject/', data=payload)
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertTrue(res.data['success'])
        self.assertEqual(res.data['status'], ServiceStatus.REJECTED)

        # Kiem tra trong Database
        self.vehicle_service.refresh_from_db()
        self.assertEqual(self.vehicle_service.status, ServiceStatus.REJECTED)
        self.assertEqual(self.vehicle_service.rejection_reason, payload['rejection_reason'])
        self.assertEqual(self.vehicle_service.reviewed_by, self.admin_user)
        self.assertIsNotNone(self.vehicle_service.reviewed_at)

    def test_07_admin_reject_service_validation_errors(self):
        """Admin tu choi nhung khong nhap ly do hoac ly do qua ngan (< 5 ky tu) bi loi 400"""
        self.client.force_authenticate(user=self.admin_user)
        
        # Rỗng
        res_empty = self.client.post(f'/api/admin/services/{self.tour_service.id}/reject/', data={"rejection_reason": ""})
        self.assertEqual(res_empty.status_code, status.HTTP_400_BAD_REQUEST)

        # Ngắn (< 5 ký tự)
        res_short = self.client.post(f'/api/admin/services/{self.tour_service.id}/reject/', data={"rejection_reason": "sai"})
        self.assertEqual(res_short.status_code, status.HTTP_400_BAD_REQUEST)

    def test_08_admin_pagination_check(self):
        """Kiem tra phan trang pagination page va page_size"""
        self.client.force_authenticate(user=self.admin_user)
        res = self.client.get('/api/admin/services/?page=1&page_size=1')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data['results']), 1)
        self.assertEqual(res.data['pagination']['page'], 1)
        self.assertEqual(res.data['pagination']['page_size'], 1)
        self.assertEqual(res.data['pagination']['total_items'], 2)
        self.assertEqual(res.data['pagination']['total_pages'], 2)
        self.assertTrue(res.data['pagination']['has_next'])
        self.assertFalse(res.data['pagination']['has_prev'])
