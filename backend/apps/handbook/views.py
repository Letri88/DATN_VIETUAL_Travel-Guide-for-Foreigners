from django.db.models import F, Q
from django.shortcuts import get_object_or_404
from django.utils import timezone, translation
from rest_framework import generics, permissions, status
from rest_framework.parsers import MultiPartParser, FormParser, JSONParser
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.interactions.models import Notification, NotificationType
from .models import Category, Article, ArticleApprovalStatus, EmergencyContact, FoodSpot, FoodCategoryEnum
from .serializers import (
    CategorySerializer,
    CategoryWriteSerializer,
    ArticleListSerializer,
    ArticleDetailSerializer,
    ArticleWriteSerializer,
    EmergencyContactSerializer,
    FoodSpotSerializer,
    FoodSpotWriteSerializer,
)

DEFAULT_HANDBOOK_CATEGORIES = [
    {
        'slug': 'visa-legal',
        'icon': 'file-text',
        'order': 1,
        'name_vi': 'Thị Thực & Pháp Lý',
        'name_en': 'Visa & Legal Guide',
        'name_zh_hans': '签证与法律指南',
        'name_ko': '비자 및 법률 가이드',
        'name_ja': 'ビザ＆法律ガイド',
        'name_ru': 'Визы и правовые вопросы',
        'description_vi': 'Quy trình xin E-visa, gia hạn tạm trú, giấy phép lao động (Work Permit) và thẻ tạm trú (TRC).',
        'description_en': 'E-visa application steps, visa run, work permits (WP), and temporary residence cards (TRC).',
    },
    {
        'slug': 'housing',
        'icon': 'home',
        'order': 2,
        'name_vi': 'Nhà Ở & Đời Sống',
        'name_en': 'Housing & Living',
        'name_zh_hans': '租房与日常生活',
        'name_ko': '주거 및 생활 가이드',
        'name_ja': '住まい・生活情報',
        'name_ru': 'Жилье и быт',
        'description_vi': 'Kinh nghiệm thuê căn hộ, hợp đồng thuê, đăng ký tạm trú với công an và chi phí sinh hoạt.',
        'description_en': 'Apartment rental tips, lease agreements, police registration, and monthly living costs.',
    },
    {
        'slug': 'food-culture',
        'icon': 'utensils',
        'order': 3,
        'name_vi': 'Ẩm Thực & Văn Hóa',
        'name_en': 'Food & Culture',
        'name_zh_hans': '美食与风土人情',
        'name_ko': '음식 및 베트남 문화',
        'name_ja': 'グルメ＆ベトナム文化',
        'name_ru': 'Еда и культура',
        'description_vi': 'Bản đồ ẩm thực đường phố, món ngon 3 miền, nét đẹp văn hóa và phong tục tập quán Việt Nam.',
        'description_en': 'Street food guides, regional delicacies, cultural etiquette, and Vietnamese traditions.',
    },
    {
        'slug': 'transport',
        'icon': 'navigation',
        'order': 4,
        'name_vi': 'Giao Thông & Đi Lại',
        'name_en': 'Transport & Commute',
        'name_zh_hans': '交通与出行指南',
        'name_ko': '교통 및 이동 수단',
        'name_ja': '交通・移動手段',
        'name_ru': 'Транспорт и поездки',
        'description_vi': 'Ứng dụng đặt xe (Grab, Be, Xanh SM), xe buýt điện VinBus, thuê xe máy và đổi bằng lái quốc tế.',
        'description_en': 'Ride-hailing apps (Grab, Be, Xanh SM), VinBus EV, motorbike rental & international driving permits.',
    },
    {
        'slug': 'healthcare',
        'icon': 'heart-pulse',
        'order': 5,
        'name_vi': 'Y Tế & Bảo Hiểm',
        'name_en': 'Healthcare & Insurance',
        'name_zh_hans': '医疗与健康保险',
        'name_ko': '의료 및 건강보험',
        'name_ja': '医療・健康保険',
        'name_ru': 'Медицина и страховка',
        'description_vi': 'Hệ thống bệnh viện quốc tế, phòng khám đa khoa, bảo hiểm y tế và mua thuốc theo toa.',
        'description_en': 'International hospitals, expat clinics, travel insurance claims, and pharmacy access.',
    },
    {
        'slug': 'finance-telecom',
        'icon': 'credit-card',
        'order': 6,
        'name_vi': 'Ngân Hàng & SIM 4G',
        'name_en': 'Banking & SIM 4G/5G',
        'name_zh_hans': '银行开户与4G电话卡',
        'name_ko': '은행 계좌 및 4G/5G 유심',
        'name_ja': '銀行口座＆4G/5G SIM',
        'name_ru': 'Банки и SIM-карты 4G/5G',
        'description_vi': 'Mở tài khoản ngân hàng cho người nước ngoài, thanh toán không tiền mặt và mua SIM/eSIM du lịch.',
        'description_en': 'Opening local bank accounts, cashless payments, tourist eSIM & mobile data packages.',
    },
]


def ensure_default_handbook_categories():
    if Category.objects.exists():
        return
    for item in DEFAULT_HANDBOOK_CATEGORIES:
        cat = Category(
            slug=item['slug'],
            icon=item['icon'],
            order=item['order'],
            name=item['name_vi'],
            description=item['description_vi'],
        )
        cat.name_vi = item['name_vi']
        cat.name_en = item['name_en']
        cat.name_zh_hans = item['name_zh_hans']
        cat.name_ko = item['name_ko']
        cat.name_ja = item['name_ja']
        cat.name_ru = item['name_ru']
        cat.description_vi = item['description_vi']
        cat.description_en = item['description_en']
        cat.save()


