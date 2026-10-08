from rest_framework import permissions
from apps.users.models import UserRole

class IsAdmin(permissions.BasePermission):
    """
    Permission class danh rieng cho phan he Admin.
    Chi cho phep nguoi dung da xac thuc co role la 'admin' (UserRole.ADMIN).
    Neu la foreigner hoac provider, tra loi 403 Forbidden ngay lap tuc.
    """
    def has_permission(self, request, view):
        return bool(
            request.user and 
            request.user.is_authenticated and 
            request.user.role == UserRole.ADMIN
        )
