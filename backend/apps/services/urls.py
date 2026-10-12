from django.urls import path
from .views import (
    ProviderServiceListCreateView, 
    ProviderServiceDetailView,
    ProviderServiceMetaView,
    ServiceMediaUploadView,
    PublicServiceListView,
    PublicServiceDetailView,
    PublicServiceMetaView
)

app_name = 'services'

urlpatterns = [
    # Public Services Endpoints (Dành cho người dùng / khách vãng lai)
    path('public/services/meta/', PublicServiceMetaView.as_view(), name='public_services_meta'),
    path('public/services/', PublicServiceListView.as_view(), name='public_services_list'),
    path('public/services/<int:pk>/', PublicServiceDetailView.as_view(), name='public_service_detail'),

    # Meta endpoint for dropdowns (Categories, Regions, Service Types)
    path('provider/services/meta/', ProviderServiceMetaView.as_view(), name='provider_services_meta'),

    # Media Upload endpoint (Upload file anh truc tiep)
    path('provider/services/upload-media/', ServiceMediaUploadView.as_view(), name='provider_services_upload_media'),

    # API Provider Services CRUD
    path('provider/services/', ProviderServiceListCreateView.as_view(), name='provider_services_list_create'),
    path('provider/services/<int:pk>/', ProviderServiceDetailView.as_view(), name='provider_service_detail'),
    
    # Alias /api/services/
    path('services/', ProviderServiceListCreateView.as_view(), name='services_list_create'),
    path('services/<int:pk>/', ProviderServiceDetailView.as_view(), name='service_detail'),
]