def _activate_request_lang(request):
    raw_lang = (request.query_params.get('lang') or '').strip().lower()
    if not raw_lang:
        return
    prefix = raw_lang[:2]
    lang_map = {
        'vi': 'vi',
        'en': 'en',
        'ru': 'ru',
        'ko': 'ko',
        'ja': 'ja',
        'zh': 'zh-hans',
    }
    if prefix in lang_map:
        translation.activate(lang_map[prefix])


def _apply_article_filters(qs, request):
    category_slug = request.query_params.get('category')
    approval_status = request.query_params.get('approval_status')
    search_query = (request.query_params.get('search') or '').strip()

    if category_slug and category_slug != 'all':
        if str(category_slug).isdigit():
            qs = qs.filter(category_id=int(category_slug))
        else:
            qs = qs.filter(category__slug=category_slug)
    if approval_status and approval_status != 'all':
        qs = qs.filter(approval_status=approval_status)
    if search_query:
        qs = qs.filter(
            Q(title__icontains=search_query) |
            Q(title_vi__icontains=search_query) |
            Q(title_en__icontains=search_query) |
            Q(summary__icontains=search_query) |
            Q(summary_vi__icontains=search_query)
        )
    return qs


class CategoryListView(generics.ListAPIView):
    """
    Lấy danh sách các danh mục cẩm nang (tự động khởi tạo 6 danh mục chuẩn nếu DB đang trống).
    """
    serializer_class = CategorySerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        ensure_default_handbook_categories()
        _activate_request_lang(self.request)
        return Category.objects.all()


class AdminCategoryCreateView(APIView):
    """
    POST /api/v1/handbook/admin/categories/
    Cho phép Quản trị viên tạo thêm danh mục Cẩm nang mới.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        serializer = CategoryWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        cat = serializer.save()
        translation.activate('vi')
        return Response({
            "status": "success",
            "message": "Đã thêm danh mục Cẩm nang mới.",
            "data": CategorySerializer(cat).data,
        }, status=status.HTTP_201_CREATED)


class ArticleListView(generics.ListAPIView):
    """
    Lấy danh sách bài viết cẩm nang công khai (đã xuất bản & đã duyệt).
    """
    serializer_class = ArticleListSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        _activate_request_lang(self.request)
        queryset = Article.objects.filter(
            is_published=True,
            approval_status=ArticleApprovalStatus.APPROVED,
        ).select_related('category', 'author', 'author__provider_profile')
        category_slug = self.request.query_params.get('category')
        is_featured = self.request.query_params.get('featured')
        search_query = self.request.query_params.get('search')

        if category_slug:
            queryset = queryset.filter(category__slug=category_slug)
        if is_featured:
            queryset = queryset.filter(is_featured=is_featured.lower() == 'true')
        if search_query:
            queryset = queryset.filter(
                Q(title__icontains=search_query) |
                Q(title_vi__icontains=search_query) |
                Q(title_en__icontains=search_query)
            )

        return queryset


class ArticleDetailView(generics.RetrieveAPIView):
    """
    Lấy chi tiết một bài viết cẩm nang công khai theo slug. Tự động tăng lượt xem.
    """
    queryset = Article.objects.filter(
        is_published=True,
        approval_status=ArticleApprovalStatus.APPROVED,
    ).select_related('category', 'author', 'author__provider_profile')
    serializer_class = ArticleDetailSerializer
    permission_classes = [permissions.AllowAny]
    lookup_field = 'slug'

    def get_object(self):
        _activate_request_lang(self.request)
        obj = super().get_object()
        Article.objects.filter(id=obj.id).update(views_count=F('views_count') + 1)
        obj.views_count = (obj.views_count or 0) + 1
        return obj


class EmergencyContactListView(generics.ListAPIView):
    """
    Lấy danh bạ cứu hộ, cấp cứu, lãnh sự quán và hỗ trợ khẩn cấp.
    """
    serializer_class = EmergencyContactSerializer
    permission_classes = [permissions.AllowAny]

    def get_queryset(self):
        _activate_request_lang(self.request)
        queryset = EmergencyContact.objects.all()
        contact_type = self.request.query_params.get('type')
        city = self.request.query_params.get('city')

        if contact_type:
            queryset = queryset.filter(contact_type=contact_type)
        if city:
            queryset = queryset.filter(city__icontains=city)

        return queryset


class ProviderArticleListCreateView(APIView):
    """
    GET/POST /api/v1/handbook/provider/articles/
    Nhà cung cấp xem danh sách bài viết của mình và đăng bài mới (chờ Admin duyệt).
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if getattr(request.user, 'role', '') != 'provider':
            return Response({"status": "error", "message": "Chỉ Nhà cung cấp mới có quyền truy cập."}, status=status.HTTP_403_FORBIDDEN)

        ensure_default_handbook_categories()
        translation.activate('vi')
        base_qs = Article.objects.filter(author=request.user).select_related(
            'category', 'author', 'author__provider_profile'
        )
        counts = {
            'all': base_qs.count(),
            'pending_review': base_qs.filter(approval_status=ArticleApprovalStatus.PENDING_REVIEW).count(),
            'approved': base_qs.filter(approval_status=ArticleApprovalStatus.APPROVED).count(),
            'rejected': base_qs.filter(approval_status=ArticleApprovalStatus.REJECTED).count(),
        }
        filtered_qs = _apply_article_filters(base_qs, request)
        serializer = ArticleListSerializer(filtered_qs, many=True, context={'request': request})
        return Response({"status": "success", "counts": counts, "results": serializer.data}, status=status.HTTP_200_OK)

    def post(self, request):
        if getattr(request.user, 'role', '') != 'provider':
            return Response({"status": "error", "message": "Chỉ Nhà cung cấp mới có quyền đăng bài tại đây."}, status=status.HTTP_403_FORBIDDEN)

        translation.activate('vi')
        serializer = ArticleWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        article = serializer.save(
            author=request.user,
            approval_status=ArticleApprovalStatus.PENDING_REVIEW,
            is_published=False,
            is_featured=False,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã gửi bài viết Cẩm nang thành công. Bài viết đang chờ Quản trị viên kiểm duyệt trước khi xuất bản.",
            "data": ArticleListSerializer(article, context={'request': request}).data,
        }, status=status.HTTP_201_CREATED)


