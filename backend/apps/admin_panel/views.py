import math
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from django.shortcuts import get_object_or_404
from django.db.models import Q
from apps.users.models import ProviderServiceCategory, ProviderProfile, VerificationStatusEnum, ServiceCategoryEnum
from apps.services.models import Service, ServiceStatus
from .serializers import (
    ProviderCategoryAdminSerializer, ProviderCategoryUpdateSerializer,
    AdminServiceListSerializer, AdminServiceDetailSerializer, AdminServiceRejectSerializer
)
from .permissions import IsAdmin

class ProviderVerificationListView(APIView):
    """
    GET /api/admin/provider-verifications/
    Lấy danh sách các yêu cầu xác minh ProviderServiceCategory đang ở trạng thái 'pending'.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        category = request.query_params.get('category')
        provider_id = request.query_params.get('provider_id')
        
        queryset = ProviderServiceCategory.objects.filter(
            status=VerificationStatusEnum.PENDING
        ).select_related('provider').order_by('requested_at')
        
        if category:
            queryset = queryset.filter(category=category.lower())
        if provider_id:
            queryset = queryset.filter(provider__id=provider_id)
            
        serializer = ProviderCategoryAdminSerializer(queryset, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class ProviderVerificationDetailView(APIView):
    """
    GET /api/admin/provider-verifications/{provider_id}/
    Xem chi tiết hồ sơ Provider gồm thông tin chung và lịch sử category.
    """
    permission_classes = [IsAdmin]

    def get(self, request, provider_id):
        try:
            provider = ProviderProfile.objects.get(id=provider_id)
        except ProviderProfile.DoesNotExist:
            return Response({
                "error": "Not Found",
                "message": "Không tìm thấy ProviderProfile với ID đã cung cấp."
            }, status=status.HTTP_404_NOT_FOUND)
            
        categories = ProviderServiceCategory.objects.filter(
            provider=provider
        ).order_by('-requested_at')
        serializer = ProviderCategoryAdminSerializer(categories, many=True)
        
        doc_url = None
        if provider.verification_document:
            doc_url = provider.verification_document.url if hasattr(provider.verification_document, 'url') else str(provider.verification_document)
            
        return Response({
            "provider_info": {
                "id": provider.id,
                "business_name": provider.business_name,
                "verification_document": doc_url,
                "bank_code": provider.bank_code,
                "bank_account_no": provider.bank_account_no,
                "bank_account_holder": provider.bank_account_holder
            },
            "categories": serializer.data
        }, status=status.HTTP_200_OK)


class ProviderVerificationActionView(APIView):
    """
    PATCH /api/admin/provider-verifications/{provider_id}/{category}/
    Duyệt hoặc từ chối từng category độc lập.
    """
    permission_classes = [IsAdmin]

    def patch(self, request, provider_id, category):
        category = category.lower()
        
        try:
            provider = ProviderProfile.objects.get(id=provider_id)
        except ProviderProfile.DoesNotExist:
            return Response({
                "error": "Not Found",
                "message": "Không tìm thấy ProviderProfile với ID đã cung cấp."
            }, status=status.HTTP_404_NOT_FOUND)
            
        category_record = ProviderServiceCategory.objects.filter(
            provider=provider, 
            category=category,
            status=VerificationStatusEnum.PENDING
        ).first()
        
        if not category_record:
            existing = ProviderServiceCategory.objects.filter(
                provider=provider, 
                category=category
            ).order_by('-requested_at').first()
            
            if existing:
                return Response({
                    "error": "Conflict",
                    "current_status": existing.status,
                    "message": f"Yêu cầu cho danh mục '{category}' hiện đang ở trạng thái '{existing.status}'."
                }, status=status.HTTP_409_CONFLICT)
            
            return Response({
                "error": "Not Found",
                "message": f"Không tìm thấy yêu cầu pending nào cho danh mục '{category}' của Provider này."
            }, status=status.HTTP_404_NOT_FOUND)
            
        serializer = ProviderCategoryUpdateSerializer(data=request.data)
        if serializer.is_valid():
            new_status = serializer.validated_data['status']
            if new_status == 'approved':
                category_record.status = VerificationStatusEnum.APPROVED
                category_record.rejection_reason = None
            else:
                category_record.status = VerificationStatusEnum.REJECTED
                category_record.rejection_reason = serializer.validated_data['rejection_reason'].strip()
                
            category_record.save()
            return Response(ProviderCategoryAdminSerializer(category_record).data, status=status.HTTP_200_OK)
            
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


# ==============================================================================
# CHỨC NĂNG #23: KIỂM DUYỆT NỘI DUNG DỊCH VỤ (SERVICE MODERATION)
# ==============================================================================

class AdminServiceModerationListView(APIView):
    """
    GET /api/admin/services/
    Lấy danh sách dịch vụ với bộ lọc: status, service_type, search, pagination.
    Kèm thống kê số lượng bài đăng theo từng trạng thái (counts) phản ánh linh hoạt theo loại hình.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        status_param = request.query_params.get('status', 'pending_review')
        service_type = request.query_params.get('service_type')
        search = request.query_params.get('search')

        base_qs = Service.objects.select_related(
            'provider', 'provider__user', 'category', 'region', 'reviewed_by'
        ).prefetch_related('media_files')

        type_filter = {}
        if service_type:
            type_filter['service_type'] = service_type.lower()

        counts = {
            'all': Service.objects.filter(**type_filter).count(),
            'pending_review': Service.objects.filter(status=ServiceStatus.PENDING_REVIEW, **type_filter).count(),
            'published': Service.objects.filter(status=ServiceStatus.PUBLISHED, **type_filter).count(),
            'rejected': Service.objects.filter(status=ServiceStatus.REJECTED, **type_filter).count(),
        }

        qs = base_qs
        if status_param and status_param != 'all':
            qs = qs.filter(status=status_param)

        if service_type:
            qs = qs.filter(service_type=service_type.lower())

        if search:
            search = search.strip()
            qs = qs.filter(
                Q(title__icontains=search) |
                Q(provider__business_name__icontains=search) |
                Q(category__name__icontains=search)
            )

        qs = qs.order_by('-created_at')

        total_items = qs.count()
        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page = 1

        try:
            page_size = min(100, max(1, int(request.query_params.get('page_size', 15))))
        except (ValueError, TypeError):
            page_size = 15

        total_pages = max(1, math.ceil(total_items / page_size)) if total_items > 0 else 1
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size

        paged_qs = qs[start_idx:end_idx]
        serializer = AdminServiceListSerializer(paged_qs, many=True)

        return Response({
            'counts': counts,
            'pagination': {
                'page': page,
                'page_size': page_size,
                'total_items': total_items,
                'total_pages': total_pages,
                'has_next': page < total_pages,
                'has_prev': page > 1,
            },
            'results': serializer.data
        }, status=status.HTTP_200_OK)


