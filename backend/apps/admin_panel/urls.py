from django.urls import path
from .views import (
    AdminFAQListCreateView,
    AdminFAQDetailView,
    AdminFAQSyncChromaView,
    AdminFAQSingleSyncView,
    ProviderVerificationListView, 
    ProviderVerificationDetailView, 
    ProviderVerificationActionView,
    AdminServiceModerationListView,
    AdminServiceModerationDetailView,
    AdminServiceApproveView,
    AdminServiceRejectView,
    AdminChatbotReviewListView,
    AdminChatbotReviewStatsView,
    AdminChatbotReviewContextView,
    AdminChatbotReviewResolveView,
    AdminChatbotReviewBulkResolveView,
    AdminChatbotReviewCreateFAQView
)
from .analytics_views import (
    AdminCustomerUsageAnalyticsView,
    AdminProviderRevenueAnalyticsView,
    AdminCustomerOverviewAnalyticsView,
    AdminPlatformRevenueAnalyticsView,
    AdminCommissionConfigListCreateView,
)
from .user_views import (
    AdminUserListView,
    AdminUserDetailView,
    AdminUserToggleActiveView,
)

app_name = 'admin_panel'

urlpatterns = [
    # 0. Quản trị tài khoản người dùng toàn hệ thống (UC-18)
    path('users/', AdminUserListView.as_view(), name='admin-user-list'),
    path('users/<int:pk>/', AdminUserDetailView.as_view(), name='admin-user-detail'),
    path('users/<int:pk>/toggle-active/', AdminUserToggleActiveView.as_view(), name='admin-user-toggle-active'),
    # 1. Quản lý hồ sơ Provider (Xác minh giấy tờ & danh mục)
    path('provider-verifications/', ProviderVerificationListView.as_view(), name='verification-list'),
    path('provider-verifications/<int:provider_id>/', ProviderVerificationDetailView.as_view(), name='verification-detail'),
    path('provider-verifications/<int:provider_id>/<str:category>/', ProviderVerificationActionView.as_view(), name='verification-action'),

    # 2. Quản lý kiểm duyệt nội dung dịch vụ (Chức năng #23)
    path('services/', AdminServiceModerationListView.as_view(), name='service-moderation-list'),
    path('services/<int:pk>/', AdminServiceModerationDetailView.as_view(), name='service-moderation-detail'),
    path('services/<int:pk>/approve/', AdminServiceApproveView.as_view(), name='service-moderation-approve'),
    path('services/<int:pk>/reject/', AdminServiceRejectView.as_view(), name='service-moderation-reject'),

    # 3. Quản lý nguồn FAQ cho RAG (Chức năng #24)
    path('faqs/', AdminFAQListCreateView.as_view(), name='faq-list-create'),
    path('faqs/<int:pk>/', AdminFAQDetailView.as_view(), name='faq-detail'),
    path('faqs/sync-chroma/', AdminFAQSyncChromaView.as_view(), name='faq-sync-chroma'),
    path('faqs/<int:pk>/sync/', AdminFAQSingleSyncView.as_view(), name='faq-single-sync'),

    # 4. Ra soat log chatbot tra loi sai / fallback (Chuc nang #28)
    path('chatbot-reviews/', AdminChatbotReviewListView.as_view(), name='chatbot-review-list'),
    path('chatbot-reviews/stats/', AdminChatbotReviewStatsView.as_view(), name='chatbot-review-stats'),
    path('chatbot-reviews/bulk-resolve/', AdminChatbotReviewBulkResolveView.as_view(), name='chatbot-review-bulk-resolve'),
    path('chatbot-reviews/<int:pk>/context/', AdminChatbotReviewContextView.as_view(), name='chatbot-review-context'),
    path('chatbot-reviews/<int:pk>/resolve/', AdminChatbotReviewResolveView.as_view(), name='chatbot-review-resolve'),
    path('chatbot-reviews/<int:pk>/create-faq/', AdminChatbotReviewCreateFAQView.as_view(), name='chatbot-review-create-faq'),

    # 5. Hệ thống Báo cáo & Thống kê Doanh nghiệp (Chức năng #29, #30, #31, #32)
    path('analytics/customer-usage/', AdminCustomerUsageAnalyticsView.as_view(), name='analytics-customer-usage'),
    path('analytics/provider-revenue/', AdminProviderRevenueAnalyticsView.as_view(), name='analytics-provider-revenue'),
    path('analytics/customer-overview/', AdminCustomerOverviewAnalyticsView.as_view(), name='analytics-customer-overview'),
    path('analytics/platform-revenue/', AdminPlatformRevenueAnalyticsView.as_view(), name='analytics-platform-revenue'),
    path('analytics/commission-configs/', AdminCommissionConfigListCreateView.as_view(), name='analytics-commission-configs'),
]
