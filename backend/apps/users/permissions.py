from rest_framework import permissions
from .models import UserRole, ProviderServiceCategory

class IsForeigner(permissions.BasePermission):
    """
    Chỉ cho phép người dùng có role='foreigner'.
    """
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == UserRole.FOREIGNER)

class IsProvider(permissions.BasePermission):
    """
    Chỉ cho phép người dùng có role='provider'.
    """
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == UserRole.PROVIDER)

class IsAdmin(permissions.BasePermission):
    """
    Chỉ cho phép người dùng có role='admin'.
    """
    def has_permission(self, request, view):
        return bool(request.user and request.user.is_authenticated and request.user.role == UserRole.ADMIN)


class IsOwnerProvider(permissions.BasePermission):
    """
    Object-level permission: Chỉ cho phép thao tác nếu object.provider.user == request.user.
    Admin được bypass tự động.
    """
    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
            
        if request.user.role == UserRole.ADMIN:
            return True
            
        # Kiểm tra qua relation, fallback an toàn nếu model không có provider attribute trực tiếp (tuỳ cấu trúc nested)
        # Theo yêu cầu: áp dụng cho Service, Booking, ContactRequest, ServiceMedia...
        # Giả sử obj luôn có thuộc tính `provider` hoặc có cách lấy `provider`
        # Trong TH nested như Booking -> obj.tour_departure.tour_detail.service.provider
        
        provider = getattr(obj, 'provider', None)
        if not provider:
            # Nếu obj không có trường provider, thử một số trường hợp nested
            if hasattr(obj, 'tour_departure') and obj.tour_departure:
                provider = obj.tour_departure.tour_detail.service.provider
            elif hasattr(obj, 'service') and obj.service:
                provider = obj.service.provider
        
        if not provider:
            return False
            
        return provider.user == request.user

class IsApprovedForCategory(permissions.BasePermission):
    """
    Object/Action-level permission: 
    Kiểm tra xem Provider hiện tại có được duyệt cho danh mục (category/service_type) của dịch vụ đang thao tác hay không.
    Admin được bypass tự động.

    LƯU Ý KIẾN TRÚC QUAN TRỌNG:
    Không tồn tại khái niệm "Provider được duyệt" ở mức tổng thể, chỉ có "category cụ thể của Provider này đã được duyệt".
    Mọi logic kiểm tra quyền sau này phải luôn gắn với 1 category cụ thể, không được rút gọn thành kiểm tra chung chung.
    """
    message = "Tài khoản của bạn chưa được duyệt cho loại hình dịch vụ này."
    
    def has_permission(self, request, view):
        if request.user and request.user.is_authenticated and request.user.role == UserRole.ADMIN:
            return True
            
        if request.method in ['POST', 'PUT', 'PATCH']:
            if not hasattr(request.user, 'provider_profile'):
                self.message = "Chỉ tài khoản Nhà cung cấp (Provider) mới có quyền tạo dịch vụ."
                return False
                
            service_type = request.data.get('service_type')

            # Nếu PUT/PATCH trên dịch vụ cụ thể mà không truyền service_type trong body
            if not service_type and hasattr(view, 'kwargs') and view.kwargs.get('pk'):
                try:
                    from apps.services.models import Service
                    svc = Service.objects.filter(pk=view.kwargs.get('pk')).first()
                    if svc:
                        service_type = svc.service_type
                except Exception:
                    pass

            # Nếu service_type chưa xác định, kiểm tra trường category
            cat_input = request.data.get('category')
            if not service_type and cat_input is not None:
                # Nếu category là số ID của Category trong database (ví dụ 1, 2, 3...)
                if isinstance(cat_input, int) or (isinstance(cat_input, str) and str(cat_input).strip().isdigit()):
                    try:
                        from apps.common.models import Category
                        cat_obj = Category.objects.filter(pk=int(cat_input)).first()
                        if cat_obj:
                            name_lower = cat_obj.name.lower()
                            if 'tour' in name_lower:
                                service_type = 'tour'
                            elif any(k in name_lower for k in ['nhà', 'căn hộ', 'phòng']):
                                service_type = 'house'
                            elif 'xe' in name_lower:
                                service_type = 'vehicle'
                            elif 'sim' in name_lower or 'viễn thông' in name_lower:
                                service_type = 'sim'
                            elif any(k in name_lower for k in ['việc', 'tuyển']):
                                service_type = 'job'
                    except Exception:
                        pass
                else:
                    service_type = str(cat_input).lower()

            if service_type:
                service_type = str(service_type).lower()
                latest = ProviderServiceCategory.objects.filter(
                    provider=request.user.provider_profile,
                    category=service_type
                ).order_by('-requested_at').first()

                if not latest:
                    self.message = f"Bạn chưa từng đăng ký danh mục '{service_type}'. Vui lòng gửi yêu cầu bổ sung danh mục tại /api/provider/categories/ trước khi đăng dịch vụ."
                    return False

                if latest.status == 'pending':
                    self.message = f"Danh mục '{service_type}' của bạn đang chờ Admin phê duyệt. Vui lòng kiên nhẫn chờ xét duyệt trước khi đăng dịch vụ."
                    return False

                if latest.status == 'rejected':
                    reason = f" (Lý do: {latest.rejection_reason})" if latest.rejection_reason else ""
                    self.message = f"Yêu cầu cho danh mục '{service_type}' đã bị từ chối{reason}. Bạn có thể gửi lại yêu cầu bổ sung tại /api/provider/categories/."
                    return False

                if latest.status == 'approved':
                    return True
        return True

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
            
        if request.user.role == UserRole.ADMIN:
            return True
            
        if not hasattr(request.user, 'provider_profile'):
            return False

        # Cho phép Provider xóa dịch vụ của chính mình mà không đòi hỏi danh mục phải đang approved (vd: bài bị rejected hoặc draft)
        if request.method == 'DELETE':
            return True

        service_type = None
        if hasattr(obj, 'service_type'):
            service_type = obj.service_type
        elif hasattr(obj, 'category'):
            service_type = obj.category
        elif hasattr(obj, 'service') and hasattr(obj.service, 'service_type'):
            service_type = obj.service.service_type
        elif hasattr(obj, 'tour_departure') and hasattr(obj.tour_departure, 'tour_detail'):
            service_type = obj.tour_departure.tour_detail.service.service_type

        if not service_type:
            return False
            
        service_type = str(service_type).lower()
        is_approved = ProviderServiceCategory.objects.filter(
            provider=request.user.provider_profile,
            category=service_type,
            status='approved'
        ).exists()
        
        if not is_approved:
            self.message = f"Danh mục dịch vụ '{service_type}' của bạn chưa được duyệt."
            return False
            
        return True