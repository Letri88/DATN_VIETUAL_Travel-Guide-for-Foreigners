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
    Lấy danh sách dịch vụ với bộ lọc: status, service_type, search.
    Kèm thống kê số lượng bài đăng theo từng trạng thái (counts).
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        status_param = request.query_params.get('status', 'pending_review')
        service_type = request.query_params.get('service_type')
        search = request.query_params.get('search')

        base_qs = Service.objects.select_related(
            'provider', 'provider__user', 'category', 'region'
        ).prefetch_related('media_files')

        counts = {
            'all': Service.objects.count(),
            'pending_review': Service.objects.filter(status=ServiceStatus.PENDING_REVIEW).count(),
            'published': Service.objects.filter(status=ServiceStatus.PUBLISHED).count(),
            'rejected': Service.objects.filter(status=ServiceStatus.REJECTED).count(),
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

        serializer = AdminServiceListSerializer(qs, many=True)
        return Response({
            'counts': counts,
            'results': serializer.data
        }, status=status.HTTP_200_OK)


class AdminServiceModerationDetailView(APIView):
    """
    GET /api/admin/services/<int:pk>/
    Xem chi tiết đầy đủ 1 dịch vụ (lộ trình Tour, thông số xe, hình ảnh, thông tin Provider).
    """
    permission_classes = [IsAdmin]

    def get(self, request, pk):
        service = get_object_or_404(
            Service.objects.select_related('provider', 'provider__user', 'category', 'region')
            .prefetch_related('media_files', 'tour_detail__departures'),
            pk=pk
        )
        serializer = AdminServiceDetailSerializer(service)
        return Response(serializer.data, status=status.HTTP_200_OK)


class AdminServiceApproveView(APIView):
    """
    POST /api/admin/services/<int:pk>/approve/
    Phê duyệt dịch vụ: status -> 'published', xoá rejection_reason.
    """
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        service = get_object_or_404(Service, pk=pk)
        service.status = ServiceStatus.PUBLISHED
        service.rejection_reason = None
        service.save(update_fields=['status', 'rejection_reason', 'updated_at'])
        
        return Response({
            'success': True,
            'message': f"Dịch vụ '{service.title}' đã được phê duyệt và xuất bản công khai.",
            'service_id': service.id,
            'status': service.status
        }, status=status.HTTP_200_OK)


class AdminServiceRejectView(APIView):
    """
    POST /api/admin/services/<int:pk>/reject/
    Từ chối dịch vụ: status -> 'rejected', cập nhật rejection_reason.
    Bắt buộc lý do từ chối tối thiểu 5 ký tự.
    """
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        service = get_object_or_404(Service, pk=pk)
        serializer = AdminServiceRejectSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        reason = serializer.validated_data['rejection_reason']
        service.status = ServiceStatus.REJECTED
        service.rejection_reason = reason
        service.save(update_fields=['status', 'rejection_reason', 'updated_at'])
        
        return Response({
            'success': True,
            'message': f"Dịch vụ '{service.title}' đã bị từ chối phê duyệt.",
            'service_id': service.id,
            'status': service.status,
            'rejection_reason': service.rejection_reason
        }, status=status.HTTP_200_OK)
