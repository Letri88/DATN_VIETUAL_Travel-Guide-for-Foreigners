from django.urls import path
from apps.interactions.views import (
    BookingListCreateView,
    BookingDetailView,
    BookingCompleteView,
    BookingReviewView,
    PublicServiceReviewListView,
    BookingPaymentQRView,
    BookingMarkTransferredView,
    BookingVerifyPaymentView,
    AdminConfirmBookingPaymentView,
    AdminPayoutBookingView,
    AdminRefundBookingView,
    ProviderBookingListView,
    BankWebhookPaymentView,
    AdminProviderBatchPayoutView,
    WalletBalanceView,
    WalletTransactionListView,
    DepositRequestCreateView,
    DepositRequestListView,
    AdminDepositApproveView,
    AdminDepositRejectView,
    BookingCreateWithWalletView,
    BookingPayWithWalletView,
    BookingCreateWithStripeView,
    BookingPayWithStripeView,
    AdminPayoutToWalletView,
    ProviderWithdrawalCreateView,
    WithdrawalRequestListView,
    AdminWithdrawalCompleteView,
    AdminWithdrawalRejectView,
    ContactRequestListCreateView,
    ProviderContactRequestListView,
    ProviderContactRequestDetailView,
    CandidateCVUploadView,
    NotificationListView,
    NotificationMarkReadView,
    NotificationCheckRemindersView,
    BookingDisputeView,
    CustomerConfirmBookingCompleteView,
    ProviderCompleteServiceView,
    AdminDisputeListView,
    AdminDisputeResolveView
)
from apps.interactions.provider_analytics_views import ProviderAnalyticsDashboardView
from apps.interactions.wishlist_views import (
    WishlistListView,
    WishlistToggleView,
    WishlistDeleteView,
)
from apps.interactions.eticket_views import BookingETicketPDFView, ProviderQRCheckInView
from apps.interactions.voucher_views import (
    AvailableVouchersView,
    ValidateVoucherView,
    ProviderVoucherListCreateView,
    ProviderVoucherDetailView,
    AdminVoucherListCreateView,
    AdminVoucherDetailView,
)
from apps.interactions.automation_views import (
    AdminAutomationStatusView,
    AdminAutomationRunNowView,
)

app_name = 'interactions'

