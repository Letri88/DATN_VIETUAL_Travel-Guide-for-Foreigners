from decimal import Decimal
from dateutil.relativedelta import relativedelta
from django.conf import settings
from django.core.management import call_command
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.common.models import Category, Region
from apps.users.models import User, ForeignerProfile, ProviderProfile
from apps.services.models import (
    Service,
    ServiceType,
    ServiceStatus,
    TourDetail,
    TourDeparture,
    ListingDetail,
)
from apps.interactions.models import (
    Booking,
    BookingType,
    BookingStatus,
    Notification,
    NotificationType,
)
from apps.interactions.tasks import dispatch_all_scheduled_reminders


class ScheduledReminderTasksTests(TestCase):
    """
    Bộ kiểm thử Chức năng #14:
    Model Notification + Scheduled Tasks (Celery Beat) tự tạo nhắc nhở:
    - Trước ngày khởi hành Tour
    - Trước hạn Visa (khai trong hồ sơ ForeignerProfile)
    - Trước hạn hợp đồng thuê nhà
    """

    def setUp(self):
        self.client = APIClient()
        self.today = timezone.localdate()

        self.expat = User.objects.create_user(
            username='expat_reminder_user',
            email='expat_rem@example.com',
            password='Password@123',
            role='foreigner',
            preferred_language='vi',
        )
        self.profile, _ = ForeignerProfile.objects.get_or_create(user=self.expat)
        self.profile.full_name = 'Alex Traveler'
        self.profile.nationality = 'Canada'
        self.profile.visa_expiry_date = self.today + relativedelta(days=10)
        self.profile.save()

        self.provider_user = User.objects.create_user(
            username='prov_rem_owner',
            email='prov_rem@example.com',
            password='Password@123',
            role='provider',
        )
        self.provider = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name='Vietual Demo Agency',
        )

        self.cat_tour = Category.objects.create(name='Tour khám phá', service_type='tour', is_active=True)
        self.cat_house = Category.objects.create(name='Căn hộ dịch vụ', service_type='listing', is_active=True)
        self.region = Region.objects.create(name='Sơn Trà', province='Đà Nẵng', is_active=True)

        # 1. Dịch vụ Tour khởi hành sau 2 ngày
        self.tour_service = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Tour Cù Lao Chàm 2N1Đ',
            description='Khám phá đảo xanh',
            price=Decimal('1500000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        self.tour_detail = TourDetail.objects.create(
            service=self.tour_service,
            duration_days=2,
            duration_nights=1,
            max_seats_per_departure=20,
        )
        self.departure = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=self.today + relativedelta(days=2),
            seats_available=15,
        )
        self.tour_booking = Booking.objects.create(
            user=self.expat,
            booking_type=BookingType.TOUR,
            tour_departure=self.departure,
            quantity=2,
            status=BookingStatus.CONFIRMED,
            total_amount=Decimal('3000000.00'),
        )

        # 2. Hợp đồng thuê nhà 6 tháng, còn 12 ngày nữa hết hạn
        self.house_service = Service.objects.create(
            provider=self.provider,
            category=self.cat_house,
            region=self.region,
            service_type=ServiceType.HOUSE,
            title='Căn hộ biển Mỹ Khê Studio',
            description='Full nội thất cao cấp',
            price=Decimal('8500000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        ListingDetail.objects.create(
            service=self.house_service,
            area_sqm=45,
            min_lease_months=6,
            deposit_amount=Decimal('8500000.00'),
        )
        move_in = (self.today + relativedelta(days=12)) - relativedelta(months=6)
        self.house_booking = Booking.objects.create(
            user=self.expat,
            booking_type=BookingType.HOUSE_DEPOSIT,
            service=self.house_service,
            move_in_date=move_in,
            lease_duration_months=6,
            status=BookingStatus.CONFIRMED,
            total_amount=Decimal('8500000.00'),
        )

    def test_celery_beat_schedule_configured(self):
        schedule = getattr(settings, 'CELERY_BEAT_SCHEDULE', {})
        self.assertIn('send-tour-departure-reminders-daily', schedule)
        self.assertIn('send-visa-expiry-reminders-daily', schedule)
        self.assertIn('send-lease-expiry-reminders-daily', schedule)

    def test_dispatch_all_reminders_and_idempotency(self):
        stats_first = dispatch_all_scheduled_reminders()
        self.assertEqual(stats_first['tour_reminders'], 1)
        self.assertEqual(stats_first['visa_reminders'], 1)
        self.assertEqual(stats_first['lease_reminders'], 1)
        self.assertEqual(stats_first['total_created'], 3)

        # Chạy lần 2 liên tiếp: không tạo trùng nhờ dedup_key
        stats_second = dispatch_all_scheduled_reminders()
        self.assertEqual(stats_second['total_created'], 0)
        self.assertEqual(Notification.objects.filter(user=self.expat).count(), 3)

        notif_types = set(Notification.objects.filter(user=self.expat).values_list('type', flat=True))
        self.assertEqual(
            notif_types,
            {
                NotificationType.TOUR_REMINDER,
                NotificationType.VISA_REMINDER,
                NotificationType.LEASE_REMINDER,
            },
        )

    def test_check_reminders_api_and_management_command(self):
        call_command('send_reminders', user_id=self.expat.id)
        self.client.force_authenticate(user=self.expat)

        res = self.client.post('/api/notifications/check-reminders/')
        self.assertEqual(res.status_code, 200)
        self.assertEqual(len(res.data['unread_reminders']), 3)

        list_res = self.client.get('/api/notifications/?filter=reminders')
        self.assertEqual(list_res.status_code, 200)
        self.assertEqual(len(list_res.data['data']), 3)
        self.assertTrue(all(item['is_reminder'] for item in list_res.data['data']))
