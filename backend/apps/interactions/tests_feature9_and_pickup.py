from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.models import Category, Region
from apps.users.models import User, ForeignerProfile, ProviderProfile
from apps.services.models import (
    Service,
    ServiceType,
    ServiceStatus,
    TourDetail,
    TourDeparture,
    TourPickupType,
    TourCancellationPolicyTier,
)
from apps.interactions.models import Booking, BookingType, BookingStatus


class Feature9ReviewRefundAndPickupTests(TestCase):
    """
    Kiểm thử tự động Chức năng #9 (Trạng thái, Hủy bậc thang chuẩn OTA, Đánh giá sau Completed)
    và Hình thức đón khách 2 chiều (Đón tập trung vs Đón tận nơi theo địa chỉ khách).
    """

    def setUp(self):
        self.client = APIClient()
        self.today = timezone.localdate()

        self.customer = User.objects.create_user(
            username='traveler_f9',
            email='traveler_f9@example.com',
            password='Password@123',
            role='foreigner',
            wallet_balance=Decimal('0.00'),
        )
        ForeignerProfile.objects.create(
            user=self.customer,
            full_name='Sarah Connor',
            nationality='Australia',
        )

        self.provider_user = User.objects.create_user(
            username='provider_f9',
            email='provider_f9@example.com',
            password='Password@123',
            role='provider',
            wallet_balance=Decimal('0.00'),
        )
        self.provider = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name='Danang Adventure Tours',
        )

        self.cat_tour = Category.objects.create(name='Tour trong ngày', service_type='tour', is_active=True)
        self.region = Region.objects.create(name='Hải Châu', province='Đà Nẵng', is_active=True)

        # Tour 1: Đón tận nơi (customer_location) + Gói Tiêu chuẩn (moderate)
        self.tour_pickup = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Tour Bà Nà Hills Đón Tận Khách Sạn',
            description='Đưa đón tận sảnh khách sạn',
            price=Decimal('1000000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        self.td_pickup = TourDetail.objects.create(
            service=self.tour_pickup,
            duration_days=1,
            duration_nights=0,
            pickup_type=TourPickupType.CUSTOMER_LOCATION,
            cancellation_policy_tier=TourCancellationPolicyTier.MODERATE,
            max_seats_per_departure=20,
        )
        self.dep_3days = TourDeparture.objects.create(
            tour_detail=self.td_pickup,
            departure_date=self.today + timezone.timedelta(days=3),
            seats_available=10,
        )
        self.dep_1day = TourDeparture.objects.create(
            tour_detail=self.td_pickup,
            departure_date=self.today + timezone.timedelta(days=1),
            seats_available=10,
        )

        # Tour 2: Đón tập trung (meeting_point)
        self.tour_meeting = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Tour Phố Cổ Hội An Đêm Đèn Lồng',
            description='Tập kết tại trung tâm',
            price=Decimal('800000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        self.td_meeting = TourDetail.objects.create(
            service=self.tour_meeting,
            duration_days=1,
            duration_nights=0,
            pickup_type=TourPickupType.MEETING_POINT,
            meeting_point_address='84 Hùng Vương, Hải Châu, Đà Nẵng',
            cancellation_policy_tier=TourCancellationPolicyTier.FLEXIBLE,
            max_seats_per_departure=20,
        )
        self.dep_meeting = TourDeparture.objects.create(
            tour_detail=self.td_meeting,
            departure_date=self.today + timezone.timedelta(days=4),
            seats_available=15,
        )

    def test_pickup_address_validation_and_smart_directions(self):
        self.client.force_authenticate(user=self.customer)

        # 1. Đặt tour đón tận nơi nhưng không nhập địa chỉ -> lỗi 400
        bad_res = self.client.post('/api/bookings/', {
            'tour_departure_id': self.dep_3days.id,
            'adult_quantity': 2,
            'child_quantity': 0,
        }, format='json')
        self.assertEqual(bad_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Nhập đầy đủ địa chỉ khách sạn -> tạo thành công & pickup_location trỏ đúng địa chỉ khách
        ok_res = self.client.post('/api/bookings/', {
            'tour_departure_id': self.dep_3days.id,
            'adult_quantity': 2,
            'child_quantity': 0,
            'customer_pickup_address': 'Khách sạn Novotel, 36 Bạch Đằng, Đà Nẵng',
        }, format='json')
        self.assertEqual(ok_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(ok_res.data['data']['pickup_type'], 'customer_location')
        self.assertEqual(ok_res.data['data']['pickup_location'], 'Khách sạn Novotel, 36 Bạch Đằng, Đà Nẵng')

        # 3. Đặt tour đón tập trung -> pickup_location trỏ đúng meeting_point_address của Provider
        meet_res = self.client.post('/api/bookings/', {
            'tour_departure_id': self.dep_meeting.id,
            'adult_quantity': 1,
            'child_quantity': 0,
        }, format='json')
        self.assertEqual(meet_res.status_code, status.HTTP_201_CREATED)
        self.assertEqual(meet_res.data['data']['pickup_type'], 'meeting_point')
        self.assertEqual(meet_res.data['data']['pickup_location'], '84 Hùng Vương, Hải Châu, Đà Nẵng')

    def test_tiered_cancellation_80_percent_refund_and_cutoff(self):
        self.client.force_authenticate(user=self.customer)

        # Đơn 1: Còn 3 ngày với gói Moderate -> hoàn 80% (800,000đ cho khách; 200,000đ giữ lại trừ 10% phí sàn = 180,000đ cho Provider)
        b_ok = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.TOUR,
            tour_departure=self.dep_3days,
            quantity=1,
            status=BookingStatus.CONFIRMED,
            total_amount=Decimal('1000000.00'),
        )
        res = self.client.patch(f'/api/bookings/{b_ok.id}/cancel/', {}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.customer.refresh_from_db()
        self.provider_user.refresh_from_db()
        b_ok.refresh_from_db()
        self.assertEqual(b_ok.status, BookingStatus.CANCELLED)
        self.assertEqual(b_ok.refund_amount, Decimal('800000.00'))
        # Phương án 2: 80% hoàn trực tiếp về thẻ khách (ví khách vẫn 0đ), 20% giữ lại trừ phí sàn cộng vào Ví Provider
        self.assertEqual(self.customer.wallet_balance, Decimal('0.00'))
        self.assertEqual(self.provider_user.wallet_balance, Decimal('180000.00'))

        # Đơn 2: Còn 1 ngày với gói Moderate (< 2 ngày) -> bị chặn hủy 400
        b_late = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.TOUR,
            tour_departure=self.dep_1day,
            quantity=1,
            status=BookingStatus.CONFIRMED,
            total_amount=Decimal('1000000.00'),
        )
        late_res = self.client.patch(f'/api/bookings/{b_late.id}/cancel/', {}, format='json')
        self.assertEqual(late_res.status_code, status.HTTP_400_BAD_REQUEST)

    def test_complete_booking_and_submit_review_flow(self):
        self.client.force_authenticate(user=self.customer)
        booking = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.TOUR,
            tour_departure=self.dep_meeting,
            quantity=2,
            status=BookingStatus.CONFIRMED,
            total_amount=Decimal('1600000.00'),
        )

        # 1. Chưa completed -> không cho phép đánh giá
        early_rev = self.client.post(f'/api/bookings/{booking.id}/review/', {
            'rating': 5,
            'comment': 'Thử đánh giá sớm',
        }, format='json')
        self.assertEqual(early_rev.status_code, status.HTTP_400_BAD_REQUEST)

        # 2. Xác nhận hoàn thành chuyến đi -> chuyển sang COMPLETED
        comp_res = self.client.post(f'/api/bookings/{booking.id}/complete/')
        self.assertEqual(comp_res.status_code, status.HTTP_200_OK)
        self.assertEqual(comp_res.data['data']['status'], 'completed')

        # 3. Gửi đánh giá 5 sao thành công
        rev_res = self.client.post(f'/api/bookings/{booking.id}/review/', {
            'rating': 5,
            'comment': 'Phố cổ rất đẹp, hướng dẫn viên cực kỳ nhiệt tình!',
        }, format='json')
        self.assertEqual(rev_res.status_code, status.HTTP_201_CREATED)

        # 4. Gửi đánh giá lần 2 cho cùng đơn -> bị chặn trùng lặp
        dup_res = self.client.post(f'/api/bookings/{booking.id}/review/', {
            'rating': 4,
            'comment': 'Đánh giá trùng',
        }, format='json')
        self.assertEqual(dup_res.status_code, status.HTTP_400_BAD_REQUEST)

        # 5. Kiểm tra API chi tiết công khai hiển thị đúng điểm sao & nhận xét
        detail_res = self.client.get(f'/api/public/services/{self.tour_meeting.id}/')
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        self.assertEqual(detail_res.data['review_count'], 1)
        self.assertEqual(detail_res.data['avg_rating'], 5.0)
        self.assertEqual(detail_res.data['reviews'][0]['user_name'], 'Sarah Connor')
