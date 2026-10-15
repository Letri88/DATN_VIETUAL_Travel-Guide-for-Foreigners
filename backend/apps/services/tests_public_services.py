from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient
from rest_framework import status
from datetime import timedelta

from apps.users.models import User, ProviderProfile
from apps.common.models import Category, Region
from apps.services.models import (
    Service, ServiceType, ServiceStatus,
    TourDetail, TourDeparture, ListingDetail, ServiceMedia
)

class PublicServicesApiTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        
        # Tạo user & provider
        self.provider_user = User.objects.create_user(
            username='danang_travel',
            email='danang_travel@example.com',
            password='Password123!',
            role='provider'
        )
        self.provider = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name='Danang Travel Express',
            bank_code='VCB',
            bank_account_no='0123456789',
            bank_account_holder='DANANG TRAVEL EXPRESS'
        )
        
        # Tạo Category & Region
        self.cat_tour = Category.objects.create(name='Tour sinh thái', service_type='tour')
        self.cat_house = Category.objects.create(name='Căn hộ view biển', service_type='house')
        self.region_danang = Region.objects.create(name='Đà Nẵng', province='Đà Nẵng')
        self.region_hanoi = Region.objects.create(name='Hà Nội', province='Hà Nội')
        
        # 1. Dịch vụ Tour ĐÃ XUẤT BẢN
        self.tour_published = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region_danang,
            service_type=ServiceType.TOUR,
            title='Tour Khám phá Ngũ Hành Sơn & Hội An',
            description='Trải nghiệm văn hóa di sản và ẩm thực miền Trung',
            price=1200000,
            status=ServiceStatus.PUBLISHED
        )
        self.tour_detail = TourDetail.objects.create(
            service=self.tour_published,
            itinerary=[{"day": 1, "title": "Ngũ Hành Sơn", "desc": "Leo núi và vãn cảnh chùa"}],
            max_seats_per_departure=25
        )
        # Ngày khởi hành tương lai
        self.dep1 = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=timezone.now().date() + timedelta(days=3),
            seats_available=15
        )
        ServiceMedia.objects.create(
            service=self.tour_published,
            media_type='image',
            file_url='https://example.com/hoian.jpg',
            order_index=0
        )
        
        # 2. Dịch vụ House ĐÃ XUẤT BẢN
        self.house_published = Service.objects.create(
            provider=self.provider,
            category=self.cat_house,
            region=self.region_hanoi,
            service_type=ServiceType.HOUSE,
            title='Căn hộ 2 phòng ngủ Hồ Tây',
            description='Đầy đủ tiện nghi nội thất cao cấp',
            price=15000000,
            status=ServiceStatus.PUBLISHED
        )
        ListingDetail.objects.create(
            service=self.house_published,
            area_sqm=75.5,
            min_lease_months=6,
            extra_attributes={"wifi": True, "pool": True}
        )

        # 3. Dịch vụ CHỜ DUYỆT (PENDING_REVIEW)
        self.tour_pending = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region_danang,
            service_type=ServiceType.TOUR,
            title='Tour Bí Ẩn Đang Chờ Duyệt',
            description='Chưa được công khai',
            price=500000,
            status=ServiceStatus.PENDING_REVIEW
        )

        # 4. Dịch vụ BỊ TỪ CHỐI (REJECTED)
        self.service_rejected = Service.objects.create(
            provider=self.provider,
            category=self.cat_house,
            region=self.region_danang,
            service_type=ServiceType.HOUSE,
            title='Phòng trọ vi phạm chính sách',
            description='Bị từ chối kiểm duyệt',
            price=2000000,
            status=ServiceStatus.REJECTED,
            rejection_reason='Địa chỉ không có thật'
        )

    def test_public_services_list_only_published(self):
        """Khách vãng lai xem danh sách: chỉ lấy các bài đã PUBLISHED"""
        response = self.client.get('/api/public/services/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        
        self.assertEqual(data['count'], 2)
        returned_ids = [item['id'] for item in data['results']]
        self.assertIn(self.tour_published.id, returned_ids)
        self.assertIn(self.house_published.id, returned_ids)
        self.assertNotIn(self.tour_pending.id, returned_ids)
        self.assertNotIn(self.service_rejected.id, returned_ids)

    def test_public_services_filter_by_type(self):
        """Lọc theo service_type"""
        response = self.client.get('/api/public/services/?service_type=tour')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['results'][0]['id'], self.tour_published.id)
        self.assertEqual(data['results'][0]['service_type'], 'tour')

    def test_public_services_filter_by_region(self):
        """Lọc theo region_id"""
        response = self.client.get(f'/api/public/services/?region_id={self.region_danang.id}')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['results'][0]['region_name'], 'Đà Nẵng')

    def test_public_services_search(self):
        """Tìm kiếm từ khóa"""
        response = self.client.get('/api/public/services/?search=Hội An')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data['count'], 1)
        self.assertEqual(data['results'][0]['id'], self.tour_published.id)

    def test_public_service_detail_success(self):
        """Xem chi tiết dịch vụ đã published kèm lịch trình và ngày khởi hành"""
        response = self.client.get(f'/api/public/services/{self.tour_published.id}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data['id'], self.tour_published.id)
        self.assertEqual(data['title'], self.tour_published.title)
        self.assertEqual(len(data['itinerary']), 1)
        self.assertEqual(len(data['departures']), 1)
        self.assertEqual(data['departures'][0]['seats_available'], 15)

    def test_public_service_detail_not_published_404(self):
        """Dịch vụ pending hoặc rejected phải trả về 404 cho người dùng"""
        response_pending = self.client.get(f'/api/public/services/{self.tour_pending.id}/')
        self.assertEqual(response_pending.status_code, status.HTTP_404_NOT_FOUND)

        response_rejected = self.client.get(f'/api/public/services/{self.service_rejected.id}/')
        self.assertEqual(response_rejected.status_code, status.HTTP_404_NOT_FOUND)

    def test_public_services_meta(self):
        """Lấy metadata danh mục & khu vực"""
        response = self.client.get('/api/public/services/meta/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertIn('categories', data)
        self.assertIn('regions', data)
        self.assertIn('service_types', data)

    def test_public_service_detail_related_services(self):
        """Kiem tra tra ve danh sach dich vu tuong tu cung loai hinh"""
        # Tao them 1 tour published khac
        tour_published_2 = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region_hanoi,
            service_type=ServiceType.TOUR,
            title='Tour Ha Long 2N1D',
            description='Du thuyen ngam vinh Ha Long',
            price=2500000,
            status=ServiceStatus.PUBLISHED
        )

        response = self.client.get(f'/api/public/services/{self.tour_published.id}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertIn('related_services', data)
        self.assertIsInstance(data['related_services'], list)
        related_ids = [s['id'] for s in data['related_services']]
        self.assertIn(tour_published_2.id, related_ids)
        self.assertNotIn(self.tour_published.id, related_ids)

    def test_defensive_query_parsing(self):
        """Kiem tra xu ly tham so phong ve (chong DoS & crash do loi kieu du lieu)"""
        # Tham so chuoi khong hop le hoac so am
        response = self.client.get(
            '/api/public/services/?page=invalid_abc&page_size=1000&min_price=-500&max_price=invalid&region_id=not_int&category_id=not_int'
        )
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertEqual(data['current_page'], 1)
        self.assertLessEqual(data['page_size'], 50)  # capped toi da 50

    def test_media_url_resolution(self):
        """Kiem tra chuyen doi URL media tuong doi sang tuyet doi"""
        service_rel = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region_danang,
            service_type=ServiceType.TOUR,
            title='Tour Ba Na Hills',
            price=1500000,
            status=ServiceStatus.PUBLISHED
        )
        ServiceMedia.objects.create(
            service=service_rel,
            media_type='image',
            file_url='/media/services/bana.jpg',
            thumbnail_url='/media/services/bana_thumb.jpg',
            order_index=0
        )
        response = self.client.get(f'/api/public/services/{service_rel.id}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.json()
        self.assertTrue(data['primary_image'].startswith('http'))
        self.assertIn('/media/services/bana.jpg', data['primary_image'])
        self.assertTrue(data['media_files'][0]['file_url'].startswith('http'))
        self.assertIn('/media/services/bana.jpg', data['media_files'][0]['file_url'])
        self.assertTrue(data['media_files'][0]['thumbnail_url'].startswith('http'))
        self.assertIn('/media/services/bana_thumb.jpg', data['media_files'][0]['thumbnail_url'])