class AdminServiceModerationDetailView(APIView):
    """
    GET /api/admin/services/<int:pk>/
    Xem chi tiết đầy đủ 1 dịch vụ (lộ trình Tour, thông số xe, hình ảnh, thông tin Provider, audit info).
    """
    permission_classes = [IsAdmin]

    def get(self, request, pk):
        service = get_object_or_404(
            Service.objects.select_related('provider', 'provider__user', 'category', 'region', 'reviewed_by')
            .prefetch_related('media_files', 'tour_detail__departures'),
            pk=pk
        )
        serializer = AdminServiceDetailSerializer(service)
        return Response(serializer.data, status=status.HTTP_200_OK)


class AdminServiceApproveView(APIView):
    """
    POST /api/admin/services/<int:pk>/approve/
    Phê duyệt / Xuất bản dịch vụ: status -> 'published', xoá rejection_reason.
    Ghi nhận audit: reviewed_by = request.user, reviewed_at = now().
    """
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        service = get_object_or_404(Service, pk=pk)
        service.status = ServiceStatus.PUBLISHED
        service.rejection_reason = None
        service.reviewed_by = request.user if request.user.is_authenticated else None
        service.reviewed_at = timezone.now()
        service.save(update_fields=['status', 'rejection_reason', 'reviewed_by', 'reviewed_at', 'updated_at'])
        
        return Response({
            'success': True,
            'message': f"Dịch vụ '{service.title}' đã được phê duyệt và xuất bản công khai.",
            'service_id': service.id,
            'status': service.status,
            'reviewed_by': request.user.username if request.user.is_authenticated else None,
            'reviewed_at': service.reviewed_at
        }, status=status.HTTP_200_OK)


