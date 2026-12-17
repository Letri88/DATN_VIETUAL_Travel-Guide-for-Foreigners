"""
Unit tests cho:
1. Hệ thống Mã giảm giá / Khuyến mãi (Voucher / Promo Code) — Admin & Provider & Customer.
2. Tự động hóa tác vụ nền (Celery Beat) — tự hủy đơn 15 phút (hoàn ghế & hoàn lượt voucher),
   tự hoàn tất sau 2 ngày không khiếu nại, cấu hình 6 lịch định kỳ và Admin Automation API.
"""
import datetime
from decimal import Decimal

from django.conf import settings
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.models import Category, Region
from apps.interactions.models import (
    Booking,
    BookingStatus,
    BookingType,
    PayoutStatus,
    Voucher,
    VoucherDiscountType,
    VoucherIssuerType,
)
from apps.interactions.tasks import (
    auto_complete_bookings_task,
    expire_unpaid_bookings_task,
)
from apps.services.models import Service, ServiceStatus, TourDeparture, TourDetail
from apps.users.models import ForeignerProfile, ProviderProfile, User


class VoucherAndAutomationTests(TestCase):
    def setUp(self):
        self.client = APIClient()

        self.admin_user = User.objects.create_user(
            username='v_admin',
            email='v_admin@vietual.vn',
            password='Password123!',
            role='admin',
            is_staff=True,
        )
        self.prov_user = User.objects.create_user(
            username='v_prov',
            email='v_prov@vietual.vn',
            password='Password123!',
            role='provider',
        )
        self.provider = ProviderProfile.objects.create(
            user=self.prov_user,
            business_name='Da Nang Explorer',
        )
        self.other_prov_user = User.objects.create_user(
            username='v_prov2',
            email='v_prov2@vietual.vn',
            password='Password123!',
            role='provider',
        )
        self.other_provider = ProviderProfile.objects.create(
            user=self.other_prov_user,
            business_name='Hoi An Sunshine',
        )
        self.customer = User.objects.create_user(
            username='v_cust',
            email='v_cust@example.com',
            password='Password123!',
            role='foreigner',
        )
        ForeignerProfile.objects.create(
            user=self.customer,
            full_name='Liam Smith',
            nationality='Australia',
        )

        self.cat_tour = Category.objects.create(name='Tour du lịch', service_type='bookable')
        self.region = Region.objects.create(name='Hải Châu', province='Đà Nẵng')
        self.tour = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region,
            title='Tour Cù Lao Chàm 1 ngày',
            description='Lặn ngắm san hô',
            price=Decimal('1000000'),
            status=ServiceStatus.PUBLISHED,
        )
        self.tour_detail = TourDetail.objects.create(
            service=self.tour,
            duration_days=1,
            max_seats_per_departure=20,
        )
        self.departure = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=timezone.localdate() + datetime.timedelta(days=5),
            seats_available=10,
        )

    def test_voucher_crud_apply_and_release_on_15m_expiry(self):
        now = timezone.now()
        # 1. Admin tạo mã toàn sàn giảm 20% tối đa 150.000đ
        self.client.force_authenticate(user=self.admin_user)
        res_admin = self.client.post(
            '/api/admin/vouchers/',
            {
                'code': 'WELCOME20',
                'title': 'Chào bạn mới giảm 20%',
                'discount_type': 'percent',
                'discount_value': '20',
                'max_discount_amount': '150000',
                'min_order_amount': '500000',
                'usage_limit': 10,
                'per_user_limit': 1,
                'start_at': (now - datetime.timedelta(hours=1)).isoformat(),
                'end_at': (now + datetime.timedelta(days=10)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(res_admin.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_admin.data['data']['code'], 'WELCOME20')

        # 2. Provider khác (có dịch vụ riêng) tạo mã riêng -> không áp được cho tour của self.provider
        other_tour = Service.objects.create(
            provider=self.other_provider,
            category=self.cat_tour,
            region=self.region,
            title='Tour Hội An của đối tác khác',
            description='Tham quan phố cổ',
            price=Decimal('600000'),
            status=ServiceStatus.PUBLISHED,
        )
        self.client.force_authenticate(user=self.other_prov_user)
        # Cố tình gắn applicable_service là tour của provider khác -> bị chặn 403
        res_hijack = self.client.post(
            '/api/provider/vouchers/',
            {
                'code': 'HIJACK99',
                'title': 'Cố gắn vào tour người khác',
                'discount_type': 'fixed',
                'discount_value': '50000',
                'applicable_service': self.tour.id,
                'start_at': (now - datetime.timedelta(hours=1)).isoformat(),
                'end_at': (now + datetime.timedelta(days=5)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(res_hijack.status_code, status.HTTP_403_FORBIDDEN)

        # Cố tình giả mạo issuer_type='platform' -> hệ thống vẫn ép issuer_type='provider' & provider=other_provider
        res_other_v = self.client.post(
            '/api/provider/vouchers/',
            {
                'code': 'OTHER50K',
                'title': 'Giảm 50k của nhà cung cấp khác',
                'issuer_type': 'platform',
                'discount_type': 'fixed',
                'discount_value': '50000',
                'applicable_service': other_tour.id,
                'min_order_amount': '0',
                'start_at': (now - datetime.timedelta(hours=1)).isoformat(),
                'end_at': (now + datetime.timedelta(days=5)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(res_other_v.status_code, status.HTTP_201_CREATED)
        self.assertEqual(res_other_v.data['data']['issuer_type'], VoucherIssuerType.PROVIDER)
        self.assertEqual(res_other_v.data['data']['provider'], self.other_provider.id)

        # Provider chưa có dịch vụ nào -> không được phát hành voucher (400)
        empty_prov_user = User.objects.create_user(
            username='v_prov_empty',
            email='v_prov_empty@vietual.vn',
            password='Password123!',
            role='provider',
        )
        ProviderProfile.objects.create(user=empty_prov_user, business_name='Empty Provider')
        self.client.force_authenticate(user=empty_prov_user)
        res_empty_prov = self.client.post(
            '/api/provider/vouchers/',
            {
                'code': 'EMPTY10',
                'title': 'Provider chưa có dịch vụ',
                'discount_type': 'percent',
                'discount_value': '10',
                'start_at': (now - datetime.timedelta(hours=1)).isoformat(),
                'end_at': (now + datetime.timedelta(days=5)).isoformat(),
            },
            format='json',
        )
        self.assertEqual(res_empty_prov.status_code, status.HTTP_400_BAD_REQUEST)

        # 3. Khách hàng validate mã của provider khác -> bị từ chối 400
        self.client.force_authenticate(user=self.customer)
        res_wrong = self.client.post(
            '/api/vouchers/validate/',
            {
                'code': 'OTHER50K',
                'service_id': self.tour.id,
                'booking_type': 'tour',
                'amount': 1000000,
            },
            format='json',
        )
        self.assertEqual(res_wrong.status_code, status.HTTP_400_BAD_REQUEST)

        # 4. Khách hàng validate mã WELCOME20 cho đơn 1.000.000đ -> giảm đúng trần 150.000đ, còn 850.000đ
        res_val = self.client.post(
            '/api/vouchers/validate/',
            {
                'code': 'welcome20',
                'service_id': self.tour.id,
                'booking_type': 'tour',
                'amount': 1000000,
            },
            format='json',
        )
        self.assertEqual(res_val.status_code, status.HTTP_200_OK)
        self.assertEqual(res_val.data['data']['discount_amount'], 150000.0)
        self.assertEqual(res_val.data['data']['final_amount'], 850000.0)

        # 5. Khách hàng tạo đơn Tour áp mã WELCOME20
        res_book = self.client.post(
            '/api/bookings/',
            {
                'booking_type': 'tour',
                'tour_departure_id': self.departure.id,
                'adult_quantity': 1,
                'child_quantity': 0,
                'voucher_code': 'WELCOME20',
            },
            format='json',
        )
        self.assertEqual(res_book.status_code, status.HTTP_201_CREATED)
        booking_id = res_book.data['data']['id']
        booking = Booking.objects.get(pk=booking_id)
        self.assertEqual(booking.voucher_code, 'WELCOME20')
        self.assertEqual(booking.original_amount, Decimal('1000000'))
        self.assertEqual(booking.discount_amount, Decimal('150000'))
        self.assertEqual(booking.total_amount, Decimal('850000'))

        voucher = Voucher.objects.get(code='WELCOME20')
        self.assertEqual(voucher.used_count, 1)
        self.departure.refresh_from_db()
        self.assertEqual(self.departure.seats_available, 9)

        # 6. Giả lập quá hạn 16 phút -> chạy Celery task expire_unpaid_bookings_task
        Booking.objects.filter(pk=booking_id).update(booked_at=now - datetime.timedelta(minutes=16))
        exp_result = expire_unpaid_bookings_task()
        self.assertEqual(exp_result['expired_bookings'], 1)

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CANCELLED)
        self.departure.refresh_from_db()
        self.assertEqual(self.departure.seats_available, 10)
        voucher.refresh_from_db()
        self.assertEqual(voucher.used_count, 0)

    def test_celery_beat_schedule_auto_complete_2_days_and_admin_api(self):
        # 1. Xác nhận đủ 6 lịch định kỳ trong CELERY_BEAT_SCHEDULE
        schedule = getattr(settings, 'CELERY_BEAT_SCHEDULE', {})
        expected_keys = [
            'auto-expire-unpaid-bookings-every-1m',
            'auto-complete-finished-bookings-every-30m',
            'send-tour-departure-reminders-daily',
            'send-visa-expiry-reminders-daily',
            'send-lease-expiry-reminders-daily',
            'periodic-reminder-sweep-every-6h',
        ]
        for key in expected_keys:
            self.assertIn(key, schedule)

        # 2. Tạo đơn đã thanh toán & Provider báo hoàn thành cách đây 49 giờ (không khiếu nại)
        now = timezone.now()
        b_done = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.TOUR,
            tour_departure=self.departure,
            service=self.tour,
            quantity=1,
            total_amount=Decimal('1000000'),
            status=BookingStatus.CONFIRMED,
            paid_at=now - datetime.timedelta(days=3),
            provider_completed=True,
            provider_completed_at=now - datetime.timedelta(hours=49),
            is_disputed=False,
            payout_status=PayoutStatus.PENDING,
        )

        # Chạy task tự hoàn tất 2 ngày
        comp_res = auto_complete_bookings_task()
        self.assertEqual(comp_res['auto_completed_bookings'], 1)
        b_done.refresh_from_db()
        self.assertEqual(b_done.status, BookingStatus.COMPLETED)
        self.assertTrue(b_done.customer_auto_completed)
        self.assertEqual(b_done.payout_status, PayoutStatus.ELIGIBLE)

        # 3. Kiểm tra phân quyền & hoạt động API Admin Automation
        self.client.force_authenticate(user=self.customer)
        res_403 = self.client.get('/api/admin/automation/status/')
        self.assertEqual(res_403.status_code, status.HTTP_403_FORBIDDEN)

        self.client.force_authenticate(user=self.admin_user)
        res_status = self.client.get('/api/admin/automation/status/')
        self.assertEqual(res_status.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(len(res_status.data['data']['jobs']), 6)

        res_run = self.client.post('/api/admin/automation/run-now/', {'job': 'all'}, format='json')
        self.assertEqual(res_run.status_code, status.HTTP_200_OK)
        self.assertIn('expired_bookings', res_run.data['result'])
        self.assertIn('auto_completed_bookings', res_run.data['result'])
