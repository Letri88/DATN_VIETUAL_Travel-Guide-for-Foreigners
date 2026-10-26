"""
Unit tests cho Hệ thống Ví điện tử nội bộ & Ký quỹ giải ngân (Wallet & Closed-loop Escrow):
1. Tra cứu số dư ví & Tỷ giá hối đoái trực tiếp USD-VND
2. Nạp tiền qua Thẻ quốc tế Visa/Mastercard (Stripe sandbox) - Cộng tiền tức thì
3. Nạp tiền qua Chuyển khoản VietQR nội địa - Chờ Admin duyệt
4. Admin duyệt nạp tiền VietQR -> Cộng tiền vào ví
5. Đặt tour 1-click bằng Ví điện tử (Xử lý đủ tiền / thiếu tiền)
6. Admin giải ngân tiền tour 90% thẳng vào Ví của Provider
7. Provider tạo lệnh rút tiền từ Ví về Tài khoản ngân hàng
8. Admin duyệt hoàn tất rút tiền & từ chối hoàn tiền vào ví
"""
from decimal import Decimal
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APITestCase

from apps.common.models import Category, Region
from apps.interactions.models import (
    Booking, BookingStatus, PayoutStatus,
    WalletTransaction, DepositRequest, WithdrawalRequest,
    WalletTransactionType, DepositChannel, DepositStatus, WithdrawalStatus
)
from apps.services.models import Service, ServiceType, TourDetail, TourDeparture, ServiceStatus
from apps.users.models import User, ProviderProfile, UserRole


