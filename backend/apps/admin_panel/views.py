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
    Lấy danh sách các yêu cầu xác minh ProviderServiceCategory.
    Hỗ trợ query params:
      - status: 'pending', 'approved', 'rejected', 'all' (mặc định 'all' để xem toàn bộ danh sách đối tác)
      - category: lọc theo chuyên mục
      - provider_id: lọc theo id provider
      - search: tìm kiếm theo tên doanh nghiệp, email, sđt, username
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        category = request.query_params.get('category')
        provider_id = request.query_params.get('provider_id')
        status_filter = request.query_params.get('status', 'all').lower()
        search_query = request.query_params.get('search', '').strip()
        
        queryset = ProviderServiceCategory.objects.select_related('provider', 'provider__user').order_by('-requested_at')
        
        if status_filter and status_filter != 'all':
            queryset = queryset.filter(status=status_filter)
            
        if category:
            queryset = queryset.filter(category=category.lower())
        if provider_id:
            queryset = queryset.filter(provider__id=provider_id)
        if search_query:
            queryset = queryset.filter(
                Q(provider__business_name__icontains=search_query) |
                Q(provider__user__email__icontains=search_query) |
                Q(provider__user__phone__icontains=search_query) |
                Q(provider__user__username__icontains=search_query)
            )
            
        serializer = ProviderCategoryAdminSerializer(queryset, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)


class ProviderVerificationDetailView(APIView):
    """
    GET /api/admin/provider-verifications/{provider_id}/
    Xem chi tiết hồ sơ Provider gồm thông tin chung, giấy phép kinh doanh và lịch sử category.
    """
    permission_classes = [IsAdmin]

    def get(self, request, provider_id):
        try:
            provider = ProviderProfile.objects.select_related('user').get(id=provider_id)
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
                "bank_account_holder": provider.bank_account_holder,
                "email": getattr(provider.user, 'email', ''),
                "phone": getattr(provider.user, 'phone', ''),
                "username": getattr(provider.user, 'username', ''),
                "is_active": getattr(provider.user, 'is_active', True),
                "created_at": getattr(provider.user, 'date_joined', None)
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


# ==========================================
# VIEWS RAT SOAT LOG CHATBOT (CHUC NANG #28)
# ==========================================
from apps.chatbot.models import ChatMessage, Conversation
from .serializers import (
    AdminChatMessageReviewSerializer,
    AdminConversationContextMessageSerializer,
    AdminCreateFAQFromMessageSerializer,
    AdminBulkResolveReviewSerializer
)


