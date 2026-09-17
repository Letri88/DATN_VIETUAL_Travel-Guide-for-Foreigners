from rest_framework import serializers
from .models import Category, Article, EmergencyContact


class CategorySerializer(serializers.ModelSerializer):
    articles_count = serializers.IntegerField(source='articles.count', read_only=True)

    class Meta:
        model = Category
        fields = ('id', 'name', 'slug', 'icon', 'description', 'order', 'articles_count')


class ArticleListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    category_slug = serializers.CharField(source='category.slug', read_only=True)

    class Meta:
        model = Article
        fields = ('id', 'title', 'slug', 'summary', 'thumbnail', 'category_name', 'category_slug', 'is_featured', 'views_count', 'created_at')


class ArticleDetailSerializer(serializers.ModelSerializer):
    category = CategorySerializer(read_only=True)

    class Meta:
        model = Article
        fields = ('id', 'title', 'slug', 'summary', 'content', 'thumbnail', 'category', 'is_featured', 'views_count', 'created_at', 'updated_at')


class EmergencyContactSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmergencyContact
        fields = ('id', 'title', 'contact_type', 'phone_number', 'address', 'description', 'city')
