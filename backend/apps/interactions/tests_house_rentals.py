import json
from decimal import Decimal
from django.utils import timezone
from django.contrib.auth import get_user_model
from rest_framework import status
from rest_framework.test import APITestCase

from apps.common.models import Category, Region
from apps.users.models import ProviderProfile, ForeignerProfile
from apps.services.models import Service, ServiceType, ServiceStatus, ListingDetail, ServiceMedia, MediaTypeEnum
from apps.interactions.models import (
    Booking, BookingStatus, BookingType, PayoutStatus,
    ContactRequest, ContactRequestType, ContactRequestStatus,
    Notification, WalletTransaction, WalletTransactionType
)

User = get_user_model()


class HouseRentalListingAPITests(APITestCase):
    def setUp(self):
        # 1. Tạo Users: Provider, Customer, Other User
        self.provider_user = User.objects.create_user(
            username='landlord_jane',
            email='landlord@example.com',
            password='password123',
            role='provider',
            wallet_balance=Decimal('0.00')
        )
        self.provider = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name='Saigon Expat Living',
            bank_code='VCB',
            bank_account_no='0071001234567',
            bank_account_holder='NGUYEN VAN PROVIDER'
        )

        self.customer = User.objects.create_user(
            username='expat_john',
            email='john@example.com',
            password='password123',
            role='foreigner',
            wallet_balance=Decimal('25000000.00')
        )
        ForeignerProfile.objects.create(
            user=self.customer,
            full_name='John Doe'
        )

        self.other_user = User.objects.create_user(
            username='other_user',
            email='other@example.com',
            password='password123',
            role='foreigner',
            wallet_balance=Decimal('5000000.00')
        )

        # 2. Danh mục & Khu vực
        self.category = Category.objects.create(name='Căn hộ dịch vụ', service_type='listing', is_active=True)
        self.region_hcm = Region.objects.create(name='Hồ Chí Minh', province='Hồ Chí Minh', is_active=True)
        self.region_dn = Region.objects.create(name='Đà Nẵng', province='Đà Nẵng', is_active=True)

        # 3. Tạo 3 Căn hộ Listing với các diện tích, giá và số phòng ngủ khác nhau
        # Căn 1: Studio nhỏ 28m2, 1 PN, giá 7tr/tháng, cọc 7tr, hạn 3 tháng (HCM)
        self.house1 = Service.objects.create(
            provider=self.provider,
            category=self.category,
            region=self.region_hcm,
            service_type=ServiceType.HOUSE,
            title='Studio Thảo Điền Quận 2',
            description='Studio đầy đủ tiện nghi cho expat',
            price=Decimal('7000000.00'),
            status=ServiceStatus.PUBLISHED
        )
        ListingDetail.objects.create(
            service=self.house1,
            area_sqm=Decimal('28.00'),
            min_lease_months=3,
            deposit_amount=Decimal('7000000.00'),
            extra_attributes={'bedrooms': 1, 'bathrooms': 1, 'furnished': 'full'}
        )
        ServiceMedia.objects.create(
            service=self.house1,
            media_type=MediaTypeEnum.IMAGE,
            file_url='/media/services/house1.jpg'
        )

        # Căn 2: Căn hộ 2 PN 55m2, giá 14tr/tháng, cọc 10tr, hạn 6 tháng (HCM)
        self.house2 = Service.objects.create(
            provider=self.provider,
            category=self.category,
            region=self.region_hcm,
            service_type=ServiceType.HOUSE,
            title='Căn hộ 2PN Landmark 81 Bình Thạnh',
            description='View sông thoáng mát, hồ bơi gym miễn phí',
            price=Decimal('14000000.00'),
            status=ServiceStatus.PUBLISHED
        )
        ListingDetail.objects.create(
            service=self.house2,
            area_sqm=Decimal('55.00'),
            min_lease_months=6,
            deposit_amount=Decimal('10000000.00'),
            extra_attributes={'bedrooms': 2, 'bathrooms': 2, 'furnished': 'full'}
        )

        # Căn 3: Penthouse 120m2, 3 PN, giá 35tr/tháng, cọc 35tr, hạn 12 tháng (Đà Nẵng)
        self.house3 = Service.objects.create(
            provider=self.provider,
            category=self.category,
            region=self.region_dn,
            service_type=ServiceType.HOUSE,
            title='Penthouse Biển Mỹ Khê 3 Phòng Ngủ',
            description='Sang trọng view trực diện biển',
            price=Decimal('35000000.00'),
            status=ServiceStatus.PUBLISHED
        )
        ListingDetail.objects.create(
            service=self.house3,
            area_sqm=Decimal('120.00'),
            min_lease_months=12,
            deposit_amount=Decimal('35000000.00'),
            extra_attributes={'bedrooms': 3, 'bathrooms': 3, 'furnished': 'luxury'}
        )

    # =========================================================================
    # 1. TEST TÌM KIẾM & LỌC LISTING NHÀ Ở (PUBLIC API)
    # =========================================================================
    def test_search_and_filter_houses_by_area(self):
        """Khách hàng lọc nhà theo khoảng diện tích min_area và max_area"""
        # Lọc diện tích từ 30m2 đến 60m2 -> Chỉ có Căn 2 (55m2)
        response = self.client.get('/api/public/services/', {
            'service_type': 'house',
            'min_area': 30,
            'max_area': 60
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data['results']
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['id'], self.house2.id)
        self.assertEqual(float(results[0]['area_sqm']), 55.0)

    def test_filter_houses_by_bedrooms(self):
        """Khách hàng lọc nhà theo số lượng phòng ngủ"""
        response = self.client.get('/api/public/services/', {
            'service_type': 'house',
            'bedrooms': 2
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data['results']
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['id'], self.house2.id)

    def test_filter_houses_by_region_and_price(self):
        """Khách hàng lọc nhà theo Khu vực và khoảng giá thuê"""
        response = self.client.get('/api/public/services/', {
            'service_type': 'house',
            'region_id': self.region_hcm.id,
            'max_price': 10000000
        })
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data['results']
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['id'], self.house1.id)

    def test_public_house_detail_api(self):
        """Khách xem chi tiết căn nhà nhận đủ deposit_amount, area_sqm, min_lease_months"""
        response = self.client.get(f'/api/public/services/{self.house2.id}/')
        self.assertEqual(response.status_code, status.HTTP_200_OK)
        data = response.data
        self.assertEqual(data['id'], self.house2.id)
        self.assertEqual(float(data['area_sqm']), 55.0)
        self.assertEqual(data['min_lease_months'], 6)
        self.assertEqual(float(data['deposit_amount']), 10000000.0)
        self.assertEqual(data['extra_attributes']['bedrooms'], 2)

    # =========================================================================
    # 2. TEST LUỒNG 1: YÊU CẦU TƯ VẤN & HẸN XEM NHÀ (CONTACT REQUEST)
    # =========================================================================
    def test_create_contact_request_inquiry_and_viewing(self):
        """Khách hàng gửi yêu cầu tư vấn / hẹn xem nhà"""
        self.client.force_authenticate(user=self.customer)
        future_date = (timezone.now() + timezone.timedelta(days=7)).date()

        payload = {
            'service_id': self.house2.id,
            'request_type': 'viewing',
            'phone': '+84987654321',
            'email': 'john.expat@gmail.com',
            'move_in_date': future_date.isoformat(),
            'lease_months': 6,
            'message': 'Tôi chuẩn bị bay tới VN vào tuần sau, muốn hẹn qua xem nhà lúc 10h sáng.'
        }
        response = self.client.post('/api/contact-requests/', payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['status'], 'success')
        req_id = response.data['data']['id']

        # Kiểm tra bản ghi trong DB
        contact_req = ContactRequest.objects.get(pk=req_id)
        self.assertEqual(contact_req.request_type, ContactRequestType.VIEWING)
        self.assertEqual(contact_req.phone, '+84987654321')
        self.assertEqual(contact_req.move_in_date, future_date)
        self.assertEqual(contact_req.status, ContactRequestStatus.NEW)

        # Kiểm tra Notification tạo cho chủ nhà
        self.assertTrue(Notification.objects.filter(user=self.provider_user).exists())

    def test_contact_request_past_date_fails(self):
        """Không cho phép gửi ngày hẹn xem nhà trong quá khứ"""
        self.client.force_authenticate(user=self.customer)
        past_date = (timezone.now() - timezone.timedelta(days=2)).date()

        payload = {
            'service_id': self.house2.id,
            'request_type': 'viewing',
            'move_in_date': past_date.isoformat(),
            'message': 'Test past date'
        }
        response = self.client.post('/api/contact-requests/', payload)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    def test_provider_views_and_responds_to_contact_request(self):
        """Chủ nhà xem danh sách khách hỏi thuê và cập nhật trạng thái phản hồi"""
        # Tạo sẵn 1 contact request
        contact_req = ContactRequest.objects.create(
            user=self.customer,
            service=self.house1,
            request_type=ContactRequestType.INQUIRY,
            phone='0912345678',
            message='Căn hộ có cho nuôi mèo không bạn?',
            status=ContactRequestStatus.NEW
        )

        # Chủ nhà đăng nhập và xem danh sách
        self.client.force_authenticate(user=self.provider_user)
        list_res = self.client.get('/api/provider/contact-requests/')
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        self.assertEqual(list_res.data['total_items'], 1)

        # Chủ nhà phản hồi
        patch_res = self.client.patch(f'/api/provider/contact-requests/{contact_req.id}/', {
            'status': ContactRequestStatus.RESPONDED,
            'provider_note': 'Chào bạn, căn hộ có hỗ trợ nuôi thú cưng nhỏ nhé!'
        })
        self.assertEqual(patch_res.status_code, status.HTTP_200_OK)
        contact_req.refresh_from_db()
        self.assertEqual(contact_req.status, ContactRequestStatus.RESPONDED)
        self.assertEqual(contact_req.provider_note, 'Chào bạn, căn hộ có hỗ trợ nuôi thú cưng nhỏ nhé!')

        # Kiểm tra khách hàng nhận được thông báo phản hồi
        self.assertTrue(Notification.objects.filter(user=self.customer).exists())

    # =========================================================================
    # 3. TEST LUỒNG 2: ĐẶT CỌC GIỮ CHỖ CĂN HỘ QUA ESCROW (BOOKING HOUSE_DEPOSIT)
    # =========================================================================
    def test_create_house_deposit_booking_vietqr(self):
        """Khách tạo đơn đặt cọc giữ chỗ căn hộ (Chờ thanh toán VietQR)"""
        self.client.force_authenticate(user=self.customer)
        move_in = (timezone.now() + timezone.timedelta(days=10)).date()

        payload = {
            'booking_type': 'house_deposit',
            'service_id': self.house2.id,
            'move_in_date': move_in.isoformat(),
            'lease_duration_months': 6
        }
        response = self.client.post('/api/bookings/', payload)
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        self.assertEqual(response.data['status'], 'success')
        booking_data = response.data['data']

        self.assertEqual(booking_data['booking_type'], 'house_deposit')
        self.assertEqual(float(booking_data['total_amount']), 10000000.0) # tiền cọc nhà 2 là 10tr
        self.assertEqual(booking_data['status'], BookingStatus.PENDING)

    def test_create_house_deposit_booking_invalid_lease_months(self):
        """Khách đặt cọc với số tháng thuê nhỏ hơn hạn tối thiểu của căn hộ -> Bị từ chối"""
        self.client.force_authenticate(user=self.customer)
        move_in = (timezone.now() + timezone.timedelta(days=5)).date()

        # Căn 2 yêu cầu tối thiểu 6 tháng, khách nhập 2 tháng
        payload = {
            'booking_type': 'house_deposit',
            'service_id': self.house2.id,
            'move_in_date': move_in.isoformat(),
            'lease_duration_months': 2
        }
        response = self.client.post('/api/bookings/', payload)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Thời hạn thuê tối thiểu', str(response.data))

    def test_pay_house_deposit_with_wallet_and_auto_refund_policy(self):
        """Khách cọc giữ chỗ qua Thẻ Stripe, sau đó hủy đơn trước >= 2 ngày được hoàn 100% về thẻ"""
        self.client.force_authenticate(user=self.customer)
        move_in = (timezone.now() + timezone.timedelta(days=5)).date()

        initial_balance = self.customer.wallet_balance # Không đụng vào ví khách
        deposit_amount = Decimal('7000000.00') # Căn 1 cọc 7tr

        # 1. Đặt cọc trực tiếp qua Thẻ quốc tế Stripe
        pay_res = self.client.post('/api/bookings/create-with-stripe/', {
            'booking_type': 'house_deposit',
            'service_id': self.house1.id,
            'move_in_date': move_in.isoformat(),
            'lease_duration_months': 3,
            'card_number': '4242424242424242'
        })
        self.assertEqual(pay_res.status_code, status.HTTP_201_CREATED)
        booking_id = pay_res.data['data']['id']

        self.customer.refresh_from_db()
        self.assertEqual(self.customer.wallet_balance, initial_balance)

        booking = Booking.objects.get(pk=booking_id)
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertEqual(booking.payout_status, PayoutStatus.ELIGIBLE)

        # 2. Khách hủy đơn trước ngày nhận nhà 5 ngày (>= 2 ngày) -> Hoàn 100% tiền cọc về thẻ Stripe
        cancel_res = self.client.patch(f'/api/bookings/{booking_id}/cancel/', {
            'reason': 'Kế hoạch bay bị dời lại.'
        })
        self.assertEqual(cancel_res.status_code, status.HTTP_200_OK)

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CANCELLED)
        self.assertEqual(booking.payout_status, PayoutStatus.REFUNDED)
        self.assertEqual(booking.refund_amount, deposit_amount)

        self.customer.refresh_from_db()
        self.assertEqual(self.customer.wallet_balance, initial_balance)

    def test_cancel_house_deposit_under_2_days_is_blocked(self):
        """Khách hủy cọc giữ chỗ sát ngày nhận nhà (< 2 ngày) -> Bị từ chối tự động hoàn cọc"""
        self.client.force_authenticate(user=self.customer)
        tomorrow = (timezone.now() + timezone.timedelta(days=1)).date()

        # Tạo đơn đã xác nhận cọc
        booking = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.HOUSE_DEPOSIT,
            service=self.house1,
            move_in_date=tomorrow,
            lease_duration_months=3,
            total_amount=Decimal('7000000.00'),
            commission_rate=Decimal('10.00'),
            commission_amount=Decimal('700000.00'),
            provider_payout_amount=Decimal('6300000.00'),
            status=BookingStatus.CONFIRMED,
            payout_status=PayoutStatus.ELIGIBLE
        )

        cancel_res = self.client.patch(f'/api/bookings/{booking.id}/cancel/', {
            'reason': 'Hủy sát ngày'
        })
        self.assertEqual(cancel_res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn('Chính sách hủy cọc giữ chỗ', cancel_res.data['message'])
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)

    # =========================================================================
    # 4. TEST CHỐNG GIAO DỊCH NGOÀI SÀN (AIRBNB ANTI-LEAKAGE) & MỞ KHÓA LIÊN HỆ
    # =========================================================================
    def test_anti_leakage_message_masking_and_contact_unlock(self):
        """
        Kiểm tra:
        1. Tin nhắn của khách & phản hồi của chủ nhà tự động che SĐT, Email, Zalo, WhatsApp.
        2. Trước khi đặt cọc: SĐT của khách bị ẩn ('+84***321', is_contact_unlocked=False).
        3. Sau khi khách đặt cọc từ phiếu hỏi đáp: Phiếu tự động chuyển sang 'converted' và mở khóa SĐT 100%.
        """
        self.client.force_authenticate(user=self.customer)
        future_date = (timezone.now() + timezone.timedelta(days=10)).date()

        create_res = self.client.post('/api/contact-requests/', {
            'service_id': self.house1.id,
            'request_type': 'inquiry',
            'phone': '+84987654321',
            'email': 'john.secret@gmail.com',
            'move_in_date': future_date.isoformat(),
            'lease_months': 3,
            'message': 'Nhắn cho tôi qua WhatsApp số 0987654321 hoặc email test@gmail.com nhé!'
        })
        self.assertEqual(create_res.status_code, status.HTTP_201_CREATED)
        req_data = create_res.data['data']
        req_id = req_data['id']

        # SĐT, Email, WhatsApp trong lời nhắn đã bị bộ lọc Anti-Leakage che
        self.assertNotIn('0987654321', req_data['message'])
        self.assertNotIn('test@gmail.com', req_data['message'])
        self.assertFalse(req_data['is_contact_unlocked'])
        self.assertEqual(req_data['phone'], '+84***321')

        # Chủ nhà trả lời kèm gạ liên hệ Zalo & SĐT riêng -> cũng bị tự động che
        self.client.force_authenticate(user=self.provider_user)
        reply_res = self.client.patch(f'/api/provider/contact-requests/{req_id}/', {
            'status': ContactRequestStatus.RESPONDED,
            'provider_note': 'Phòng còn trống bạn nhé, kết bạn Zalo 0909111222 để thương lượng riêng!'
        })
        self.assertEqual(reply_res.status_code, status.HTTP_200_OK)
        self.assertNotIn('0909111222', reply_res.data['data']['provider_note'])

        # Khách đặt cọc từ phiếu hỏi đáp này qua Thẻ quốc tế Stripe -> Tự động chuyển sang 'converted' và mở khóa SĐT
        self.client.force_authenticate(user=self.customer)
        deposit_res = self.client.post('/api/bookings/create-with-stripe/', {
            'booking_type': 'house_deposit',
            'service_id': self.house1.id,
            'move_in_date': future_date.isoformat(),
            'lease_duration_months': 3,
            'contact_request_id': req_id,
            'card_number': '4242424242424242'
        })
        self.assertEqual(deposit_res.status_code, status.HTTP_201_CREATED)

        # Kiểm tra lại phiếu hỏi đáp đã chuyển sang converted và mở khóa SĐT thật
        self.client.force_authenticate(user=self.provider_user)
        prov_list = self.client.get('/api/provider/contact-requests/')
        item = prov_list.data['data'][0]
        self.assertEqual(item['status'], ContactRequestStatus.CONVERTED)
        self.assertTrue(item['is_contact_unlocked'])
        self.assertEqual(item['phone'], '+84987654321')

    def test_notifications_list_and_mark_read(self):
        """Khách hàng lấy danh sách thông báo trên Chuông và đánh dấu đã đọc"""
        Notification.objects.create(
            user=self.customer,
            type='lease_reminder',
            content='Chủ nhà đã phản hồi câu hỏi của bạn.',
            scheduled_at=timezone.now(),
            sent_at=timezone.now()
        )
        self.client.force_authenticate(user=self.customer)

        res = self.client.get('/api/notifications/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['unread_count'], 1)
        self.assertEqual(len(res.data['data']), 1)

        mark_res = self.client.post('/api/notifications/mark-read/', {})
        self.assertEqual(mark_res.status_code, status.HTTP_200_OK)
        self.assertEqual(mark_res.data['unread_count'], 0)

    def test_admin_payout_and_refund_for_house_deposit(self):
        """Admin giải ngân về Ví chủ nhà và hoàn tiền tranh chấp cho đơn Đặt cọc nhà (house_deposit)"""
        admin_user = User.objects.create_user(
            username='admin_escrow',
            email='admin_escrow@example.com',
            password='password123',
            role='admin'
        )
        move_in = (timezone.now() + timezone.timedelta(days=7)).date()

        # Đơn cọc 1: Admin giải ngân vào ví chủ nhà
        b1 = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.HOUSE_DEPOSIT,
            service=self.house1,
            move_in_date=move_in,
            lease_duration_months=3,
            total_amount=Decimal('7000000.00'),
            commission_rate=Decimal('10.00'),
            commission_amount=Decimal('700000.00'),
            provider_payout_amount=Decimal('6300000.00'),
            status=BookingStatus.CONFIRMED,
            paid_at=timezone.now(),
            payout_status=PayoutStatus.ELIGIBLE
        )

        self.client.force_authenticate(user=admin_user)
        payout_res = self.client.post(f'/api/admin/bookings/{b1.id}/payout-to-wallet/')
        self.assertEqual(payout_res.status_code, status.HTTP_200_OK)
        self.provider_user.refresh_from_db()
        self.assertEqual(self.provider_user.wallet_balance, Decimal('6300000.00'))

        # Đơn cọc 2: Admin hoàn tiền tranh chấp cho khách
        b2 = Booking.objects.create(
            user=self.customer,
            booking_type=BookingType.HOUSE_DEPOSIT,
            service=self.house2,
            move_in_date=move_in,
            lease_duration_months=6,
            total_amount=Decimal('10000000.00'),
            commission_rate=Decimal('10.00'),
            commission_amount=Decimal('1000000.00'),
            provider_payout_amount=Decimal('9000000.00'),
            status=BookingStatus.CONFIRMED,
            paid_at=timezone.now(),
            payout_status=PayoutStatus.ELIGIBLE
        )
        before_refund_bal = self.customer.wallet_balance
        refund_res = self.client.post(f'/api/admin/bookings/{b2.id}/refund/', {
            'reason': 'Căn hộ thực tế đang sửa chữa không thể bàn giao đúng hẹn.'
        })
        self.assertEqual(refund_res.status_code, status.HTTP_200_OK)
        b2.refresh_from_db()
        self.assertEqual(b2.status, BookingStatus.REFUNDED)
        self.assertEqual(b2.refund_amount, Decimal('10000000.00'))
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.wallet_balance, before_refund_bal)


