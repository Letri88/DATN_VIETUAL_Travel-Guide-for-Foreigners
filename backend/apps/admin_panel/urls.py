from django.urls import path
from .views import (
    ProviderVerificationListView, 
    ProviderVerificationDetailView, 
    ProviderVerificationActionView,
    AdminServiceModerationListView,
    AdminServiceModerationDetailView,
    AdminServiceApproveView,
    AdminServiceRejectView
)

app_name = 'admin_panel'

urlpatterns = [
    # 1. Quản lý hồ sơ Provider (Xác minh giấy tờ & danh mục)
    path('provider-verifications/', ProviderVerificationListView.as_view(), name='verification-list'),
    path('provider-verifications/<int:provider_id>/', ProviderVerificationDetailView.as_view(), name='verification-detail'),
    path('provider-verifications/<int:provider_id>/<str:category>/', ProviderVerificationActionView.as_view(), name='verification-action'),

    # 2. Quản lý kiểm duyệt nội dung dịch vụ (Chức năng #23)
    path('services/', AdminServiceModerationListView.as_view(), name='service-moderation-list'),
    path('services/<int:pk>/', AdminServiceModerationDetailView.as_view(), name='service-moderation-detail'),
    path('services/<int:pk>/approve/', AdminServiceApproveView.as_view(), name='service-moderation-approve'),
    path('services/<int:pk>/reject/', AdminServiceRejectView.as_view(), name='service-moderation-reject'),
]
