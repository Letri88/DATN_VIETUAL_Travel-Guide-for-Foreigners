import datetime
from decimal import Decimal
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.common.models import Category, Region
from apps.interactions.models import Booking, BookingStatus, BookingType
from apps.services.models import (
    ListingDetail,
    Service,
    ServiceStatus,
    ServiceType,
    TourDeparture,
    TourDetail,
)
from apps.users.models import ForeignerProfile, ProviderProfile, User


class BookingETicketPDFTests(APITestCase):
    def setUp(self):
        self.customer = User.objects.create_user(
            username='ticket_cust',
            email='ticket_cust@example.com',
            password='Password123!',
            role='foreigner',
        )
        ForeignerProfile.objects.create(
            user=self.customer,
            full_name='Emma Watson',
            nationality='United Kingdom',
        )
        self.other_user = User.objects.create_user(
            username='ticket_other',
            email='ticket_other@example.com',
            password='Password123!',
            role='foreigner',
        )
        self.prov_user = User.objects.create_user(
            username='ticket_prov',
            email='ticket_prov@vietual.vn',
            password='Password123!',
            role='provider',
        )
        self.provider = ProviderProfile.objects.create(
            user=self.prov_user,
            business_name='Vietual Heritage Tours',
        )
        self.cat_tour = Category.objects.create(name='Tour du lịch', service_type='bookable')
        self.cat_sim = Category.objects.create(name='SIM & Viễn thông', service_type='listing')
        self.region = Region.objects.create(name='Hải Châu', province='Đà Nẵng')

        # 1. Tour đã thanh toán
        self.tour = Service.objects.create(
            provider=self.provider,
            category=self.cat_tour,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Tour Ngũ Hành Sơn & Hội An',
            description='Mô tả tour',
            price=Decimal('950000'),
            status=ServiceStatus.PUBLISHED,
        )
        self.td = TourDetail.objects.create(
            service=self.tour,
            duration_days=1,
            duration_nights=0,
            max_seats_per_departure=15,
            meeting_point_address='123 Bạch Đằng, Hải Châu, Đà Nẵng',
        )
        self.dep = TourDeparture.objects.create(
            tour_detail=self.td,
            departure_date=timezone.localdate() + datetime.timedelta(days=3),
            departure_time=datetime.time(8, 30),
            seats_available=12,
        )
        self.tour_booking = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.TOUR,
            tour_departure=self.dep,
            service=self.tour,
            quantity=2,
            adult_quantity=2,
            child_quantity=0,
            free_child_quantity=1,
            total_amount=Decimal('1900000'),
            status=BookingStatus.CONFIRMED,
            paid_at=timezone.now(),
            stripe_payment_id='pi_test_tour_123',
        )

        # 2. Đơn eSIM đã thanh toán
        self.sim = Service.objects.create(
            provider=self.provider,
            category=self.cat_sim,
            region=self.region,
            service_type=ServiceType.SIM,
            title='eSIM Du lịch Viettel 4G 15 Ngày',
            description='eSIM tốc độ cao',
            price=Decimal('250000'),
            status=ServiceStatus.PUBLISHED,
        )
        ListingDetail.objects.create(
            service=self.sim,
            extra_attributes={
                'sim_type': 'esim',
                'smdp_address': 'smdp.viettel.vn',
                'hotline': '1800 8098',
            },
        )
        self.sim_booking = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.SIM_PURCHASE,
            service=self.sim,
            quantity=1,
            move_in_date=timezone.localdate() + datetime.timedelta(days=1),
            total_amount=Decimal('250000'),
            status=BookingStatus.COMPLETED,
            paid_at=timezone.now(),
        )

        # 3. Đơn chưa thanh toán
        self.pending_booking = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.TOUR,
            tour_departure=self.dep,
            service=self.tour,
            quantity=1,
            total_amount=Decimal('950000'),
            status=BookingStatus.PENDING,
        )

    def test_download_tour_and_esim_eticket_pdf_success(self):
        self.client.force_authenticate(user=self.customer)

        res_tour = self.client.get(f'/api/bookings/{self.tour_booking.id}/e-ticket/')
        self.assertEqual(res_tour.status_code, status.HTTP_200_OK)
        self.assertEqual(res_tour['Content-Type'], 'application/pdf')
        self.assertTrue(res_tour.content.startswith(b'%PDF-'))
        self.assertGreater(len(res_tour.content), 2000)

        res_sim = self.client.get(f'/api/bookings/{self.sim_booking.id}/e-ticket/')
        self.assertEqual(res_sim.status_code, status.HTTP_200_OK)
        self.assertEqual(res_sim['Content-Type'], 'application/pdf')
        self.assertTrue(res_sim.content.startswith(b'%PDF-'))

    def test_unpaid_booking_rejected_and_other_user_forbidden(self):
        self.client.force_authenticate(user=self.customer)
        res_pending = self.client.get(f'/api/bookings/{self.pending_booking.id}/e-ticket/')
        self.assertEqual(res_pending.status_code, status.HTTP_400_BAD_REQUEST)

        self.client.force_authenticate(user=self.other_user)
        res_other = self.client.get(f'/api/bookings/{self.tour_booking.id}/e-ticket/')
        self.assertEqual(res_other.status_code, status.HTTP_403_FORBIDDEN)

    def test_provider_qr_checkin_valid_duplicate_tampered_and_permissions(self):
        from apps.interactions.eticket_pdf import build_qr_payload_for_booking

        qr_tour, _ = build_qr_payload_for_booking(self.tour_booking)

        # 1. Khách hàng thường không được check-in -> 403
        self.client.force_authenticate(user=self.customer)
        res_cust = self.client.post('/api/provider/bookings/qr-checkin/', {'qr_payload': qr_tour}, format='json')
        self.assertEqual(res_cust.status_code, status.HTTP_403_FORBIDDEN)

        # 2. Provider chính chủ check-in thành công -> 200, already_checked_in=False
        self.client.force_authenticate(user=self.prov_user)
        res_ok = self.client.post('/api/provider/bookings/qr-checkin/', {'qr_payload': qr_tour}, format='json')
        self.assertEqual(res_ok.status_code, status.HTTP_200_OK)
        self.assertFalse(res_ok.data['already_checked_in'])
        self.assertTrue(res_ok.data['booking']['is_checked_in'])
        self.tour_booking.refresh_from_db()
        self.assertIsNotNone(self.tour_booking.checked_in_at)
        self.assertEqual(self.tour_booking.checked_in_by_id, self.prov_user.id)

        # 3. Quét lại lần 2 -> 200, already_checked_in=True
        res_dup = self.client.post('/api/provider/bookings/qr-checkin/', {'qr_payload': qr_tour}, format='json')
        self.assertEqual(res_dup.status_code, status.HTTP_200_OK)
        self.assertTrue(res_dup.data['already_checked_in'])

        # 4. Sửa 1 ký tự chữ ký SIG (vé giả mạo) -> 400 INVALID_SIGNATURE
        tampered_qr = qr_tour[:-1] + ('0' if qr_tour[-1] != '0' else '1')
        res_bad = self.client.post('/api/provider/bookings/qr-checkin/', {'qr_payload': tampered_qr}, format='json')
        self.assertEqual(res_bad.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_bad.data.get('code'), 'INVALID_SIGNATURE')

        # 5. Đơn chưa thanh toán -> 400 NOT_PAID
        qr_pending, _ = build_qr_payload_for_booking(self.pending_booking)
        res_unpaid = self.client.post('/api/provider/bookings/qr-checkin/', {'qr_payload': qr_pending}, format='json')
        self.assertEqual(res_unpaid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(res_unpaid.data.get('code'), 'NOT_PAID')

        # 6. Provider khác không được check-in vé không phải của mình -> 403 WRONG_PROVIDER
        other_prov_user = User.objects.create_user(
            username='other_prov_qr',
            email='other_prov_qr@example.com',
            password='Password123!',
            role='provider',
        )
        ProviderProfile.objects.create(
            user=other_prov_user,
            business_name='Other Provider Co',
        )
        self.client.force_authenticate(user=other_prov_user)
        res_wrong = self.client.post('/api/provider/bookings/qr-checkin/', {'qr_payload': qr_tour}, format='json')
        self.assertEqual(res_wrong.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(res_wrong.data.get('code'), 'WRONG_PROVIDER')
