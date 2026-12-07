import mimetypes
import os
import re
from django.db import transaction
from django.db.models import F, Q
from django.http import FileResponse, Http404, StreamingHttpResponse
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import permissions, status
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.interactions.models import Notification, NotificationType
from .models import ProviderVideo, VideoLike, VideoView, VideoStatusEnum, VideoCategoryEnum
from .serializers import PromoVideoSerializer, PromoVideoWriteSerializer

DEFAULT_PROMO_VIDEOS = [
    {
        'title': 'Một vòng Ẩm thực Đường phố Đà Nẵng về đêm',
        'category': VideoCategoryEnum.FOOD,
        'video_url': 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerBlazes.mp4',
        'thumbnail_url': 'https://images.unsplash.com/photo-1555939594-58d7cb561ad1?auto=format&fit=crop&w=800&q=80',
        'caption': 'Khám phá hương vị Mì Quảng, bánh xèo giòn rụm và hải sản nướng nóng hổi ngay chân Cầu Rồng Đà Nẵng.',
        'location_name': 'Đà Nẵng',
        'google_maps_url': 'https://www.google.com/maps/search/?api=1&query=16.0612,108.2305',
        'duration_seconds': 15,
        'is_featured': True,
        'view_count': 1240,
        'like_count': 186,
    },
    {
        'title': 'Bình minh trên Vịnh Hạ Long từ Du thuyền',
        'category': VideoCategoryEnum.TOUR,
        'video_url': 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerEscapes.mp4',
        'thumbnail_url': 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
        'caption': 'Trải nghiệm chèo Kayak xuyên hang sáng tối và đón bình minh giữa kỳ quan thiên nhiên thế giới Vịnh Hạ Long.',
        'location_name': 'Hạ Long, Quảng Ninh',
        'google_maps_url': 'https://www.google.com/maps/search/?api=1&query=20.9101,107.1839',
        'duration_seconds': 15,
        'is_featured': True,
        'view_count': 2190,
        'like_count': 342,
    },
    {
        'title': 'Pha Cà phê Phin & Cà phê Trứng Phố Cổ Hà Nội',
        'category': VideoCategoryEnum.FOOD,
        'video_url': 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerFun.mp4',
        'thumbnail_url': 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80',
        'caption': 'Nét văn hóa cà phê vỉa hè và lớp kem trứng béo mịn làm say lòng du khách quốc tế khi đặt chân tới Hà Nội.',
        'location_name': 'Hoàn Kiếm, Hà Nội',
        'google_maps_url': 'https://www.google.com/maps/search/?api=1&query=21.0338,105.8548',
        'duration_seconds': 60,
        'is_featured': True,
        'view_count': 980,
        'like_count': 154,
    },
    {
        'title': 'Phố Cổ Hội An lung linh Đèn lồng bên sông Hoài',
        'category': VideoCategoryEnum.CULTURE,
        'video_url': 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4',
        'thumbnail_url': 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=80',
        'caption': 'Thả hoa đăng trên dòng sông Hoài và dạo bước qua những dãy nhà cổ vàng rực ánh đèn lồng tại Hội An.',
        'location_name': 'Hội An, Quảng Nam',
        'google_maps_url': 'https://www.google.com/maps/search/?api=1&query=15.8772,108.3268',
        'duration_seconds': 15,
        'is_featured': True,
        'view_count': 1675,
        'like_count': 289,
    },
    {
        'title': 'Căn hộ Studio hướng biển Mỹ Khê cho Digital Nomad',
        'category': VideoCategoryEnum.STAY,
        'video_url': 'https://storage.googleapis.com/gtv-videos-bucket/sample/ForBiggerMeltdowns.mp4',
        'thumbnail_url': 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
        'caption': 'Không gian sống đầy đủ tiện nghi, bàn làm việc rộng rãi, Wi-Fi tốc độ cao cách bãi biển Mỹ Khê chỉ 3 phút đi bộ.',
        'location_name': 'An Thượng, Đà Nẵng',
        'google_maps_url': 'https://www.google.com/maps/search/?api=1&query=16.0521,108.2452',
        'duration_seconds': 15,
        'is_featured': False,
        'view_count': 740,
        'like_count': 95,
    },
    {
        'title': 'Mẹo qua đường & Đi xe công nghệ an toàn tại TP.HCM',
        'category': VideoCategoryEnum.TIPS,
        'video_url': 'https://storage.googleapis.com/gtv-videos-bucket/sample/WeAreGoingOnBullrun.mp4',
        'thumbnail_url': 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
        'caption': 'Quy tắc bước đều chậm rãi khi qua đường và cách đặt xe điện Xanh SM / Grab minh bạch giá cước cho người mới.',
        'location_name': 'Quận 1, TP.HCM',
        'google_maps_url': 'https://www.google.com/maps/search/?api=1&query=10.7769,106.7009',
        'duration_seconds': 47,
        'is_featured': False,
        'view_count': 1120,
        'like_count': 210,
    },
]

