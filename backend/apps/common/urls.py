from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import CategoryViewSet, RegionViewSet

app_name = 'common'

router = DefaultRouter()
router.register(r'categories', CategoryViewSet, basename='category')
router.register(r'regions', RegionViewSet, basename='region')

urlpatterns = [
    path('', include(router.urls)),
]
