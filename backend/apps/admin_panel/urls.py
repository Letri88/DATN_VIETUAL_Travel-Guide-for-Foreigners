from django.urls import path
from .views import (
    ProviderVerificationListView, 
    ProviderVerificationDetailView, 
    ProviderVerificationActionView
)

app_name = 'admin_panel'

urlpatterns = [
    # Danh sach ho so category dang cho duyet (co filter category, provider_id)
    path('provider-verifications/', ProviderVerificationListView.as_view(), name='verification-list'),
    
    # Chi tiet ho so 1 Provider va lich su toan bo category cua Provider do
    path('provider-verifications/<int:provider_id>/', ProviderVerificationDetailView.as_view(), name='verification-detail'),
    
    # Duyet hoac tu choi dung 1 category cua 1 provider
    path('provider-verifications/<int:provider_id>/<str:category>/', ProviderVerificationActionView.as_view(), name='verification-action'),
]
