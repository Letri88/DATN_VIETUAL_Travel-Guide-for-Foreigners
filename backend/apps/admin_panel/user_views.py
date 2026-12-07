import math
from django.db import transaction
from django.db.models import Count, Q
from django.shortcuts import get_object_or_404
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.users.models import (
    AuthProvider,
    ForeignerProfile,
    ProviderProfile,
    User,
    UserRole,
)
from .permissions import IsAdmin
from .serializers import (
    AdminUserDetailSerializer,
    AdminUserListSerializer,
    AdminUserUpdateSerializer,
)


def _base_user_queryset():
    return (
        User.objects.select_related('foreigner_profile', 'provider_profile')
        .annotate(
            bookings_count=Count('bookings', distinct=True),
            services_count=Count('provider_profile__services', distinct=True),
        )
    )


class AdminUserListView(APIView):
    """
    GET /api/admin/users/
    Lấy danh sách tài khoản toàn hệ thống kèm bộ lọc, tìm kiếm, phân trang và thống kê KPI.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        all_users = User.objects.all()
        summary = {
            'total': all_users.count(),
            'active': all_users.filter(is_active=True).count(),
            'inactive': all_users.filter(is_active=False).count(),
            'foreigners': all_users.filter(role=UserRole.FOREIGNER).count(),
            'providers': all_users.filter(role=UserRole.PROVIDER).count(),
            'admins': all_users.filter(role=UserRole.ADMIN).count(),
        }

        qs = _base_user_queryset()

        role_filter = request.query_params.get('role', 'all').strip().lower()
        if role_filter in {UserRole.FOREIGNER, UserRole.PROVIDER, UserRole.ADMIN}:
            qs = qs.filter(role=role_filter)

        active_filter = request.query_params.get('is_active', 'all').strip().lower()
        if active_filter in {'true', '1', 'active'}:
            qs = qs.filter(is_active=True)
        elif active_filter in {'false', '0', 'inactive'}:
            qs = qs.filter(is_active=False)

        provider_filter = request.query_params.get('auth_provider', 'all').strip().lower()
        if provider_filter in {AuthProvider.EMAIL, AuthProvider.GOOGLE, AuthProvider.FACEBOOK}:
            qs = qs.filter(auth_provider=provider_filter)

        search_query = request.query_params.get('search', '').strip()
        if search_query:
            qs = qs.filter(
                Q(username__icontains=search_query)
                | Q(email__icontains=search_query)
                | Q(first_name__icontains=search_query)
                | Q(last_name__icontains=search_query)
                | Q(country_of_origin__icontains=search_query)
                | Q(foreigner_profile__full_name__icontains=search_query)
                | Q(foreigner_profile__nationality__icontains=search_query)
                | Q(provider_profile__business_name__icontains=search_query)
            )

        allowed_ordering = {
            '-created_at',
            'created_at',
            'username',
            '-username',
            'email',
            '-last_login',
        }
        ordering = request.query_params.get('ordering', '-created_at').strip()
        if ordering not in allowed_ordering:
            ordering = '-created_at'
        qs = qs.order_by(ordering, '-id')

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (TypeError, ValueError):
            page = 1

        try:
            page_size = min(50, max(1, int(request.query_params.get('page_size', 12))))
        except (TypeError, ValueError):
            page_size = 12

        total_count = qs.count()
        total_pages = max(1, math.ceil(total_count / page_size))
        if page > total_pages:
            page = total_pages

        start_idx = (page - 1) * page_size
        page_items = qs[start_idx : start_idx + page_size]

        serializer = AdminUserListSerializer(page_items, many=True)
        return Response(
            {
                'summary': summary,
                'pagination': {
                    'page': page,
                    'page_size': page_size,
                    'total_count': total_count,
                    'total_pages': total_pages,
                },
                'results': serializer.data,
            },
            status=status.HTTP_200_OK,
        )


class AdminUserDetailView(APIView):
    """
    GET /api/admin/users/<int:pk>/
    PATCH /api/admin/users/<int:pk>/
    Xem chi tiết hoặc cập nhật thông tin phân quyền/hồ sơ cơ bản của người dùng.
    """
    permission_classes = [IsAdmin]

    def get(self, request, pk):
        user_obj = get_object_or_404(_base_user_queryset(), pk=pk)
        serializer = AdminUserDetailSerializer(user_obj)
        return Response(serializer.data, status=status.HTTP_200_OK)

    def patch(self, request, pk):
        input_serializer = AdminUserUpdateSerializer(data=request.data, partial=True)
        input_serializer.is_valid(raise_exception=True)
        data = input_serializer.validated_data

        with transaction.atomic():
            target = get_object_or_404(
                User.objects.select_for_update(),
                pk=pk,
            )

            new_role = data.get('role', target.role)
            new_active = data.get('is_active', target.is_active)

            # 1. Chặn tự khóa hoặc tự hạ quyền chính mình
            if target.id == request.user.id:
                if not new_active:
                    return Response(
                        {'detail': 'Không thể tự khóa tài khoản Quản trị viên đang đăng nhập.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if new_role != UserRole.ADMIN:
                    return Response(
                        {'detail': 'Không thể tự hạ vai trò Quản trị viên của chính bạn.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            # 2. Bảo vệ tài khoản Superuser
            if target.is_superuser:
                if not new_active:
                    return Response(
                        {'detail': 'Không thể khóa tài khoản Superuser gốc của hệ thống.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )
                if new_role != UserRole.ADMIN:
                    return Response(
                        {'detail': 'Không thể thay đổi vai trò của tài khoản Superuser gốc.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            # 3. Đảm bảo hệ thống luôn còn ít nhất 1 Admin đang hoạt động
            if target.role == UserRole.ADMIN and (not new_active or new_role != UserRole.ADMIN):
                other_active_admins = (
                    User.objects.filter(role=UserRole.ADMIN, is_active=True)
                    .exclude(pk=target.pk)
                    .count()
                )
                if other_active_admins == 0:
                    return Response(
                        {'detail': 'Hệ thống phải duy trì ít nhất một tài khoản Quản trị viên đang hoạt động.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            update_fields = []
            if 'role' in data and target.role != new_role:
                target.role = new_role
                target.is_staff = (new_role == UserRole.ADMIN)
                update_fields.extend(['role', 'is_staff'])

            if 'is_active' in data and target.is_active != new_active:
                target.is_active = new_active
                target.is_locked_by_admin = not new_active
                update_fields.extend(['is_active', 'is_locked_by_admin'])
                if not new_active:
                    target.verification_tokens.filter(is_used=False).update(is_used=True)

            if 'preferred_language' in data:
                target.preferred_language = data['preferred_language']
                update_fields.append('preferred_language')

            if 'country_of_origin' in data:
                target.country_of_origin = data['country_of_origin']
                update_fields.append('country_of_origin')

            if (
                'full_name' in data
                and target.role == UserRole.ADMIN
                and not hasattr(target, 'foreigner_profile')
            ):
                target.first_name = data['full_name'].strip()
                target.last_name = ''
                update_fields.extend(['first_name', 'last_name'])

            if update_fields:
                target.save(update_fields=list(set(update_fields)))

            # Đồng bộ hồ sơ theo vai trò tương ứng
            if target.role == UserRole.FOREIGNER or hasattr(target, 'foreigner_profile'):
                fp, _ = ForeignerProfile.objects.get_or_create(user=target)
                fp_changed = False
                if 'full_name' in data:
                    fp.full_name = data['full_name'].strip()
                    fp_changed = True
                if 'nationality' in data:
                    fp.nationality = data['nationality'].strip()
                    fp_changed = True
                if fp_changed:
                    fp.save()

            if target.role == UserRole.PROVIDER or 'business_name' in data:
                default_bname = (
                    data.get('business_name', '').strip()
                    or target.username
                )
                pp, created = ProviderProfile.objects.get_or_create(
                    user=target,
                    defaults={'business_name': default_bname},
                )
                if not created and 'business_name' in data and data['business_name'].strip():
                    pp.business_name = data['business_name'].strip()
                    pp.save(update_fields=['business_name'])

        refreshed = _base_user_queryset().get(pk=pk)
        return Response(
            {
                'detail': 'Đã cập nhật thông tin tài khoản người dùng thành công.',
                'user': AdminUserDetailSerializer(refreshed).data,
            },
            status=status.HTTP_200_OK,
        )


class AdminUserToggleActiveView(APIView):
    """
    POST /api/admin/users/<int:pk>/toggle-active/
    Khóa hoặc mở khóa tài khoản người dùng một cách an toàn.
    """
    permission_classes = [IsAdmin]

    def post(self, request, pk):
        with transaction.atomic():
            target = get_object_or_404(
                User.objects.select_for_update(),
                pk=pk,
            )

            if target.id == request.user.id:
                return Response(
                    {'detail': 'Không thể tự khóa tài khoản Quản trị viên đang đăng nhập.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if target.is_superuser and target.is_active:
                return Response(
                    {'detail': 'Không thể khóa tài khoản Superuser gốc của hệ thống.'},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if target.role == UserRole.ADMIN and target.is_active:
                other_active_admins = (
                    User.objects.filter(role=UserRole.ADMIN, is_active=True)
                    .exclude(pk=target.pk)
                    .count()
                )
                if other_active_admins == 0:
                    return Response(
                        {'detail': 'Không thể khóa Quản trị viên đang hoạt động cuối cùng của hệ thống.'},
                        status=status.HTTP_400_BAD_REQUEST,
                    )

            target.is_active = not target.is_active
            target.is_locked_by_admin = not target.is_active
            target.save(update_fields=['is_active', 'is_locked_by_admin'])
            if not target.is_active:
                target.verification_tokens.filter(is_used=False).update(is_used=True)

        refreshed = _base_user_queryset().get(pk=pk)
        action_label = 'mở khóa' if refreshed.is_active else 'khóa'
        return Response(
            {
                'detail': f'Đã {action_label} tài khoản {refreshed.email} thành công.',
                'is_active': refreshed.is_active,
                'user': AdminUserDetailSerializer(refreshed).data,
            },
            status=status.HTTP_200_OK,
        )