urlpatterns = [
    # APIs Chuông thông báo & Lịch nhắc nhở tự động (Chức năng #14)
    path('notifications/', NotificationListView.as_view(), name='notification_list'),
    path('notifications/mark-read/', NotificationMarkReadView.as_view(), name='notification_mark_read'),
    path('notifications/check-reminders/', NotificationCheckRemindersView.as_view(), name='notification_check_reminders'),

    # APIs Yêu cầu Liên hệ & Tư vấn / Hẹn xem nhà / Tuyển dụng (Chức năng #10 & Việc làm)
    path('contact-requests/upload-cv/', CandidateCVUploadView.as_view(), name='candidate_cv_upload'),
    path('contact-requests/', ContactRequestListCreateView.as_view(), name='contact_request_list_create'),
    path('provider/contact-requests/', ProviderContactRequestListView.as_view(), name='provider_contact_requests'),
    path('provider/contact-requests/<int:pk>/', ProviderContactRequestDetailView.as_view(), name='provider_contact_request_detail'),

    # APIs Đặt Tour & Quản lý Booking, Hoàn tất & Đánh giá (Chức năng #8 & #9)
    path('bookings/', BookingListCreateView.as_view(), name='booking_list_create'),
    path('bookings/<int:pk>/', BookingDetailView.as_view(), name='booking_detail'),
    path('bookings/<int:pk>/cancel/', BookingDetailView.as_view(), name='booking_cancel'),
    path('bookings/<int:pk>/complete/', BookingCompleteView.as_view(), name='booking_complete'),
    path('bookings/<int:pk>/confirm-completed/', CustomerConfirmBookingCompleteView.as_view(), name='booking_confirm_completed'),
    path('bookings/<int:pk>/disputes/', BookingDisputeView.as_view(), name='booking_disputes'),
    path('bookings/<int:pk>/review/', BookingReviewView.as_view(), name='booking_review'),
    path('public/services/<int:pk>/reviews/', PublicServiceReviewListView.as_view(), name='public_service_reviews'),
    path('bookings/<int:pk>/mark-transferred/', BookingMarkTransferredView.as_view(), name='booking_mark_transferred'),
    path('bookings/<int:pk>/verify-payment/', BookingVerifyPaymentView.as_view(), name='booking_verify_payment'),
    
    # API Sinh mã QR thanh toán VietQR (Mô hình Escrow Sàn giữ tiền)
    path('bookings/<int:pk>/payment-qr/', BookingPaymentQRView.as_view(), name='booking_payment_qr'),
    path('bookings/<int:pk>/e-ticket/', BookingETicketPDFView.as_view(), name='booking_eticket_pdf'),
    path('provider/bookings/qr-checkin/', ProviderQRCheckInView.as_view(), name='provider_booking_qr_checkin'),

    # APIs Quản trị viên Sàn xác nhận tiền, giải ngân và hoàn tiền (Escrow Admin)
    path('admin/bookings/<int:pk>/confirm-payment/', AdminConfirmBookingPaymentView.as_view(), name='admin_confirm_payment'),
    path('admin/bookings/<int:pk>/payout/', AdminPayoutBookingView.as_view(), name='admin_payout'),
    path('admin/bookings/<int:pk>/refund/', AdminRefundBookingView.as_view(), name='admin_refund'),
    path('admin/providers/<int:provider_id>/batch-payout/', AdminProviderBatchPayoutView.as_view(), name='admin_provider_batch_payout'),

    # APIs Quản trị giải quyết Khiếu nại / Báo cáo dịch vụ (Dispute Resolution)
    path('admin/disputes/', AdminDisputeListView.as_view(), name='admin_disputes_list'),
    path('admin/disputes/<int:pk>/resolve/', AdminDisputeResolveView.as_view(), name='admin_dispute_resolve'),

    # Webhook Ngân hàng tự động tiếp nhận biến động số dư
    path('payments/bank-webhook/', BankWebhookPaymentView.as_view(), name='bank_webhook'),

    # API Nhà cung cấp xem danh sách khách đặt tour, hoàn thành dịch vụ và báo cáo doanh thu BI nâng cao
    path('provider/bookings/', ProviderBookingListView.as_view(), name='provider_bookings'),
    path('provider/bookings/<int:pk>/complete-service/', ProviderCompleteServiceView.as_view(), name='provider_complete_service'),
    path('provider/analytics/dashboard/', ProviderAnalyticsDashboardView.as_view(), name='provider_analytics_dashboard'),

    # ==============================================================================
    # HỆ THỐNG VÍ NỘI BỘ & NẠP TIỀN ĐA KÊNH (VIETQR + STRIPE QUỐC TẾ)
    # ==============================================================================
    path('wallet/my-balance/', WalletBalanceView.as_view(), name='wallet_my_balance'),
    path('wallet/transactions/', WalletTransactionListView.as_view(), name='wallet_transactions'),
    path('wallet/deposit/', DepositRequestCreateView.as_view(), name='wallet_deposit'),
    path('wallet/deposits/', DepositRequestListView.as_view(), name='wallet_deposits_list'),
    path('admin/wallet/deposits/<int:pk>/approve/', AdminDepositApproveView.as_view(), name='admin_wallet_deposit_approve'),
    path('admin/wallet/deposits/<int:pk>/reject/', AdminDepositRejectView.as_view(), name='admin_wallet_deposit_reject'),

    # Thanh toán 1-click bằng Ví điện tử hoặc Thẻ quốc tế Visa/Mastercard (Stripe)
    path('bookings/create-with-wallet/', BookingCreateWithWalletView.as_view(), name='booking_create_with_wallet'),
    path('bookings/<int:pk>/pay-with-wallet/', BookingPayWithWalletView.as_view(), name='booking_pay_with_wallet'),
    path('bookings/create-with-stripe/', BookingCreateWithStripeView.as_view(), name='booking_create_with_stripe'),
    path('bookings/<int:pk>/pay-with-stripe/', BookingPayWithStripeView.as_view(), name='booking_pay_with_stripe'),
    path('admin/bookings/<int:booking_id>/payout-to-wallet/', AdminPayoutToWalletView.as_view(), name='admin_payout_to_wallet'),

    # Provider Rút tiền về Ngân hàng & Admin duyệt chuyển khoản
    path('provider/wallet/withdraw/', ProviderWithdrawalCreateView.as_view(), name='provider_wallet_withdraw'),
    path('wallet/withdrawals/', WithdrawalRequestListView.as_view(), name='wallet_withdrawals_list'),
    path('admin/wallet/withdrawals/<int:pk>/complete/', AdminWithdrawalCompleteView.as_view(), name='admin_withdrawal_complete'),
    path('admin/wallet/withdrawals/<int:pk>/reject/', AdminWithdrawalRejectView.as_view(), name='admin_withdrawal_reject'),

    # Danh sách Yêu thích (Wishlist / Saved: Tour, Căn hộ, Xe, SIM, FoodMap)
    path('wishlist/', WishlistListView.as_view(), name='wishlist_list'),
    path('wishlist/toggle/', WishlistToggleView.as_view(), name='wishlist_toggle'),
    path('wishlist/<int:pk>/', WishlistDeleteView.as_view(), name='wishlist_delete'),

    # Hệ thống Mã giảm giá / Khuyến mãi (Voucher / Promo Code)
    path('vouchers/available/', AvailableVouchersView.as_view(), name='vouchers_available'),
    path('vouchers/validate/', ValidateVoucherView.as_view(), name='vouchers_validate'),
    path('provider/vouchers/', ProviderVoucherListCreateView.as_view(), name='provider_vouchers'),
    path('provider/vouchers/<int:pk>/', ProviderVoucherDetailView.as_view(), name='provider_voucher_detail'),
    path('admin/vouchers/', AdminVoucherListCreateView.as_view(), name='admin_vouchers'),
    path('admin/vouchers/<int:pk>/', AdminVoucherDetailView.as_view(), name='admin_voucher_detail'),

    # Giám sát & Kích hoạt thủ công Tác vụ nền (Celery Beat Automation)
    path('admin/automation/status/', AdminAutomationStatusView.as_view(), name='admin_automation_status'),
    path('admin/automation/run-now/', AdminAutomationRunNowView.as_view(), name='admin_automation_run_now'),
]




