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
    """
    message = "Tài khoản của bạn chưa được duyệt cho loại hình dịch vụ này."
    
    def has_permission(self, request, view):
        # Admin bypass
        if request.user and request.user.is_authenticated and request.user.role == UserRole.ADMIN:
            return True
            
        # Thường dùng cho object_permission, nhưng nếu API tạo mới (POST) thì cần check ở level request
        if request.method == 'POST':
            if not hasattr(request.user, 'provider_profile'):
                return False
                
            # Cần lấy category từ request data
            service_type = request.data.get('service_type') or request.data.get('category')
            # Nếu view truyền context khác, có thể tuỳ biến lấy category
            
            if service_type:
                is_approved = ProviderServiceCategory.objects.filter(
                    provider=request.user.provider_profile,
                    category=service_type,
                    status='approved'
                ).exists()
                if not is_approved:
                    self.message = f"Danh mục dịch vụ '{service_type}' của bạn chưa được duyệt."
                    return False
        return True

    def has_object_permission(self, request, view, obj):
        if not request.user or not request.user.is_authenticated:
            return False
            
        if request.user.role == UserRole.ADMIN:
            return True
            
        if not hasattr(request.user, 'provider_profile'):
            return False

        # Lấy category của service hiện tại
        service_type = None
        if hasattr(obj, 'service_type'):
            service_type = obj.service_type
        elif hasattr(obj, 'service') and hasattr(obj.service, 'service_type'):
            service_type = obj.service.service_type
        elif hasattr(obj, 'tour_departure') and hasattr(obj.tour_departure, 'tour_detail'):
            service_type = obj.tour_departure.tour_detail.service.service_type

        if not service_type:
            return False
            
        is_approved = ProviderServiceCategory.objects.filter(
            provider=request.user.provider_profile,
            category=service_type,
            status='approved'
        ).exists()
        
        if not is_approved:
            self.message = f"Danh mục dịch vụ '{service_type}' của bạn chưa được duyệt."
            return False
            
        return True
