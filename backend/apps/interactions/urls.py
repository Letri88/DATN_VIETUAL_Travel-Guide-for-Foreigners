from django.urls import path
from apps.interactions.views import (
    BookingListCreateView,
    BookingDetailView,
    BookingPaymentQRView,
    BookingMarkTransferredView,
    BookingVerifyPaymentView,
    AdminConfirmBookingPaymentView,
    AdminPayoutBookingView,
    AdminRefundBookingView,
    ProviderBookingListView,
    BankWebhookPaymentView,
    AdminProviderBatchPayoutView
)

app_name = 'interactions'

urlpatterns = [
    # APIs Đặt Tour & Quản lý Booking (Khách hàng)
    path('bookings/', BookingListCreateView.as_view(), name='booking_list_create'),
    path('bookings/<int:pk>/', BookingDetailView.as_view(), name='booking_detail'),
    path('bookings/<int:pk>/cancel/', BookingDetailView.as_view(), name='booking_cancel'),
    path('bookings/<int:pk>/mark-transferred/', BookingMarkTransferredView.as_view(), name='booking_mark_transferred'),
    path('bookings/<int:pk>/verify-payment/', BookingVerifyPaymentView.as_view(), name='booking_verify_payment'),
    
    # API Sinh mã QR thanh toán VietQR (Mô hình Escrow Sàn giữ tiền)
    path('bookings/<int:pk>/payment-qr/', BookingPaymentQRView.as_view(), name='booking_payment_qr'),

    # APIs Quản trị viên Sàn xác nhận tiền, giải ngân và hoàn tiền (Escrow Admin)
    path('admin/bookings/<int:pk>/confirm-payment/', AdminConfirmBookingPaymentView.as_view(), name='admin_confirm_payment'),
    path('admin/bookings/<int:pk>/payout/', AdminPayoutBookingView.as_view(), name='admin_payout'),
    path('admin/bookings/<int:pk>/refund/', AdminRefundBookingView.as_view(), name='admin_refund'),
    path('admin/providers/<int:provider_id>/batch-payout/', AdminProviderBatchPayoutView.as_view(), name='admin_provider_batch_payout'),

    # Webhook Ngân hàng tự động tiếp nhận biến động số dư
    path('payments/bank-webhook/', BankWebhookPaymentView.as_view(), name='bank_webhook'),

    # API Nhà cung cấp xem danh sách khách đặt tour và báo cáo doanh thu
    path('provider/bookings/', ProviderBookingListView.as_view(), name='provider_bookings'),
]