class AdminChatbotReviewListView(APIView):
    """
    GET /api/admin/chatbot-reviews/
    Lay danh sach cac tin nhan ChatMessage co cờ needs_review (mac dinh la True).
    Ho tro loc theo needs_review (true/false/all), search, date_from, date_to va phan trang.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        needs_review_param = request.query_params.get('needs_review', 'true').strip().lower()
        search = request.query_params.get('search', '').strip()
        legal_topic = request.query_params.get('legal_topic', '').strip().lower()
        date_from = request.query_params.get('date_from', '').strip()
        date_to = request.query_params.get('date_to', '').strip()

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page = 1

        try:
            page_size = min(max(1, int(request.query_params.get('page_size', 15))), 100)
        except (ValueError, TypeError):
            page_size = 15

        # Chi xet tin nhan phan hoi cua assistant
        queryset = ChatMessage.objects.filter(role='assistant').select_related('conversation__user')

        if needs_review_param == 'true':
            queryset = queryset.filter(needs_review=True)
        elif needs_review_param == 'false':
            queryset = queryset.filter(needs_review=False)
        # 'all' -> khong loc theo needs_review

        # Loc theo phan loai Tag (Ca 3 cum: Phap luat, Dich vu, Khac)
        if legal_topic in ('visa', 'tam_tru', 'luat_doisong', 'nhathue', 'xe', 'tour', 'sim', 'vieclam', 'khac'):
            if legal_topic == 'visa':
                keywords = ['visa', 'thị thực', 'thi thuc', 'nhập cảnh', 'nhap canh', 'xuất cảnh', 'xuat canh', 'hộ chiếu', 'ho chieu', 'passport', 'e-visa', 'evisa', 'gia hạn', 'gia han']
            elif legal_topic == 'tam_tru':
                keywords = ['tạm trú', 'tam tru', 'thường trú', 'thuong tru', 'cư trú', 'cu tru', 'khai báo', 'khai bao', 'residence', 'temporary residence', 'sổ tạm trú', 'so tam tru', 'ct07', 'ct08']
            elif legal_topic == 'luat_doisong':
                keywords = [
                    'lái xe', 'lai xe', 'điều khiển', 'dieu khien', 'tham gia giao thông',
                    'bằng lái', 'bang lai', 'giấy phép lái xe', 'giay phep lai xe',
                    'bằng quốc tế', 'bang quoc te', 'idp', 'luật giao thông', 'luat giao thong',
                    'luật lái xe', 'luat lai xe', 'đổi bằng', 'doi bang',
                    'nồng độ cồn', 'mũ bảo hiểm', 'vi phạm giao thông', 'bị phạt',
                    'ngân hàng', 'ngan hang', 'mở tài khoản', 'mo tai khoan',
                    'giấy phép lao động', 'giay phep lao dong', 'work permit',
                    'driving license', 'driver license', 'traffic law'
                ]
            elif legal_topic == 'nhathue':
                keywords = [
                    'thuê nhà', 'thue nha', 'nhà thuê', 'nha thue', 'phòng trọ', 'phong tro',
                    'không biết thuê', 'khong biet thue', 'thuê phòng ở đâu', 'thuê nhà ở đâu',
                    'ở đâu cho thuê', 'chỗ nào cho thuê', 'chỗ ở', 'nơi ở',
                    'căn hộ', 'can ho', 'chung cư', 'chung cu', 'tìm nhà', 'tim nha', 'tìm phòng',
                    'apartment', 'house for rent', 'room for rent', 'where to rent'
                ]
            elif legal_topic == 'xe':
                keywords = [
                    'thuê xe', 'thue xe', 'mướn xe', 'muon xe',
                    'thuê xe máy', 'thue xe may', 'thuê ô tô', 'thue o to',
                    'thuê xe ga', 'thuê xe số', 'đặt xe', 'dat xe', 'giá thuê xe',
                    'motorbike rental', 'scooter rental', 'car rental', 'rent a car', 'rent a bike'
                ]
            elif legal_topic == 'tour':
                keywords = [
                    'tour', 'du lịch', 'du lich', 'tham quan', 'đi chơi', 'di choi',
                    'thiên nhiên', 'thien nhien', 'ngắm cảnh', 'ngam canh',
                    'check-in', 'check in', 'khám phá', 'kham pha',
                    'bà nà', 'sơn trà', 'hội an', 'ngũ hành sơn',
                    'travel', 'trip', 'sightseeing', 'nature', 'places to visit'
                ]
            elif legal_topic == 'sim':
                keywords = ['sim', 'esim', '4g', '5g', 'gói cước', 'goi cuoc', 'viễn thông', 'viettel', 'data sim']
            elif legal_topic == 'vieclam':
                keywords = ['việc làm', 'viec lam', 'tìm việc', 'tim viec', 'tuyển dụng', 'job', 'work in vietnam']
            else:
                keywords = []

            if keywords:
                q_topic = Q()
                for kw in keywords:
                    q_topic |= Q(content__icontains=kw)
                conv_ids_with_topic = ChatMessage.objects.filter(role='user').filter(q_topic).values_list('conversation_id', flat=True)
                queryset = queryset.filter(conversation_id__in=conv_ids_with_topic)

        if search:
            # Tim kiem trong noi dung phan hoi cua bot hoac noi dung cau hoi user trong cung phien chat
            conv_ids_with_user_match = ChatMessage.objects.filter(
                role='user',
                content__icontains=search
            ).values_list('conversation_id', flat=True)
            queryset = queryset.filter(
                Q(content__icontains=search) | Q(conversation_id__in=conv_ids_with_user_match)
            )

        if date_from:
            try:
                queryset = queryset.filter(created_at__date__gte=date_from)
            except Exception:
                pass

        if date_to:
            try:
                queryset = queryset.filter(created_at__date__lte=date_to)
            except Exception:
                pass

        queryset = queryset.order_by('-created_at')

        total_count = queryset.count()
        total_pages = math.ceil(total_count / page_size) if total_count > 0 else 1

        start = (page - 1) * page_size
        end = start + page_size
        page_items = queryset[start:end]

        serializer = AdminChatMessageReviewSerializer(page_items, many=True)

        return Response({
            "count": total_count,
            "total_pages": total_pages,
            "current_page": page,
            "page_size": page_size,
            "results": serializer.data
        }, status=status.HTTP_200_OK)


class AdminChatbotReviewStatsView(APIView):
    """
    GET /api/admin/chatbot-reviews/stats/
    Thong ke tong so cau hoi can ra soat, da xu ly va tong so luot can ho tro.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        unresolved = ChatMessage.objects.filter(role='assistant', needs_review=True).count()
        resolved = ChatMessage.objects.filter(role='assistant', needs_review=False).count()
        total = unresolved + resolved

        return Response({
            "total_unresolved": unresolved,
            "total_resolved": resolved,
            "total_messages": total
        }, status=status.HTTP_200_OK)


