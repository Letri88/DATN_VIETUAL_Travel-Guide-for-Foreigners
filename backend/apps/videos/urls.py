from django.urls import path
from .views import (
    PromoVideoStreamView,
    PublicPromoVideoListView,
    PromoVideoTrackViewAPI,
    PromoVideoToggleLikeAPI,
    ProviderPromoVideoListCreateView,
    ProviderPromoVideoDetailView,
    AdminPromoVideoListCreateView,
    AdminPromoVideoDetailView,
    AdminPromoVideoModerateView,
)

app_name = 'videos'

urlpatterns = [
    path('', PublicPromoVideoListView.as_view(), name='video-list'),
    path('<int:pk>/stream/', PromoVideoStreamView.as_view(), name='video-stream'),
    path('<int:pk>/view/', PromoVideoTrackViewAPI.as_view(), name='video-track-view'),
    path('<int:pk>/like/', PromoVideoToggleLikeAPI.as_view(), name='video-toggle-like'),

    path('provider/', ProviderPromoVideoListCreateView.as_view(), name='provider-video-list-create'),
    path('provider/<int:pk>/', ProviderPromoVideoDetailView.as_view(), name='provider-video-detail'),

    path('admin/', AdminPromoVideoListCreateView.as_view(), name='admin-video-list-create'),
    path('admin/<int:pk>/', AdminPromoVideoDetailView.as_view(), name='admin-video-detail'),
    path('admin/<int:pk>/moderate/', AdminPromoVideoModerateView.as_view(), name='admin-video-moderate'),
]
