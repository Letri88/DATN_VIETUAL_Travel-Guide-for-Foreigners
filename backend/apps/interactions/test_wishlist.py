from decimal import Decimal
from rest_framework import status
from rest_framework.test import APITestCase

from apps.common.models import Category, Region
from apps.handbook.models import FoodCategoryEnum, FoodSpot
from apps.interactions.models import WishlistItem
from apps.services.models import Service, ServiceStatus, ServiceType
from apps.users.models import ProviderProfile, User


class WishlistAPITests(APITestCase):
    def setUp(self):
        self.user1 = User.objects.create_user(
            username='wl_user1',
            email='wl1@example.com',
            password='Password123!',
            role='foreigner',
        )
        self.user2 = User.objects.create_user(
            username='wl_user2',
            email='wl2@example.com',
            password='Password123!',
            role='foreigner',
        )
        self.prov_user = User.objects.create_user(
            username='wl_prov',
            email='wl_prov@vietual.vn',
            password='Password123!',
            role='provider',
        )
        self.provider = ProviderProfile.objects.create(
            user=self.prov_user,
            business_name='Vietual Partner',
        )
        self.cat = Category.objects.create(name='Tour du lịch', service_type='bookable')
        self.region = Region.objects.create(name='Hải Châu', province='Đà Nẵng')
        self.tour = Service.objects.create(
            provider=self.provider,
            category=self.cat,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Tour Hội An Về Đêm',
            description='Mô tả',
            price=Decimal('650000'),
            status=ServiceStatus.PUBLISHED,
        )
        self.food_spot = FoodSpot.objects.create(
            name='Mì Quảng Bà Mua',
            slug='mi-quang-ba-mua',
            city='Đà Nẵng',
            food_category=FoodCategoryEnum.LOCAL_SPECIALTY,
            specialty_dish='Mì Quảng Gà',
            address='19 Trần Bình Trọng, Đà Nẵng',
            latitude=16.0678,
            longitude=108.2208,
        )

    def test_toggle_list_filter_and_delete_wishlist(self):
        self.client.force_authenticate(user=self.user1)

        # 1. Lưu Tour
        r1 = self.client.post('/api/wishlist/toggle/', {'item_type': 'service', 'item_id': self.tour.id}, format='json')
        self.assertEqual(r1.status_code, status.HTTP_200_OK)
        self.assertTrue(r1.data['saved'])
        self.assertEqual(r1.data['total_count'], 1)

        # 2. Lưu FoodSpot
        r2 = self.client.post('/api/wishlist/toggle/', {'item_type': 'food_spot', 'item_id': self.food_spot.id}, format='json')
        self.assertEqual(r2.status_code, status.HTTP_200_OK)
        self.assertTrue(r2.data['saved'])
        self.assertEqual(r2.data['total_count'], 2)

        # 3. Lấy danh sách toàn bộ và lọc theo loại
        r_all = self.client.get('/api/wishlist/')
        self.assertEqual(r_all.status_code, status.HTTP_200_OK)
        self.assertEqual(r_all.data['total_count'], 2)
        self.assertEqual(r_all.data['saved_service_ids'], [self.tour.id])
        self.assertEqual(r_all.data['saved_food_spot_ids'], [self.food_spot.id])

        r_food = self.client.get('/api/wishlist/?type=food_spot')
        self.assertEqual(len(r_food.data['results']), 1)
        self.assertEqual(r_food.data['results'][0]['title'], 'Mì Quảng Bà Mua')

        # 4. Cô lập user2 không thấy wishlist của user1
        self.client.force_authenticate(user=self.user2)
        r_u2 = self.client.get('/api/wishlist/')
        self.assertEqual(r_u2.data['total_count'], 0)

        # 5. Toggle lại để bỏ lưu Tour cho user1
        self.client.force_authenticate(user=self.user1)
        r_unsave = self.client.post('/api/wishlist/toggle/', {'item_type': 'service', 'item_id': self.tour.id}, format='json')
        self.assertFalse(r_unsave.data['saved'])
        self.assertEqual(r_unsave.data['total_count'], 1)
        self.assertEqual(WishlistItem.objects.filter(user=self.user1).count(), 1)
