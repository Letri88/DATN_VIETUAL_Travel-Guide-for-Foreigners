import datetime
from decimal import Decimal
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.common.models import Category, CommissionConfig, Region
from apps.interactions.models import Booking, BookingStatus, BookingType
from apps.services.models import Service, ServiceStatus, ServiceType, TourDeparture, TourDetail
from apps.users.models import ForeignerProfile, ProviderProfile, User


class ProviderAnalyticsDetailedTourStatsTests(APITestCase):
    def setUp(self):
        CommissionConfig.objects.create(
            rate_percent=Decimal('10.00'),
            effective_from=datetime.date(2024, 1, 1),
        )
        self.cat = Category.objects.create(name='Tour du lịch', service_type='bookable')
        self.region = Region.objects.create(name='Hải Châu', province='Đà Nẵng')

        self.provider_user = User.objects.create_user(
            username='prov_stats',
            email='prov_stats@vietual.vn',
            password='Password123!',
            role='provider',
        )
        self.provider = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name='Da Nang Explorer',
        )

        self.other_provider_user = User.objects.create_user(
            username='prov_other',
            email='prov_other@vietual.vn',
            password='Password123!',
            role='provider',
        )
        self.other_provider = ProviderProfile.objects.create(
            user=self.other_provider_user,
            business_name='Other Co',
        )

        self.customer = User.objects.create_user(
            username='guest_jp',
            email='guest_jp@example.com',
            password='Password123!',
            role='foreigner',
        )
        ForeignerProfile.objects.create(
            user=self.customer,
            full_name='Kenji Sato',
            nationality='Japan',
        )

        self.tour = Service.objects.create(
            provider=self.provider,
            category=self.cat,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Tour Bà Nà Hills 1 Ngày',
            description='Mô tả tour',
            price=Decimal('1000000'),
            status=ServiceStatus.PUBLISHED,
        )
        self.tour_detail = TourDetail.objects.create(
            service=self.tour,
            duration_days=1,
            duration_nights=0,
            max_seats_per_departure=10,
            has_child_pricing=True,
            child_price=Decimal('500000'),
        )
        self.dep1 = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=timezone.localdate() + datetime.timedelta(days=5),
            departure_time=datetime.time(8, 0),
            seats_available=7,  # 3 ghế đã bán trên sức chứa 10 -> 30%
        )

        # Booking Paid: 2 người lớn + 1 trẻ em + 1 trẻ nhỏ miễn phí = 4 khách, GMV = 2,500,000
        Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.TOUR,
            tour_departure=self.dep1,
            service=self.tour,
            quantity=3,
            adult_quantity=2,
            child_quantity=1,
            free_child_quantity=1,
            total_amount=Decimal('2500000'),
            commission_amount=Decimal('250000'),
            provider_payout_amount=Decimal('2250000'),
            status=BookingStatus.COMPLETED,
            paid_at=timezone.now(),
        )
        # Booking Cancelled (không cộng vào GMV & total_guests Paid, nhưng tính vào cancelled_count)
        Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.TOUR,
            tour_departure=self.dep1,
            service=self.tour,
            quantity=2,
            adult_quantity=2,
            child_quantity=0,
            free_child_quantity=0,
            total_amount=Decimal('2000000'),
            status=BookingStatus.CANCELLED,
        )

        # Dịch vụ của Provider khác (phải bị cô lập tuyệt đối)
        self.other_service = Service.objects.create(
            provider=self.other_provider,
            category=self.cat,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Tour Đối Thủ',
            description='Hidden from provider 1',
            price=Decimal('900000'),
            status=ServiceStatus.PUBLISHED,
        )

    def test_provider_detailed_tour_revenue_guests_and_departures(self):
        self.client.force_authenticate(user=self.provider_user)
        res = self.client.get('/api/provider/analytics/dashboard/?preset=all')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        data = res.data
        summary = data['summary']
        self.assertEqual(summary['gross_gmv'], 2500000.0)
        self.assertEqual(summary['net_revenue'], 2250000.0)
        self.assertEqual(summary['total_guests_served'], 4)
        self.assertEqual(summary['total_adult_guests'], 2)
        self.assertEqual(summary['total_child_guests'], 1)
        self.assertEqual(summary['total_free_child_guests'], 1)
        self.assertEqual(summary['avg_tour_occupancy_pct'], 30.0)

        perf = data['service_performance']
        self.assertEqual(len(perf), 1)
        tour_stat = perf[0]
        self.assertEqual(tour_stat['service_id'], self.tour.id)
        self.assertEqual(tour_stat['total_guests'], 4)
        self.assertEqual(tour_stat['adult_guests'], 2)
        self.assertEqual(tour_stat['child_guests'], 1)
        self.assertEqual(tour_stat['free_child_guests'], 1)
        self.assertEqual(tour_stat['paid_booking_count'], 1)
        self.assertEqual(tour_stat['cancelled_count'], 1)
        self.assertEqual(tour_stat['occupancy_pct'], 30.0)
        self.assertEqual(tour_stat['booked_seats'], 3)
        self.assertEqual(tour_stat['total_capacity'], 10)

        # Kiểm tra departures_breakdown
        self.assertEqual(len(tour_stat['departures_breakdown']), 1)
        dep_stat = tour_stat['departures_breakdown'][0]
        self.assertEqual(dep_stat['departure_id'], self.dep1.id)
        self.assertEqual(dep_stat['total_guests'], 4)
        self.assertEqual(dep_stat['gross_gmv'], 2500000.0)
        self.assertEqual(dep_stat['net_revenue'], 2250000.0)

        # Kiểm tra bookings_detail (danh sách khách trong tour)
        self.assertEqual(len(tour_stat['bookings_detail']), 2)
        self.assertEqual(tour_stat['bookings_detail'][0]['customer_name'], 'Kenji Sato')
        self.assertEqual(tour_stat['bookings_detail'][0]['nationality'], 'Japan')
