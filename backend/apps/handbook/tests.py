from rest_framework import status
from rest_framework.test import APITestCase

from apps.interactions.models import Notification
from apps.users.models import ProviderProfile, User, UserRole
from .models import Article, ArticleApprovalStatus, Category


class HandbookAuthoringTests(APITestCase):
    def setUp(self):
        self.cat = Category.objects.create(
            name="Ẩm thực & Văn hóa",
            slug="food-culture",
            description="Hướng dẫn ẩm thực Việt Nam",
            order=1,
        )
        self.admin = User.objects.create_user(
            email="admin_hb@vietual.vn",
            username="admin_hb",
            password="password123",
            role=UserRole.ADMIN,
            is_active=True,
            is_staff=True,
        )
        self.provider1 = User.objects.create_user(
            email="prov1_hb@vietual.vn",
            username="prov1_hb",
            password="password123",
            role=UserRole.PROVIDER,
            is_active=True,
        )
        ProviderProfile.objects.create(user=self.provider1, business_name="Saigon Food Tour")

        self.provider2 = User.objects.create_user(
            email="prov2_hb@vietual.vn",
            username="prov2_hb",
            password="password123",
            role=UserRole.PROVIDER,
            is_active=True,
        )
        ProviderProfile.objects.create(user=self.provider2, business_name="Hanoi Local Guide")

        self.foreigner = User.objects.create_user(
            email="guest_hb@gmail.com",
            username="guest_hb",
            password="password123",
            role=UserRole.FOREIGNER,
            is_active=True,
        )

    def test_admin_create_article_publishes_immediately(self):
        self.client.force_authenticate(user=self.admin)
        res = self.client.post(
            '/api/v1/handbook/admin/articles/',
            {
                'category': self.cat.id,
                'title': 'Cẩm nang ăn uống an toàn tại Việt Nam',
                'summary': 'Những lưu ý khi thưởng thức ẩm thực đường phố.',
                'content': 'Đây là nội dung hướng dẫn chi tiết về ẩm thực đường phố tại Việt Nam cho du khách.',
                'is_featured': True,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res.data['data']['approval_status'], ArticleApprovalStatus.APPROVED)
        self.assertTrue(res.data['data']['is_published'])

        self.client.force_authenticate(user=None)
        pub_res = self.client.get('/api/v1/handbook/articles/')
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        pub_items = pub_res.data.get('results', pub_res.data)
        self.assertEqual(len(pub_items), 1)
        self.assertEqual(pub_items[0]['author_name'], 'Ban biên tập Vietual')

    def test_provider_article_requires_admin_moderation_and_ownership(self):
        self.client.force_authenticate(user=self.provider1)
        res = self.client.post(
            '/api/v1/handbook/provider/articles/',
            {
                'category': self.cat.id,
                'title': 'Top 5 quán phở ngon tại Quận 1',
                'summary': 'Gợi ý địa điểm ăn phở chuẩn vị.',
                'content': 'Bài viết chia sẻ chi tiết 5 quán phở lâu đời tại trung tâm Sài Gòn cho du khách.',
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        article_id = res.data['data']['id']
        self.assertEqual(res.data['data']['approval_status'], ArticleApprovalStatus.PENDING_REVIEW)
        self.assertFalse(res.data['data']['is_published'])

        # Public API must not expose pending article
        self.client.force_authenticate(user=None)
        pub_res = self.client.get('/api/v1/handbook/articles/')
        pub_items = pub_res.data.get('results', pub_res.data)
        self.assertEqual(len(pub_items), 0)

        # Other provider cannot edit or delete
        self.client.force_authenticate(user=self.provider2)
        patch_other = self.client.patch(
            f'/api/v1/handbook/provider/articles/{article_id}/',
            {'title': 'Sửa trộm bài người khác'},
            format='json',
        )
        self.assertEqual(patch_other.status_code, status.HTTP_403_FORBIDDEN)

        # Foreigner cannot access provider or admin endpoints
        self.client.force_authenticate(user=self.foreigner)
        self.assertEqual(self.client.get('/api/v1/handbook/provider/articles/').status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(self.client.get('/api/v1/handbook/admin/articles/').status_code, status.HTTP_403_FORBIDDEN)

        # Admin approves -> visible publicly + notification created
        self.client.force_authenticate(user=self.admin)
        mod_res = self.client.post(
            f'/api/v1/handbook/admin/articles/{article_id}/moderate/',
            {'action': 'approve'},
            format='json',
        )
        self.assertEqual(mod_res.status_code, status.HTTP_200_OK)
        self.assertEqual(mod_res.data['data']['approval_status'], ArticleApprovalStatus.APPROVED)
        self.assertTrue(Notification.objects.filter(user=self.provider1).exists())

        self.client.force_authenticate(user=None)
        pub_res_after = self.client.get('/api/v1/handbook/articles/')
        pub_items_after = pub_res_after.data.get('results', pub_res_after.data)
        self.assertEqual(len(pub_items_after), 1)
        self.assertEqual(pub_items_after[0]['author_name'], 'Saigon Food Tour')

        # Provider edits approved article -> reverts to pending_review
        self.client.force_authenticate(user=self.provider1)
        edit_res = self.client.patch(
            f'/api/v1/handbook/provider/articles/{article_id}/',
            {'title': 'Top 7 quán phở ngon tại Quận 1 (Cập nhật)'},
            format='json',
        )
        self.assertEqual(edit_res.status_code, status.HTTP_200_OK)
        self.assertEqual(edit_res.data['data']['approval_status'], ArticleApprovalStatus.PENDING_REVIEW)
        self.assertFalse(edit_res.data['data']['is_published'])

    def test_admin_reject_requires_reason(self):
        article = Article.objects.create(
            category=self.cat,
            author=self.provider1,
            title='Bài viết nháp chờ duyệt',
            slug='bai-viet-nhap-cho-duyet',
            summary='Tóm tắt',
            content='Nội dung bài viết dài hơn 30 ký tự để test từ chối duyệt.',
            approval_status=ArticleApprovalStatus.PENDING_REVIEW,
            is_published=False,
        )
        self.client.force_authenticate(user=self.admin)
        bad_res = self.client.post(
            f'/api/v1/handbook/admin/articles/{article.id}/moderate/',
            {'action': 'reject', 'rejection_reason': ''},
            format='json',
        )
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        ok_res = self.client.post(
            f'/api/v1/handbook/admin/articles/{article.id}/moderate/',
            {'action': 'reject', 'rejection_reason': 'Nội dung quảng cáo quá mức.'},
            format='json',
        )
        self.assertEqual(ok_res.status_code, status.HTTP_200_OK)
        self.assertEqual(ok_res.data['data']['approval_status'], ArticleApprovalStatus.REJECTED)
        self.assertEqual(ok_res.data['data']['rejection_reason'], 'Nội dung quảng cáo quá mức.')

    def test_auto_seed_default_categories_and_admin_create_category(self):
        Category.objects.all().delete()
        res = self.client.get('/api/v1/handbook/categories/?lang=vi')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        items = res.data.get('results', res.data)
        self.assertEqual(len(items), 6)

        self.client.force_authenticate(user=self.admin)
        create_res = self.client.post(
            '/api/v1/handbook/admin/categories/',
            {'name': 'Kinh nghiệm Du lịch Mùa mưa'},
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(Category.objects.count(), 7)

    def test_food_spots_heatmap_seed_filter_and_moderation(self):
        res = self.client.get('/api/v1/handbook/food-spots/?cat=all')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(res.data['count'], 15)

        first_id = res.data['results'][0]['id']
        dir_res = self.client.post(f'/api/v1/handbook/food-spots/{first_id}/track-direction/')
        self.assertEqual(dir_res.status_code, status.HTTP_200_OK)
        self.assertEqual(dir_res.data['directions_clicks'], 1)

        # Provider submits food spot -> pending_review
        self.client.force_authenticate(user=self.provider1)
        prov_res = self.client.post(
            '/api/v1/handbook/provider/food-spots/',
            {
                'name': 'Phở Bò Gia Truyền 88',
                'city': 'Đà Nẵng',
                'food_category': 'street_food',
                'specialty_dish': 'Phở tái lăn',
                'address': '88 Bạch Đằng, Hải Châu, Đà Nẵng',
                'latitude': 16.0681,
                'longitude': 108.2245,
            },
            format='json',
        )
        self.assertEqual(prov_res.status_code, status.HTTP_201_CREATED)
        spot_id = prov_res.data['data']['id']
        self.assertEqual(prov_res.data['data']['approval_status'], ArticleApprovalStatus.PENDING_REVIEW)

        # Admin approves food spot
        self.client.force_authenticate(user=self.admin)
        mod_res = self.client.post(
            f'/api/v1/handbook/admin/food-spots/{spot_id}/moderate/',
            {'action': 'approve'},
            format='json',
        )
        self.assertEqual(mod_res.status_code, status.HTTP_200_OK)
        self.assertEqual(mod_res.data['data']['approval_status'], ArticleApprovalStatus.APPROVED)
