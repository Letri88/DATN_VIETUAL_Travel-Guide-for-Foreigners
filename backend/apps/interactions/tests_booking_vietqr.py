import datetime
from decimal import Decimal
from django.conf import settings
from django.contrib.auth import get_user_model
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient

from apps.common.models import Category, Region
from apps.interactions.models import Booking, BookingStatus, PayoutStatus
from apps.services.models import Service, ServiceType, ServiceStatus, TourDetail, TourDeparture
from apps.users.models import ProviderProfile, UserRole

User = get_user_model()


class TourBookingVietQRTests(TestCase):
    """
    Bộ kiểm thử toàn diện Chức năng #8:
    - Tìm kiếm Tour theo khu vực, giá, ngày khởi hành.
    - Đặt chỗ có khóa tồn kho chống Overbooking (transactional locking).
    - Sinh URL mã QR VietQR theo tài khoản Nền tảng (Escrow Model).
    - Tự động chuyển trạng thái sang AWAITING_PAYMENT ở lần gọi đầu tiên.
    - Bảo mật và phân quyền truy cập.
    """

    def setUp(self):
        self.client = APIClient()

        # 1. Tạo người dùng khách du lịch (Customer)
        self.customer = User.objects.create_user(
            username='john_traveler',
            email='john@travel.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            is_active=True
        )

        # 2. Tạo người dùng khách khác để test bảo mật
        self.other_customer = User.objects.create_user(
            username='alice_traveler',
            email='alice@travel.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            is_active=True
        )

        # 3. Tạo tài khoản Admin
        self.admin_user = User.objects.create_user(
            username='admin_boss',
            email='admin@vietual.com',
            password='Password123!',
            role=UserRole.ADMIN,
            is_staff=True,
            is_active=True
        )

        # 4. Tạo Provider
        self.provider_user = User.objects.create_user(
            username='danang_tours',
            email='contact@danangtours.com',
            password='Password123!',
            role=UserRole.PROVIDER,
            is_active=True
        )
        self.provider_profile = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name="Danang Green Tours Co.",
            bank_code="ICB",
            bank_account_no="1029384756",
            bank_account_holder="CONG TY TNHH DANANG GREEN TOURS"
        )

        # 5. Khu vực & Danh mục
        self.region = Region.objects.create(name="Đà Nẵng", province="Đà Nẵng", is_active=True)
        self.category = Category.objects.create(name="Tour Trải Nghiệm", service_type=ServiceType.TOUR, is_active=True)

        # 6. Dịch vụ Tour đã xuất bản (Published)
        self.tour_service = Service.objects.create(
            provider=self.provider_profile,
            category=self.category,
            region=self.region,
            service_type=ServiceType.TOUR,
            title="Tour Khám Phá Bán Đảo Sơn Trà & Chùa Linh Ứng",
            price=Decimal('500000.00'),
            description="Tour nửa ngày khám phá thiên nhiên Sơn Trà",
            status=ServiceStatus.PUBLISHED
        )
        self.tour_detail = TourDetail.objects.create(
            service=self.tour_service,
            max_seats_per_departure=20,
            itinerary=[{"time": "08:00", "activity": "Đón khách"}, {"time": "11:30", "activity": "Viếng Chùa Linh Ứng"}]
        )

        # 7. Các chuyến khởi hành (Departures)
        self.tomorrow = timezone.now().date() + datetime.timedelta(days=1)
        self.departure_valid = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=self.tomorrow,
            seats_available=5
        )

        self.yesterday = timezone.now().date() - datetime.timedelta(days=1)
        self.departure_expired = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=self.yesterday,
            seats_available=10
        )

    # -------------------------------------------------------------------------
    # TEST 1: TÌM KIẾM TOUR THEO KHU VỰC, GIÁ & NGÀY KHỞI HÀNH
    # -------------------------------------------------------------------------
    def test_search_tour_by_departure_date_and_region(self):
        url = f"/api/public/services/?service_type=tour&region_id={self.region.id}&departure_date={self.tomorrow.isoformat()}"
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        results = response.data['results']
        self.assertEqual(len(results), 1)
        self.assertEqual(results[0]['id'], self.tour_service.id)
        self.assertEqual(results[0]['seats_available'], 5)

    def test_search_tour_by_non_existent_departure_date(self):
        future_date = (timezone.now().date() + datetime.timedelta(days=30)).isoformat()
        url = f"/api/public/services/?service_type=tour&departure_date={future_date}"
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(len(response.data['results']), 0)

    # -------------------------------------------------------------------------
    # TEST 2: ĐẶT TOUR THÀNH CÔNG VỚI TRỪ TỒN KHO TRANSACTION (STATUS = PENDING)
    # -------------------------------------------------------------------------
    def test_create_booking_success(self):
        self.client.force_authenticate(user=self.customer)
        url = "/api/bookings/"
        payload = {
            "tour_departure_id": self.departure_valid.id,
            "quantity": 2
        }

        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_201_CREATED)
        data = response.data['data']

        self.assertEqual(data['quantity'], 2)
        self.assertEqual(data['status'], BookingStatus.PENDING)
        self.assertEqual(Decimal(str(data['total_amount'])), Decimal('1000000.00'))
        self.assertEqual(Decimal(str(data['commission_amount'])), Decimal('100000.00'))  # 10%
        self.assertEqual(Decimal(str(data['provider_payout_amount'])), Decimal('900000.00'))  # 90%

        # Kiểm tra tồn kho đã bị trừ đúng 2 chỗ
        self.departure_valid.refresh_from_db()
        self.assertEqual(self.departure_valid.seats_available, 3)

    # -------------------------------------------------------------------------
    # TEST 3: ĐẶT TOUR THẤT BẠI KHI KHÔNG ĐỦ CHỖ (OVERBOOKING PREVENTION)
    # -------------------------------------------------------------------------
    def test_create_booking_insufficient_seats(self):
        self.client.force_authenticate(user=self.customer)
        url = "/api/bookings/"
        payload = {
            "tour_departure_id": self.departure_valid.id,
            "quantity": 10  # Chỉ có 5 chỗ
        }

        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Rất tiếc, chuyến khởi hành chỉ còn lại 5 chỗ trống.", response.data['message'])

        # Tồn kho không bị trừ
        self.departure_valid.refresh_from_db()
        self.assertEqual(self.departure_valid.seats_available, 5)

    def test_create_booking_expired_departure(self):
        self.client.force_authenticate(user=self.customer)
        url = "/api/bookings/"
        payload = {
            "tour_departure_id": self.departure_expired.id,
            "quantity": 1
        }

        response = self.client.post(url, payload, format='json')
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)

    # -------------------------------------------------------------------------
    # TEST 4: SINH MÃ THANH TOÁN VIETQR & ĐỔI SANG AWAITING_PAYMENT LẦN ĐẦU
    # -------------------------------------------------------------------------
    def test_get_payment_qr_first_time_switches_status(self):
        self.client.force_authenticate(user=self.customer)

        # Tạo booking ban đầu ở trạng thái PENDING
        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_rate=Decimal('0.10'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.PENDING
        )

        url = f"/api/bookings/{booking.id}/payment-qr/"
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        qr_data = response.data['data']

        # 1. Trạng thái phải chuyển thành awaiting_payment
        self.assertEqual(qr_data['status'], BookingStatus.AWAITING_PAYMENT)
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.AWAITING_PAYMENT)

        # 2. Thông tin ngân hàng của Sàn trung gian
        self.assertEqual(qr_data['bank_code'], settings.PLATFORM_BANK_CODE)
        self.assertEqual(qr_data['bank_account_no'], settings.PLATFORM_BANK_ACCOUNT_NO)
        self.assertEqual(qr_data['transfer_content'], f"VIETUAL BOOKING {booking.id}")
        self.assertIn("img.vietqr.io", qr_data['qr_url'])
        self.assertIn("1000000", qr_data['qr_url'])

        # Lần gọi thứ 2 giữ nguyên awaiting_payment
        response_second = self.client.get(url)
        self.assertEqual(response_second.status_code, status.HTTP_200_OK)
        self.assertEqual(response_second.data['data']['status'], BookingStatus.AWAITING_PAYMENT)

    # -------------------------------------------------------------------------
    # TEST 5: BẢO MẬT PHÂN QUYỀN TRUY CẬP ĐƠN VÀ MÃ THANH TOÁN
    # -------------------------------------------------------------------------
    def test_other_user_cannot_access_payment_qr(self):
        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=1,
            total_amount=Decimal('500000.00'),
            status=BookingStatus.PENDING
        )

        # Alice cố truy cập mã thanh toán của John
        self.client.force_authenticate(user=self.other_customer)
        url = f"/api/bookings/{booking.id}/payment-qr/"
        response = self.client.get(url)
        self.assertEqual(response.status_code, status.HTTP_403_FORBIDDEN)

    # -------------------------------------------------------------------------
    # TEST 6: HỦY ĐƠN VÀ HOÀN TRẢ SỐ CHỖ TỒN KHO
    # -------------------------------------------------------------------------
    def test_cancel_booking_restores_inventory(self):
        self.client.force_authenticate(user=self.customer)
        self.departure_valid.seats_available = 10
        self.departure_valid.save()

        # Đặt 3 chỗ
        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=3,
            total_amount=Decimal('1500000.00'),
            status=BookingStatus.PENDING
        )
        self.departure_valid.seats_available = 7
        self.departure_valid.save()

        # Khách hủy đơn
        cancel_url = f"/api/bookings/{booking.id}/cancel/"
        response = self.client.patch(cancel_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CANCELLED)

        # Kiểm tra tồn kho được hoàn trả lại thành 10
        self.departure_valid.refresh_from_db()
        self.assertEqual(self.departure_valid.seats_available, 10)

    def test_cancel_confirmed_booking_eligible_for_refund_more_than_2_days(self):
        """Khách hủy đơn tour đã thanh toán trước ngày khởi hành >= 2 ngày -> Thành công & hoàn tiền 100% vào Ví"""
        self.client.force_authenticate(user=self.customer)
        self.customer.wallet_balance = Decimal('0.00')
        self.customer.save(update_fields=['wallet_balance'])

        departure_future = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=timezone.now().date() + datetime.timedelta(days=5),
            seats_available=10
        )

        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=departure_future,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.CONFIRMED,
            paid_at=timezone.now(),
            payout_status=PayoutStatus.ELIGIBLE
        )
        departure_future.seats_available = 8
        departure_future.save()

        cancel_url = f"/api/bookings/{booking.id}/cancel/"
        response = self.client.patch(cancel_url)
        self.assertEqual(response.status_code, status.HTTP_200_OK)

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CANCELLED)
        self.assertEqual(booking.payout_status, PayoutStatus.REFUNDED)
        self.assertEqual(booking.refund_amount, Decimal('1000000.00'))

        # Phương án 2: Tiền được hoàn 100% trực tiếp về thẻ Stripe, không cộng vào Ví khách hàng
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.wallet_balance, Decimal('0.00'))

        # Kiểm tra ghế trống được hoàn trả
        departure_future.refresh_from_db()
        self.assertEqual(departure_future.seats_available, 10)

    def test_cancel_confirmed_booking_ineligible_for_refund_within_2_days(self):
        """Khách hủy đơn tour đã thanh toán trước ngày khởi hành < 2 ngày (VD: ngày mai) -> Bị chặn và báo lỗi chính sách 2 ngày"""
        self.client.force_authenticate(user=self.customer)
        self.customer.wallet_balance = Decimal('0.00')
        self.customer.save(update_fields=['wallet_balance'])

        # departure_valid có departure_date = self.tomorrow (còn 1 ngày)
        self.departure_valid.seats_available = 8
        self.departure_valid.save()

        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.CONFIRMED,
            paid_at=timezone.now(),
            payout_status=PayoutStatus.ELIGIBLE
        )

        cancel_url = f"/api/bookings/{booking.id}/cancel/"
        response = self.client.patch(cancel_url)
        self.assertEqual(response.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Chính sách hủy tour", response.data['message'])

        # Đơn vẫn giữ nguyên CONFIRMED, ví không thay đổi, ghế không nhả
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.customer.refresh_from_db()
        self.assertEqual(self.customer.wallet_balance, Decimal('0.00'))
        self.departure_valid.refresh_from_db()
        self.assertEqual(self.departure_valid.seats_available, 8)

    # -------------------------------------------------------------------------
    # TEST 7: ADMIN XÁC NHẬN TIỀN VÀ KÍCH HOẠT ĐIỀU KIỆN QUYẾT TOÁN PROVIDER
    # -------------------------------------------------------------------------
    def test_admin_confirm_payment_activates_payout(self):
        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.AWAITING_PAYMENT,
            payout_status=PayoutStatus.PENDING
        )

        self.client.force_authenticate(user=self.admin_user)
        confirm_url = f"/api/admin/bookings/{booking.id}/confirm-payment/"
        response = self.client.post(confirm_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertEqual(booking.payout_status, PayoutStatus.ELIGIBLE)
        self.assertIsNotNone(booking.paid_at)

    # -------------------------------------------------------------------------
    # TEST 8: KHÁCH HÀNG BÁO ĐÃ CHUYỂN KHOẢN (MARK TRANSFERRED)
    # -------------------------------------------------------------------------
    def test_mark_transferred_updates_status(self):
        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=1,
            total_amount=Decimal('500000.00'),
            commission_amount=Decimal('50000.00'),
            provider_payout_amount=Decimal('450000.00'),
            status=BookingStatus.PENDING,
            payout_status=PayoutStatus.PENDING
        )

        self.client.force_authenticate(user=self.customer)
        url = f"/api/bookings/{booking.id}/mark-transferred/"
        response = self.client.post(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.AWAITING_PAYMENT)
        self.assertIsNotNone(booking.customer_transferred_at)

    # -------------------------------------------------------------------------
    # TEST 9: ADMIN GIẢI NGÂN CHO PROVIDER (PAYOUT SUCCESS)
    # -------------------------------------------------------------------------
    def test_admin_payout_success(self):
        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.CONFIRMED,
            payout_status=PayoutStatus.ELIGIBLE,
            paid_at=timezone.now()
        )

        self.client.force_authenticate(user=self.admin_user)
        payout_url = f"/api/admin/bookings/{booking.id}/payout/"
        response = self.client.post(payout_url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        booking.refresh_from_db()
        self.assertEqual(booking.payout_status, PayoutStatus.PAID)
        self.assertEqual(booking.status, BookingStatus.COMPLETED)
        self.assertIsNotNone(booking.payout_at)

    # -------------------------------------------------------------------------
    # TEST 10: ADMIN HOÀN TIỀN CHO KHÁCH HÀNG (REFUND SUCCESS)
    # -------------------------------------------------------------------------
    def test_admin_refund_success(self):
        # Giảm số ghế đi 2 trước khi hoàn tiền
        self.departure_valid.seats_available = 8
        self.departure_valid.save()

        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.CONFIRMED,
            payout_status=PayoutStatus.ELIGIBLE,
            paid_at=timezone.now()
        )

        self.client.force_authenticate(user=self.admin_user)
        refund_url = f"/api/admin/bookings/{booking.id}/refund/"
        response = self.client.post(refund_url, {"reason": "Nhà cung cấp hủy tour do bão lớn"})

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.REFUNDED)
        self.assertEqual(booking.payout_status, PayoutStatus.REFUNDED)
        self.assertIsNotNone(booking.refunded_at)
        self.assertEqual(booking.refund_reason, "Nhà cung cấp hủy tour do bão lớn")

        # Kiểm tra ghế ngồi được hoàn trả lại thành 10
        self.departure_valid.refresh_from_db()
        self.assertEqual(self.departure_valid.seats_available, 10)

    # -------------------------------------------------------------------------
    # TEST 11: AUTO EXPIRE ĐƠN QUÁ HẠN GIỮ CHỖ 15 PHÚT VÀ HOÀN TRẢ GHẾ
    # -------------------------------------------------------------------------
    def test_auto_expire_unpaid_bookings(self):
        from apps.interactions.views import auto_expire_unpaid_bookings

        self.departure_valid.seats_available = 7
        self.departure_valid.save()

        # 1. Đơn mới đặt 5 phút trước (< 15 phút) -> vẫn giữ chỗ
        recent_time = timezone.now() - datetime.timedelta(minutes=5)
        recent_booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=1,
            total_amount=Decimal('500000.00'),
            status=BookingStatus.PENDING,
            payout_status=PayoutStatus.PENDING
        )
        Booking.objects.filter(id=recent_booking.id).update(booked_at=recent_time)

        # 2. Đơn cũ hơn 15 phút (16 phút trước) -> tự động hủy và hoàn ghế
        old_time = timezone.now() - datetime.timedelta(minutes=16)
        old_booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=3,
            total_amount=Decimal('1500000.00'),
            status=BookingStatus.AWAITING_PAYMENT,
            payout_status=PayoutStatus.PENDING
        )
        Booking.objects.filter(id=old_booking.id).update(booked_at=old_time)

        # Chạy logic tự động hủy đơn
        auto_expire_unpaid_bookings()

        recent_booking.refresh_from_db()
        self.assertEqual(recent_booking.status, BookingStatus.PENDING)

        old_booking.refresh_from_db()
        self.assertEqual(old_booking.status, BookingStatus.CANCELLED)

        # Ghế phải được cộng hoàn lại 7 + 3 = 10
        self.departure_valid.refresh_from_db()
        self.assertEqual(self.departure_valid.seats_available, 10)

    # -------------------------------------------------------------------------
    # TEST 12: PROVIDER XEM DANH SÁCH KHÁCH ĐẶT TOUR VÀ THỐNG KÊ DOANH THU
    # -------------------------------------------------------------------------
    def test_provider_booking_list_and_stats(self):
        Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.CONFIRMED,
            payout_status=PayoutStatus.ELIGIBLE
        )

        self.client.force_authenticate(user=self.provider_user)
        url = "/api/provider/bookings/"
        response = self.client.get(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertIn("stats", response.data)
        self.assertEqual(response.data["stats"]["unpaid_amount"], Decimal('900000.00'))
        self.assertEqual(len(response.data["results"]), 1)
        self.assertEqual(response.data["results"][0]["transfer_memo"], f"VIETUAL BOOKING {response.data['results'][0]['id']}")

    # -------------------------------------------------------------------------
    # TEST 13: WEBHOOK NGÂN HÀNG TỰ ĐỘNG XÁC NHẬN THANH TOÁN (AUTO-CONFIRM)
    # -------------------------------------------------------------------------
    def test_bank_webhook_auto_confirms_booking(self):
        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.AWAITING_PAYMENT,
            payout_status=PayoutStatus.PENDING
        )

        # Mô phỏng Webhook từ cổng ngân hàng gửi về
        url = "/api/payments/bank-webhook/"
        payload = {
            "content": f"MBVCB.123456.VIETUAL BOOKING {booking.id}.THANH TOAN TOUR",
            "transferAmount": 1000000,
            "referenceCode": "FT2401019999"
        }
        response = self.client.post(url, payload, format='json')

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['status'], 'success')

        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertEqual(booking.payout_status, PayoutStatus.ELIGIBLE)
        self.assertIsNotNone(booking.paid_at)

    # -------------------------------------------------------------------------
    # TEST 14: XÁC THỰC THANH TOÁN CHUẨN MOMO (VERIFY PAYMENT & ROLLBACK KHI CHƯA CÓ TIỀN)
    # -------------------------------------------------------------------------
    def test_verify_payment_momo_flow(self):
        booking = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=1,
            total_amount=Decimal('500000.00'),
            status=BookingStatus.PENDING,
            payout_status=PayoutStatus.PENDING
        )

        self.client.force_authenticate(user=self.customer)
        verify_url = f"/api/bookings/{booking.id}/verify-payment/"

        # 1. Khách bấm kiểm tra khi CHƯA có tiền vào tài khoản -> Bị từ chối (HTTP 400 not_paid)
        response_unpaid = self.client.post(verify_url)
        self.assertEqual(response_unpaid.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(response_unpaid.data['status'], 'not_paid')
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.PENDING)

        # 2. Ngân hàng chuyển tiền thật vào tài khoản Sàn (qua Webhook)
        webhook_url = "/api/payments/bank-webhook/"
        webhook_payload = {
            "content": f"VIETUAL BOOKING {booking.id}",
            "transferAmount": 500000,
            "referenceCode": f"MB_{booking.id}_REAL"
        }
        self.client.post(webhook_url, webhook_payload, format='json')

        # 3. Khách bấm kiểm tra lại -> Xác thực thành công (HTTP 200)
        response_paid = self.client.post(verify_url)
        self.assertEqual(response_paid.status_code, status.HTTP_200_OK)
        self.assertEqual(response_paid.data['status'], 'success')
        booking.refresh_from_db()
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertEqual(booking.payout_status, PayoutStatus.ELIGIBLE)


    # -------------------------------------------------------------------------
    # TEST 15: QUẢN TRỊ VIÊN GIẢI NGÂN GỘP (BATCH PAYOUT) TOÀN BỘ CHO PROVIDER
    # -------------------------------------------------------------------------
    def test_admin_provider_batch_payout(self):
        # Tạo 3 đơn đủ điều kiện giải ngân
        b1 = Booking.objects.create(
            user=self.customer,
            tour_departure=self.departure_valid,
            quantity=1,
            total_amount=Decimal('500000.00'),
            commission_amount=Decimal('50000.00'),
            provider_payout_amount=Decimal('450000.00'),
            status=BookingStatus.CONFIRMED,
            payout_status=PayoutStatus.ELIGIBLE
        )
        b2 = Booking.objects.create(
            user=self.other_customer,
            tour_departure=self.departure_valid,
            quantity=2,
            total_amount=Decimal('1000000.00'),
            commission_amount=Decimal('100000.00'),
            provider_payout_amount=Decimal('900000.00'),
            status=BookingStatus.CONFIRMED,
            payout_status=PayoutStatus.ELIGIBLE
        )

        self.client.force_authenticate(user=self.admin_user)
        url = f"/api/admin/providers/{self.provider_profile.id}/batch-payout/"
        response = self.client.post(url)

        self.assertEqual(response.status_code, status.HTTP_200_OK)
        self.assertEqual(response.data['status'], 'success')
        self.assertEqual(response.data['data']['bookings_count'], 2)
        self.assertEqual(response.data['data']['total_payout'], Decimal('1350000.00'))

        b1.refresh_from_db()
        b2.refresh_from_db()
        self.assertEqual(b1.payout_status, PayoutStatus.PAID)
        self.assertEqual(b1.status, BookingStatus.COMPLETED)
        self.assertEqual(b2.payout_status, PayoutStatus.PAID)
        self.assertEqual(b2.status, BookingStatus.COMPLETED)