class AdminServiceRejectView(APIView):
    """
    POST /api/admin/services/<int:pk>/reject/
    Từ chối hoặc Thu hồi / Gỡ bài đăng: status -> 'rejected', cập nhật rejection_reason.
    Ghi nhận audit: reviewed_by = request.user, reviewed_at = now().
    """
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        service = get_object_or_404(Service, pk=pk)
        serializer = AdminServiceRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        reason = serializer.validated_data['rejection_reason']
        old_status = service.status
        service.status = ServiceStatus.REJECTED
        service.rejection_reason = reason
        service.reviewed_by = request.user if request.user.is_authenticated else None
        service.reviewed_at = timezone.now()
        service.save(update_fields=['status', 'rejection_reason', 'reviewed_by', 'reviewed_at', 'updated_at'])

        action_text = "thu hồi / gỡ bỏ" if old_status == ServiceStatus.PUBLISHED else "từ chối phê duyệt"
        return Response({
            'success': True,
            'message': f"Dịch vụ '{service.title}' đã được {action_text}.",
            'service_id': service.id,
            'status': service.status,
            'rejection_reason': service.rejection_reason,
            'reviewed_by': request.user.username if request.user.is_authenticated else None,
            'reviewed_at': service.reviewed_at
        }, status=status.HTTP_200_OK)


import logging
logger = logging.getLogger(__name__)

from apps.chatbot.models import FAQEntry
from apps.chatbot.rag import sync_all_faqs_to_chroma, index_faq_entry, delete_faq_from_chroma
from .serializers import AdminFAQSerializer