class ProviderArticleDetailView(APIView):
    """
    PATCH/DELETE /api/v1/handbook/provider/articles/<id>/
    Nhà cung cấp chỉnh sửa hoặc xóa bài viết của chính mình.
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_owned_article(self, request, pk):
        if getattr(request.user, 'role', '') != 'provider':
            return None, Response({"status": "error", "message": "Yêu cầu quyền Nhà cung cấp."}, status=status.HTTP_403_FORBIDDEN)
        article = get_object_or_404(Article, pk=pk)
        if article.author_id != request.user.id:
            return None, Response({"status": "error", "message": "Bạn không có quyền thao tác bài viết của tác giả khác."}, status=status.HTTP_403_FORBIDDEN)
        return article, None

    def patch(self, request, pk):
        article, err = self._get_owned_article(request, pk)
        if err:
            return err

        translation.activate('vi')
        serializer = ArticleWriteSerializer(article, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(
            approval_status=ArticleApprovalStatus.PENDING_REVIEW,
            is_published=False,
            is_featured=False,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã cập nhật bài viết và gửi lại hàng chờ kiểm duyệt.",
            "data": ArticleListSerializer(updated, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        article, err = self._get_owned_article(request, pk)
        if err:
            return err
        article.delete()
        return Response({"status": "success", "message": "Đã xóa bài viết Cẩm nang."}, status=status.HTTP_200_OK)


class AdminArticleListCreateView(APIView):
    """
    GET/POST /api/v1/handbook/admin/articles/
    Admin xem tất cả bài viết và đăng bài mới (xuất bản ngay).
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        ensure_default_handbook_categories()
        translation.activate('vi')
        base_qs = Article.objects.select_related('category', 'author', 'author__provider_profile').all()
        counts = {
            'all': base_qs.count(),
            'pending_review': base_qs.filter(approval_status=ArticleApprovalStatus.PENDING_REVIEW).count(),
            'approved': base_qs.filter(approval_status=ArticleApprovalStatus.APPROVED).count(),
            'rejected': base_qs.filter(approval_status=ArticleApprovalStatus.REJECTED).count(),
        }
        filtered_qs = _apply_article_filters(base_qs, request)
        author_role = request.query_params.get('author_role')
        if author_role == 'provider':
            filtered_qs = filtered_qs.filter(author__role='provider')
        elif author_role == 'admin':
            filtered_qs = filtered_qs.filter(Q(author__isnull=True) | Q(author__role='admin'))

        serializer = ArticleListSerializer(filtered_qs, many=True, context={'request': request})
        return Response({"status": "success", "counts": counts, "results": serializer.data}, status=status.HTTP_200_OK)

    def post(self, request):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        translation.activate('vi')
        serializer = ArticleWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        now = timezone.now()
        is_pub = serializer.validated_data.get('is_published', True)
        article = serializer.save(
            author=request.user,
            approval_status=ArticleApprovalStatus.APPROVED,
            is_published=is_pub,
            reviewed_by=request.user,
            reviewed_at=now,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã đăng bài viết Cẩm nang mới thành công.",
            "data": ArticleListSerializer(article, context={'request': request}).data,
        }, status=status.HTTP_201_CREATED)