FALLBACK_SAMPLE_STREAMS = [item['video_url'] for item in DEFAULT_PROMO_VIDEOS]


def ensure_default_promo_videos():
    if not ProviderVideo.objects.exists():
        for item in DEFAULT_PROMO_VIDEOS:
            ProviderVideo.objects.create(
                **item,
                status=VideoStatusEnum.PUBLISHED,
            )
        return

    # Tự động nâng cấp các link mixkit cũ bị chặn sang CDN chuẩn HTML5
    stale_qs = list(ProviderVideo.objects.filter(video_url__icontains='mixkit.co').order_by('id'))
    if stale_qs:
        by_title = {item['title']: item for item in DEFAULT_PROMO_VIDEOS}
        for idx, vid in enumerate(stale_qs):
            matched = by_title.get(vid.title)
            vid.video_url = matched['video_url'] if matched else FALLBACK_SAMPLE_STREAMS[idx % len(FALLBACK_SAMPLE_STREAMS)]
            if matched:
                vid.duration_seconds = matched['duration_seconds']
            vid.save(update_fields=['video_url', 'duration_seconds'])


def _apply_video_filters(qs, request):
    cat = (request.query_params.get('cat') or request.query_params.get('category') or '').strip()
    status_param = (request.query_params.get('status') or '').strip()
    featured = (request.query_params.get('featured') or '').strip().lower()
    search = (request.query_params.get('search') or '').strip()

    if cat and cat != 'all':
        qs = qs.filter(category=cat)
    if status_param and status_param != 'all':
        qs = qs.filter(status=status_param)
    if featured == 'true':
        qs = qs.filter(is_featured=True)
    if search:
        qs = qs.filter(
            Q(title__icontains=search) |
            Q(caption__icontains=search) |
            Q(location_name__icontains=search)
        )
    return qs


def _file_chunk_iterator(file_path, offset, length, chunk_size=262144):
    with open(file_path, 'rb') as f:
        f.seek(offset)
        remaining = length
        while remaining > 0:
            data = f.read(min(chunk_size, remaining))
            if not data:
                break
            remaining -= len(data)
            yield data


class PromoVideoStreamView(APIView):
    """
    GET /api/v1/videos/<int:pk>/stream/
    Phát trực tuyến tệp video tải lên với hỗ trợ đầy đủ HTTP 206 Partial Content (Byte-Range)
    để trình duyệt Chrome / Edge / Safari tua và phát mượt mà không bị lỗi đứng hình.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request, pk):
        video = get_object_or_404(ProviderVideo, pk=pk)
        if not video.video_file:
            raise Http404("Video không có tệp tải lên.")

        file_path = video.video_file.path
        if not os.path.exists(file_path):
            raise Http404("Tệp video không tồn tại trên máy chủ.")

        file_size = os.path.getsize(file_path)
        content_type, _ = mimetypes.guess_type(file_path)
        content_type = content_type or 'video/mp4'

        range_header = request.META.get('HTTP_RANGE', '').strip()
        range_match = re.match(r'bytes=(\d+)-(\d*)', range_header)

        if range_match and file_size > 0:
            first_byte = int(range_match.group(1))
            last_byte = int(range_match.group(2)) if range_match.group(2) else file_size - 1
            last_byte = min(last_byte, file_size - 1)
            if first_byte >= file_size or first_byte > last_byte:
                resp = StreamingHttpResponse(status=416)
                resp['Content-Range'] = f'bytes */{file_size}'
                return resp

            length = last_byte - first_byte + 1
            response = StreamingHttpResponse(
                _file_chunk_iterator(file_path, first_byte, length),
                status=206,
                content_type=content_type,
            )
            response['Content-Length'] = str(length)
            response['Content-Range'] = f'bytes {first_byte}-{last_byte}/{file_size}'
            response['Accept-Ranges'] = 'bytes'
            return response

        response = FileResponse(open(file_path, 'rb'), content_type=content_type)
        response['Content-Length'] = str(file_size)
        response['Accept-Ranges'] = 'bytes'
        return response


class PublicPromoVideoListView(APIView):
    """
    GET /api/v1/videos/?cat=all&featured=true&search=...
    Danh sách Video quảng bá đã xuất bản cho Khách hàng xem.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        ensure_default_promo_videos()
        qs = ProviderVideo.objects.filter(status=VideoStatusEnum.PUBLISHED).select_related(
            'provider', 'author', 'author__provider_profile', 'service'
        )
        qs = _apply_video_filters(qs, request)
        liked_ids = set()
        if request.user and request.user.is_authenticated:
            liked_ids = set(
                VideoLike.objects.filter(user=request.user, video__in=qs).values_list('video_id', flat=True)
            )
        serializer = PromoVideoSerializer(
            qs, many=True, context={'request': request, 'liked_video_ids': liked_ids}
        )
        return Response({
            "status": "success",
            "count": len(serializer.data),
            "results": serializer.data,
        }, status=status.HTTP_200_OK)


