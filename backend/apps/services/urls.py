from django.urls import path
from .views import (
    ProviderServiceListCreateView, 
    ProviderServiceDetailView,
    ProviderServiceMetaView,
    ServiceMediaUploadView
)

app_name = 'services'

urlpatterns = [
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
