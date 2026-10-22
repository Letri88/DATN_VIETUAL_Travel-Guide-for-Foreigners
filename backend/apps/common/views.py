from rest_framework import viewsets, permissions, status
from rest_framework.decorators import action
from rest_framework.response import Response
from rest_framework.pagination import PageNumberPagination
from django.db import transaction
from django.db.models import Count, Q, ProtectedError
from drf_spectacular.utils import extend_schema, extend_schema_view, OpenApiParameter

from .models import Category, Region
from .serializers import CategorySerializer, RegionSerializer, ServiceMasterDataSimpleSerializer
from apps.services.models import Service, ServiceStatus
from apps.users.models import UserRole


class StandardPagination(PageNumberPagination):
    page_size = 20
    page_size_query_param = 'page_size'
    max_page_size = 100


class IsAdminOrReadOnly(permissions.BasePermission):
    """
    Cho phep doc danh sach va chi tiet cong khai (GET, HEAD, OPTIONS).
    Cac hanh dong them, sua, xoa, deactivate (POST, PUT, PATCH, DELETE) yeu cau quyen Admin/Staff.
    """
    def has_permission(self, request, view):
        if request.method in permissions.SAFE_METHODS:
            return True
            
        user = request.user
        if not user or not user.is_authenticated:
            return False
            
        return bool(
            getattr(user, 'role', None) == UserRole.ADMIN or 
            user.is_staff or 
            user.is_superuser
        )


