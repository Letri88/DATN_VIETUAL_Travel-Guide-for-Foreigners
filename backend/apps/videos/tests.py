from django.core.files.uploadedfile import SimpleUploadedFile
from rest_framework import status
from rest_framework.test import APITestCase

from apps.users.models import ProviderProfile, User, UserRole
from .models import ProviderVideo, VideoStatusEnum


class PromoVideoTests(APITestCase):
    def setUp(self):
        self.admin = User.objects.create_user(
            email="admin_vid@vietual.vn",
            username="admin_vid",
            password="password123",
            role=UserRole.ADMIN,
            is_active=True,
            is_staff=True,
        )
        self.provider = User.objects.create_user(
            email="prov_vid@vietual.vn",
            username="prov_vid",
            password="password123",
            role=UserRole.PROVIDER,
            is_active=True,
        )
        self.prov_profile = ProviderProfile.objects.create(
            user=self.provider,
            business_name="Da Nang Adventure",
        )
        self.customer = User.objects.create_user(
            email="cust_vid@gmail.com",
            username="cust_vid",
            password="password123",
            role=UserRole.FOREIGNER,
            is_active=True,
        )

    def test_public_seed_and_admin_publish_immediately(self):
        pub_res = self.client.get('/api/v1/videos/?cat=all')
        self.assertEqual(pub_res.status_code, status.HTTP_200_OK)
        initial_count = pub_res.data['count']
        self.assertGreaterEqual(initial_count, 5)

        self.client.force_authenticate(user=self.admin)
        create_res = self.client.post(
            '/api/v1/videos/admin/',
            {
                'title': 'Khám phá Sơn Trà bằng Drone',
                'category': 'tour',
                'video_url': 'https://example.com/sontra.mp4',
                'caption': 'Cung đường biển đẹp nhất Đà Nẵng.',
                'location_name': 'Bán đảo Sơn Trà',
                'is_featured': True,
            },
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(create_res.data['data']['status'], VideoStatusEnum.PUBLISHED)
        self.assertEqual(create_res.data['data']['author_name'], 'Ban biên tập Vietual')

    def test_provider_upload_moderation_like_and_view(self):
        ProviderVideo.objects.create(
            title='Seed anchor',
            video_url='https://example.com/anchor.mp4',
            status=VideoStatusEnum.PUBLISHED,
        )
        self.client.force_authenticate(user=self.provider)
        res = self.client.post(
            '/api/v1/videos/provider/',
            {
                'title': 'Tour chèo SUP đón bình minh Mân Thái',
                'category': 'tour',
                'video_url': 'https://example.com/sup.mp4',
                'caption': 'Trải nghiệm chèo SUP lúc 5h15 sáng tại biển Mân Thái.',
                'duration_seconds': 35,
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        vid_id = res.data['data']['id']
        self.assertEqual(res.data['data']['status'], VideoStatusEnum.PENDING_REVIEW)

        # Admin approves
        self.client.force_authenticate(user=self.admin)
        mod_res = self.client.post(
            f'/api/v1/videos/admin/{vid_id}/moderate/',
            {'action': 'approve'},
            format='json',
        )
        self.assertEqual(mod_res.status_code, status.HTTP_200_OK)
        self.assertEqual(mod_res.data['data']['status'], VideoStatusEnum.PUBLISHED)

        # Customer views and likes
        self.client.force_authenticate(user=self.customer)
        view_res = self.client.post(f'/api/v1/videos/{vid_id}/view/')
        self.assertEqual(view_res.status_code, status.HTTP_200_OK)
        self.assertEqual(view_res.data['view_count'], 1)

        like_res = self.client.post(f'/api/v1/videos/{vid_id}/like/')
        self.assertEqual(like_res.status_code, status.HTTP_200_OK)
        self.assertTrue(like_res.data['is_liked'])
        self.assertEqual(like_res.data['like_count'], 1)

        unlike_res = self.client.post(f'/api/v1/videos/{vid_id}/like/')
        self.assertFalse(unlike_res.data['is_liked'])
        self.assertEqual(unlike_res.data['like_count'], 0)

    def test_video_stream_supports_http_206_range(self):
        dummy_mp4 = SimpleUploadedFile("clip.mp4", b"0123456789ABCDEF" * 16, content_type="video/mp4")
        vid = ProviderVideo.objects.create(
            title="Uploaded MP4 Clip",
            video_file=dummy_mp4,
            status=VideoStatusEnum.PUBLISHED,
        )
        res = self.client.get(f'/api/v1/videos/{vid.id}/stream/', HTTP_RANGE='bytes=0-31')
        self.assertEqual(res.status_code, 206)
        self.assertEqual(res['Accept-Ranges'], 'bytes')
        self.assertTrue(res['Content-Range'].startswith('bytes 0-31/'))
        body = b''.join(res.streaming_content)
        self.assertEqual(len(body), 32)
