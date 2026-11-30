"""
Unit Tests kiểm chứng các API Thống kê & Doanh thu Admin (#29, #30, #31, #32 & CommissionConfig).
"""
from datetime import date, datetime, time
from decimal import Decimal

from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.chatbot.models import ChatMessage, ChatRoleEnum, Conversation
from apps.common.models import Category, CommissionConfig, Region
from apps.interactions.models import (
    Booking,
    BookingStatus,
    BookingType,
    ContactRequest,
    ContactRequestStatus,
    ContactRequestType,
    PayoutStatus,
    Review,
    ReviewContentType,
)
from apps.services.models import (
    Service,
    ServiceStatus,
    ServiceType,
    TourDeparture,
    TourDetail,
)
from apps.users.models import ForeignerProfile, ProviderProfile, User, UserRole


class AdminEnterpriseAnalyticsAPITest(TestCase):
    def setUp(self):
        self.client = APIClient()
        self.tz = timezone.get_current_timezone()

        # 1. Tạo tài khoản Admin & Tài khoản thường để kiểm tra phân quyền IsAdmin
        self.admin_user = User.objects.create_user(
            username='admin_bi',
            email='admin_bi@vietual.vn',
            password='Password123!',
            role=UserRole.ADMIN,
        )
        self.foreigner_1 = User.objects.create_user(
            username='john_expat',
            email='john@example.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            last_login=timezone.make_aware(datetime(2026, 5, 15, 10, 0), self.tz),
        )
        ForeignerProfile.objects.create(
            user=self.foreigner_1,
            full_name='John Carter',
            nationality='United States',
        )

        self.foreigner_2 = User.objects.create_user(
            username='yuki_nomad',
            email='yuki@example.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
        )
        ForeignerProfile.objects.create(
            user=self.foreigner_2,
            full_name='Yuki Tanaka',
            nationality='Japan',
        )

        self.foreigner_inactive = User.objects.create_user(
            username='dormant_guest',
            email='dormant@example.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
        )
        ForeignerProfile.objects.create(
            user=self.foreigner_inactive,
            full_name='Dormant Guest',
            nationality='France',
        )

        # 2. Tạo 2 Provider & Dịch vụ (Tour + House)
        self.prov_user_1 = User.objects.create_user(
            username='halong_travel',
            email='halong@vietual.vn',
            password='Password123!',
            role=UserRole.PROVIDER,
        )
        self.provider_1 = ProviderProfile.objects.create(
            user=self.prov_user_1,
            business_name='HaLong Luxury Cruises',
        )

        self.prov_user_2 = User.objects.create_user(
            username='saigon_homes',
            email='saigonhomes@vietual.vn',
            password='Password123!',
            role=UserRole.PROVIDER,
        )
        self.provider_2 = ProviderProfile.objects.create(
            user=self.prov_user_2,
            business_name='Saigon Expat Homes',
        )

        self.cat_tour = Category.objects.create(name='Cruise Tour', service_type='tour', is_active=True)
        self.cat_house = Category.objects.create(name='Serviced Apartment', service_type='house', is_active=True)
        self.region = Region.objects.create(name='Quảng Ninh', province='Quảng Ninh', is_active=True)

        self.tour_service = Service.objects.create(
            provider=self.provider_1,
            category=self.cat_tour,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='HaLong 2D1N Cruise',
            description='Luxury cruise',
            price=Decimal('2000000.00'),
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
            departure_date=date(2026, 6, 20),
            seats_available=15,
        )

        self.house_service = Service.objects.create(
            provider=self.provider_2,
            category=self.cat_house,
            region=self.region,
            service_type=ServiceType.HOUSE,
            title='Thao Dien Studio',
            description='Modern studio',
            price=Decimal('10000000.00'),
            status=ServiceStatus.PUBLISHED,
        )

        # 3. Cấu hình CommissionConfig theo thời gian:
        # - Từ 2026-01-01: 10%
        # - Từ 2026-06-01: 15%
        CommissionConfig.objects.all().delete()
        CommissionConfig.objects.create(rate_percent=Decimal('10.00'), effective_from=date(2026, 1, 1))
        CommissionConfig.objects.create(rate_percent=Decimal('15.00'), effective_from=date(2026, 6, 1))

        # 4. Tạo dữ liệu Booking & ContactRequest ở tháng 05/2026 và tháng 06/2026
        may_dt = timezone.make_aware(datetime(2026, 5, 10, 14, 30), self.tz)
        june_dt = timezone.make_aware(datetime(2026, 6, 12, 9, 15), self.tz)

        # Booking 1: Tour CONFIRMED (Paid) tháng 05/2026 -> 4,000,000 VND (áp dụng 10% = 400,000 VND)
        self.b1 = Booking.objects.create(
            user=self.foreigner_1,
            booking_type=BookingType.TOUR,
            tour_departure=self.departure,
            quantity=2,
            status=BookingStatus.CONFIRMED,
            total_amount=Decimal('4000000.00'),
            paid_at=may_dt,
        )
        Booking.objects.filter(pk=self.b1.pk).update(booked_at=may_dt)

        # Booking 2: House COMPLETED tháng 06/2026 -> 10,000,000 VND (áp dụng 15% = 1,500,000 VND)
        self.b2 = Booking.objects.create(
            user=self.foreigner_1,
            booking_type=BookingType.HOUSE_DEPOSIT,
            service=self.house_service,
            quantity=1,
            status=BookingStatus.COMPLETED,
            total_amount=Decimal('10000000.00'),
            paid_at=june_dt,
        )
        Booking.objects.filter(pk=self.b2.pk).update(booked_at=june_dt)

        # Booking 3: Pending / Cancelled (KHÔNG được tính vào doanh thu #30 & #32)
        self.b_pending = Booking.objects.create(
            user=self.foreigner_2,
            booking_type=BookingType.TOUR,
            tour_departure=self.departure,
            quantity=1,
            status=BookingStatus.PENDING,
            total_amount=Decimal('2000000.00'),
        )
        Booking.objects.filter(pk=self.b_pending.pk).update(booked_at=june_dt)

        self.b_cancelled = Booking.objects.create(
            user=self.foreigner_2,
            booking_type=BookingType.HOUSE_DEPOSIT,
            service=self.house_service,
            quantity=1,
            status=BookingStatus.CANCELLED,
            total_amount=Decimal('8000000.00'),
        )
        Booking.objects.filter(pk=self.b_cancelled.pk).update(booked_at=may_dt)

        # ContactRequest cho foreigner_1 (tháng 5) và foreigner_2 (tháng 6)
        self.c1 = ContactRequest.objects.create(
            user=self.foreigner_1,
            service=self.house_service,
            request_type=ContactRequestType.INQUIRY,
            message='Is Wi-Fi included?',
        )
        ContactRequest.objects.filter(pk=self.c1.pk).update(created_at=may_dt)

        self.c2 = ContactRequest.objects.create(
            user=self.foreigner_2,
            service=self.house_service,
            request_type=ContactRequestType.VIEWING,
            message='Can I visit this Saturday?',
        )
        ContactRequest.objects.filter(pk=self.c2.pk).update(created_at=june_dt)

        # AI Chatbot activity cho foreigner_2 trong tháng 6
        conv = Conversation.objects.create(user=self.foreigner_2, summary='Visa extension question')
        Conversation.objects.filter(pk=conv.pk).update(created_at=june_dt)
        msg = ChatMessage.objects.create(
            conversation=conv,
            role=ChatRoleEnum.USER,
            content='How do I extend my tourist visa?',
        )
        ChatMessage.objects.filter(pk=msg.pk).update(created_at=june_dt)

    def test_permissions_forbid_non_admin(self):
        """Khách hàng Foreigner không được phép truy cập các API thống kê Admin."""
        self.client.force_authenticate(user=self.foreigner_1)
        endpoints = [
            '/api/admin/analytics/customer-usage/',
            '/api/admin/analytics/provider-revenue/',
            '/api/admin/analytics/customer-overview/',
            '/api/admin/analytics/platform-revenue/',
            '/api/admin/analytics/commission-configs/',
        ]
        for url in endpoints:
            res = self.client.get(url)
            self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

    def test_feature_29_customer_usage_analytics_and_date_filter(self):
        """#29: Đếm chính xác Booking + ContactRequest theo từng Foreigner và lọc theo khoảng thời gian."""
        self.client.force_authenticate(user=self.admin_user)

        # Toàn thời gian: foreigner_1 có 2 bookings + 1 contact = 3; foreigner_2 có 2 bookings + 1 contact = 3; dormant = 0
        res_all = self.client.get('/api/admin/analytics/customer-usage/?sort_by=total_spent')
        self.assertEqual(res_all.status_code, status.HTTP_200_OK)
        results = res_all.data['results']
        self.assertEqual(len(results), 3)

        john_row = next(r for r in results if r['user_id'] == self.foreigner_1.id)
        self.assertEqual(john_row['booking_count'], 2)
        self.assertEqual(john_row['paid_booking_count'], 2)
        self.assertEqual(john_row['contact_request_count'], 1)
        self.assertEqual(john_row['total_usage'], 3)
        self.assertEqual(john_row['total_spent'], 14000000.0)
        self.assertEqual(john_row['segment'], 'VIP')

        # Lọc riêng tháng 05/2026: John có 1 booking + 1 contact = 2; Yuki chỉ có 1 booking cancelled + 0 contact = 1
        res_may = self.client.get(
            '/api/admin/analytics/customer-usage/?start_date=2026-05-01&end_date=2026-05-31&only_active=true'
        )
        self.assertEqual(res_may.status_code, status.HTTP_200_OK)
        may_rows = res_may.data['results']
        self.assertEqual(len(may_rows), 2)  # dormant_guest bị ẩn do only_active=true
        john_may = next(r for r in may_rows if r['user_id'] == self.foreigner_1.id)
        self.assertEqual(john_may['booking_count'], 1)
        self.assertEqual(john_may['contact_request_count'], 1)
        self.assertEqual(john_may['total_usage'], 2)
        self.assertEqual(john_may['total_spent'], 4000000.0)

    def test_feature_30_provider_revenue_grouped_by_month_and_year_paid_only(self):
        """#30: Group theo Provider và tháng/năm, CHỈ tính Booking paid/completed (bỏ qua pending/cancelled)."""
        self.client.force_authenticate(user=self.admin_user)

        res_month = self.client.get('/api/admin/analytics/provider-revenue/?group_by=month&year=2026')
        self.assertEqual(res_month.status_code, status.HTTP_200_OK)
        summary = res_month.data['summary']

        # Tổng paid orders = 2 (b1=4tr ở T5, b2=10tr ở T6); b_pending & b_cancelled bị loại trừ hoàn toàn
        self.assertEqual(summary['total_paid_orders'], 2)
        self.assertEqual(summary['total_gmv'], 14000000.0)
        # Hoa hồng: 4tr * 10% (400k) + 10tr * 15% (1.5tr) = 1,900,000 VND
        self.assertEqual(summary['total_commission'], 1900000.0)
        self.assertEqual(summary['active_revenue_providers'], 2)

        periods = {(p['period'], p['provider_id']): p for p in res_month.data['period_breakdown']}
        self.assertIn(('2026-05', self.provider_1.id), periods)
        self.assertIn(('2026-06', self.provider_2.id), periods)
        self.assertEqual(periods[('2026-05', self.provider_1.id)]['gmv'], 4000000.0)
        self.assertEqual(periods[('2026-05', self.provider_1.id)]['commission'], 400000.0)
        self.assertEqual(periods[('2026-06', self.provider_2.id)]['gmv'], 10000000.0)
        self.assertEqual(periods[('2026-06', self.provider_2.id)]['commission'], 1500000.0)

        # Kiểm tra group_by=year
        res_year = self.client.get('/api/admin/analytics/provider-revenue/?group_by=year&year=2026')
        self.assertEqual(res_year.status_code, status.HTTP_200_OK)
        self.assertTrue(all(p['period'] == '2026' for p in res_year.data['period_breakdown']))

    def test_feature_31_customer_overview_total_and_active_in_period(self):
        """#31: Đếm tổng Foreigner toàn hệ thống và số Foreigner hoạt động trong khoảng thời gian chọn."""
        self.client.force_authenticate(user=self.admin_user)

        # Khoảng tháng 06/2026: John có booking b2; Yuki có booking + contact + AI chat; Dormant không hoạt động
        res = self.client.get(
            '/api/admin/analytics/customer-overview/?start_date=2026-06-01&end_date=2026-06-30'
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        summary = res.data['summary']

        self.assertEqual(summary['total_registered_foreigners'], 3)
        self.assertEqual(summary['active_foreigners_in_period'], 2)
        self.assertEqual(summary['activity_channels']['booked_service'], 2)
        self.assertEqual(summary['activity_channels']['sent_inquiry'], 1)
        self.assertEqual(summary['activity_channels']['used_ai_chatbot'], 1)

        # Kiểm tra bảng thống kê quốc gia nhiều khách sử dụng nhất trong tháng 06/2026:
        # - Japan (Yuki): 1 booking + 1 contact = 2 lượt dùng, 1 chat AI
        # - United States (John): 1 booking (10tr Paid) + 0 contact = 1 lượt dùng
        # - France (Dormant): 0 lượt dùng
        country_stats = res.data['country_usage_stats']
        self.assertEqual(len(country_stats), 3)
        self.assertEqual(country_stats[0]['nationality'], 'Japan')
        self.assertEqual(country_stats[0]['total_usage'], 2)
        self.assertEqual(country_stats[0]['ai_chat_count'], 1)

        us_row = next(c for c in country_stats if c['nationality'] == 'United States')
        self.assertEqual(us_row['total_usage'], 1)
        self.assertEqual(us_row['total_spent'], 10000000.0)

    def test_feature_32_platform_revenue_commission_config_and_chart_series(self):
        """#32: Nhân GMV Paid/Completed với CommissionConfig theo ngày hiệu lực và trả về chuỗi biểu đồ."""
        self.client.force_authenticate(user=self.admin_user)

        res = self.client.get(
            '/api/admin/analytics/platform-revenue/?granularity=month&start_date=2026-05-01&end_date=2026-06-30'
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.data

        self.assertEqual(data['summary']['total_gmv'], 14000000.0)
        self.assertEqual(data['summary']['total_commission'], 1900000.0)
        self.assertEqual(data['summary']['total_provider_payout'], 12100000.0)
        self.assertEqual(data['summary']['current_commission_rate_percent'], 15.0)

        # Kiểm tra cấu trúc chart_data sẵn sàng vẽ biểu đồ
        self.assertEqual(data['chart_data']['labels'], ['T5/2026', 'T6/2026'])
        self.assertEqual(data['chart_data']['gmv_series'], [4000000.0, 10000000.0])
        self.assertEqual(data['chart_data']['commission_series'], [400000.0, 1500000.0])

        # Kiểm tra cập nhật thêm mốc CommissionConfig mới qua POST
        post_res = self.client.post(
            '/api/admin/analytics/commission-configs/',
            {'rate_percent': '12.5', 'effective_from': '2026-07-01'},
            format='json',
        )
        self.assertIn(post_res.status_code, (status.HTTP_200_OK, status.HTTP_201_CREATED))
        self.assertEqual(post_res.data['data']['rate_percent'], 12.5)

    def test_provider_analytics_dashboard_isolation_and_metrics(self):
        """Provider BI Dashboard: chặn non-provider, cô lập tuyệt đối dữ liệu giữa các Provider, tính chuẩn Net/Review/Funnel."""
        # 1. Foreigner bị chặn 403
        self.client.force_authenticate(user=self.foreigner_1)
        forbidden_res = self.client.get('/api/provider/analytics/dashboard/')
        self.assertEqual(forbidden_res.status_code, status.HTTP_403_FORBIDDEN)

        # Thêm đánh giá 5 sao cho đơn b2 (thuộc provider_2) và cập nhật trạng thái ContactRequest c1 -> CONVERTED
        Review.objects.create(
            user=self.foreigner_1,
            content_type=ReviewContentType.BOOKING,
            object_id=self.b2.id,
            rating=5,
            comment='Great apartment and super fast support!',
        )
        ContactRequest.objects.filter(pk=self.c1.pk).update(status=ContactRequestStatus.CONVERTED)
        Booking.objects.filter(pk=self.b2.pk).update(payout_status=PayoutStatus.ELIGIBLE)

        # 2. Provider 1 đăng nhập: CHỈ thấy đơn Tour b1 (4tr GMV, 10% phí = 400k, Net = 3.6tr), KHÔNG thấy đơn 10tr của Provider 2
        self.client.force_authenticate(user=self.prov_user_1)
        res_p1 = self.client.get('/api/provider/analytics/dashboard/?granularity=month')
        self.assertEqual(res_p1.status_code, status.HTTP_200_OK)
        self.assertEqual(res_p1.data['summary']['gross_gmv'], 4000000.0)
        self.assertEqual(res_p1.data['summary']['platform_commission'], 400000.0)
        self.assertEqual(res_p1.data['summary']['net_revenue'], 3600000.0)
        self.assertEqual(res_p1.data['summary']['paid_orders_count'], 1)
        self.assertEqual(res_p1.data['operations']['inquiries']['total'], 0)
        self.assertEqual(len(res_p1.data['service_performance']), 1)
        self.assertEqual(res_p1.data['service_performance'][0]['service_id'], self.tour_service.id)

        # 3. Provider 2 đăng nhập: thấy đơn House b2 (10tr GMV, 15% phí = 1.5tr, Net = 8.5tr), 2 ContactRequests & đánh giá 5.0 sao
        self.client.force_authenticate(user=self.prov_user_2)
        res_p2 = self.client.get('/api/provider/analytics/dashboard/?granularity=month')
        self.assertEqual(res_p2.status_code, status.HTTP_200_OK)
        self.assertEqual(res_p2.data['summary']['gross_gmv'], 10000000.0)
        self.assertEqual(res_p2.data['summary']['platform_commission'], 1500000.0)
        self.assertEqual(res_p2.data['summary']['net_revenue'], 8500000.0)
        self.assertEqual(res_p2.data['escrow_wallet']['eligible_payout_total'], 8500000.0)
        self.assertEqual(res_p2.data['operations']['inquiries']['total'], 2)
        self.assertEqual(res_p2.data['operations']['inquiries']['converted'], 1)
        self.assertEqual(res_p2.data['reputation']['total_reviews'], 1)
        self.assertEqual(res_p2.data['reputation']['avg_rating'], 5.0)
        self.assertEqual(res_p2.data['summary']['total_country_count'], 2)
        p2_countries = {item['nationality']: item for item in res_p2.data['country_usage_stats']}
        self.assertEqual(set(p2_countries.keys()), {'United States', 'Japan'})
        self.assertEqual(p2_countries['United States']['paid_booking_count'], 1)
        self.assertEqual(p2_countries['United States']['inquiry_count'], 1)
        self.assertEqual(p2_countries['United States']['total_usage'], 2)
        self.assertEqual(p2_countries['United States']['total_spent'], 10000000.0)
        self.assertEqual(p2_countries['Japan']['booking_count'], 1)
        self.assertEqual(p2_countries['Japan']['inquiry_count'], 1)
        self.assertEqual(p2_countries['Japan']['total_spent'], 0.0)

        # 4. Kiểm tra bộ lọc preset=24h trên Provider Analytics
        res_24h = self.client.get('/api/provider/analytics/dashboard/?preset=24h')
        self.assertEqual(res_24h.status_code, status.HTTP_200_OK)
        self.assertIsNotNone(res_24h.data['filter']['start_date'])
        self.assertIsNotNone(res_24h.data['filter']['end_date'])

    def test_booking_creation_syncs_commission_config_and_provider_withdrawal(self):
        """Kiểm chứng tạo Booking mới tự động áp dụng tỷ lệ CommissionConfig hiện hành và Provider rút tiền Ví về NH."""
        # Cấu hình hoa hồng có hiệu lực từ đầu năm tới tương lai là 12.50%
        CommissionConfig.objects.all().delete()
        CommissionConfig.objects.create(rate_percent=Decimal('12.50'), effective_from=date(2025, 1, 1))

        future_dep = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=timezone.localdate() + timezone.timedelta(days=15),
            seats_available=10,
        )

        # 1. Khách đặt Tour mới (2 vé người lớn x 2,000,000 = 4,000,000 VND) -> Hoa hồng phải là 12.5% = 500,000 VND, Net = 3,500,000 VND
        self.client.force_authenticate(user=self.foreigner_1)
        create_res = self.client.post(
            '/api/bookings/',
            {'tour_departure_id': future_dep.id, 'adult_quantity': 2, 'child_quantity': 0},
            format='json',
        )
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        b_data = create_res.data['data']
        self.assertEqual(Decimal(str(b_data['total_amount'])), Decimal('4000000.00'))
        self.assertEqual(Decimal(str(b_data['commission_rate'])), Decimal('12.50'))
        self.assertEqual(Decimal(str(b_data['commission_amount'])), Decimal('500000.00'))
        self.assertEqual(Decimal(str(b_data['provider_payout_amount'])), Decimal('3500000.00'))

        # 2. Cấp số dư Ví 1,200,000 VND cho Provider 1 và kiểm tra tạo lệnh rút tiền + lịch sử rút tiền
        self.prov_user_1.wallet_balance = Decimal('1200000.00')
        self.prov_user_1.save(update_fields=['wallet_balance'])

        self.client.force_authenticate(user=self.prov_user_1)
        wd_res = self.client.post(
            '/api/provider/wallet/withdraw/',
            {
                'amount': '500000.00',
                'bank_code': 'MB',
                'bank_account_no': '0987654321',
                'bank_account_holder': 'HALONG LUXURY CRUISES',
            },
            format='json',
        )
        self.assertEqual(wd_res.status_code, status.HTTP_201_CREATED)

        self.prov_user_1.refresh_from_db()
        self.assertEqual(self.prov_user_1.wallet_balance, Decimal('700000.00'))

        hist_res = self.client.get('/api/wallet/withdrawals/')
        self.assertEqual(hist_res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(hist_res.data['data']), 1)
        self.assertEqual(Decimal(str(hist_res.data['data'][0]['amount'])), Decimal('500000.00'))