@extend_schema_view(
    list=extend_schema(
        summary="Danh sach danh muc dich vu (Category)",
        description="Lay danh sach danh muc, ho tro loc theo service_type (bookable/listing), is_active, tim kiem ten va tat phan trang voi all=true.",
        tags=["Categories & Regions"],
        parameters=[
            OpenApiParameter(name="service_type", description="Loc theo loai: bookable hoac listing", required=False, type=str),
            OpenApiParameter(name="is_active", description="Loc theo trang thai hoat dong (true/false)", required=False, type=bool),
            OpenApiParameter(name="search", description="Tim kiem theo ten danh muc", required=False, type=str),
            OpenApiParameter(name="all", description="Truyen true de lay toan bo khong phan trang (dung cho dropdown)", required=False, type=bool),
        ]
    ),
    create=extend_schema(summary="Tao moi danh muc (Admin only)", tags=["Categories & Regions"]),
    retrieve=extend_schema(summary="Chi tiet danh muc", tags=["Categories & Regions"]),
    update=extend_schema(summary="Cap nhat danh muc (Admin only)", tags=["Categories & Regions"]),
    partial_update=extend_schema(summary="Cap nhat mot phan danh muc (Admin only)", tags=["Categories & Regions"]),
    destroy=extend_schema(summary="Xoa danh muc (Admin only, chan neu dang co dich vu lien ket)", tags=["Categories & Regions"])
)
class CategoryViewSet(viewsets.ModelViewSet):
    """
    API CRUD danh muc dich vu (Category) voi co che an toan is_active va cascade suspend.
    """
    serializer_class = CategorySerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = StandardPagination

    def get_queryset(self):
        queryset = Category.objects.annotate(services_count=Count('services')).order_by('-is_active', 'name')

        service_type = self.request.query_params.get('service_type')
        if service_type:
            queryset = queryset.filter(service_type=service_type.strip().lower())

        is_active_param = self.request.query_params.get('is_active')
        if is_active_param is not None:
            if is_active_param.lower() in ['true', '1']:
                queryset = queryset.filter(is_active=True)
            elif is_active_param.lower() in ['false', '0']:
                queryset = queryset.filter(is_active=False)

        search = self.request.query_params.get('search') or self.request.query_params.get('q')
        if search:
            queryset = queryset.filter(name__icontains=search.strip())

        return queryset

    def list(self, request, *args, **kwargs):
        is_all = request.query_params.get('all', '').lower() == 'true' or request.query_params.get('pagination', '').lower() == 'false'
        if is_all:
            queryset = self.filter_queryset(self.get_queryset())
            serializer = self.get_serializer(queryset, many=True)
            return Response(serializer.data)
        return super().list(request, *args, **kwargs)

    @extend_schema(summary="Thong ke tong quan danh muc", tags=["Categories & Regions"])
    @action(detail=False, methods=['get'])
    def stats(self, request):
        total = Category.objects.count()
        active = Category.objects.filter(is_active=True).count()
        return Response({
            "total": total,
            "active": active,
            "inactive": total - active
        })

    @extend_schema(
        summary="Danh sach bai dang dich vu truc thuoc danh muc",
        description="Tra ve danh sach cac dich vu dang su dung danh muc nay de Admin biet ro truoc khi xem xet xu ly.",
        tags=["Categories & Regions"]
    )
    @action(detail=True, methods=['get'])
    def services(self, request, pk=None):
        instance = self.get_object()
        services_qs = instance.services.select_related('provider').order_by('-created_at')
        serializer = ServiceMasterDataSimpleSerializer(services_qs, many=True)
        return Response({
            "id": instance.id,
            "name": instance.name,
            "is_active": instance.is_active,
            "total_services": services_qs.count(),
            "services": serializer.data
        })

    @extend_schema(
        summary="Ngung hoat dong danh muc va tu dong tam an tat ca bai dang truc thuoc",
        description="Chuyen is_active=False cho danh muc, dong thoi chuyen toan bo dich vu truc thuoc sang trang thai hidden.",
        tags=["Categories & Regions"]
    )
    @action(detail=True, methods=['post'], permission_classes=[IsAdminOrReadOnly])
    @transaction.atomic
    def deactivate(self, request, pk=None):
        instance = self.get_object()
        action_type = request.data.get('action', 'deactivate') # 'deactivate' | 'activate'

        if action_type == 'activate':
            instance.is_active = True
            instance.save()
            return Response({
                "status": "success",
                "message": f"Da kich hoat lai danh muc '{instance.name}'. Luu y: Cac bai dang da bi tam an truoc day van o trang thai tam an de bao dam an toan, vui long ra soat va xuat ban lai khi san sang.",
                "category": self.get_serializer(instance).data
            }, status=status.HTTP_200_OK)

        # Ngung hoat dong danh muc
        instance.is_active = False
        instance.save()

        # Tu dong tam an toan bo cac bai dang truc thuoc (cascade suspend)
        affected_count = instance.services.exclude(status=ServiceStatus.HIDDEN).update(status=ServiceStatus.HIDDEN)

        return Response({
            "status": "success",
            "message": f"Da ngung hoat dong danh muc '{instance.name}'. Da tu dong tam an {affected_count} bai dang dich vu truc thuoc.",
            "category": self.get_serializer(instance).data,
            "affected_services_count": affected_count
        }, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Xoa triet de danh muc va toan bo bai dang lien quan (neu chua co Booking)",
        description="Xoa toan bo bai dang truc thuoc va xoa danh muc neu chua tung phat sinh don dat cho.",
        tags=["Categories & Regions"]
    )
    @action(detail=True, methods=['delete'], permission_classes=[IsAdminOrReadOnly])
    @transaction.atomic
    def force_delete(self, request, pk=None):
        instance = self.get_object()
        services_qs = instance.services.all()
        service_ids = list(services_qs.values_list('id', flat=True))

        # 1. Kiem tra Booking (Tour)
        try:
            from apps.interactions.models import Booking
            if Booking.objects.filter(tour_departure__tour_detail__service__category=instance).exists():
                return Response({
                    "status": "error",
                    "code": "HAS_BOOKINGS",
                    "message": f"Khong the xoa triet de vi danh muc '{instance.name}' da phat sinh don dat cho (Booking). Vui long su dung tinh nang 'Ngung hoat dong' de bao toan so lieu tai chinh."
                }, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            pass

        # 2. Kiem tra ContactRequest (Listing: House, Vehicle, Sim, Job)
        try:
            from apps.interactions.models import ContactRequest
            if ContactRequest.objects.filter(service__category=instance).exists():
                return Response({
                    "status": "error",
                    "code": "HAS_CONTACT_REQUESTS",
                    "message": f"Khong the xoa triet de vi danh muc '{instance.name}' da phat sinh yeu cau lien he tu van (ContactRequest) tu khach hang. Vui long chon 'Ngung hoat dong' de bao toan lich su tuong tac."
                }, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            pass

        # 3. Kiem tra Khieu nai (Complaint) dang xu ly
        try:
            from apps.interactions.models import Complaint, ComplaintTargetType, ComplaintStatus
            if Complaint.objects.filter(
                target_type=ComplaintTargetType.SERVICE,
                target_id__in=service_ids,
                status__in=[ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS]
            ).exists():
                return Response({
                    "status": "error",
                    "code": "HAS_ACTIVE_COMPLAINTS",
                    "message": f"Khong the xoa triet de vi dich vu thuoc danh muc '{instance.name}' dang co khieu nai (Complaint) chua giai quyet. Vui long xu ly khieu nai truoc."
                }, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            pass

        # Xoa cac dich vu truc thuoc va xoa danh muc
        deleted_services_count = services_qs.count()
        services_qs.delete()
        instance.delete()

        return Response({
            "status": "success",
            "message": f"Da xoa triet de danh muc va {deleted_services_count} bai dang lien quan."
        }, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        services_count = instance.services.count()
        if services_count > 0:
            return Response({
                "status": "error",
                "code": "CATEGORY_IN_USE",
                "message": f"Khong the xoa danh muc '{instance.name}' vi dang co {services_count} dich vu truc thuoc dang su dung. Ban co the chon 'Ngung hoat dong' de tam an an toan toan bo dich vu nay."
            }, status=status.HTTP_400_BAD_REQUEST)

        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({
                "status": "error",
                "code": "PROTECTED_ERROR",
                "message": f"Khong the xoa danh muc '{instance.name}' do co du lieu lien ket duoc bao ve trong he thong."
            }, status=status.HTTP_400_BAD_REQUEST)


@extend_schema_view(
    list=extend_schema(
        summary="Danh sach khu vuc dia ly (Region)",
        description="Lay danh sach tinh thanh / quan huyen, ho tro loc theo province, is_active, tim kiem va lay toan bo voi all=true.",
        tags=["Categories & Regions"],
        parameters=[
            OpenApiParameter(name="province", description="Loc theo ten tinh / thanh pho", required=False, type=str),
            OpenApiParameter(name="is_active", description="Loc theo trang thai hoat dong (true/false)", required=False, type=bool),
            OpenApiParameter(name="search", description="Tim kiem theo quan huyen hoac tinh thanh", required=False, type=str),
            OpenApiParameter(name="all", description="Truyen true de lay toan bo khong phan trang (dung cho dropdown)", required=False, type=bool),
        ]
    ),
    create=extend_schema(summary="Tao moi khu vuc (Admin only)", tags=["Categories & Regions"]),
    retrieve=extend_schema(summary="Chi tiet khu vuc", tags=["Categories & Regions"]),
    update=extend_schema(summary="Cap nhat khu vuc (Admin only)", tags=["Categories & Regions"]),
    partial_update=extend_schema(summary="Cap nhat mot phan khu vuc (Admin only)", tags=["Categories & Regions"]),
    destroy=extend_schema(summary="Xoa khu vuc (Admin only, chan neu dang co dich vu lien ket)", tags=["Categories & Regions"])
)
class RegionViewSet(viewsets.ModelViewSet):
    """
    API CRUD khu vuc dia ly (Region) voi co che an toan is_active va cascade suspend.
    """
    serializer_class = RegionSerializer
    permission_classes = [IsAdminOrReadOnly]
    pagination_class = StandardPagination

    def get_queryset(self):
        queryset = Region.objects.annotate(services_count=Count('services')).order_by('-is_active', 'province', 'name')

        province = self.request.query_params.get('province')
        if province:
            queryset = queryset.filter(province__icontains=province.strip())

        is_active_param = self.request.query_params.get('is_active')
        if is_active_param is not None:
            if is_active_param.lower() in ['true', '1']:
                queryset = queryset.filter(is_active=True)
            elif is_active_param.lower() in ['false', '0']:
                queryset = queryset.filter(is_active=False)

        search = self.request.query_params.get('search') or self.request.query_params.get('q')
        if search:
            search_str = search.strip()
            queryset = queryset.filter(Q(name__icontains=search_str) | Q(province__icontains=search_str))

        return queryset

    def list(self, request, *args, **kwargs):
        is_all = request.query_params.get('all', '').lower() == 'true' or request.query_params.get('pagination', '').lower() == 'false'
        if is_all:
            queryset = self.filter_queryset(self.get_queryset())
            serializer = self.get_serializer(queryset, many=True)
            return Response(serializer.data)
        return super().list(request, *args, **kwargs)

    @extend_schema(summary="Thong ke tong quan khu vuc", tags=["Categories & Regions"])
    @action(detail=False, methods=['get'])
    def stats(self, request):
        total = Region.objects.count()
        active = Region.objects.filter(is_active=True).count()
        return Response({
            "total": total,
            "active": active,
            "inactive": total - active
        })

    @extend_schema(
        summary="Danh sach bai dang dich vu truc thuoc khu vuc",
        description="Tra ve danh sach cac dich vu dang su dung khu vuc nay de Admin biet ro truoc khi xem xet xu ly.",
        tags=["Categories & Regions"]
    )
    @action(detail=True, methods=['get'])
    def services(self, request, pk=None):
        instance = self.get_object()
        services_qs = instance.services.select_related('provider').order_by('-created_at')
        serializer = ServiceMasterDataSimpleSerializer(services_qs, many=True)
        return Response({
            "id": instance.id,
            "name": instance.name,
            "province": instance.province,
            "is_active": instance.is_active,
            "total_services": services_qs.count(),
            "services": serializer.data
        })

    @extend_schema(
        summary="Ngung hoat dong khu vuc va tu dong tam an tat ca bai dang truc thuoc",
        description="Chuyen is_active=False cho khu vuc, dong thoi chuyen toan bo dich vu truc thuoc sang trang thai hidden.",
        tags=["Categories & Regions"]
    )
    @action(detail=True, methods=['post'], permission_classes=[IsAdminOrReadOnly])
    @transaction.atomic
    def deactivate(self, request, pk=None):
        instance = self.get_object()
        action_type = request.data.get('action', 'deactivate')

        if action_type == 'activate':
            instance.is_active = True
            instance.save()
            return Response({
                "status": "success",
                "message": f"Da kich hoat lai khu vuc '{instance.name}, {instance.province}'. Luu y: Cac bai dang da bi tam an truoc day van o trang thai tam an de bao dam an toan, vui long ra soat va xuat ban lai khi san sang.",
                "region": self.get_serializer(instance).data
            }, status=status.HTTP_200_OK)

        # Ngung hoat dong khu vuc
        instance.is_active = False
        instance.save()

        # Tu dong tam an toan bo dich vu tai khu vuc nay
        affected_count = instance.services.exclude(status=ServiceStatus.HIDDEN).update(status=ServiceStatus.HIDDEN)

        return Response({
            "status": "success",
            "message": f"Da ngung hoat dong khu vuc '{instance.name}, {instance.province}'. Da tu dong tam an {affected_count} bai dang dich vu truc thuoc.",
            "region": self.get_serializer(instance).data,
            "affected_services_count": affected_count
        }, status=status.HTTP_200_OK)

    @extend_schema(
        summary="Xoa triet de khu vuc va toan bo bai dang lien quan (neu chua co Booking)",
        description="Xoa toan bo bai dang truc thuoc va xoa khu vuc neu chua tung phat sinh don dat cho.",
        tags=["Categories & Regions"]
    )
    @action(detail=True, methods=['delete'], permission_classes=[IsAdminOrReadOnly])
    @transaction.atomic
    def force_delete(self, request, pk=None):
        instance = self.get_object()
        services_qs = instance.services.all()
        service_ids = list(services_qs.values_list('id', flat=True))

        # 1. Kiem tra Booking (Tour)
        try:
            from apps.interactions.models import Booking
            if Booking.objects.filter(tour_departure__tour_detail__service__region=instance).exists():
                return Response({
                    "status": "error",
                    "code": "HAS_BOOKINGS",
                    "message": f"Khong the xoa triet de vi khu vuc '{instance.name}' da phat sinh don dat cho (Booking). Vui long su dung tinh nang 'Ngung hoat dong' de bao toan so lieu tai chinh."
                }, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            pass

        # 2. Kiem tra ContactRequest (Listing: House, Vehicle, Sim, Job)
        try:
            from apps.interactions.models import ContactRequest
            if ContactRequest.objects.filter(service__region=instance).exists():
                return Response({
                    "status": "error",
                    "code": "HAS_CONTACT_REQUESTS",
                    "message": f"Khong the xoa triet de vi khu vuc '{instance.name}' da phat sinh yeu cau lien he tu van (ContactRequest) tu khach hang. Vui long chon 'Ngung hoat dong' de bao toan lich su tuong tac."
                }, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            pass

        # 3. Kiem tra Khieu nai (Complaint) dang xu ly
        try:
            from apps.interactions.models import Complaint, ComplaintTargetType, ComplaintStatus
            if Complaint.objects.filter(
                target_type=ComplaintTargetType.SERVICE,
                target_id__in=service_ids,
                status__in=[ComplaintStatus.OPEN, ComplaintStatus.IN_PROGRESS]
            ).exists():
                return Response({
                    "status": "error",
                    "code": "HAS_ACTIVE_COMPLAINTS",
                    "message": f"Khong the xoa triet de vi dich vu tai khu vuc '{instance.name}' dang co khieu nai (Complaint) chua giai quyet. Vui long xu ly khieu nai truoc."
                }, status=status.HTTP_400_BAD_REQUEST)
        except Exception:
            pass

        deleted_services_count = services_qs.count()
        services_qs.delete()
        instance.delete()

        return Response({
            "status": "success",
            "message": f"Da xoa triet de khu vuc va {deleted_services_count} bai dang lien quan."
        }, status=status.HTTP_200_OK)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        services_count = instance.services.count()
        if services_count > 0:
            return Response({
                "status": "error",
                "code": "REGION_IN_USE",
                "message": f"Khong the xoa khu vuc '{instance.name}, {instance.province}' vi dang co {services_count} dich vu truc thuoc dang su dung. Ban co the chon 'Ngung hoat dong' de tam an an toan toan bo dich vu nay."
            }, status=status.HTTP_400_BAD_REQUEST)

        try:
            return super().destroy(request, *args, **kwargs)
        except ProtectedError:
            return Response({
                "status": "error",
                "code": "PROTECTED_ERROR",
                "message": f"Khong the xoa khu vuc '{instance.name}, {instance.province}' do co du lieu lien ket duoc bao ve trong he thong."
            }, status=status.HTTP_400_BAD_REQUEST)