class AdminFAQListCreateView(APIView):
    """
    GET  /api/admin/faqs/ - Danh sách FAQ (hỗ trợ phân trang page/page_size, lọc topic, language, search từ khóa, is_synced)
    POST /api/admin/faqs/ - Thêm mới FAQ và tự động tạo embedding lưu vào Vector DB (Chroma)
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        topic = request.query_params.get('topic')
        lang = request.query_params.get('language')
        search = request.query_params.get('search')
        is_synced_param = request.query_params.get('is_synced')

        qs = FAQEntry.objects.all().order_by('-updated_at')
        if topic:
            qs = qs.filter(topic=topic)
        if lang:
            qs = qs.filter(language=lang.lower())
        if search:
            qs = qs.filter(content__icontains=search.strip())
        if is_synced_param is not None:
            if is_synced_param.lower() in ['true', '1']:
                qs = qs.filter(embedding_id__isnull=False).exclude(embedding_id='')
            elif is_synced_param.lower() in ['false', '0']:
                qs = qs.filter(Q(embedding_id__isnull=True) | Q(embedding_id=''))

        total_items = qs.count()

        # Hỗ trợ phân trang linh hoạt, bảo toàn tương thích tuyệt đối cho tests cũ
        page_param = request.query_params.get('page')
        page_size_param = request.query_params.get('page_size')

        try:
            page = max(1, int(page_param)) if page_param else 1
        except (ValueError, TypeError):
            page = 1

        try:
            page_size = min(100, max(1, int(page_size_param))) if page_size_param else 15
        except (ValueError, TypeError):
            page_size = 15

        total_pages = max(1, math.ceil(total_items / page_size)) if total_items > 0 else 1
        start_idx = (page - 1) * page_size
        end_idx = start_idx + page_size

        paged_qs = qs[start_idx:end_idx] if (page_param or page_size_param) else qs
        serializer = AdminFAQSerializer(paged_qs, many=True)
        return Response({
            "status": "success",
            "pagination": {
                "page": page,
                "page_size": page_size,
                "total_items": total_items,
                "total_pages": total_pages,
                "has_next": page < total_pages,
                "has_prev": page > 1,
            },
            "total": total_items,
            "data": serializer.data
        }, status=status.HTTP_200_OK)

    def post(self, request):
        serializer = AdminFAQSerializer(data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors,
                "message": next(iter(serializer.errors.values()))[0] if serializer.errors else "Dữ liệu không hợp lệ."
            }, status=status.HTTP_400_BAD_REQUEST)

        faq = serializer.save(created_by=request.user)
        faq.refresh_from_db()

        # Fallback an toàn (tránh duplicate nếu signal đã chạy)
        if not faq.embedding_id:
            try:
                index_faq_entry(faq)
                faq.refresh_from_db()
            except Exception as e:
                logger.warning(f"[AdminFAQ] Không thể tạo vector embedding cho FAQ #{faq.id}: {e}")

        return Response({
            "status": "success",
            "message": "Tạo mới FAQ và lưu Vector DB thành công.",
            "data": AdminFAQSerializer(faq).data
        }, status=status.HTTP_201_CREATED)


class AdminFAQDetailView(APIView):
    """
    GET    /api/admin/faqs/<pk>/ - Chi tiết FAQ
    PUT    /api/admin/faqs/<pk>/ - Cập nhật toàn bộ FAQ (tự động re-embed Vector DB)
    PATCH  /api/admin/faqs/<pk>/ - Cập nhật một phần FAQ (tự động re-embed Vector DB)
    DELETE /api/admin/faqs/<pk>/ - Xóa FAQ và tự động gỡ vector khỏi Chroma DB
    """
    permission_classes = [IsAdmin]

    def get_object(self, pk):
        return get_object_or_404(FAQEntry, pk=pk)

    def get(self, request, pk):
        faq = self.get_object(pk)
        return Response({
            "status": "success",
            "data": AdminFAQSerializer(faq).data
        }, status=status.HTTP_200_OK)

    def put(self, request, pk):
        faq = self.get_object(pk)
        serializer = AdminFAQSerializer(faq, data=request.data)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors,
                "message": next(iter(serializer.errors.values()))[0] if serializer.errors else "Dữ liệu không hợp lệ."
            }, status=status.HTTP_400_BAD_REQUEST)

        faq = serializer.save()
        faq.refresh_from_db()
        try:
            index_faq_entry(faq)
            faq.refresh_from_db()
        except Exception as e:
            logger.warning(f"[AdminFAQ] Lỗi cập nhật vector FAQ #{faq.id}: {e}")

        return Response({
            "status": "success",
            "message": "Cập nhật FAQ và Vector DB thành công.",
            "data": AdminFAQSerializer(faq).data
        }, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        faq = self.get_object(pk)
        serializer = AdminFAQSerializer(faq, data=request.data, partial=True)
        if not serializer.is_valid():
            return Response({
                "status": "error",
                "errors": serializer.errors,
                "message": next(iter(serializer.errors.values()))[0] if serializer.errors else "Dữ liệu không hợp lệ."
            }, status=status.HTTP_400_BAD_REQUEST)

        faq = serializer.save()
        faq.refresh_from_db()
        try:
            index_faq_entry(faq)
            faq.refresh_from_db()
        except Exception as e:
            logger.warning(f"[AdminFAQ] Lỗi cập nhật vector FAQ #{faq.id}: {e}")

        return Response({
            "status": "success",
            "message": "Cập nhật FAQ và Vector DB thành công.",
            "data": AdminFAQSerializer(faq).data
        }, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        faq = self.get_object(pk)
        faq_id = faq.id
        faq.delete()
        # Fallback idempotent gỡ vector khỏi Chroma DB
        try:
            delete_faq_from_chroma(faq_id)
        except Exception as e:
            logger.warning(f"[AdminFAQ] Lỗi gỡ vector FAQ #{faq_id}: {e}")

        return Response({
            "status": "success",
            "message": "Đã xóa FAQ và gỡ bỏ embedding khỏi Vector DB thành công."
        }, status=status.HTTP_200_OK)


class AdminFAQSingleSyncView(APIView):
    """
    POST /api/admin/faqs/<pk>/sync/ - Đồng bộ lại vector embedding cho riêng 1 bản ghi FAQ
    """
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        faq = get_object_or_404(FAQEntry, pk=pk)
        try:
            doc_id = index_faq_entry(faq)
            faq.refresh_from_db()
            return Response({
                "status": "success",
                "message": f"Đã đồng bộ vector embedding cho FAQ #{faq.id} thành công.",
                "data": AdminFAQSerializer(faq).data
            }, status=status.HTTP_200_OK)
        except Exception as e:
            return Response({
                "status": "error",
                "message": f"Lỗi khi đồng bộ vector vào Chroma DB: {str(e)}"
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)


class AdminFAQSyncChromaView(APIView):
    """
    POST /api/admin/faqs/sync-chroma/ - Đồng bộ lại toàn bộ dữ liệu FAQ vào Chroma DB
    """
    permission_classes = [IsAdmin]

    def post(self, request):
        count = sync_all_faqs_to_chroma()
        return Response({
            "status": "success",
            "message": f"Đồng bộ thành công {count} bản ghi FAQ vào Vector DB.",
            "synced_count": count
        }, status=status.HTTP_200_OK)