class WalletEscrowTests(APITestCase):
    def setUp(self):
        # 1. Tạo Quản trị viên Sàn
        self.admin_user = User.objects.create_user(
            username='admin_wallet_test',
            email='admin_wallet@vietual.com',
            password='Password123!',
            role='admin',
            is_staff=True
        )

        # 2. Tạo Nhà cung cấp (Provider)
        self.provider_user = User.objects.create_user(
            username='provider_wallet_test',
            email='provider_wallet@vietual.com',
            password='Password123!',
            role='provider',
            wallet_balance=Decimal('100000.00')
        )
        self.provider_profile = ProviderProfile.objects.create(
            user=self.provider_user,
            business_name='Saigon Discovery Travel',
            verification_document='https://res.cloudinary.com/demo/image/upload/sample.pdf',
            bank_code='MB',
            bank_account_no='0358967246',
            bank_account_holder='LE DUC TRI'
        )

        # 3. Tạo Khách du lịch (Foreigner User)
        self.tourist_user = User.objects.create_user(
            username='john_tourist',
            email='john@gmail.com',
            password='Password123!',
            role='foreigner',
            wallet_balance=Decimal('0.00')
        )

        # 4. Tạo Danh mục, Khu vực và Tour
        self.region = Region.objects.create(name="TP. Hồ Chí Minh", province="Hồ Chí Minh", is_active=True)
        self.category = Category.objects.create(name="Văn hóa & Lịch sử", service_type=ServiceType.TOUR, is_active=True)

        self.service = Service.objects.create(
            provider=self.provider_profile,
            category=self.category,
            region=self.region,
            title='Saigon Night Street Food Tour by Scooter',
            service_type=ServiceType.TOUR,
            price=Decimal('500000.00'),
            description="Tour khám phá ẩm thực đường phố Sài Gòn",
            status=ServiceStatus.PUBLISHED
        )

        self.tour_detail = TourDetail.objects.create(
            service=self.service,
            max_seats_per_departure=10,
            itinerary=[{"time": "18:00", "activity": "Khởi hành tour ẩm thực đêm"}]
        )

        self.departure = TourDeparture.objects.create(
            tour_detail=self.tour_detail,
            departure_date=timezone.now().date() + timezone.timedelta(days=3),
            seats_available=5
        )

    # --------------------------------------------------------------------------
    # 1. Tra cứu số dư ví & Tỷ giá hối đoái
    # --------------------------------------------------------------------------
    def test_my_wallet_balance_and_rate(self):
        self.client.force_authenticate(user=self.tourist_user)
        resp = self.client.get('/api/wallet/my-balance/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        data = resp.json()['data']
        self.assertEqual(data['username'], 'john_tourist')
        self.assertEqual(float(data['wallet_balance']), 0.0)
        self.assertIn('live_usd_vnd_rate', data)
        self.assertGreater(float(data['live_usd_vnd_rate']), 20000.0)

    # --------------------------------------------------------------------------
    # 2. Nạp tiền qua Thẻ quốc tế Visa/Mastercard (Stripe test sandbox)
    # --------------------------------------------------------------------------
    def test_deposit_via_stripe_card_instant_success(self):
        self.client.force_authenticate(user=self.tourist_user)
        payload = {
            'amount': '1500000.00',
            'channel': 'stripe_card',
            'card_number': '4242 4242 4242 4242',
            'card_exp': '12/28',
            'card_cvc': '123'
        }
        resp = self.client.post('/api/wallet/deposit/', payload)
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)

        self.tourist_user.refresh_from_db()
        self.assertEqual(self.tourist_user.wallet_balance, Decimal('1500000.00'))

        # Kiểm tra bản ghi DepositRequest và WalletTransaction
        deposit = DepositRequest.objects.get(user=self.tourist_user)
        self.assertEqual(deposit.status, DepositStatus.APPROVED)
        self.assertEqual(deposit.channel, DepositChannel.STRIPE_CARD)
        self.assertTrue(deposit.stripe_payment_id.startswith('pi_') or deposit.stripe_payment_id.startswith('ch_'))

        tx = WalletTransaction.objects.get(user=self.tourist_user)
        self.assertEqual(tx.tx_type, WalletTransactionType.DEPOSIT)
        self.assertEqual(tx.amount, Decimal('1500000.00'))
        self.assertEqual(tx.balance_after, Decimal('1500000.00'))

    # --------------------------------------------------------------------------
    # 3. Nạp tiền qua Chuyển khoản VietQR nội địa (Chờ Admin duyệt)
    # --------------------------------------------------------------------------
    def test_deposit_via_vietqr_bank_pending_and_admin_approve(self):
        self.client.force_authenticate(user=self.tourist_user)
        payload = {
            'amount': '2000000.00',
            'channel': 'vietqr_bank'
        }
        resp = self.client.post('/api/wallet/deposit/', payload)
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        deposit_id = resp.json()['data']['id']

        self.tourist_user.refresh_from_db()
        self.assertEqual(self.tourist_user.wallet_balance, Decimal('0.00'))

        deposit = DepositRequest.objects.get(pk=deposit_id)
        self.assertEqual(deposit.status, DepositStatus.PENDING)
        self.assertEqual(deposit.transfer_memo, f"VIETUAL NAP {deposit_id}")

        # Admin duyệt nạp tiền
        self.client.force_authenticate(user=self.admin_user)
        approve_resp = self.client.post(f'/api/admin/wallet/deposits/{deposit_id}/approve/', {
            'admin_note': 'Đã nhận chuyển khoản MB Bank 2.000.000 đ'
        })
        self.assertEqual(approve_resp.status_code, status.HTTP_200_OK)

        self.tourist_user.refresh_from_db()
        self.assertEqual(self.tourist_user.wallet_balance, Decimal('2000000.00'))

        deposit.refresh_from_db()
        self.assertEqual(deposit.status, DepositStatus.APPROVED)
        self.assertEqual(deposit.approved_by, self.admin_user)

    # --------------------------------------------------------------------------
    # 4. Admin từ chối nạp tiền VietQR
    # --------------------------------------------------------------------------
    def test_deposit_admin_reject(self):
        deposit = DepositRequest.objects.create(
            user=self.tourist_user,
            amount=Decimal('500000.00'),
            channel=DepositChannel.VIETQR_BANK,
            status=DepositStatus.PENDING
        )
        self.client.force_authenticate(user=self.admin_user)
        resp = self.client.post(f'/api/admin/wallet/deposits/{deposit.id}/reject/', {
            'reason': 'Chưa thấy tiền vào tài khoản sàn'
        })
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        deposit.refresh_from_db()
        self.assertEqual(deposit.status, DepositStatus.REJECTED)
        self.tourist_user.refresh_from_db()
        self.assertEqual(self.tourist_user.wallet_balance, Decimal('0.00'))

    # --------------------------------------------------------------------------
    # 5. Đặt tour bằng Ví điện tử (Thiếu tiền vs Đủ tiền)
    # --------------------------------------------------------------------------
    def test_booking_create_with_insufficient_wallet_balance(self):
        self.client.force_authenticate(user=self.tourist_user)
        # Tourist ví đang có 0đ, tour giá 500.000đ x 2 = 1.000.000đ
        resp = self.client.post('/api/bookings/create-with-wallet/', {
            'tour_departure_id': self.departure.id,
            'quantity': 2
        })
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertEqual(resp.json()['status'], 'insufficient_balance')
        self.assertEqual(float(resp.json()['data']['missing_amount']), 1000000.0)

    def test_booking_create_with_sufficient_wallet_balance_success(self):
        # Nạp trước 1.500.000đ vào ví
        self.tourist_user.wallet_balance = Decimal('1500000.00')
        self.tourist_user.save()

        self.client.force_authenticate(user=self.tourist_user)
        resp = self.client.post('/api/bookings/create-with-wallet/', {
            'tour_departure_id': self.departure.id,
            'quantity': 2
        })
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)

        # Số dư ví trừ 1.000.000đ -> còn 500.000đ
        self.tourist_user.refresh_from_db()
        self.assertEqual(self.tourist_user.wallet_balance, Decimal('500000.00'))

        # Chỗ trống giảm từ 5 xuống 3
        self.departure.refresh_from_db()
        self.assertEqual(self.departure.seats_available, 3)

        # Kiểm tra Booking
        booking_data = resp.json()['data']
        booking = Booking.objects.get(pk=booking_data['id'])
        self.assertEqual(booking.status, BookingStatus.CONFIRMED)
        self.assertEqual(booking.payout_status, PayoutStatus.ELIGIBLE)
        self.assertEqual(booking.total_amount, Decimal('1000000.00'))
        self.assertEqual(booking.commission_amount, Decimal('100000.00'))
        self.assertEqual(booking.provider_payout_amount, Decimal('900000.00'))

        # Kiểm tra lịch sử giao dịch ví
        tx = WalletTransaction.objects.filter(user=self.tourist_user, tx_type=WalletTransactionType.TOUR_PAYMENT).first()
        self.assertIsNotNone(tx)
        self.assertEqual(tx.amount, Decimal('-1000000.00'))
        self.assertEqual(tx.balance_after, Decimal('500000.00'))

    # --------------------------------------------------------------------------
    # 6. Admin giải ngân tiền tour 90% thẳng vào Ví Provider
    # --------------------------------------------------------------------------
    def test_admin_payout_to_provider_wallet(self):
        # Tạo sẵn booking đã thanh toán
        booking = Booking.objects.create(
            user=self.tourist_user,
            tour_departure=self.departure,
            quantity=1,
            total_amount=Decimal('500000.00'),
            commission_rate=Decimal('10.00'),
            commission_amount=Decimal('50000.00'),
            provider_payout_amount=Decimal('450000.00'),
            status=BookingStatus.CONFIRMED,
            paid_at=timezone.now(),
            payout_status=PayoutStatus.ELIGIBLE
        )

        initial_provider_balance = self.provider_user.wallet_balance  # 100,000đ

        self.client.force_authenticate(user=self.admin_user)
        resp = self.client.post(f'/api/admin/bookings/{booking.id}/payout-to-wallet/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

        booking.refresh_from_db()
        self.assertEqual(booking.payout_status, PayoutStatus.PAID)
        self.assertEqual(booking.status, BookingStatus.COMPLETED)

        self.provider_user.refresh_from_db()
        # 100,000 + 450,000 = 550,000đ
        self.assertEqual(self.provider_user.wallet_balance, initial_provider_balance + Decimal('450000.00'))

        # Kiểm tra WalletTransaction của Provider
        tx = WalletTransaction.objects.filter(user=self.provider_user, tx_type=WalletTransactionType.PAYOUT_RECEIVED).first()
        self.assertIsNotNone(tx)
        self.assertEqual(tx.amount, Decimal('450000.00'))

    # --------------------------------------------------------------------------
    # 7. Provider rút tiền từ Ví về Tài khoản ngân hàng
    # --------------------------------------------------------------------------
    def test_provider_withdraw_and_admin_complete(self):
        self.provider_user.wallet_balance = Decimal('1000000.00')
        self.provider_user.save()

        self.client.force_authenticate(user=self.provider_user)
        resp = self.client.post('/api/provider/wallet/withdraw/', {
            'amount': '600000.00',
            'bank_code': 'MB',
            'bank_account_no': '0358967246',
            'bank_account_holder': 'LE DUC TRI'
        })
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)

        self.provider_user.refresh_from_db()
        self.assertEqual(self.provider_user.wallet_balance, Decimal('400000.00'))

        withdrawal_id = resp.json()['data']['id']
        withdrawal = WithdrawalRequest.objects.get(pk=withdrawal_id)
        self.assertEqual(withdrawal.status, WithdrawalStatus.PENDING)

        # Admin xác nhận đã chuyển khoản thành công
        self.client.force_authenticate(user=self.admin_user)
        complete_resp = self.client.post(f'/api/admin/wallet/withdrawals/{withdrawal_id}/complete/', {
            'admin_note': 'Mã GD VietinBank FT260199823'
        })
        self.assertEqual(complete_resp.status_code, status.HTTP_200_OK)
        withdrawal.refresh_from_db()
        self.assertEqual(withdrawal.status, WithdrawalStatus.COMPLETED)
        self.assertEqual(withdrawal.completed_by, self.admin_user)

    # --------------------------------------------------------------------------
    # 8. Admin từ chối lệnh rút tiền -> Hoàn lại tiền vào Ví Provider
    # --------------------------------------------------------------------------
    def test_provider_withdraw_reject_and_refund(self):
        self.provider_user.wallet_balance = Decimal('500000.00')
        self.provider_user.save()

        # Tạo lệnh rút 300,000đ -> số dư còn 200,000đ
        self.client.force_authenticate(user=self.provider_user)
        resp = self.client.post('/api/provider/wallet/withdraw/', {
            'amount': '300000.00',
            'bank_code': 'VCB',
            'bank_account_no': '9999999999',
            'bank_account_holder': 'LE DUC TRI'
        })
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        withdrawal_id = resp.json()['data']['id']

        self.provider_user.refresh_from_db()
        self.assertEqual(self.provider_user.wallet_balance, Decimal('200000.00'))

        # Admin từ chối do sai STK -> Tiền phải được hoàn lại vào ví 200k + 300k = 500k
        self.client.force_authenticate(user=self.admin_user)
        reject_resp = self.client.post(f'/api/admin/wallet/withdrawals/{withdrawal_id}/reject/', {
            'reason': 'Số tài khoản Vietcombank không tồn tại'
        })
        self.assertEqual(reject_resp.status_code, status.HTTP_200_OK)

        withdrawal = WithdrawalRequest.objects.get(pk=withdrawal_id)
        self.assertEqual(withdrawal.status, WithdrawalStatus.REJECTED)

        self.provider_user.refresh_from_db()
        self.assertEqual(self.provider_user.wallet_balance, Decimal('500000.00'))
