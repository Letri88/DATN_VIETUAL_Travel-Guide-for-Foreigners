from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from apps.users.models import ProviderServiceCategory, ProviderProfile, VerificationStatusEnum, ServiceCategoryEnum
from .serializers import ProviderCategoryAdminSerializer, ProviderCategoryUpdateSerializer
from .permissions import IsAdmin

class ProviderVerificationListView(APIView):
    """
    GET /api/admin/provider-verifications/
    
    Lấy danh sách các yêu cầu xác minh ProviderServiceCategory đang ở trạng thái 'pending'.
    Kèm thông tin Provider liên quan (business_name, verification_document, bank_code, bank_account_no, bank_account_holder).
    
    Query Params:
      - category: Lọc theo danh mục (tour/house/vehicle/sim/job)
      - provider_id: Lọc theo ID của Provider
    
    Sắp xếp: requested_at tăng dần (ưu tiên xử lý yêu cầu nộp sớm hơn trước).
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
    
    Xem chi tiết hồ sơ Provider gồm thông tin chung (doanh nghiệp, giấy tờ, ngân hàng)
    và TOÀN BỘ lịch sử danh sách category của Provider đó kèm trạng thái từng category
    (pending/approved/rejected). 
    
    Đặc biệt, nếu Provider từng bị rejected một category rồi nộp lại yêu cầu mới, 
    view này trả về cả bản ghi rejected cũ lẫn bản ghi pending mới để Admin nắm toàn bộ lịch sử.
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
    
    Quy tắc nghiệp vụ cốt lõi:
    MỌI HÀNH ĐỘNG DUYỆT LUÔN GẮN VỚI CẶP (provider_id, category).
    HOÀN TOÀN KHÔNG CÓ ENDPOINT NÀO DUYỆT 'CẢ PROVIDER' TRONG 1 LẦN GỌI.
    
    Việc duyệt được thực hiện theo TỪNG category độc lập, đúng theo thiết kế chức năng #16/#34:
    - Khi Admin duyệt hoặc từ chối category này, KHÔNG ảnh hưởng đến các category khác của Provider.
    - Validate category trong URL phải khớp với bản ghi ProviderServiceCategory đang ở trạng thái 'pending'.
    - Nếu bản ghi đã được xử lý trước đó (approved/rejected), trả về mã lỗi 409 Conflict nhằm tránh Admin duyệt trùng
      hoặc 2 Admin cùng xử lý đồng thời.
    - Nếu status='rejected', trường 'rejection_reason' bắt buộc phải có nội dung (không chấp nhận rỗng), trả 400 nếu thiếu.
    - Sau khi 'approved', Provider có thể ngay lập tức đăng dịch vụ thuộc category này (permission IsApprovedForCategory sẽ cho phép).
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
                    "message": f"Yêu cầu cho danh mục '{category}' hiện đang ở trạng thái '{existing.status}'. Bản ghi đã được xử lý trước đó hoặc bởi Admin khác."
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
