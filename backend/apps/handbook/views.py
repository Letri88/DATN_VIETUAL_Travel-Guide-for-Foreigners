from rest_framework import generics, permissions
from .models import Category, Article, EmergencyContact
from .serializers import (
    CategorySerializer,
    ArticleListSerializer,
    ArticleDetailSerializer,
    EmergencyContactSerializer,
)


class CategoryListView(generics.ListAPIView):
    """
    Lấy danh sách các danh mục cẩm nang (Visa, Nhà ở, Ẩm thực, Giao thông...).
    """
    queryset = Category.objects.all()
    serializer_class = CategorySerializer
    permission_classes = [permissions.AllowAny]


class ArticleListView(generics.ListAPIView):
    """
    Lấy danh sách bài viết cẩm nang, hỗ trợ lọc theo category_slug và tìm kiếm.
    """
    serializer_class = ArticleListSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = Article.objects.filter(is_published=True)
        category_slug = self.request.query_params.get('category')
        is_featured = self.request.query_params.get('featured')
        search_query = self.request.query_params.get('search')

        if category_slug:
            queryset = queryset.filter(category__slug=category_slug)
        if is_featured:
            queryset = queryset.filter(is_featured=is_featured.lower() == 'true')
        if search_query:
            queryset = queryset.filter(title__icontains=search_query)

        return queryset


class ArticleDetailView(generics.RetrieveAPIView):
    """
    Lấy chi tiết một bài viết cẩm nang theo slug. Tự động tăng lượt xem.
    """
    queryset = Article.objects.filter(is_published=True)
    serializer_class = ArticleDetailSerializer
    permission_classes = [permissions.AllowAny]
    lookup_field = 'slug'

    def get_object(self):
        obj = super().get_object()
        Article.objects.filter(id=obj.id).update(views_count=obj.views_count + 1)
        return obj


class EmergencyContactListView(generics.ListAPIView):
    """
    Lấy danh bạ cứu hộ, cấp cứu, lãnh sự quán và hỗ trợ khẩn cấp.
    """
    serializer_class = EmergencyContactSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        queryset = EmergencyContact.objects.all()
        contact_type = self.request.query_params.get('type')
        city = self.request.query_params.get('city')

        if contact_type:
            queryset = queryset.filter(contact_type=contact_type)
        if city:
            queryset = queryset.filter(city__icontains=city)

        return queryset
