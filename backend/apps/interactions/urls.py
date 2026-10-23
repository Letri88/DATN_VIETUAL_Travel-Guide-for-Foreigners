from django.urls import path
from apps.interactions.views import (
    BookingListCreateView,
    BookingDetailView,
    BookingPaymentQRView,
    AdminConfirmBookingPaymentView
)

app_name = 'interactions'

urlpatterns = [
    # APIs Đặt Tour & Quản lý Booking (Khách hàng)
    path('bookings/', BookingListCreateView.as_view(), name='booking_list_create'),
    path('bookings/<int:pk>/', BookingDetailView.as_view(), name='booking_detail'),
    path('bookings/<int:pk>/cancel/', BookingDetailView.as_view(), name='booking_cancel'),
    
    # API Sinh mã QR thanh toán VietQR (Mô hình Escrow Sàn giữ tiền)
    path('bookings/<int:pk>/payment-qr/', BookingPaymentQRView.as_view(), name='booking_payment_qr'),

    # API Admin xác nhận đã nhận tiền chuyển khoản
    path('admin/bookings/<int:pk>/confirm-payment/', AdminConfirmBookingPaymentView.as_view(), name='admin_confirm_payment'),
]
