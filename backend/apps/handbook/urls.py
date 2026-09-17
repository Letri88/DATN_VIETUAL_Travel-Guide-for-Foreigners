from django.urls import path
from .views import (
    CategoryListView,
    ArticleListView,
    ArticleDetailView,
    EmergencyContactListView,
)

app_name = 'handbook'

urlpatterns = [
    path('categories/', CategoryListView.as_view(), name='category-list'),
    path('articles/', ArticleListView.as_view(), name='article-list'),
    path('articles/<slug:slug>/', ArticleDetailView.as_view(), name='article-detail'),
    path('emergency/', EmergencyContactListView.as_view(), name='emergency-list'),
]
