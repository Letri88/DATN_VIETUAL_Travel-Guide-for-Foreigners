"""
API Danh sách Yêu thích (Wishlist / Saved) cho Khách hàng:
- GET    /api/wishlist/         : Lấy danh sách dịch vụ & địa điểm ẩm thực đã lưu (+ danh sách ID nhanh)
- POST   /api/wishlist/toggle/  : Lưu nhanh hoặc bỏ lưu 1 Service / FoodSpot
- DELETE /api/wishlist/<id>/    : Xóa 1 mục khỏi danh sách yêu thích
"""
from django.db import transaction
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.handbook.models import FoodSpot
from apps.interactions.models import WishlistItem, WishlistItemType
from apps.services.models import Service, ServiceStatus


def _build_media_url(raw_url, request):
    if not raw_url:
        return None
    if str(raw_url).startswith(('http://', 'https://')):
        return str(raw_url)
    if request:
        return request.build_absolute_uri(str(raw_url))
    return str(raw_url)


def _serialize_wishlist_item(item: WishlistItem, request=None):
    if item.item_type == WishlistItemType.SERVICE and item.service:
        svc = item.service
        primary_img = None
        first_media = svc.media_files.order_by('order_index', 'id').first()
        if first_media:
            primary_img = _build_media_url(first_media.thumbnail_url or first_media.file_url, request)
        return {
            'id': item.id,
            'item_type': WishlistItemType.SERVICE,
            'item_id': svc.id,
            'service_type': svc.service_type,
            'title': svc.title,
            'subtitle': svc.provider.business_name if svc.provider_id else '',
            'region_name': svc.region.name if svc.region_id else '',
            'price': float(svc.price or 0),
            'thumbnail': primary_img,
            'detail_url': f'/services/{svc.id}',
            'created_at': item.created_at,
        }

    if item.item_type == WishlistItemType.FOOD_SPOT and item.food_spot:
        spot = item.food_spot
        thumb = None
        if spot.thumbnail:
            thumb = _build_media_url(spot.thumbnail.url, request)
        elif spot.thumbnail_url_ext:
            thumb = spot.thumbnail_url_ext
        maps_url = spot.google_maps_url or (
            f"https://www.google.com/maps/dir/?api=1&destination={spot.latitude},{spot.longitude}"
            if spot.latitude and spot.longitude
            else ''
        )
        return {
            'id': item.id,
            'item_type': WishlistItemType.FOOD_SPOT,
            'item_id': spot.id,
            'service_type': 'food_spot',
            'title': spot.name,
            'subtitle': spot.specialty_dish or spot.get_food_category_display(),
            'region_name': spot.city or '',
            'address': spot.address or '',
            'price_range': spot.price_range or '',
            'opening_hours': spot.opening_hours or '',
            'price': None,
            'thumbnail': thumb,
            'google_maps_url': maps_url,
            'detail_url': f'/food-map?cat={spot.food_category}',
            'created_at': item.created_at,
        }

    return None


class WishlistListView(APIView):
    """
    GET /api/wishlist/?type=all|tour|house|vehicle|sim|job|food_spot
    """
    permission_classes = [IsAuthenticated]

    def get(self, request):
        filter_type = (request.query_params.get('type') or 'all').strip().lower()
        qs = (
            WishlistItem.objects.filter(user=request.user)
            .select_related('service__region', 'service__provider', 'food_spot')
            .prefetch_related('service__media_files')
            .order_by('-created_at')
        )

        all_items = list(qs)
        saved_service_ids = [it.service_id for it in all_items if it.service_id]
        saved_food_spot_ids = [it.food_spot_id for it in all_items if it.food_spot_id]

        results = []
        for it in all_items:
            if filter_type == 'food_spot' and it.item_type != WishlistItemType.FOOD_SPOT:
                continue
            if filter_type in ('tour', 'house', 'vehicle', 'sim', 'job'):
                if it.item_type != WishlistItemType.SERVICE or not it.service or it.service.service_type != filter_type:
                    continue
            serialized = _serialize_wishlist_item(it, request=request)
            if serialized:
                results.append(serialized)

        return Response({
            'status': 'success',
            'total_count': len(all_items),
            'saved_service_ids': saved_service_ids,
            'saved_food_spot_ids': saved_food_spot_ids,
            'results': results,
        }, status=status.HTTP_200_OK)


class WishlistToggleView(APIView):
    """
    POST /api/wishlist/toggle/
    Body: { "item_type": "service" | "food_spot", "item_id": <int> }
    """
    permission_classes = [IsAuthenticated]

    @transaction.atomic
    def post(self, request):
        item_type = (request.data.get('item_type') or 'service').strip().lower()
        raw_id = request.data.get('item_id')
        try:
            item_id = int(raw_id)
        except (TypeError, ValueError):
            return Response(
                {'status': 'error', 'message': 'Thiếu hoặc sai định dạng item_id.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if item_type == WishlistItemType.SERVICE:
            svc = Service.objects.filter(pk=item_id, status=ServiceStatus.PUBLISHED).first()
            if not svc:
                return Response(
                    {'status': 'error', 'message': 'Dịch vụ không tồn tại hoặc chưa xuất bản.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            existing = WishlistItem.objects.filter(user=request.user, service=svc).first()
            if existing:
                existing.delete()
                saved = False
            else:
                WishlistItem.objects.create(
                    user=request.user,
                    item_type=WishlistItemType.SERVICE,
                    service=svc,
                )
                saved = True
        elif item_type == WishlistItemType.FOOD_SPOT:
            spot = FoodSpot.objects.filter(pk=item_id).first()
            if not spot:
                return Response(
                    {'status': 'error', 'message': 'Địa điểm ẩm thực không tồn tại.'},
                    status=status.HTTP_404_NOT_FOUND,
                )
            existing = WishlistItem.objects.filter(user=request.user, food_spot=spot).first()
            if existing:
                existing.delete()
                saved = False
            else:
                WishlistItem.objects.create(
                    user=request.user,
                    item_type=WishlistItemType.FOOD_SPOT,
                    food_spot=spot,
                )
                saved = True
        else:
            return Response(
                {'status': 'error', 'message': 'item_type phải là "service" hoặc "food_spot".'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        total_count = WishlistItem.objects.filter(user=request.user).count()
        return Response({
            'status': 'success',
            'saved': saved,
            'item_type': item_type,
            'item_id': item_id,
            'total_count': total_count,
        }, status=status.HTTP_200_OK)


class WishlistDeleteView(APIView):
    """
    DELETE /api/wishlist/<pk>/
    """
    permission_classes = [IsAuthenticated]

    def delete(self, request, pk):
        deleted, _ = WishlistItem.objects.filter(pk=pk, user=request.user).delete()
        if not deleted:
            return Response(
                {'status': 'error', 'message': 'Không tìm thấy mục yêu thích.'},
                status=status.HTTP_404_NOT_FOUND,
            )
        total_count = WishlistItem.objects.filter(user=request.user).count()
        return Response({
            'status': 'success',
            'deleted_id': pk,
            'total_count': total_count,
        }, status=status.HTTP_200_OK)