class AdminArticleDetailView(APIView):
    """
    PATCH/DELETE /api/v1/handbook/admin/articles/<id>/
    Admin chỉnh sửa hoặc xóa bất kỳ bài viết nào.
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        translation.activate('vi')
        article = get_object_or_404(Article, pk=pk)
        serializer = ArticleWriteSerializer(article, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response({
            "status": "success",
            "message": "Đã cập nhật bài viết Cẩm nang.",
            "data": ArticleListSerializer(updated, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        article = get_object_or_404(Article, pk=pk)
        article.delete()
        return Response({"status": "success", "message": "Đã xóa bài viết Cẩm nang."}, status=status.HTTP_200_OK)


class AdminArticleModerateView(APIView):
    """
    POST /api/v1/handbook/admin/articles/<id>/moderate/
    Admin phê duyệt xuất bản hoặc từ chối bài viết Cẩm nang của Nhà cung cấp.
    """
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        translation.activate('vi')
        article = get_object_or_404(Article, pk=pk)
        action = (request.data.get('action') or '').strip().lower()
        reason = (request.data.get('rejection_reason') or '').strip()

        if action not in ['approve', 'reject']:
            return Response(
                {"status": "error", "message": "Hành động không hợp lệ ('approve' hoặc 'reject')."},
                status=status.HTTP_400_BAD_REQUEST
            )

        now = timezone.now()
        if action == 'approve':
            article.approval_status = ArticleApprovalStatus.APPROVED
            article.is_published = True
            article.rejection_reason = ''
            article.reviewed_by = request.user
            article.reviewed_at = now
            article.save(update_fields=[
                'approval_status', 'is_published', 'rejection_reason', 'reviewed_by', 'reviewed_at'
            ])
            msg = "Đã phê duyệt và xuất bản bài viết Cẩm nang."
            notif_title = f"Bài viết Cẩm nang '{article.title}' đã được duyệt"
            notif_content = "Quản trị viên đã phê duyệt và xuất bản bài viết Cẩm nang của bạn lên hệ thống."
        else:
            if not reason:
                return Response(
                    {"status": "error", "message": "Vui lòng nhập lý do từ chối bài viết."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            article.approval_status = ArticleApprovalStatus.REJECTED
            article.is_published = False
            article.rejection_reason = reason
            article.reviewed_by = request.user
            article.reviewed_at = now
            article.save(update_fields=[
                'approval_status', 'is_published', 'rejection_reason', 'reviewed_by', 'reviewed_at'
            ])
            msg = "Đã từ chối bài viết Cẩm nang."
            notif_title = f"Bài viết Cẩm nang '{article.title}' bị từ chối"
            notif_content = f"Bài viết của bạn chưa đạt yêu cầu xuất bản. Lý do: {reason}"

        if article.author and getattr(article.author, 'role', '') == 'provider':
            try:
                Notification.objects.create(
                    user=article.author,
                    type=NotificationType.SYSTEM_ALERT,
                    title=notif_title,
                    content=notif_content,
                    action_url="/provider/dashboard",
                    scheduled_at=now,
                    sent_at=now,
                )
            except Exception:
                pass

        return Response({
            "status": "success",
            "message": msg,
            "data": ArticleListSerializer(article, context={'request': request}).data,
        }, status=status.HTTP_200_OK)


# ==============================================================================
# BẢN ĐỒ NHIỆT ẨM THỰC & ĐỊA ĐIỂM ĂN UỐNG (FOOD HEATMAP & GOOGLE MAPS)
# ==============================================================================

DEFAULT_FOOD_SPOTS = [
    # ĐÀ NẴNG
    {
        'slug': 'mi-quang-ba-mua-da-nang',
        'name': 'Mì Quảng Bà Mua',
        'city': 'Đà Nẵng',
        'food_category': FoodCategoryEnum.LOCAL_SPECIALTY,
        'specialty_dish': 'Mì Quảng ếch, Mì Quảng tôm thịt trứng',
        'description': 'Quán mì Quảng trứ danh tại trung tâm Hải Châu với nước nhân đậm đà, bánh tráng nướng giòn và rau sống Trà Quế.',
        'address': '19-21 Trần Bình Trọng, Hải Châu, Đà Nẵng',
        'latitude': 16.0672,
        'longitude': 108.2197,
        'price_range': '40.000đ - 65.000đ',
        'opening_hours': '06:30 - 21:30',
        'base_heat_score': 96,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'banh-trang-cuon-thit-heo-mau',
        'name': 'Bánh Tráng Thịt Heo Mậu',
        'city': 'Đà Nẵng',
        'food_category': FoodCategoryEnum.LOCAL_SPECIALTY,
        'specialty_dish': 'Bánh tráng cuốn thịt heo hai đầu da & Mắm nêm',
        'description': 'Địa chỉ quen thuộc của người bản địa với thịt heo hấp giữ trọn vị ngọt và mắm nêm pha thơm nồng.',
        'address': '35 Đỗ Thúc Tịnh, Cẩm Lệ, Đà Nẵng',
        'latitude': 16.0294,
        'longitude': 108.2098,
        'price_range': '60.000đ - 120.000đ',
        'opening_hours': '08:00 - 22:00',
        'base_heat_score': 91,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1555126634-323283e090fa?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'bun-cha-ca-109-nguyen-chi-thanh',
        'name': 'Bún Chả Cá 109 Nguyễn Chí Thanh',
        'city': 'Đà Nẵng',
        'food_category': FoodCategoryEnum.STREET_FOOD,
        'specialty_dish': 'Bún chả cá thu nguyên chất Đà Nẵng',
        'description': 'Quán bún chả cá hơn 40 năm tuổi với nước dùng ngọt thanh từ xương cá, bí đỏ và măng tươi.',
        'address': '109 Nguyễn Chí Thanh, Hải Châu, Đà Nẵng',
        'latitude': 16.0718,
        'longitude': 108.2219,
        'price_range': '35.000đ - 55.000đ',
        'opening_hours': '06:00 - 22:00',
        'base_heat_score': 93,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'hai-san-be-man-my-khe',
        'name': 'Hải Sản Bé Mặn Mỹ Khê',
        'city': 'Đà Nẵng',
        'food_category': FoodCategoryEnum.SEAFOOD,
        'specialty_dish': 'Cua rang me, Tôm hùm nướng phô mai, Cá mú hấp xì dầu',
        'description': 'Tọa độ hải sản tươi sống sôi động sát biển Mỹ Khê, khách tự tay chọn hải sản tại bể và chế biến tại chỗ.',
        'address': 'Lô 8 Võ Nguyên Giáp, Sơn Trà, Đà Nẵng',
        'latitude': 16.0711,
        'longitude': 108.2468,
        'price_range': '150.000đ - 450.000đ',
        'opening_hours': '09:00 - 23:30',
        'base_heat_score': 97,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'banh-xeo-ba-duong-hoang-dieu',
        'name': 'Bánh Xèo Bà Dưỡng',
        'city': 'Đà Nẵng',
        'food_category': FoodCategoryEnum.STREET_FOOD,
        'specialty_dish': 'Bánh xèo tôm nhảy giòn rụm & Nem lụi nướng than',
        'description': 'Nằm sâu trong con hẻm đường Hoàng Diệu nhưng luôn tấp nập nhờ nước tương gan đậu phộng béo bùi độc quyền.',
        'address': 'K280/23 Hoàng Diệu, Hải Châu, Đà Nẵng',
        'latitude': 16.0568,
        'longitude': 108.2165,
        'price_range': '45.000đ - 90.000đ',
        'opening_hours': '09:30 - 21:30',
        'base_heat_score': 95,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'cho-dem-son-tra-da-nang',
        'name': 'Phố Ẩm Thực Chợ Đêm Sơn Trà',
        'city': 'Đà Nẵng',
        'food_category': FoodCategoryEnum.NIGHT_MARKET,
        'specialty_dish': 'Bạch tuộc nướng, Kem bơ, Ốc hút, Nước mía sầu riêng',
        'description': 'Thiên đường ăn vặt về đêm ngay chân Cầu Rồng, nhộn nhịp với hàng chục quầy xiên nướng và hải sản bình dân.',
        'address': 'Mai Hắc Đế - Lý Nam Đế, Sơn Trà, Đà Nẵng',
        'latitude': 16.0612,
        'longitude': 108.2305,
        'price_range': '20.000đ - 120.000đ',
        'opening_hours': '17:30 - 23:45',
        'base_heat_score': 98,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'xliving-roastery-hidden-cafe-dn',
        'name': '43 Factory Coffee Roaster',
        'city': 'Đà Nẵng',
        'food_category': FoodCategoryEnum.HIDDEN_CAFE,
        'specialty_dish': 'Specialty Pour-over, Cold Brew & Bánh sừng bò bơ Pháp',
        'description': 'Không gian kiến trúc tối giản giữa hồ cá Koi thoáng đãng tại khu phố Tây An Thượng, lý tưởng cho Digital Nomad.',
        'address': 'Lô 422 Ngô Thì Sĩ, Ngũ Hành Sơn, Đà Nẵng',
        'latitude': 16.0462,
        'longitude': 108.2441,
        'price_range': '55.000đ - 95.000đ',
        'opening_hours': '07:00 - 22:30',
        'base_heat_score': 89,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1501339847302-ac426a4a7cbb?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'ans-vegetarian-cuisine-an-thuong',
        'name': 'Ans Vegetarian Cuisine',
        'city': 'Đà Nẵng',
        'food_category': FoodCategoryEnum.VEGAN,
        'specialty_dish': 'Phở chay nấm hương, Gỏi cuốn ngũ sắc & Cơm gạo lứt',
        'description': 'Nhà hàng thuần chay thanh tịnh ngay khu An Thượng được cộng đồng khách quốc tế đánh giá rất cao.',
        'address': '169F Trưng Nữ Vương, Hải Châu, Đà Nẵng',
        'latitude': 16.0549,
        'longitude': 108.2141,
        'price_range': '45.000đ - 110.000đ',
        'opening_hours': '08:00 - 21:30',
        'base_heat_score': 84,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80',
    },
    # HỘI AN
    {
        'slug': 'banh-mi-phuong-hoi-an',
        'name': 'Bánh Mì Phượng Hội An',
        'city': 'Hội An',
        'food_category': FoodCategoryEnum.STREET_FOOD,
        'specialty_dish': 'Bánh mì thập cẩm pate xá xíu sốt gia truyền',
        'description': 'Tiệm bánh mì nổi tiếng thế giới từng được đầu bếp Anthony Bourdain ca ngợi là bản giao hưởng trong một ổ bánh.',
        'address': '2B Phan Chu Trinh, Minh An, Hội An',
        'latitude': 15.8794,
        'longitude': 108.3308,
        'price_range': '25.000đ - 40.000đ',
        'opening_hours': '06:30 - 21:30',
        'base_heat_score': 97,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1600454021970-351f4a3c749c?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'com-ga-ba-buoi-hoi-an',
        'name': 'Cơm Gà Bà Buội',
        'city': 'Hội An',
        'food_category': FoodCategoryEnum.LOCAL_SPECIALTY,
        'specialty_dish': 'Cơm gà xé phố Hội & Cao lầu truyền thống',
        'description': 'Hạt cơm dẻo nấu bằng nước luộc gà nghệ vàng ươm, ăn kèm gà ta xé phay bóp hành tây và rau răm.',
        'address': '22 Phan Chu Trinh, Minh An, Hội An',
        'latitude': 15.8789,
        'longitude': 108.3292,
        'price_range': '45.000đ - 75.000đ',
        'opening_hours': '10:00 - 20:30',
        'base_heat_score': 94,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1604908176997-125f25cc6f3d?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'faifo-rooftop-cafe-hoi-an',
        'name': 'Faifo Coffee Rooftop',
        'city': 'Hội An',
        'food_category': FoodCategoryEnum.HIDDEN_CAFE,
        'specialty_dish': 'Cà phê cốt dừa & Trà thảo mộc ngắm mái ngói cổ',
        'description': 'Quán cà phê sân thượng trong ngôi nhà cổ thế kỷ 19, sở hữu góc nhìn toàn cảnh mái ngói rêu phong Phố Cổ.',
        'address': '130 Trần Phú, Minh An, Hội An',
        'latitude': 15.8772,
        'longitude': 108.3268,
        'price_range': '45.000đ - 75.000đ',
        'opening_hours': '08:00 - 21:30',
        'base_heat_score': 92,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1495474472287-4d71bcdd2085?auto=format&fit=crop&w=800&q=80',
    },
    # HÀ NỘI
    {
        'slug': 'pho-gia-truyen-bat-dan-ha-noi',
        'name': 'Phở Gia Truyền Bát Đàn',
        'city': 'Hà Nội',
        'food_category': FoodCategoryEnum.LOCAL_SPECIALTY,
        'specialty_dish': 'Phở bò tái nạm nước trong chuẩn vị Hà Thành',
        'description': 'Biểu tượng ẩm thực Phố Cổ Hà Nội nơi thực khách xếp hàng thưởng thức bát phở bò nóng hổi kèm quẩy giòn.',
        'address': '49 Bát Đàn, Hoàn Kiếm, Hà Nội',
        'latitude': 21.0334,
        'longitude': 105.8463,
        'price_range': '60.000đ - 85.000đ',
        'opening_hours': '06:00 - 10:00 & 18:00 - 20:30',
        'base_heat_score': 98,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1582878826629-29b7ad1cdc43?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'bun-cha-huong-lien-ha-noi',
        'name': 'Bún Chả Hương Liên',
        'city': 'Hà Nội',
        'food_category': FoodCategoryEnum.LOCAL_SPECIALTY,
        'specialty_dish': 'Bún chả nướng than hoa & Nem cua bể',
        'description': 'Quán bún chả nổi tiếng từng đón Tổng thống Obama và đầu bếp Anthony Bourdain, chả nướng thơm lừng.',
        'address': '24 Lê Văn Hưu, Hai Bà Trưng, Hà Nội',
        'latitude': 21.0182,
        'longitude': 105.8536,
        'price_range': '50.000đ - 90.000đ',
        'opening_hours': '08:00 - 20:30',
        'base_heat_score': 96,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1529692236671-f1f6cf9683ba?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'ca-phe-giang-nguyen-huu-huan',
        'name': 'Cà Phê Giảng (Cà phê Trứng)',
        'city': 'Hà Nội',
        'food_category': FoodCategoryEnum.HIDDEN_CAFE,
        'specialty_dish': 'Cà phê trứng nóng & Ca cao trứng truyền thống từ 1946',
        'description': 'Ẩn mình sau lối đi nhỏ trên phố Nguyễn Hữu Huân, cái nôi khai sinh món cà phê trứng kem mịn lừng danh.',
        'address': '39 Nguyễn Hữu Huân, Hoàn Kiếm, Hà Nội',
        'latitude': 21.0338,
        'longitude': 105.8548,
        'price_range': '35.000đ - 55.000đ',
        'opening_hours': '07:00 - 22:00',
        'base_heat_score': 95,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1514432324607-a09d9b4aefdd?auto=format&fit=crop&w=800&q=80',
    },
    # TP. HỒ CHÍ MINH
    {
        'slug': 'com-tam-ba-ghien-sai-gon',
        'name': 'Cơm Tấm Ba Ghiền',
        'city': 'TP.HCM',
        'food_category': FoodCategoryEnum.STREET_FOOD,
        'specialty_dish': 'Cơm tấm sườn bì chả miếng sườn khổng lồ (Michelin Bib Gourmand)',
        'description': 'Quán cơm tấm lâu đời nhất nhì Sài Gòn được Michelin vinh danh nhờ miếng sườn nướng than dày mềm đậm vị.',
        'address': '84 Đặng Văn Ngữ, Phú Nhuận, TP.HCM',
        'latitude': 10.7939,
        'longitude': 106.6694,
        'price_range': '75.000đ - 125.000đ',
        'opening_hours': '07:30 - 21:00',
        'base_heat_score': 96,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1544025162-d76694265947?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'pho-oc-vinh-khanh-quan-4',
        'name': 'Phố Ốc Vĩnh Khánh Quận 4',
        'city': 'TP.HCM',
        'food_category': FoodCategoryEnum.SEAFOOD,
        'specialty_dish': 'Ốc hương xào bơ tỏi, Nghêu hấp sả, Sò điệp nướng mỡ hành',
        'description': 'Tuyến phố ẩm thực đêm sôi động bậc nhất Sài Gòn với hàng chục quán ốc tươi ngon mở xuyên đêm.',
        'address': 'Đường Vĩnh Khánh, Phường 8, Quận 4, TP.HCM',
        'latitude': 10.7612,
        'longitude': 106.7031,
        'price_range': '50.000đ - 180.000đ',
        'opening_hours': '16:00 - 01:00',
        'base_heat_score': 97,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1565680018434-b513d5e5fd47?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'banh-mi-huynh-hoa-quan-1',
        'name': 'Bánh Mì Huỳnh Hoa',
        'city': 'TP.HCM',
        'food_category': FoodCategoryEnum.STREET_FOOD,
        'specialty_dish': 'Bánh mì đặc biệt 13 lớp chả nguội, pate & bơ tươi',
        'description': 'Tọa độ bánh mì đình đám ngay Quận 1 luôn thu hút du khách quốc tế ghé trải nghiệm ẩm thực Sài Gòn.',
        'address': '26 Lê Thị Riêng, Quận 1, TP.HCM',
        'latitude': 10.7714,
        'longitude': 106.6914,
        'price_range': '65.000đ - 70.000đ',
        'opening_hours': '06:00 - 22:00',
        'base_heat_score': 95,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1509722747041-616f39b57569?auto=format&fit=crop&w=800&q=80',
    },
    {
        'slug': 'hum-garden-healthy-veggie-hcm',
        'name': 'Hum Vegetarian, Lounge & Restaurant',
        'city': 'TP.HCM',
        'food_category': FoodCategoryEnum.VEGAN,
        'specialty_dish': 'Gỏi bưởi hoa chuối, Đậu hũ non sốt nấm & Chè hạt sen',
        'description': 'Ốc đảo ẩm thực chay tinh tế giữa khu vườn nhiệt đới Thảo Điền, lọt danh sách Michelin Selected.',
        'address': '32 Đường số 10, Thảo Điền, TP. Thủ Đức, TP.HCM',
        'latitude': 10.8038,
        'longitude': 106.7351,
        'price_range': '120.000đ - 280.000đ',
        'opening_hours': '10:00 - 22:00',
        'base_heat_score': 90,
        'thumbnail_url_ext': 'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=800&q=80',
    },
]


def ensure_default_food_spots():
    if FoodSpot.objects.exists():
        return
    for item in DEFAULT_FOOD_SPOTS:
        FoodSpot.objects.create(
            **item,
            approval_status=ArticleApprovalStatus.APPROVED,
            is_published=True,
        )


def _apply_food_spot_filters(qs, request):
    cat = (request.query_params.get('cat') or request.query_params.get('food_category') or '').strip()
    city = (request.query_params.get('city') or '').strip()
    approval_status = (request.query_params.get('approval_status') or '').strip()
    search = (request.query_params.get('search') or '').strip()

    if cat and cat != 'all':
        qs = qs.filter(food_category=cat)
    if city and city != 'all':
        qs = qs.filter(city__icontains=city)
    if approval_status and approval_status != 'all':
        qs = qs.filter(approval_status=approval_status)
    if search:
        qs = qs.filter(
            Q(name__icontains=search) |
            Q(specialty_dish__icontains=search) |
            Q(address__icontains=search) |
            Q(description__icontains=search)
        )
    return qs


class FoodSpotListView(APIView):
    """
    GET /api/v1/handbook/food-spots/?cat=all&city=...&search=...
    Trả danh sách địa điểm ăn uống công khai cho Bản đồ nhiệt Ẩm thực.
    """
    permission_classes = [permissions.AllowAny]

    def get(self, request):
        ensure_default_food_spots()
        base_qs = FoodSpot.objects.filter(
            is_published=True,
            approval_status=ArticleApprovalStatus.APPROVED,
        ).select_related('author', 'author__provider_profile')
        cities = list(base_qs.order_by('city').values_list('city', flat=True).distinct())
        filtered = _apply_food_spot_filters(base_qs, request)
        serializer = FoodSpotSerializer(filtered, many=True, context={'request': request})
        return Response({
            "status": "success",
            "cities": cities,
            "count": len(serializer.data),
            "results": serializer.data,
        }, status=status.HTTP_200_OK)


class FoodSpotTrackDirectionView(APIView):
    """
    POST /api/v1/handbook/food-spots/<int:pk>/track-direction/
    Tăng lượt bấm chỉ đường Google Maps để cập nhật cường độ nhiệt thực tế.
    """
    permission_classes = [permissions.AllowAny]

    def post(self, request, pk):
        spot = get_object_or_404(FoodSpot, pk=pk)
        FoodSpot.objects.filter(pk=spot.pk).update(
            directions_clicks=F('directions_clicks') + 1,
            views_count=F('views_count') + 1,
        )
        spot.refresh_from_db()
        return Response({
            "status": "success",
            "directions_clicks": spot.directions_clicks,
            "heat_score": FoodSpotSerializer(spot, context={'request': request}).data['heat_score'],
        }, status=status.HTTP_200_OK)


class ProviderFoodSpotListCreateView(APIView):
    """
    GET/POST /api/v1/handbook/provider/food-spots/
    Nhà cung cấp đề xuất và quản lý địa điểm ăn uống của mình.
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if getattr(request.user, 'role', '') != 'provider':
            return Response({"status": "error", "message": "Chỉ Nhà cung cấp mới có quyền truy cập."}, status=status.HTTP_403_FORBIDDEN)

        base_qs = FoodSpot.objects.filter(author=request.user).select_related('author', 'author__provider_profile')
        counts = {
            'all': base_qs.count(),
            'pending_review': base_qs.filter(approval_status=ArticleApprovalStatus.PENDING_REVIEW).count(),
            'approved': base_qs.filter(approval_status=ArticleApprovalStatus.APPROVED).count(),
            'rejected': base_qs.filter(approval_status=ArticleApprovalStatus.REJECTED).count(),
        }
        filtered = _apply_food_spot_filters(base_qs, request)
        return Response({
            "status": "success",
            "counts": counts,
            "results": FoodSpotSerializer(filtered, many=True, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def post(self, request):
        if getattr(request.user, 'role', '') != 'provider':
            return Response({"status": "error", "message": "Chỉ Nhà cung cấp mới có quyền gửi địa điểm."}, status=status.HTTP_403_FORBIDDEN)

        serializer = FoodSpotWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        spot = serializer.save(
            author=request.user,
            approval_status=ArticleApprovalStatus.PENDING_REVIEW,
            is_published=False,
            base_heat_score=75,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã gửi địa điểm ăn uống chờ Quản trị viên duyệt đưa lên Bản đồ nhiệt.",
            "data": FoodSpotSerializer(spot, context={'request': request}).data,
        }, status=status.HTTP_201_CREATED)


class ProviderFoodSpotDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def _get_owned(self, request, pk):
        if getattr(request.user, 'role', '') != 'provider':
            return None, Response({"status": "error", "message": "Yêu cầu quyền Nhà cung cấp."}, status=status.HTTP_403_FORBIDDEN)
        spot = get_object_or_404(FoodSpot, pk=pk)
        if spot.author_id != request.user.id:
            return None, Response({"status": "error", "message": "Không có quyền thao tác địa điểm của người khác."}, status=status.HTTP_403_FORBIDDEN)
        return spot, None

    def patch(self, request, pk):
        spot, err = self._get_owned(request, pk)
        if err:
            return err
        serializer = FoodSpotWriteSerializer(spot, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save(
            approval_status=ArticleApprovalStatus.PENDING_REVIEW,
            is_published=False,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã cập nhật địa điểm và gửi lại hàng chờ duyệt.",
            "data": FoodSpotSerializer(updated, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        spot, err = self._get_owned(request, pk)
        if err:
            return err
        spot.delete()
        return Response({"status": "success", "message": "Đã xóa địa điểm ăn uống."}, status=status.HTTP_200_OK)


class AdminFoodSpotListCreateView(APIView):
    """
    GET/POST /api/v1/handbook/admin/food-spots/
    Admin quản lý toàn bộ địa điểm trên Bản đồ nhiệt Ẩm thực.
    """
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def get(self, request):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        ensure_default_food_spots()
        base_qs = FoodSpot.objects.select_related('author', 'author__provider_profile').all()
        counts = {
            'all': base_qs.count(),
            'pending_review': base_qs.filter(approval_status=ArticleApprovalStatus.PENDING_REVIEW).count(),
            'approved': base_qs.filter(approval_status=ArticleApprovalStatus.APPROVED).count(),
            'rejected': base_qs.filter(approval_status=ArticleApprovalStatus.REJECTED).count(),
        }
        filtered = _apply_food_spot_filters(base_qs, request)
        return Response({
            "status": "success",
            "counts": counts,
            "results": FoodSpotSerializer(filtered, many=True, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def post(self, request):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)

        serializer = FoodSpotWriteSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        now = timezone.now()
        spot = serializer.save(
            author=request.user,
            approval_status=ArticleApprovalStatus.APPROVED,
            is_published=serializer.validated_data.get('is_published', True),
            reviewed_by=request.user,
            reviewed_at=now,
            rejection_reason='',
        )
        return Response({
            "status": "success",
            "message": "Đã thêm địa điểm mới lên Bản đồ nhiệt Ẩm thực.",
            "data": FoodSpotSerializer(spot, context={'request': request}).data,
        }, status=status.HTTP_201_CREATED)


class AdminFoodSpotDetailView(APIView):
    permission_classes = [permissions.IsAuthenticated]
    parser_classes = [MultiPartParser, FormParser, JSONParser]

    def patch(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)
        spot = get_object_or_404(FoodSpot, pk=pk)
        serializer = FoodSpotWriteSerializer(spot, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        updated = serializer.save()
        return Response({
            "status": "success",
            "message": "Đã cập nhật địa điểm ăn uống.",
            "data": FoodSpotSerializer(updated, context={'request': request}).data,
        }, status=status.HTTP_200_OK)

    def delete(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)
        spot = get_object_or_404(FoodSpot, pk=pk)
        spot.delete()
        return Response({"status": "success", "message": "Đã xóa địa điểm ăn uống."}, status=status.HTTP_200_OK)


class AdminFoodSpotModerateView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request, pk):
        if getattr(request.user, 'role', '') != 'admin':
            return Response({"status": "error", "message": "Yêu cầu quyền Quản trị viên."}, status=status.HTTP_403_FORBIDDEN)
        spot = get_object_or_404(FoodSpot, pk=pk)
        action = (request.data.get('action') or '').strip().lower()
        reason = (request.data.get('rejection_reason') or '').strip()
        if action not in ['approve', 'reject']:
            return Response({"status": "error", "message": "Hành động không hợp lệ."}, status=status.HTTP_400_BAD_REQUEST)

        now = timezone.now()
        if action == 'approve':
            spot.approval_status = ArticleApprovalStatus.APPROVED
            spot.is_published = True
            spot.rejection_reason = ''
            spot.reviewed_by = request.user
            spot.reviewed_at = now
            spot.save(update_fields=['approval_status', 'is_published', 'rejection_reason', 'reviewed_by', 'reviewed_at'])
            msg = "Đã phê duyệt địa điểm lên Bản đồ nhiệt Ẩm thực."
            notif_title = f"Địa điểm '{spot.name}' đã được duyệt"
            notif_content = "Địa điểm ăn uống của bạn đã được hiển thị trên Bản đồ nhiệt Ẩm thực Vietual."
        else:
            if not reason:
                return Response({"status": "error", "message": "Vui lòng nhập lý do từ chối."}, status=status.HTTP_400_BAD_REQUEST)
            spot.approval_status = ArticleApprovalStatus.REJECTED
            spot.is_published = False
            spot.rejection_reason = reason
            spot.reviewed_by = request.user
            spot.reviewed_at = now
            spot.save(update_fields=['approval_status', 'is_published', 'rejection_reason', 'reviewed_by', 'reviewed_at'])
            msg = "Đã từ chối địa điểm ăn uống."
            notif_title = f"Địa điểm '{spot.name}' bị từ chối"
            notif_content = f"Địa điểm ăn uống chưa được duyệt. Lý do: {reason}"

        if spot.author and getattr(spot.author, 'role', '') == 'provider':
            try:
                Notification.objects.create(
                    user=spot.author,
                    type=NotificationType.SYSTEM_ALERT,
                    title=notif_title,
                    content=notif_content,
                    action_url="/provider/dashboard",
                    scheduled_at=now,
                    sent_at=now,
                )
            except Exception:
                pass

        return Response({
            "status": "success",
            "message": msg,
            "data": FoodSpotSerializer(spot, context={'request': request}).data,
        }, status=status.HTTP_200_OK)
