import uuid
from django.utils.text import slugify
from rest_framework import serializers
from .models import Category, Article, ArticleApprovalStatus, EmergencyContact, FoodSpot


def _build_unique_slug(title: str, model_cls=Article, max_len: int = 220, exclude_id=None) -> str:
    normalized = (title or '').replace('đ', 'd').replace('Đ', 'D')
    base_slug = slugify(normalized)[:max_len] or f"item-{uuid.uuid4().hex[:6]}"
    slug = base_slug
    qs = model_cls.objects.all()
    if exclude_id:
        qs = qs.exclude(pk=exclude_id)
    while qs.filter(slug=slug).exists():
        slug = f"{base_slug[:max_len - 10]}-{uuid.uuid4().hex[:6]}"
    return slug


def _get_author_meta(article: Article):
    author = article.author
    if not author:
        return "Ban biên tập Vietual", "admin"
    role = getattr(author, 'role', '')
    if role == 'admin':
        return "Ban biên tập Vietual", "admin"
    if role == 'provider':
        profile = getattr(author, 'provider_profile', None)
        bname = getattr(profile, 'business_name', '') if profile else ''
        return bname or author.username or author.email, "provider"
    return author.username or author.email, role or "user"


def _pick_translated(obj, base_field: str) -> str:
    val = getattr(obj, base_field, None)
    if val:
        return val
    for suffix in ('vi', 'en', 'zh_hans', 'ko', 'ja', 'ru'):
        alt = getattr(obj, f"{base_field}_{suffix}", None)
        if alt:
            return alt
    return ''


class CategorySerializer(serializers.ModelSerializer):
    name = serializers.SerializerMethodField()
    description = serializers.SerializerMethodField()
    articles_count = serializers.SerializerMethodField()

    class Meta:
        model = Category
        fields = ('id', 'name', 'slug', 'icon', 'description', 'order', 'articles_count')

    def get_name(self, obj):
        return _pick_translated(obj, 'name')

    def get_description(self, obj):
        return _pick_translated(obj, 'description')

    def get_articles_count(self, obj):
        return obj.articles.filter(
            is_published=True,
            approval_status=ArticleApprovalStatus.APPROVED,
        ).count()


class CategoryWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Category
        fields = ('name', 'icon', 'description', 'order')

    def validate_name(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Tên danh mục phải có ít nhất 2 ký tự.")
        return cleaned

    def create(self, validated_data):
        name = validated_data['name']
        validated_data['slug'] = _build_unique_slug(name, model_cls=Category, max_len=140)
        instance = Category(**validated_data)
        instance.name_vi = name
        if not getattr(instance, 'name_en', None):
            instance.name_en = name
        desc = validated_data.get('description', '')
        if desc:
            instance.description_vi = desc
            if not getattr(instance, 'description_en', None):
                instance.description_en = desc
        instance.save()
        return instance


class _ArticleFieldsMixin:
    def get_title(self, obj):
        return _pick_translated(obj, 'title')

    def get_summary(self, obj):
        return _pick_translated(obj, 'summary')

    def get_content(self, obj):
        return _pick_translated(obj, 'content')

    def get_category_name(self, obj):
        return _pick_translated(obj.category, 'name') if obj.category else ''

    def get_thumbnail(self, obj):
        if not obj.thumbnail:
            return None
        url = obj.thumbnail.url
        request = self.context.get('request') if hasattr(self, 'context') else None
        if request and url.startswith('/'):
            return request.build_absolute_uri(url)
        return url

    def get_author_name(self, obj):
        return _get_author_meta(obj)[0]

    def get_author_role(self, obj):
        return _get_author_meta(obj)[1]


class ArticleListSerializer(_ArticleFieldsMixin, serializers.ModelSerializer):
    title = serializers.SerializerMethodField()
    summary = serializers.SerializerMethodField()
    content = serializers.SerializerMethodField()
    category_name = serializers.SerializerMethodField()
    category_slug = serializers.CharField(source='category.slug', read_only=True)
    thumbnail = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()
    author_role = serializers.SerializerMethodField()
    approval_status_display = serializers.CharField(source='get_approval_status_display', read_only=True)

    class Meta:
        model = Article
        fields = (
            'id', 'category', 'category_name', 'category_slug',
            'title', 'slug', 'summary', 'content', 'thumbnail',
            'author', 'author_name', 'author_role',
            'is_featured', 'is_published',
            'approval_status', 'approval_status_display', 'rejection_reason',
            'views_count', 'created_at', 'updated_at', 'reviewed_at',
        )


class ArticleDetailSerializer(_ArticleFieldsMixin, serializers.ModelSerializer):
    title = serializers.SerializerMethodField()
    summary = serializers.SerializerMethodField()
    content = serializers.SerializerMethodField()
    category = CategorySerializer(read_only=True)
    thumbnail = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()
    author_role = serializers.SerializerMethodField()
    approval_status_display = serializers.CharField(source='get_approval_status_display', read_only=True)

    class Meta:
        model = Article
        fields = (
            'id', 'title', 'slug', 'summary', 'content', 'thumbnail', 'category',
            'author', 'author_name', 'author_role',
            'is_featured', 'is_published',
            'approval_status', 'approval_status_display', 'rejection_reason',
            'views_count', 'created_at', 'updated_at', 'reviewed_at',
        )


class ArticleWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = Article
        fields = ('category', 'title', 'summary', 'content', 'thumbnail', 'is_featured', 'is_published')

    def validate_title(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 5:
            raise serializers.ValidationError("Tiêu đề bài viết phải có ít nhất 5 ký tự.")
        return cleaned

    def validate_content(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 30:
            raise serializers.ValidationError("Nội dung bài viết phải có ít nhất 30 ký tự.")
        return cleaned

    def _sync_base_translations(self, instance, validated_data):
        for field in ('title', 'summary', 'content'):
            if field in validated_data:
                val = validated_data[field]
                setattr(instance, f"{field}_vi", val)
                setattr(instance, f"{field}_en", val)

    def create(self, validated_data):
        validated_data['slug'] = _build_unique_slug(validated_data.get('title', ''))
        instance = super().create(validated_data)
        self._sync_base_translations(instance, validated_data)
        instance.save()
        return instance

    def update(self, instance, validated_data):
        new_title = validated_data.get('title')
        if new_title and new_title != _pick_translated(instance, 'title'):
            validated_data['slug'] = _build_unique_slug(new_title, exclude_id=instance.pk)
        instance = super().update(instance, validated_data)
        self._sync_base_translations(instance, validated_data)
        instance.save()
        return instance


class EmergencyContactSerializer(serializers.ModelSerializer):
    class Meta:
        model = EmergencyContact
        fields = ('id', 'title', 'contact_type', 'phone_number', 'address', 'description', 'city')


class FoodSpotSerializer(serializers.ModelSerializer):
    food_category_display = serializers.CharField(source='get_food_category_display', read_only=True)
    approval_status_display = serializers.CharField(source='get_approval_status_display', read_only=True)
    thumbnail = serializers.SerializerMethodField()
    heat_score = serializers.SerializerMethodField()
    google_directions_url = serializers.SerializerMethodField()
    google_place_url = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()
    author_role = serializers.SerializerMethodField()

    class Meta:
        model = FoodSpot
        fields = (
            'id', 'name', 'slug', 'city', 'food_category', 'food_category_display',
            'specialty_dish', 'description', 'address', 'latitude', 'longitude',
            'google_maps_url', 'google_directions_url', 'google_place_url',
            'price_range', 'opening_hours', 'thumbnail', 'thumbnail_url_ext',
            'base_heat_score', 'heat_score', 'views_count', 'directions_clicks',
            'author', 'author_name', 'author_role',
            'approval_status', 'approval_status_display', 'is_published', 'rejection_reason',
            'created_at', 'updated_at',
        )

    def get_thumbnail(self, obj):
        if obj.thumbnail:
            url = obj.thumbnail.url
            request = self.context.get('request') if hasattr(self, 'context') else None
            if request and url.startswith('/'):
                return request.build_absolute_uri(url)
            return url
        return obj.thumbnail_url_ext or ''

    def get_heat_score(self, obj):
        base = int(obj.base_heat_score or 75)
        bonus = min(22, int(obj.directions_clicks or 0) * 2 + int(obj.views_count or 0) // 5)
        return max(30, min(100, base + bonus))

    def get_google_directions_url(self, obj):
        return f"https://www.google.com/maps/dir/?api=1&destination={obj.latitude},{obj.longitude}&travelmode=driving"

    def get_google_place_url(self, obj):
        if obj.google_maps_url:
            return obj.google_maps_url
        return f"https://www.google.com/maps/search/?api=1&query={obj.latitude},{obj.longitude}"

    def get_author_name(self, obj):
        return _get_author_meta(obj)[0]

    def get_author_role(self, obj):
        return _get_author_meta(obj)[1]


class FoodSpotWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = FoodSpot
        fields = (
            'name', 'city', 'food_category', 'specialty_dish', 'description',
            'address', 'latitude', 'longitude', 'google_maps_url',
            'price_range', 'opening_hours', 'thumbnail', 'thumbnail_url_ext',
            'base_heat_score', 'is_published',
        )

    def validate_name(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 2:
            raise serializers.ValidationError("Tên quán ăn phải có ít nhất 2 ký tự.")
        return cleaned

    def validate_latitude(self, value):
        if value is None or value < -90 or value > 90:
            raise serializers.ValidationError("Vĩ độ (latitude) không hợp lệ.")
        return value

    def validate_longitude(self, value):
        if value is None or value < -180 or value > 180:
            raise serializers.ValidationError("Kinh độ (longitude) không hợp lệ.")
        return value

    def create(self, validated_data):
        validated_data['slug'] = _build_unique_slug(validated_data.get('name', ''), model_cls=FoodSpot, max_len=200)
        return super().create(validated_data)

    def update(self, instance, validated_data):
        new_name = validated_data.get('name')
        if new_name and new_name != instance.name:
            validated_data['slug'] = _build_unique_slug(new_name, model_cls=FoodSpot, max_len=200, exclude_id=instance.pk)
        return super().update(instance, validated_data)