class AdminChatbotReviewContextView(APIView):
    """
    GET /api/admin/chatbot-reviews/<pk>/context/
    Xem toan bo chuoi tin nhan trong phien hoi thoai cua tin nhan duoc chon.
    """
    permission_classes = [IsAdmin]

    def get(self, request, pk):
        message = get_object_or_404(ChatMessage, pk=pk)
        conversation = message.conversation
        all_messages = conversation.messages.all().order_by('created_at')

        serializer = AdminConversationContextMessageSerializer(all_messages, many=True)
        user = conversation.user

        return Response({
            "target_message_id": message.id,
            "conversation": {
                "id": conversation.id,
                "summary": conversation.summary,
                "created_at": conversation.created_at,
                "user": {
                    "id": user.id,
                    "username": user.username,
                    "email": user.email,
                    "full_name": user.get_full_name() or user.username,
                    "role": getattr(user, 'role', None)
                }
            },
            "messages": serializer.data
        }, status=status.HTTP_200_OK)


class AdminChatbotReviewResolveView(APIView):
    """
    POST /api/admin/chatbot-reviews/<pk>/resolve/
    Danh dau mot tin nhan la da ra soat (needs_review = False).
    """
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        message = get_object_or_404(ChatMessage, pk=pk)
        message.needs_review = False
        message.save(update_fields=['needs_review'])

        return Response({
            "status": "success",
            "message": f"Da danh dau tin nhan #{message.id} la da xu ly / ra soat.",
            "data": AdminChatMessageReviewSerializer(message).data
        }, status=status.HTTP_200_OK)


class AdminChatbotReviewBulkResolveView(APIView):
    """
    POST /api/admin/chatbot-reviews/bulk-resolve/
    Danh dau hang loat tin nhan la da ra soat (needs_review = False).
    """
    permission_classes = [IsAdmin]

    def post(self, request):
        serializer = AdminBulkResolveReviewSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        message_ids = serializer.validated_data['message_ids']
        affected = ChatMessage.objects.filter(id__in=message_ids, needs_review=True).update(needs_review=False)

        return Response({
            "status": "success",
            "message": f"Da danh dau {affected} tin nhan la da xu ly.",
            "affected_count": affected
        }, status=status.HTTP_200_OK)


class AdminChatbotReviewCreateFAQView(APIView):
    """
    POST /api/admin/chatbot-reviews/<pk>/create-faq/
    Tao nhanh mot muc FAQEntry tu tin nhan chua duoc tra loi cua chatbot.
    Tu dong danh dau tin nhan do la needs_review = False va dong bo vector vao Chroma DB.
    """
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        message = get_object_or_404(ChatMessage, pk=pk)
        serializer = AdminCreateFAQFromMessageSerializer(data=request.data)
        if not serializer.is_valid():
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

        validated = serializer.validated_data
        faq = FAQEntry.objects.create(
            topic=validated['topic'],
            language=validated['language'],
            content=validated['content'],
            created_by=request.user
        )

        # Dong bo hoa vector vao Chroma DB
        try:
            doc_id = index_faq_entry(faq)
            faq.refresh_from_db()
        except Exception as e:
            pass

        # Danh dau tin nhan da xu ly
        message.needs_review = False
        message.save(update_fields=['needs_review'])

        return Response({
            "status": "success",
            "message": f"Da tao FAQ #{faq.id} va danh dau giai quyet tin nhan #{message.id} thanh cong.",
            "faq": AdminFAQSerializer(faq).data,
            "message_id": message.id
        }, status=status.HTTP_201_CREATED)
