import datetime
from decimal import Decimal
from django.test import TestCase
from django.utils import timezone
from rest_framework.test import APIClient

from apps.users.models import User, ProviderProfile
from apps.common.models import Category, Region
from apps.services.models import (
    Service, ServiceType, ServiceStatus,
    TourDetail, TourDeparture, ListingDetail
)
from apps.interactions.models import Booking, BookingStatus, PayoutStatus


class NewUpgradesTests(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.provider_user = User.objects.create_user(
            username='prov_up', email='prov_up@test.com', password='Password123!', role='provider', is_active=True
        )
        self.provider_profile = ProviderProfile.objects.create(
            user=self.provider_user, business_name='Vietual Luxury Travel'
        )
        self.customer = User.objects.create_user(
            username='cust_up', email='cust_up@test.com', password='Password123!', role='foreigner', is_active=True,
            wallet_balance=Decimal('20000000.00')
        )
        self.region = Region.objects.create(name='Đà Nẵng', province='Đà Nẵng', is_active=True)
        self.tour_cat = Category.objects.create(name='Tour Trải Nghiệm', service_type='tour', is_active=True)
        self.house_cat = Category.objects.create(name='Căn hộ dịch vụ', service_type='house', is_active=True)

        # Tour 1: Du lịch miệt vườn & Sinh thái + Tính giá trẻ em riêng (5-11 tuổi, dưới 5 tuổi miễn phí)
        self.eco_tour_svc = Service.objects.create(
            provider=self.provider_profile,
            category=self.tour_cat,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Khám phá miệt vườn Cẩm Thanh Hội An',
            price=Decimal('1000000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        self.eco_tour_detail = TourDetail.objects.create(
            service=self.eco_tour_svc,
            tour_category='Du lịch miệt vườn & Sinh thái',
            duration_days=1,
            duration_nights=0,
            has_child_pricing=True,
            child_free_under_age=5,
            child_min_age=5,
            child_max_age=11,
            child_price=Decimal('600000.00'),
            max_seats_per_departure=20,
        )
        self.dep_date = timezone.localdate() + datetime.timedelta(days=5)
        self.eco_dep = TourDeparture.objects.create(
            tour_detail=self.eco_tour_detail,
            departure_date=self.dep_date,
            departure_time=datetime.time(8, 30),
            seats_available=15,
        )

        # Tour 2: Du lịch văn hóa & Lịch sử + Không tách giá riêng trẻ em
        self.cult_tour_svc = Service.objects.create(
            provider=self.provider_profile,
            category=self.tour_cat,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Hành trình di sản văn hóa Cố đô Huế',
            price=Decimal('1200000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        self.cult_tour_detail = TourDetail.objects.create(
            service=self.cult_tour_svc,
            tour_category='Du lịch văn hóa & Lịch sử',
            duration_days=1,
            duration_nights=0,
            has_child_pricing=False,
            child_free_under_age=4,
            child_price=Decimal('0.00'),
            max_seats_per_departure=20,
        )
        self.cult_dep = TourDeparture.objects.create(
            tour_detail=self.cult_tour_detail,
            departure_date=self.dep_date,
            departure_time=datetime.time(8, 0),
            seats_available=10,
        )

        # House 1: Cho phép thuê ngắn ngày (500k/ngày) & theo tháng (10tr/tháng)
        self.short_house = Service.objects.create(
            provider=self.provider_profile,
            category=self.house_cat,
            region=self.region,
            service_type=ServiceType.HOUSE,
            title='Studio Biển Mỹ Khê Hỗ Trợ Ngắn Ngày',
            price=Decimal('10000000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        ListingDetail.objects.create(
            service=self.short_house,
            area_sqm=Decimal('45.00'),
            min_lease_months=1,
            allows_short_term=True,
            daily_price=Decimal('500000.00'),
            min_lease_days=1,
        )

        # House 2: Chỉ cho thuê dài hạn tối thiểu 3 tháng
        self.long_house = Service.objects.create(
            provider=self.provider_profile,
            category=self.house_cat,
            region=self.region,
            service_type=ServiceType.HOUSE,
            title='Căn hộ 2PN Dài Hạn Hải Châu',
            price=Decimal('12000000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        ListingDetail.objects.create(
            service=self.long_house,
            area_sqm=Decimal('75.00'),
            min_lease_months=3,
            allows_short_term=False,
        )

    def test_1_tour_child_pricing_and_stripe_card_instant_payment(self):
        """Đặt tour có tính giá trẻ em riêng + bé miễn phí và thanh toán trực tiếp bằng Thẻ Visa/Mastercard."""
        self.client.force_authenticate(user=self.customer)
        res = self.client.post('/api/bookings/create-with-stripe/', {
            'booking_type': 'tour',
            'tour_departure_id': self.eco_dep.id,
            'adult_quantity': 2,
            'child_quantity': 1,
            'free_child_quantity': 1,
            'card_number': '4242 4242 4242 4242',
            'card_exp': '12/28',
            'card_cvc': '123',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        data = res.data['data']
        # 2 * 1,000,000 + 1 * 600,000 + 1 * 0 = 2,600,000
        self.assertEqual(Decimal(str(data['total_amount'])), Decimal('2600000.00'))
        self.assertEqual(data['status'], BookingStatus.CONFIRMED)
        self.assertEqual(data['payout_status'], PayoutStatus.ELIGIBLE)
        self.assertEqual(data['payment_channel'], 'stripe_card')
        self.assertEqual(data['free_child_quantity'], 1)
        self.eco_dep.refresh_from_db()
        self.assertEqual(self.eco_dep.seats_available, 12)  # 15 - 3 ghế tính phí

    def test_2_pay_existing_pending_booking_with_mastercard_stripe(self):
        """Đơn tạo trước ở trạng thái pending được thanh toán hoàn tất ngay qua thẻ Mastercard."""
        self.client.force_authenticate(user=self.customer)
        create_res = self.client.post('/api/bookings/', {
            'tour_departure_id': self.cult_dep.id,
            'adult_quantity': 2,
            'child_quantity': 0,
            'free_child_quantity': 2,
        }, format='json')
        self.assertEqual(create_res.status_code, 201)
        b_id = create_res.data['data']['id']

        pay_res = self.client.post(f'/api/bookings/{b_id}/pay-with-stripe/', {
            'card_number': '5555 5555 5555 4444',
            'card_exp': '10/29',
            'card_cvc': '999',
        }, format='json')
        self.assertEqual(pay_res.status_code, 200, pay_res.data)
        booking = Booking.objects.get(pk=b_id)
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertTrue(booking.stripe_payment_id.startswith('pi_'))

    def test_3_house_short_term_2_days_and_overlap_block(self):
        """Thuê nhà ngắn ngày 2 ngày trên lịch tính đúng 2 x daily_price và chặn đặt trùng lịch."""
        self.client.force_authenticate(user=self.customer)
        start = timezone.localdate() + datetime.timedelta(days=3)
        end = start + datetime.timedelta(days=2)

        res = self.client.post('/api/bookings/create-with-stripe/', {
            'booking_type': 'house_deposit',
            'service_id': self.short_house.id,
            'move_in_date': start.isoformat(),
            'check_out_date': end.isoformat(),
            'card_number': '4242424242424242',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        data = res.data['data']
        self.assertEqual(data['rental_mode'], 'daily')
        self.assertEqual(data['rental_days'], 2)
        self.assertEqual(Decimal(str(data['total_amount'])), Decimal('1000000.00'))

        # Đặt trùng ngày giao nhau phải bị chặn
        overlap_res = self.client.post('/api/bookings/create-with-stripe/', {
            'booking_type': 'house_deposit',
            'service_id': self.short_house.id,
            'move_in_date': (start + datetime.timedelta(days=1)).isoformat(),
            'check_out_date': (end + datetime.timedelta(days=2)).isoformat(),
            'card_number': '4242424242424242',
        }, format='json')
        self.assertEqual(overlap_res.status_code, 400)

    def test_4_house_monthly_plus_extra_days_and_long_term_restriction(self):
        """Thuê 32 ngày tính 1 tháng + 2 ngày lẻ; nhà dài hạn từ chối thuê ngắn ngày."""
        self.client.force_authenticate(user=self.customer)
        start = timezone.localdate() + datetime.timedelta(days=10)
        end_32 = start + datetime.timedelta(days=32)

        res = self.client.post('/api/bookings/create-with-stripe/', {
            'booking_type': 'house_deposit',
            'service_id': self.short_house.id,
            'move_in_date': start.isoformat(),
            'check_out_date': end_32.isoformat(),
            'card_number': '4242424242424242',
        }, format='json')
        self.assertEqual(res.status_code, 201, res.data)
        # 1 tháng (10,000,000) + 2 ngày lẻ * 500,000 = 11,000,000
        self.assertEqual(Decimal(str(res.data['data']['total_amount'])), Decimal('11000000.00'))
        self.assertEqual(res.data['data']['rental_mode'], 'monthly')

        # Nhà dài hạn (allows_short_term=False) từ chối thuê 3 ngày
        reject_res = self.client.post('/api/bookings/create-with-stripe/', {
            'booking_type': 'house_deposit',
            'service_id': self.long_house.id,
            'move_in_date': start.isoformat(),
            'check_out_date': (start + datetime.timedelta(days=3)).isoformat(),
            'card_number': '4242424242424242',
        }, format='json')
        self.assertEqual(reject_res.status_code, 400)

    def test_5_tour_category_filter_eco_garden_vs_cultural(self):
        """Bộ lọc tour_category trả về đúng Tour miệt vườn hoặc Tour văn hóa."""
        eco_res = self.client.get('/api/public/services/', {'service_type': 'tour', 'tour_category': 'eco_garden'})
        self.assertEqual(eco_res.status_code, 200)
        eco_ids = [item['id'] for item in eco_res.data['results']]
        self.assertIn(self.eco_tour_svc.id, eco_ids)
        self.assertNotIn(self.cult_tour_svc.id, eco_ids)

        cult_res = self.client.get('/api/public/services/', {'service_type': 'tour', 'tour_category': 'cultural'})
        self.assertEqual(cult_res.status_code, 200)
        cult_ids = [item['id'] for item in cult_res.data['results']]
        self.assertIn(self.cult_tour_svc.id, cult_ids)
        self.assertNotIn(self.eco_tour_svc.id, cult_ids)

    def test_6_prevent_duplicate_pending_booking_and_sim_package_email(self):
        """Chống tạo 2 đơn giữ chỗ trùng lặp, tính đúng giá gói SIM và gửi email kích hoạt eSIM."""
        from django.core import mail
        from apps.services.models import ListingDetail

        # 1. Đặt giữ chỗ Tour 2 lần liên tiếp cùng chuyến -> chỉ giữ 1 bản ghi PENDING và cập nhật số ghế
        self.client.force_authenticate(user=self.customer)
        initial_seats = self.eco_dep.seats_available
        r1 = self.client.post('/api/bookings/', {
            'tour_departure_id': self.eco_dep.id,
            'adult_quantity': 1,
            'child_quantity': 0,
        }, format='json')
        self.assertEqual(r1.status_code, 201)
        b1_id = r1.data['data']['id']

        r2 = self.client.post('/api/bookings/', {
            'tour_departure_id': self.eco_dep.id,
            'adult_quantity': 2,
            'child_quantity': 0,
        }, format='json')
        self.assertEqual(r2.status_code, 201)
        self.assertEqual(r2.data['data']['id'], b1_id)
        self.assertEqual(Booking.objects.filter(user=self.customer, tour_departure=self.eco_dep).count(), 1)
        self.eco_dep.refresh_from_db()
        self.assertEqual(self.eco_dep.seats_available, initial_seats - 2)

        # 2. Tạo dịch vụ SIM và kiểm tra tính tiền theo sim_days + sim_data_plan + gửi email eSIM
        sim_svc = Service.objects.create(
            provider=self.eco_tour_svc.provider,
            category=self.eco_tour_svc.category,
            region=self.region,
            service_type=ServiceType.SIM,
            title='eSIM Du lịch Việt Nam 4G/5G',
            description='Gói cước eSIM tốc độ cao',
            price=Decimal('150000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        ListingDetail.objects.create(
            service=sim_svc,
            extra_attributes={'sim_type': 'esim', 'telco': 'viettel'}
        )

        sim_create = self.client.post('/api/bookings/', {
            'booking_type': 'sim_purchase',
            'service_id': sim_svc.id,
            'move_in_date': (timezone.localdate() + datetime.timedelta(days=2)).isoformat(),
            'quantity': 2,
            'sim_days': 10,
            'sim_data_plan': 'unlimited',
        }, format='json')
        self.assertEqual(sim_create.status_code, 201)
        # 85,000 * 10 * 0.88 = 748,000 / SIM -> x2 = 1,496,000
        self.assertEqual(Decimal(str(sim_create.data['data']['total_amount'])), Decimal('1496000.00'))

        mail.outbox.clear()
        pay_sim = self.client.post(f"/api/bookings/{sim_create.data['data']['id']}/pay-with-stripe/", {
            'card_number': '4242 4242 4242 4242',
            'card_exp': '12/28',
            'card_cvc': '123',
        }, format='json')
        self.assertEqual(pay_sim.status_code, 200)
        self.assertEqual(len(mail.outbox), 1)
        self.assertIn(self.customer.email, mail.outbox[0].to)
        self.assertIn('smdp.vietual.vn', mail.outbox[0].body)
