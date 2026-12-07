from django.urls import path
from .views import (
    CategoryListView,
    AdminCategoryCreateView,
    ArticleListView,
    ArticleDetailView,
    EmergencyContactListView,
    ProviderArticleListCreateView,
    ProviderArticleDetailView,
    AdminArticleListCreateView,
    AdminArticleDetailView,
    AdminArticleModerateView,
    FoodSpotListView,
    FoodSpotTrackDirectionView,
    ProviderFoodSpotListCreateView,
    ProviderFoodSpotDetailView,
    AdminFoodSpotListCreateView,
    AdminFoodSpotDetailView,
    AdminFoodSpotModerateView,
)

app_name = 'handbook'

urlpatterns = [
    path('categories/', CategoryListView.as_view(), name='category-list'),
    path('articles/', ArticleListView.as_view(), name='article-list'),
    path('articles/<slug:slug>/', ArticleDetailView.as_view(), name='article-detail'),
    path('emergency/', EmergencyContactListView.as_view(), name='emergency-list'),

    # Food Heatmap public endpoints
    path('food-spots/', FoodSpotListView.as_view(), name='food-spot-list'),
    path('food-spots/<int:pk>/track-direction/', FoodSpotTrackDirectionView.as_view(), name='food-spot-track-direction'),

    # Provider article & food spot management
    path('provider/articles/', ProviderArticleListCreateView.as_view(), name='provider-article-list-create'),
    path('provider/articles/<int:pk>/', ProviderArticleDetailView.as_view(), name='provider-article-detail'),
    path('provider/food-spots/', ProviderFoodSpotListCreateView.as_view(), name='provider-food-spot-list-create'),
    path('provider/food-spots/<int:pk>/', ProviderFoodSpotDetailView.as_view(), name='provider-food-spot-detail'),

    # Admin category, article & food spot management + moderation
    path('admin/categories/', AdminCategoryCreateView.as_view(), name='admin-category-create'),
    path('admin/articles/', AdminArticleListCreateView.as_view(), name='admin-article-list-create'),
    path('admin/articles/<int:pk>/', AdminArticleDetailView.as_view(), name='admin-article-detail'),
    path('admin/articles/<int:pk>/moderate/', AdminArticleModerateView.as_view(), name='admin-article-moderate'),
    path('admin/food-spots/', AdminFoodSpotListCreateView.as_view(), name='admin-food-spot-list-create'),
    path('admin/food-spots/<int:pk>/', AdminFoodSpotDetailView.as_view(), name='admin-food-spot-detail'),
    path('admin/food-spots/<int:pk>/moderate/', AdminFoodSpotModerateView.as_view(), name='admin-food-spot-moderate'),
]