class PromoVideoTrackViewAPI(APIView):
    """
    POST /api/v1/videos/<int:pk>/view/
    Ghi nhận lượt xem video.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request, pk):
        video = get_object_or_404(ProviderVideo, pk=pk, status=VideoStatusEnum.PUBLISHED)
        ProviderVideo.objects.filter(pk=video.pk).update(view_count=F('view_count') + 1)
        VideoView.objects.create(
            video=video,
            user=request.user if (request.user and request.user.is_authenticated) else None,
        )
        video.refresh_from_db()
        return Response({"status": "success", "view_count": video.view_count}, status=status.HTTP_200_OK)


class PromoVideoToggleLikeAPI(APIView):
    """
    POST /api/v1/videos/<int:pk>/like/
    Thích hoặc bỏ thích video (yêu cầu đăng nhập).
    """
    permission_classes = [permissions.IsAuthenticated]

    @transaction.atomic
    def post(self, request, pk):
        video = get_object_or_404(ProviderVideo.objects.select_for_update(), pk=pk, status=VideoStatusEnum.PUBLISHED)
        existing = VideoLike.objects.filter(video=video, user=request.user).first()
        if existing:
            existing.delete()
            video.like_count = max(0, int(video.like_count or 0) - 1)
            liked = False
        else:
            VideoLike.objects.create(video=video, user=request.user)
            video.like_count = int(video.like_count or 0) + 1
            liked = True
        video.save(update_fields=['like_count'])
        return Response({
            "status": "success",
            "is_liked": liked,
            "like_count": video.like_count,
        }, status=status.HTTP_200_OK)


class ProviderPromoVideoListCreateView(APIView):
    """
    GET/POST /api/v1/videos/provider/
    Nhà cung cấp quản lý và đăng video quảng bá (chờ Admin duyệt).
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if getattr(request.user, 'role', '') != 'provider':
            return Response({"status": "error", "message": "Chỉ Nhà cung cấp mới có quyền truy cập."}, status=status.HTTP_403_FORBIDDEN)

        prov_profile = getattr(request.user, 'provider_profile', None)
        base_qs = ProviderVideo.objects.filter(
            Q(author=request.user) | (Q(provider=prov_profile) if prov_profile else Q(pk__in=[]))
        ).select_related('provider', 'author', 'service').distinct()

        counts = {
            'all': base_qs.count(),
            'pending_review': base_qs.filter(status=VideoStatusEnum.PENDING_REVIEW).count(),
            'published': base_qs.filter(status=VideoStatusEnum.PUBLISHED).count(),
            'rejected': base_qs.filter(status=VideoStatusEnum.REJECTED).count(),
        }
        filtered = _apply_video_filters(base_qs, request)
        return Response({
            "status": "success",
            "counts": counts,
            "results": PromoVideoSerializer(filtered, many=True, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def post(self, request):
        if getattr(request.user, 'role', '') != 'provider':
            return Response({"status": "error", "message": "Chỉ Nhà cung cấp mới có quyền đăng video tại đây."}, status=status.HTTP_403_FORBIDDEN)

        prov_profile = getattr(request.user, 'provider_profile', None)
        serializer = PromoVideoWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)

        linked_service = serializer.validated_data.get('service')
        if linked_service and prov_profile and linked_service.provider_id != prov_profile.id:
            return Response(
                {"status": "error", "message": "Bạn chỉ có thể gắn dịch vụ thuộc sở hữu của doanh nghiệp mình."},
                status=status.HTTP_400_BAD_REQUEST
            )

        video = serializer.save(
            author=request.user,
            provider=prov_profile,
            status=VideoStatusEnum.PENDING_REVIEW,
            is_featured=False,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã tải lên video quảng bá thành công. Video đang chờ Quản trị viên kiểm duyệt.",
            "data": PromoVideoSerializer(video, context={'request': request}).data,
        }, status=status.HTTP_201_CREATED)


class ProviderPromoVideoDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_owned(self, request, pk):
        if getattr(request.user, 'role', '') != 'provider':
            return None, Response({"status": "error", "message": "Yêu cầu quyền Nhà cung cấp."}, status=status.HTTP_403_FORBIDDEN)
        video = get_object_or_404(ProviderVideo, pk=pk)
        prov_profile = getattr(request.user, 'provider_profile', None)
        is_owner = (video.author_id == request.user.id) or (prov_profile and video.provider_id == prov_profile.id)
        if not is_owner:
            return None, Response({"status": "error", "message": "Bạn không có quyền thao tác video của tác giả khác."}, status=status.HTTP_403_FORBIDDEN)
        return video, None

    def patch(self, request, pk):
        video, err = self._get_owned(request, pk)
        if err:
            return err
        serializer = PromoVideoWriteSerializer(video, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(
            status=VideoStatusEnum.PENDING_REVIEW,
            is_featured=False,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã cập nhật video và gửi lại hàng chờ kiểm duyệt.",
            "data": PromoVideoSerializer(updated, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        video, err = self._get_owned(request, pk)
        if err:
            return err
        video.delete()
        return Response({"status": "success", "message": "Đã xóa video quảng bá."}, status=status.HTTP_200_OK)


class AdminPromoVideoListCreateView(APIView):
    """
    GET/POST /api/v1/videos/admin/
    Admin xem toàn bộ video và đăng video chính thức (xuất bản ngay).
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        ensure_default_promo_videos()
        base_qs = ProviderVideo.objects.select_related('provider', 'author', 'author__provider_profile', 'service').all()
        counts = {
            'all': base_qs.count(),
            'pending_review': base_qs.filter(status=VideoStatusEnum.PENDING_REVIEW).count(),
            'published': base_qs.filter(status=VideoStatusEnum.PUBLISHED).count(),
            'rejected': base_qs.filter(status=VideoStatusEnum.REJECTED).count(),
        }
        filtered = _apply_video_filters(base_qs, request)
        return Response({
            "status": "success",
            "counts": counts,
            "results": PromoVideoSerializer(filtered, many=True, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def post(self, request):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        serializer = PromoVideoWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        now = timezone.now()
        video = serializer.save(
            author=request.user,
            provider=None,
            status=VideoStatusEnum.PUBLISHED,
            reviewed_by=request.user,
            reviewed_at=now,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã đăng và xuất bản video quảng bá thành công.",
            "data": PromoVideoSerializer(video, context={'request': request}).data,
        }, status=status.HTTP_201_CREATED)


class AdminPromoVideoDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)
        video = get_object_or_404(ProviderVideo, pk=pk)
        serializer = PromoVideoWriteSerializer(video, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response({
            "status": "success",
            "message": "Đã cập nhật video quảng bá.",
            "data": PromoVideoSerializer(updated, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)
        video = get_object_or_404(ProviderVideo, pk=pk)
        video.delete()
        return Response({"status": "success", "message": "Đã xóa video quảng bá."}, status=status.HTTP_200_OK)


class AdminPromoVideoModerateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)
        video = get_object_or_404(ProviderVideo, pk=pk)
        action = (request.data.get('action') or '').strip().lower()
        reason = (request.data.get('rejection_reason') or '').strip()

        if action not in ['approve', 'reject']:
            return Response({"status": "error", "message": "Hành động không hợp lệ."}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        if action == 'approve':
            video.status = VideoStatusEnum.PUBLISHED
            video.rejection_reason = ''
            video.reviewed_by = request.user
            video.reviewed_at = now
            video.save(update_fields=['status', 'rejection_reason', 'reviewed_by', 'reviewed_at'])
            msg = "Đã phê duyệt và xuất bản video quảng bá."
            notif_title = f"Video '{video.title}' đã được xuất bản"
            notif_content = "Quản trị viên đã phê duyệt video quảng bá của bạn trên Vietual."
        else:
            if not reason:
                return Response({"status": "error", "message": "Vui lòng nhập lý do từ chối video."}, status=status.HTTP_400_BAD_REQUEST)
            video.status = VideoStatusEnum.REJECTED
            video.rejection_reason = reason
            video.reviewed_by = request.user
            video.reviewed_at = now
            video.save(update_fields=['status', 'rejection_reason', 'reviewed_by', 'reviewed_at'])
            msg = "Đã từ chối video quảng bá."
            notif_title = f"Video '{video.title}' bị từ chối"
            notif_content = f"Video quảng bá của bạn chưa được duyệt. Lý do: {reason}"

        recipient = video.author or (video.provider.user if video.provider else None)
        if recipient and getattr(recipient, 'role', '') == 'provider':
            try:
                Notification.objects.create(
                    user=recipient,
                    type=NotificationType.SYSTEM_ALERT,
                    title=notif_title,
                    content=notif_content,
                    action_url="/provider/dashboard",
                    scheduled_at=now,
                    sent_at=now,
                )
            except Exception:
                pass

        return Response({
            "status": "success",
            "message": msg,
            "data": PromoVideoSerializer(video, context={'request': request}).data,
        }, status=status.HTTP_200_OK)
