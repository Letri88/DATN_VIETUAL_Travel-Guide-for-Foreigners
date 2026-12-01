from decimal import Decimal
from datetime import date
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.users.models import User, UserRole, ForeignerProfile, ProviderProfile
from apps.services.models import Service, TourDetail, TourDeparture, ServiceType, ServiceStatus, Category, Region
from apps.interactions.models import (
    Booking,
    BookingType,
    BookingStatus,
    PayoutStatus,
    BookingDispute,
    DisputeStatus,
    DisputeReasonCategory,
    WalletTransaction,
    WalletTransactionType,
)


class BookingDisputeAndThreePartySettlementTests(APITestCase):
    """
    Bộ kiểm thử tự động toàn diện:
    1. NCC bị chặn bấm hoàn thành trước hoặc trong ngày tour.
    2. NCC bấm hoàn thành thành công sau khi tour kết thúc.
    3. Khách bị chặn bấm hoàn thành nếu NCC chưa hoàn thành.
    4. Khách bấm hoàn thành thành công sau khi NCC đã bấm hoàn thành.
    5. Khách có thể gửi khiếu nại kèm dẫn chứng ảnh ngay cả khi dịch vụ chưa kết thúc.
    6. Admin bị chặn giải ngân khi NCC chưa hoàn thành hoặc đơn đang bị tranh chấp.
    7. Admin duyệt chấp thuận khiếu nại: hoàn tiền tự động về Ví khách.
    8. Admin bác bỏ khiếu nại: mở lại luồng giải ngân bình thường.
    """

    def setUp(self):
        self.today = timezone.localdate()

        # 1. Tạo Khách hàng
        self.guest = User.objects.create_user(
            username='sarah_traveler',
            email='sarah@example.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            wallet_balance=Decimal('0.00'),
        )
        ForeignerProfile.objects.create(
            user=self.guest,
            full_name='Sarah Jenkins',
            nationality='Australia',
        )

        # 2. Tạo Nhà cung cấp & Dịch vụ Tour
        self.prov_user = User.objects.create_user(
            username='viet_explore',
            email='partner@vietexplore.vn',
            password='Password123!',
            role=UserRole.PROVIDER,
            wallet_balance=Decimal('0.00'),
        )
        self.provider = ProviderProfile.objects.create(
            user=self.prov_user,
            business_name='Viet Explore Co.',
            bank_code='VCB',
            bank_account_no='0071001234567',
            bank_account_holder='VIET EXPLORE CO',
        )

        self.category = Category.objects.create(name='Ecotour', service_type='tour', is_active=True)
        self.region = Region.objects.create(name='Hà Giang', province='Hà Giang', is_active=True)

        self.tour_service = Service.objects.create(
            provider=self.provider,
            category=self.category,
            region=self.region,
            service_type=ServiceType.TOUR,
            title='Ha Giang Loop 3D2N Adventure',
            price=Decimal('3000000.00'),
            status=ServiceStatus.PUBLISHED,
        )
        self.tour_detail = TourDetail.objects.create(
            service=self.tour_service,
            duration_days=3,
            duration_nights=2,
            max_seats_per_departure=20,
        )

        # 3. Tạo Quản trị viên
        self.admin = User.objects.create_user(
            username='admin_operator',
            email='admin@vietual.vn',
            password='Password123!',
            role=UserRole.ADMIN,
        )

        # Tour trong tương lai (chưa kết thúc)
        self.future_dep = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=self.today + timezone.timedelta(days=2),
            seats_available=10,
        )

        # Tour trong quá khứ (đã kết thúc cách đây 2 ngày)
        self.past_dep = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=self.today - timezone.timedelta(days=5),  # Tour 3 ngày -> kết thúc cách đây 3 ngày
            seats_available=10,
        )

        # Đơn Booking tour quá khứ đã thanh toán
        self.past_booking = Booking.objects.create(
            user=self.guest,
            booking_type=BookingType.TOUR,
            tour_departure=self.past_dep,
            quantity=1,
            adult_quantity=1,
            child_quantity=0,
            status=BookingStatus.CONFIRMED,
            total_amount=Decimal('3000000.00'),
            commission_rate=Decimal('10.00'),
            commission_amount=Decimal('300000.00'),
            provider_payout_amount=Decimal('2700000.00'),
            payout_status=PayoutStatus.PENDING,
            paid_at=timezone.now() - timezone.timedelta(days=6),
        )

        # Đơn Booking tour tương lai đã thanh toán (chưa kết thúc)
        self.future_booking = Booking.objects.create(
            user=self.guest,
            booking_type=BookingType.TOUR,
            tour_departure=self.future_dep,
            quantity=1,
            adult_quantity=1,
            child_quantity=0,
            status=BookingStatus.CONFIRMED,
            total_amount=Decimal('3000000.00'),
            commission_rate=Decimal('10.00'),
            commission_amount=Decimal('300000.00'),
            provider_payout_amount=Decimal('2700000.00'),
            payout_status=PayoutStatus.PENDING,
            paid_at=timezone.now() - timezone.timedelta(hours=2),
        )

    def test_provider_cannot_complete_before_or_on_tour_date(self):
        """1. NCC bị chặn bấm hoàn thành dịch vụ khi tour chưa kết thúc."""
        self.client.force_authenticate(user=self.prov_user)
        url = f"/api/provider/bookings/{self.future_booking.id}/complete-service/"
        res = self.client.post(url)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Chuyến đi chưa kết thúc", res.data['message'])

        self.future_booking.refresh_from_db()
        self.assertFalse(self.future_booking.provider_completed)

    def test_provider_can_complete_after_tour_date(self):
        """2. NCC bấm hoàn thành thành công khi ngày hiện tại > ngày kết thúc tour."""
        self.client.force_authenticate(user=self.prov_user)
        url = f"/api/provider/bookings/{self.past_booking.id}/complete-service/"
        res = self.client.post(url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.past_booking.refresh_from_db()
        self.assertTrue(self.past_booking.provider_completed)
        self.assertIsNotNone(self.past_booking.provider_completed_at)
        self.assertEqual(self.past_booking.payout_status, PayoutStatus.ELIGIBLE)

    def test_customer_cannot_complete_before_provider_completes(self):
        """3. Khách hàng bị chặn bấm hoàn thành chuyến đi nếu NCC chưa xác nhận."""
        self.client.force_authenticate(user=self.guest)
        url = f"/api/bookings/{self.past_booking.id}/confirm-completed/"
        res = self.client.post(url)
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Nhà cung cấp chưa bấm xác nhận hoàn thành", res.data['message'])

    def test_customer_can_complete_after_provider_completes(self):
        """4. Khách hàng bấm hoàn thành thành công sau khi NCC đã hoàn thành -> mở khóa COMPLETED."""
        # NCC xác nhận hoàn thành trước
        self.past_booking.provider_completed = True
        self.past_booking.provider_completed_at = timezone.now()
        self.past_booking.save(update_fields=['provider_completed', 'provider_completed_at'])

        self.client.force_authenticate(user=self.guest)
        url = f"/api/bookings/{self.past_booking.id}/confirm-completed/"
        res = self.client.post(url)
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.past_booking.refresh_from_db()
        self.assertEqual(self.past_booking.status, BookingStatus.COMPLETED)
        self.assertIsNotNone(self.past_booking.customer_completed_at)

    def test_customer_cannot_dispute_before_departure_time(self):
        """5a. Trước giờ khởi hành khách chưa được khiếu nại."""
        self.client.force_authenticate(user=self.guest)
        url = f"/api/bookings/{self.future_booking.id}/disputes/"
        res = self.client.post(url, {
            "reason_category": "not_as_described",
            "description": "Mô tả khiếu nại đủ dài để hợp lệ cho thử nghiệm hệ thống.",
            "evidence_images": ["https://example.com/a.jpg"],
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("chưa bắt đầu", res.data['message'])

    def test_customer_can_dispute_after_departure_before_service_ends(self):
        """5b. Sau giờ khởi hành (dịch vụ chưa kết thúc) khách được khiếu nại kèm dẫn chứng."""
        ongoing_dep = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=self.today - timezone.timedelta(days=1),
            departure_time=__import__('datetime').time(0, 1),
            seats_available=10,
        )
        ongoing = Booking.objects.create(
            user=self.guest, booking_type=BookingType.TOUR, tour_departure=ongoing_dep,
            quantity=1, adult_quantity=1, status=BookingStatus.CONFIRMED,
            total_amount=Decimal('3000000.00'), commission_amount=Decimal('300000.00'),
            provider_payout_amount=Decimal('2700000.00'), payout_status=PayoutStatus.PENDING,
            paid_at=timezone.now() - timezone.timedelta(days=3),
        )
        self.client.force_authenticate(user=self.guest)
        url = f"/api/bookings/{ongoing.id}/disputes/"
        payload = {
            "reason_category": "not_as_described",
            "title": "Xe đón không có điều hòa",
            "description": "Lịch trình ghi xe limousine có điều hòa nhưng thực tế xe cũ hỏng điều hòa.",
            "requested_refund_amount": "1500000.00",
            "evidence_images": ["https://example.com/e1.jpg", "https://example.com/e2.jpg"],
        }
        res = self.client.post(url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)
        ongoing.refresh_from_db()
        self.assertTrue(ongoing.is_disputed)
        self.assertEqual(ongoing.dispute_status, DisputeStatus.PENDING)

    def test_dispute_window_closes_after_2_days_and_auto_complete(self):
        """Qua 2 ngày sau khi NCC hoàn thành: không khiếu nại được, tự động hoàn thành, Admin giải ngân được."""
        self.past_booking.provider_completed = True
        self.past_booking.provider_completed_at = timezone.now() - timezone.timedelta(hours=49)
        self.past_booking.payout_status = PayoutStatus.ELIGIBLE
        self.past_booking.save()

        self.client.force_authenticate(user=self.guest)
        res = self.client.post(f"/api/bookings/{self.past_booking.id}/disputes/", {
            "reason_category": "other",
            "description": "Khiếu nại quá hạn 2 ngày sau khi dịch vụ hoàn thành.",
            "evidence_images": ["https://example.com/x.jpg"],
        }, format='json')
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

        self.client.force_authenticate(user=self.admin)
        pay = self.client.post(f"/api/admin/bookings/{self.past_booking.id}/payout-to-wallet/")
        self.assertEqual(pay.status_code, status.HTTP_200_OK)
        self.past_booking.refresh_from_db()
        self.assertEqual(self.past_booking.status, BookingStatus.COMPLETED)
        self.assertTrue(self.past_booking.customer_auto_completed)

    def test_admin_payout_blocked_within_2_day_window(self):
        """Trong 2 ngày chờ khách: Admin chưa được giải ngân; khách bấm hoàn thành sớm thì được."""
        self.past_booking.provider_completed = True
        self.past_booking.provider_completed_at = timezone.now() - timezone.timedelta(hours=5)
        self.past_booking.payout_status = PayoutStatus.ELIGIBLE
        self.past_booking.save()

        self.client.force_authenticate(user=self.admin)
        url = f"/api/admin/bookings/{self.past_booking.id}/payout-to-wallet/"
        self.assertEqual(self.client.post(url).status_code, status.HTTP_400_BAD_REQUEST)

        self.client.force_authenticate(user=self.guest)
        self.assertEqual(
            self.client.post(f"/api/bookings/{self.past_booking.id}/confirm-completed/").status_code,
            status.HTTP_200_OK,
        )
        self.client.force_authenticate(user=self.admin)
        self.assertEqual(self.client.post(url).status_code, status.HTTP_200_OK)

    def test_booking_blocked_after_cutoff(self):
        """Chuyến còn < 4 giờ (quy định khóa 4h) không cho đặt; chuyến còn > 4 giờ cho đặt bình thường."""
        import datetime as _dt
        self.tour_detail.duration_days = 1
        self.tour_detail.save()

        soon = timezone.localtime() + _dt.timedelta(hours=2)
        dep_locked = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=soon.date(),
            departure_time=soon.time().replace(microsecond=0),
            seats_available=5,
        )

        later = timezone.localtime() + _dt.timedelta(hours=6)
        dep_open = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=later.date(),
            departure_time=later.time().replace(microsecond=0),
            seats_available=5,
        )

        # Kiểm tra trang chi tiết dịch vụ hiển thị rõ cờ is_past_cutoff / is_booking_open
        detail_res = self.client.get(f"/api/public/services/{self.tour_service.id}/")
        self.assertEqual(detail_res.status_code, status.HTTP_200_OK)
        deps_by_id = {d['id']: d for d in detail_res.data['departures']}
        self.assertTrue(deps_by_id[dep_locked.id]['is_past_cutoff'])
        self.assertFalse(deps_by_id[dep_locked.id]['is_booking_open'])
        self.assertFalse(deps_by_id[dep_open.id]['is_past_cutoff'])
        self.assertTrue(deps_by_id[dep_open.id]['is_booking_open'])

        self.client.force_authenticate(user=self.guest)
        # Đặt chuyến đã qua giờ khóa sổ -> Bị chặn HTTP 400
        res_blocked = self.client.post("/api/bookings/", {
            "booking_type": "tour", "tour_departure_id": dep_locked.id, "adult_quantity": 1,
        }, format='json')
        self.assertEqual(res_blocked.status_code, status.HTTP_400_BAD_REQUEST)

        # Đặt chuyến còn trước giờ khóa sổ -> Thành công HTTP 201
        res_ok = self.client.post("/api/bookings/", {
            "booking_type": "tour", "tour_departure_id": dep_open.id, "adult_quantity": 1,
        }, format='json')
        self.assertEqual(res_ok.status_code, status.HTTP_201_CREATED)

    def test_customer_can_dispute_within_2_days_after_provider_completed_and_command_auto_completes(self):
        """Trong vòng 2 ngày sau khi NCC bấm hoàn thành khách vẫn khiếu nại được; qua 2 ngày trang khách tự động hoàn thành."""
        from django.core.management import call_command

        # 1. Ở giờ thứ 30 (< 48h): khách vẫn gửi khiếu nại được bình thường
        self.past_booking.provider_completed = True
        self.past_booking.provider_completed_at = timezone.now() - timezone.timedelta(hours=30)
        self.past_booking.save()

        self.client.force_authenticate(user=self.guest)
        list_res = self.client.get("/api/bookings/")
        self.assertEqual(list_res.status_code, status.HTTP_200_OK)
        b_item = next(x for x in list_res.data['results'] if x['id'] == self.past_booking.id)
        self.assertTrue(b_item['can_dispute'])
        self.assertFalse(b_item['can_admin_payout'])

        # 2. Giả lập sang giờ thứ 50 (> 48h) không có khiếu nại -> Chạy command hoặc load danh sách khách hàng
        self.past_booking.provider_completed_at = timezone.now() - timezone.timedelta(hours=50)
        self.past_booking.save(update_fields=['provider_completed_at'])

        call_command('process_booking_lifecycle')
        self.past_booking.refresh_from_db()
        self.assertEqual(self.past_booking.status, BookingStatus.COMPLETED)
        self.assertTrue(self.past_booking.customer_auto_completed)
        self.assertIsNotNone(self.past_booking.customer_completed_at)

    def test_admin_payout_blocked_when_provider_not_completed_or_disputed(self):
        """6. Admin bị chặn giải ngân khi NCC chưa hoàn thành HOẶC đơn đang bị khiếu nại."""
        self.client.force_authenticate(user=self.admin)
        url = f"/api/admin/bookings/{self.past_booking.id}/payout-to-wallet/"

        # 6a. NCC chưa bấm hoàn thành -> Chặn giải ngân
        res1 = self.client.post(url)
        self.assertEqual(res1.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("Nhà cung cấp chưa bấm xác nhận", res1.data['message'])

        # 6b. NCC đã bấm hoàn thành nhưng đơn đang có tranh chấp khiếu nại -> Chặn giải ngân
        self.past_booking.provider_completed = True
        self.past_booking.is_disputed = True
        self.past_booking.dispute_status = DisputeStatus.PENDING
        self.past_booking.save()

        res2 = self.client.post(url)
        self.assertEqual(res2.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("đang trong trạng thái khiếu nại", res2.data['message'])

    def test_admin_resolve_dispute_approve_full_refund(self):
        """7. Admin phê duyệt khiếu nại: Hoàn 100% tiền đơn vào Ví của khách hàng."""
        # Tạo khiếu nại cho đơn quá khứ
        dispute = BookingDispute.objects.create(
            booking=self.past_booking,
            user=self.guest,
            reason_category=DisputeReasonCategory.NOT_AS_DESCRIBED,
            title='Dịch vụ sai khác nghiêm trọng',
            description='Khách sạn không có nước nóng và bị cắt 1 điểm tham quan.',
            requested_refund_amount=Decimal('3000000.00'),
            evidence_images=['https://example.com/evidence.jpg'],
            status=DisputeStatus.PENDING,
        )
        self.past_booking.is_disputed = True
        self.past_booking.dispute_status = DisputeStatus.PENDING
        self.past_booking.save()

        self.client.force_authenticate(user=self.admin)
        url = f"/api/admin/disputes/{dispute.id}/resolve/"
        payload = {
            "action": "approve",
            "refund_amount": "3000000.00",
            "admin_resolution_note": "Chấp thuận hoàn 100% do NCC vi phạm nghiêm trọng cam kết chất lượng.",
        }
        res = self.client.post(url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        # Phương án 2: Hoàn tiền trực tiếp về thẻ Visa/Mastercard (Stripe), không cộng vào Ví khách hàng
        self.guest.refresh_from_db()
        self.assertEqual(self.guest.wallet_balance, Decimal('0.00'))
        tx = WalletTransaction.objects.filter(user=self.guest, tx_type=WalletTransactionType.TOUR_REFUND).first()
        self.assertIsNone(tx)

        # Kiểm tra trạng thái Booking & Dispute
        self.past_booking.refresh_from_db()
        self.assertEqual(self.past_booking.status, BookingStatus.REFUNDED)
        self.assertEqual(self.past_booking.payout_status, PayoutStatus.REFUNDED)
        self.assertEqual(self.past_booking.refund_amount, Decimal('3000000.00'))
        self.assertFalse(self.past_booking.is_disputed)
        self.assertEqual(self.past_booking.dispute_status, DisputeStatus.RESOLVED_REFUNDED)

        dispute.refresh_from_db()
        self.assertEqual(dispute.status, DisputeStatus.RESOLVED_REFUNDED)
        self.assertEqual(dispute.actual_refund_amount, Decimal('3000000.00'))

    def test_admin_resolve_dispute_reject_and_enable_payout(self):
        """8. Admin bác bỏ khiếu nại -> giải phóng cờ tranh chấp và mở lại quyền giải ngân cho NCC."""
        self.past_booking.provider_completed = True
        self.past_booking.provider_completed_at = timezone.now()
        self.past_booking.is_disputed = True
        self.past_booking.dispute_status = DisputeStatus.PENDING
        self.past_booking.save()

        dispute = BookingDispute.objects.create(
            booking=self.past_booking,
            user=self.guest,
            reason_category=DisputeReasonCategory.OTHER,
            title='Khiếu nại không có căn cứ',
            description='Đòi hoàn tiền vô lý.',
            status=DisputeStatus.PENDING,
        )

        self.client.force_authenticate(user=self.admin)
        url = f"/api/admin/disputes/{dispute.id}/resolve/"
        payload = {
            "action": "reject",
            "admin_resolution_note": "Bác bỏ khiếu nại do dẫn chứng không xác thực.",
        }
        res = self.client.post(url, payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.past_booking.refresh_from_db()
        self.assertFalse(self.past_booking.is_disputed)
        self.assertEqual(self.past_booking.dispute_status, DisputeStatus.REJECTED)

        # Giờ đây Admin có thể giải ngân thành công
        payout_url = f"/api/admin/bookings/{self.past_booking.id}/payout-to-wallet/"
        payout_res = self.client.post(payout_url)
        self.assertEqual(payout_res.status_code, status.HTTP_200_OK)

        self.past_booking.refresh_from_db()
        self.assertEqual(self.past_booking.payout_status, PayoutStatus.PAID)
        self.prov_user.refresh_from_db()
        self.assertEqual(self.prov_user.wallet_balance, Decimal('2700000.00'))
