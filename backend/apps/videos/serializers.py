from rest_framework import serializers
from .models import ProviderVideo, VideoCategoryEnum


class PromoVideoSerializer(serializers.ModelSerializer):
    category_display = serializers.CharField(source='get_category_display', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    playback_url = serializers.SerializerMethodField()
    cover_url = serializers.SerializerMethodField()
    author_name = serializers.SerializerMethodField()
    author_role = serializers.SerializerMethodField()
    service_title = serializers.SerializerMethodField()
    is_liked = serializers.SerializerMethodField()

    class Meta:
        model = ProviderVideo
        fields = (
            'id', 'title', 'category', 'category_display',
            'playback_url', 'video_url', 'cover_url', 'thumbnail_url',
            'caption', 'location_name', 'google_maps_url',
            'duration_seconds', 'is_featured',
            'status', 'status_display', 'rejection_reason',
            'author', 'author_name', 'author_role',
            'provider', 'service', 'service_title',
            'view_count', 'like_count', 'is_liked',
            'created_at', 'reviewed_at',
        )

    def _abs_url(self, file_field):
        if not file_field:
            return ''
        url = file_field.url
        request = self.context.get('request') if hasattr(self, 'context') else None
        if request and url.startswith('/'):
            return request.build_absolute_uri(url)
        return url

    def get_playback_url(self, obj):
        if obj.video_file:
            stream_path = f"/api/v1/videos/{obj.id}/stream/"
            request = self.context.get('request') if hasattr(self, 'context') else None
            if request:
                return request.build_absolute_uri(stream_path)
            return stream_path
        return obj.video_url or ''

    def get_cover_url(self, obj):
        if obj.thumbnail_file:
            return self._abs_url(obj.thumbnail_file)
        return obj.thumbnail_url or ''

    def get_author_name(self, obj):
        if obj.provider and obj.provider.business_name:
            return obj.provider.business_name
        if obj.author:
            if getattr(obj.author, 'role', '') == 'admin':
                return "Ban biên tập Vietual"
            prof = getattr(obj.author, 'provider_profile', None)
            if prof and prof.business_name:
                return prof.business_name
            return obj.author.username or obj.author.email
        return "Ban biên tập Vietual"

    def get_author_role(self, obj):
        if obj.provider:
            return 'provider'
        if obj.author and getattr(obj.author, 'role', '') == 'provider':
            return 'provider'
        return 'admin'

    def get_service_title(self, obj):
        return obj.service.title if obj.service else ''

    def get_is_liked(self, obj):
        liked_ids = self.context.get('liked_video_ids') if hasattr(self, 'context') else None
        if liked_ids is not None:
            return obj.id in liked_ids
        request = self.context.get('request') if hasattr(self, 'context') else None
        if request and request.user and request.user.is_authenticated:
            return obj.likes.filter(user=request.user).exists()
        return False


class PromoVideoWriteSerializer(serializers.ModelSerializer):
    class Meta:
        model = ProviderVideo
        fields = (
            'title', 'category', 'video_file', 'video_url',
            'thumbnail_file', 'thumbnail_url', 'caption',
            'location_name', 'google_maps_url', 'duration_seconds',
            'service', 'is_featured',
        )

    def validate_title(self, value):
        cleaned = (value or '').strip()
        if len(cleaned) < 3:
            raise serializers.ValidationError("Tiêu đề video phải có ít nhất 3 ký tự.")
        return cleaned

    def validate(self, attrs):
        instance = getattr(self, 'instance', None)
        has_file = bool(attrs.get('video_file') or (instance and instance.video_file))
        has_url = bool((attrs.get('video_url') or '').strip() or (instance and instance.video_url))
        if not has_file and not has_url:
            raise serializers.ValidationError("Vui lòng tải lên tệp video (.mp4/.webm) hoặc nhập đường dẫn Video URL.")
        return attrs
