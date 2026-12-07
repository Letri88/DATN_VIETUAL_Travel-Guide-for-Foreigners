import re
from rest_framework import serializers
from apps.users.models import ProviderServiceCategory, ProviderProfile
from apps.services.models import (
    Service, ServiceType, ServiceStatus,
    TourDetail, TourDeparture, ListingDetail,
    ServiceMedia
)


class ProviderProfileAdminSerializer(serializers.ModelSerializer):
    verification_document_url = serializers.SerializerMethodField()
    email = serializers.CharField(source='user.email', read_only=True, default='')
    phone = serializers.CharField(source='user.phone', read_only=True, default='')

    class Meta:
        model = ProviderProfile
        fields = [
            'id', 
            'business_name', 
            'email',
            'phone',
            'verification_document', 
            'verification_document_url', 
            'bank_code', 
            'bank_account_no', 
            'bank_account_holder'
        ]

    def get_verification_document_url(self, obj):
        if obj.verification_document:
            return obj.verification_document.url if hasattr(obj.verification_document, 'url') else str(obj.verification_document)
        return None


class ProviderCategoryAdminSerializer(serializers.ModelSerializer):
    provider = ProviderProfileAdminSerializer(read_only=True)
    
    class Meta:
        model = ProviderServiceCategory
        fields = ['id', 'provider', 'category', 'status', 'rejection_reason', 'requested_at']


class ProviderCategoryUpdateSerializer(serializers.Serializer):
    status = serializers.ChoiceField(choices=['approved', 'rejected'])
    rejection_reason = serializers.CharField(required=False, allow_blank=True, max_length=500)

    def validate(self, attrs):
        status_val = attrs.get('status')
        reason = attrs.get('rejection_reason', '')
        if status_val == 'rejected':
            if not reason or not reason.strip():
                raise serializers.ValidationError({
                    'rejection_reason': 'Lý do từ chối là bắt buộc khi từ chối hồ sơ.'
                })
        return attrs


# ==========================================
# SERIALIZERS KIỂM DUYỆT DỊCH VỤ (CHỨC NĂNG #23)
# ==========================================

class AdminServiceMediaSerializer(serializers.ModelSerializer):
    class Meta:
        model = ServiceMedia
        fields = ['id', 'media_type', 'file_url', 'thumbnail_url', 'duration_seconds', 'order_index']


class AdminTourDepartureSerializer(serializers.ModelSerializer):
    class Meta:
        model = TourDeparture
        fields = ['id', 'departure_date', 'seats_available']


class AdminTourDetailSerializer(serializers.ModelSerializer):
    duration_display = serializers.CharField(read_only=True)
    departures = AdminTourDepartureSerializer(many=True, read_only=True)

    class Meta:
        model = TourDetail
        fields = [
            'tour_category', 'duration_days', 'duration_nights', 'duration_display',
            'child_price', 'pickup_type', 'meeting_point_address',
            'cancellation_policy_tier', 'refund_policy', 'is_active_visibility',
            'itinerary', 'max_seats_per_departure', 'departures'
        ]


class AdminListingDetailSerializer(serializers.ModelSerializer):
    class Meta:
        model = ListingDetail
        fields = ['area_sqm', 'min_lease_months', 'extra_attributes']


class AdminServiceListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    region_name = serializers.CharField(source='region.name', read_only=True)
    provider_business_name = serializers.CharField(source='provider.business_name', read_only=True)
    provider_email = serializers.CharField(source='provider.user.email', read_only=True)
    primary_image = serializers.SerializerMethodField()
    reviewed_by_name = serializers.CharField(source='reviewed_by.username', read_only=True, default=None)
    reviewed_by_email = serializers.CharField(source='reviewed_by.email', read_only=True, default=None)

    class Meta:
        model = Service
        fields = [
            'id', 'service_type', 'title', 'price',
            'status', 'rejection_reason',
            'category', 'category_name',
            'region', 'region_name',
            'provider', 'provider_business_name', 'provider_email',
            'primary_image', 
            'reviewed_by', 'reviewed_by_name', 'reviewed_by_email', 'reviewed_at',
            'created_at', 'updated_at'
        ]

    def get_primary_image(self, obj):
        media = obj.media_files.first()
        if media:
            return media.thumbnail_url or media.file_url
        return None


class AdminServiceDetailSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    region_name = serializers.CharField(source='region.name', read_only=True)
    provider_info = serializers.SerializerMethodField()
    tour_detail = AdminTourDetailSerializer(read_only=True)
    listing_detail = AdminListingDetailSerializer(read_only=True)
    media_files = AdminServiceMediaSerializer(many=True, read_only=True)
    reviewed_by_name = serializers.CharField(source='reviewed_by.username', read_only=True, default=None)
    reviewed_by_email = serializers.CharField(source='reviewed_by.email', read_only=True, default=None)

    class Meta:
        model = Service
        fields = [
            'id', 'service_type', 'title', 'description', 'price',
            'status', 'rejection_reason',
            'category', 'category_name',
            'region', 'region_name',
            'provider', 'provider_info',
            'tour_detail', 'listing_detail', 'media_files',
            'reviewed_by', 'reviewed_by_name', 'reviewed_by_email', 'reviewed_at',
            'created_at', 'updated_at'
        ]

    def get_provider_info(self, obj):
        p = obj.provider
        user = getattr(p, 'user', None)
        return {
            'id': p.id,
            'business_name': p.business_name,
            'email': user.email if user else None,
            'phone_number': getattr(user, 'phone_number', None) if user else None,
            'bank_code': p.bank_code,
            'bank_account_no': p.bank_account_no,
            'bank_account_holder': p.bank_account_holder,
            'verification_document': p.verification_document,
        }


class AdminServiceRejectSerializer(serializers.Serializer):
    rejection_reason = serializers.CharField(required=True, min_length=5, max_length=1000)

    def validate_rejection_reason(self, value):
        if not value or not value.strip():
            raise serializers.ValidationError('Lý do từ chối không được để trống.')
        clean_val = value.strip()
        if len(clean_val) < 5:
            raise serializers.ValidationError('Lý do từ chối phải có tối thiểu 5 ký tự để Nhà cung cấp biết cách chỉnh sửa.')
        return clean_val


from apps.chatbot.models import FAQEntry, FAQTopicEnum


class AdminFAQSerializer(serializers.ModelSerializer):
    created_by_name = serializers.SerializerMethodField()
    topic_display = serializers.CharField(source='get_topic_display', read_only=True)
    is_synced = serializers.SerializerMethodField()

    class Meta:
        model = FAQEntry
        fields = [
            'id',
            'topic',
            'topic_display',
            'language',
            'content',
            'embedding_id',
            'is_synced',
            'created_by',
            'created_by_name',
            'updated_at'
        ]
        read_only_fields = ['id', 'embedding_id', 'is_synced', 'created_by', 'created_by_name', 'updated_at']

    def get_is_synced(self, obj):
        return bool(obj.embedding_id and str(obj.embedding_id).strip())

    def get_created_by_name(self, obj):
        if obj.created_by:
            return obj.created_by.get_full_name() or obj.created_by.username
        return None

    def validate_content(self, value):
        val = value.strip()
        if len(val) < 10:
            raise serializers.ValidationError("Nội dung FAQ phải có ít nhất 10 ký tự.")
        return val

    def validate_language(self, value):
        val = value.lower().strip()
        valid_langs = ['vi', 'en', 'ko', 'ja', 'zh', 'ru']
        if val not in valid_langs:
            raise serializers.ValidationError(f"Mã ngôn ngữ không hợp lệ. Phải là một trong: {', '.join(valid_langs)}")
        return val


# ==========================================
# SERIALIZERS RAT SOAT LOG CHATBOT (CHUC NANG #28)
# ==========================================
from apps.chatbot.models import ChatMessage, Conversation


class AdminChatMessageReviewSerializer(serializers.ModelSerializer):
    conversation_id = serializers.IntegerField(source='conversation.id', read_only=True)
    user_info = serializers.SerializerMethodField()
    user_question = serializers.SerializerMethodField()
    legal_topic = serializers.SerializerMethodField()
    assistant_response = serializers.CharField(source='content', read_only=True)

    class Meta:
        model = ChatMessage
        fields = [
            'id',
            'conversation_id',
            'user_info',
            'user_question',
            'assistant_response',
            'legal_topic',
            'needs_review',
            'created_at'
        ]

    def get_user_info(self, obj):
        user = getattr(obj.conversation, 'user', None)
        if not user:
            return None
        return {
            'id': user.id,
            'username': user.username,
            'email': user.email,
            'full_name': user.get_full_name() or user.username,
            'role': getattr(user, 'role', None)
        }

    def get_user_question(self, obj):
        if getattr(obj, 'role', None) == 'user':
            return getattr(obj, 'content', '') or getattr(obj, 'message', '')
        if not hasattr(obj, 'conversation_id') or not hasattr(obj, 'created_at'):
            return getattr(obj, 'content', '') or getattr(obj, 'message', '')
        # Tim tin nhan user ngay truoc tin nhan assistant nay
        prev_user_msg = ChatMessage.objects.filter(
            conversation_id=obj.conversation_id,
            role='user',
            created_at__lte=obj.created_at
        ).order_by('-created_at').first()
        if prev_user_msg:
            return prev_user_msg.content
        return None

    def get_legal_topic(self, obj):
        """
        Trích xuất phân loại Tag đầy đủ theo chuẩn 3 Cụm ý định:
        - Cụm I (Pháp luật & Thủ tục FAQ): visa, tam_tru, luat_doisong
        - Cụm II (Dịch vụ & Tiện ích đối tác): nhathue, xe, tour, sim, vieclam
        - Cụm III (Khác): khac
        CHỈ DỰA TRÊN CÂU HỎI NGƯỜI DÙNG (user_text), tuyệt đối không quét bot_text.
        """
        prev_user_msg = self.get_user_question(obj)
        user_text = (prev_user_msg or "").lower()

        # -------------------------------------------------------------
        # CỤM I: PHÁP LUẬT & THỦ TỤC HÀNH CHÍNH (FAQ RAG)
        # -------------------------------------------------------------
        # 1. Thị thực & Xuất nhập cảnh
        visa_keywords = [
            'visa', 'thị thực', 'thi thuc', 'nhập cảnh', 'nhap canh', 'xuất cảnh', 'xuat canh',
            'hộ chiếu', 'ho chieu', 'passport', 'e-visa', 'evisa', 'gia hạn visa', 'gia han visa',
            'miễn thị thực', 'mien thi thuc', 'виз', '签证'
        ]
        if any(kw in user_text for kw in visa_keywords):
            return {
                'code': 'visa',
                'name': 'Thị thực & Xuất nhập cảnh',
                'cluster': 'faq',
                'icon': '🛂'
            }

        # 2. Đăng ký Tạm trú & Cư trú
        tam_tru_keywords = [
            'tạm trú', 'tam tru', 'thường trú', 'thuong tru', 'cư trú', 'cu tru',
            'khai báo tạm trú', 'khai bao tam tru', 'sổ tạm trú', 'so tam tru',
            'công an phường', 'cong an phuong', 'công an xã', 'cong an xa',
            'residence', 'temporary residence', 'регистрац', 'ct07', 'ct08'
        ]
        if any(kw in user_text for kw in tam_tru_keywords):
            return {
                'code': 'tam_tru',
                'name': 'Đăng ký Tạm trú & Cư trú',
                'cluster': 'faq',
                'icon': '🏛️'
            }

        # 3. Pháp luật & Đời sống (Luật lái xe, điều khiển phương tiện, bằng IDP, ngân hàng, giấy phép lao động)
        luat_doisong_keywords = [
            'lái xe', 'lai xe', 'điều khiển xe', 'dieu khien xe', 'điều khiển phương tiện',
            'chạy xe', 'chay xe', 'tham gia giao thông', 'bằng lái', 'bang lai',
            'giấy phép lái xe', 'giay phep lai xe', 'bằng quốc tế', 'bang quoc te', 'idp',
            'luật giao thông', 'luat giao thong', 'luật lái xe', 'luat lai xe',
            'đổi bằng lái', 'doi bang lai', 'đổi bằng', 'doi bang',
            'nồng độ cồn', 'mũ bảo hiểm', 'vi phạm giao thông', 'bị phạt',
            'ngân hàng', 'ngan hang', 'mở tài khoản', 'mo tai khoan', 'tài khoản ngân hàng',
            'giấy phép lao động', 'giay phep lao dong', 'work permit',
            'driving license', 'driver license', 'international driving permit', 'traffic law', 'bank account'
        ]
        is_legal_vehicle = (
            any(kw in user_text for kw in luat_doisong_keywords) or
            bool(re.search(r'(luật|quy định|điều khiển).*(xe|ô tô|phương tiện|giao thông)', user_text)) or
            bool(re.search(r'xe (máy|ô tô).*(quy định|luật|điều khiển|bằng lái|phạt)', user_text))
        )
        if is_legal_vehicle:
            return {
                'code': 'luat_doisong',
                'name': 'Pháp luật & Đời sống',
                'cluster': 'faq',
                'icon': '⚖️'
            }

        # -------------------------------------------------------------
        # CỤM II: DỊCH VỤ & TIỆN ÍCH THƯƠNG MẠI
        # -------------------------------------------------------------
        # 4. Thuê nhà & Căn hộ
        nhathue_keywords = [
            'thuê nhà', 'thue nha', 'nhà thuê', 'nha thue', 'thuê phòng', 'thue phong',
            'không biết thuê', 'khong biet thue', 'không biết tìm nhà', 'khong biet tim nha',
            'thuê nhà ở đâu', 'thue nha o dau', 'thuê phòng ở đâu', 'thue phong o dau',
            'tìm nhà ở đâu', 'tim nha o dau', 'ở đâu cho thuê', 'chỗ nào cho thuê',
            'phòng trọ', 'phong tro', 'chung cư', 'chung cu',
            'tìm nhà', 'tim nha', 'tìm phòng', 'tim phong', 'homestay', 'chỗ ở', 'nơi ở',
            'thuê căn hộ', 'thue can ho', 'tìm căn hộ', 'tim can ho', 'căn hộ',
            'apartment', 'house for rent', 'room for rent', 'accommodation', 'where to rent'
        ]
        if any(kw in user_text for kw in nhathue_keywords) or re.search(r'\bcan ho\b', user_text):
            return {
                'code': 'nhathue',
                'name': 'Dịch vụ: Thuê nhà & Căn hộ',
                'cluster': 'service',
                'icon': '🏠'
            }

        # 5. Thuê xe máy & Ô tô (Chỉ dành cho dịch vụ thuê mướn xe)
        xe_keywords = [
            'thuê xe', 'thue xe', 'mướn xe', 'muon xe',
            'thuê xe máy', 'thue xe may', 'thuê ô tô', 'thue o to',
            'thuê xe ga', 'thuê xe số', 'tìm xe', 'tim xe', 'đặt xe', 'dat xe',
            'giá thuê xe', 'bảng giá xe',
            'motorbike rental', 'motorcycle rental', 'scooter rental', 'car rental', 'rent a car', 'rent a bike'
        ]
        is_rent_vehicle = (
            any(kw in user_text for kw in xe_keywords) or
            bool(re.search(r'(thuê|mướn|đặt|giá thuê).*(xe|ô tô|scooter|motorbike)', user_text))
        )
        if is_rent_vehicle:
            return {
                'code': 'xe',
                'name': 'Dịch vụ: Thuê xe máy & Ô tô',
                'cluster': 'service',
                'icon': '🛵'
            }

        # 6. Tour du lịch & Điểm đến tham quan, thiên nhiên
        tour_keywords = [
            'tour', 'du lịch', 'du lich', 'tham quan', 'dẫn tour', 'hướng dẫn viên',
            'đi chơi', 'di choi', 'thiên nhiên', 'thien nhien', 'ngắm cảnh', 'ngam canh',
            'check-in', 'check in', 'danh lam', 'thắng cảnh', 'thang canh',
            'khám phá', 'kham pha', 'địa điểm', 'dia diem', 'vui chơi', 'vui choi',
            'bà nà', 'sơn trà', 'hội an', 'ngũ hành sơn',
            'travel', 'trip', 'sightseeing', 'attraction', 'nature', 'places to visit'
        ]
        if any(kw in user_text for kw in tour_keywords):
            return {
                'code': 'tour',
                'name': 'Dịch vụ: Tour du lịch',
                'cluster': 'service',
                'icon': '✈️'
            }

        # 7. SIM & Viễn thông
        sim_keywords = [
            'sim', 'esim', '4g', '5g', 'gói cước', 'goi cuoc', 'viễn thông', 'vien thong',
            'viettel', 'vinaphone', 'mobifone', 'data sim'
        ]
        if any(kw in user_text for kw in sim_keywords):
            return {
                'code': 'sim',
                'name': 'Dịch vụ: SIM & 4G/5G',
                'cluster': 'service',
                'icon': '📱'
            }

        # 8. Việc làm
        vieclam_keywords = [
            'việc làm', 'viec lam', 'tìm việc', 'tim viec', 'tuyển dụng', 'tuyen dung',
            'lương', 'luong', 'job', 'jobs', 'career', 'internship', 'work in vietnam'
        ]
        if any(kw in user_text for kw in vieclam_keywords):
            return {
                'code': 'vieclam',
                'name': 'Dịch vụ: Việc làm',
                'cluster': 'service',
                'icon': '💼'
            }

        # -------------------------------------------------------------
        # CỤM III: TRÒ CHUYỆN THÔNG THƯỜNG / KHÁC
        # -------------------------------------------------------------
        return {
            'code': 'khac',
            'name': 'Trò chuyện thông thường',
            'cluster': 'other',
            'icon': '💬'
        }


class AdminConversationContextMessageSerializer(serializers.ModelSerializer):
    role_display = serializers.CharField(source='get_role_display', read_only=True)

    class Meta:
        model = ChatMessage
        fields = ['id', 'role', 'role_display', 'content', 'needs_review', 'created_at']


class AdminCreateFAQFromMessageSerializer(serializers.Serializer):
    topic = serializers.ChoiceField(choices=FAQTopicEnum.choices, default=FAQTopicEnum.VISA)
    language = serializers.CharField(max_length=10, default='vi')
    question = serializers.CharField(required=False, allow_blank=True)
    answer = serializers.CharField(required=False, allow_blank=True)
    content = serializers.CharField(required=False, allow_blank=True)

    def validate(self, attrs):
        content = attrs.get('content', '').strip()
        question = attrs.get('question', '').strip()
        answer = attrs.get('answer', '').strip()

        if not content:
            if not question or not answer:
                raise serializers.ValidationError("Vui long cung cap 'content' day du hoac ca 'question' va 'answer'.")
            attrs['content'] = f"Q: {question}\nA: {answer}"

        if len(attrs['content']) < 10:
            raise serializers.ValidationError("Noi dung FAQ phai co toi thieu 10 ky tu.")

        valid_langs = ['vi', 'en', 'ko', 'ja', 'zh', 'ru']
        if attrs.get('language', 'vi').lower() not in valid_langs:
            raise serializers.ValidationError(f"Ngon ngu khong hop le. Chon mot trong: {', '.join(valid_langs)}")

        return attrs


class AdminBulkResolveReviewSerializer(serializers.Serializer):
    message_ids = serializers.ListField(
        child=serializers.IntegerField(),
        allow_empty=False,
        help_text="Danh sach cac ID tin nhan can danh dau da xu ly"
    )


# ==========================================
# SERIALIZERS QUẢN TRỊ NGƯỜI DÙNG (UC-18)
# ==========================================

from apps.users.models import User, UserRole, AuthProvider, ForeignerProfile


class AdminUserListSerializer(serializers.ModelSerializer):
    display_name = serializers.SerializerMethodField()
    nationality_or_country = serializers.SerializerMethodField()
    avatar_url = serializers.SerializerMethodField()
    role_display = serializers.CharField(source='get_role_display', read_only=True)
    auth_provider_display = serializers.CharField(source='get_auth_provider_display', read_only=True)
    bookings_count = serializers.IntegerField(read_only=True, default=0)
    services_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = User
        fields = [
            'id',
            'username',
            'email',
            'display_name',
            'role',
            'role_display',
            'auth_provider',
            'auth_provider_display',
            'is_active',
            'is_locked_by_admin',
            'is_superuser',
            'preferred_language',
            'nationality_or_country',
            'avatar_url',
            'bookings_count',
            'services_count',
            'created_at',
            'date_joined',
            'last_login',
        ]

    def get_display_name(self, obj):
        if obj.role == UserRole.PROVIDER and hasattr(obj, 'provider_profile'):
            if obj.provider_profile.business_name:
                return obj.provider_profile.business_name
        if hasattr(obj, 'foreigner_profile') and obj.foreigner_profile.full_name:
            return obj.foreigner_profile.full_name
        full = f"{obj.first_name or ''} {obj.last_name or ''}".strip()
        return full or obj.username

    def get_nationality_or_country(self, obj):
        if hasattr(obj, 'foreigner_profile') and obj.foreigner_profile.nationality:
            return obj.foreigner_profile.nationality
        return obj.country_of_origin or ''

    def get_avatar_url(self, obj):
        if obj.avatar:
            return obj.avatar.url if hasattr(obj.avatar, 'url') else str(obj.avatar)
        return None


class AdminUserDetailSerializer(AdminUserListSerializer):
    foreigner_profile = serializers.SerializerMethodField()
    provider_profile = serializers.SerializerMethodField()
    activity_stats = serializers.SerializerMethodField()

    class Meta(AdminUserListSerializer.Meta):
        fields = AdminUserListSerializer.Meta.fields + [
            'first_name',
            'last_name',
            'country_of_origin',
            'bio',
            'foreigner_profile',
            'provider_profile',
            'activity_stats',
        ]

    def get_foreigner_profile(self, obj):
        if hasattr(obj, 'foreigner_profile'):
            fp = obj.foreigner_profile
            return {
                'full_name': fp.full_name,
                'nationality': fp.nationality,
                'visa_expiry_date': fp.visa_expiry_date,
            }
        return None

    def get_provider_profile(self, obj):
        if hasattr(obj, 'provider_profile'):
            pp = obj.provider_profile
            categories = list(
                pp.service_categories.order_by('-requested_at').values(
                    'id', 'category', 'status', 'requested_at'
                )
            )
            doc_url = None
            if pp.verification_document:
                doc_url = (
                    pp.verification_document.url
                    if hasattr(pp.verification_document, 'url')
                    else str(pp.verification_document)
                )
            data = {
                'id': pp.id,
                'business_name': pp.business_name,
                'verification_document_url': doc_url,
                'bank_code': pp.bank_code or '',
                'bank_account_no': pp.bank_account_no or '',
                'bank_account_holder': pp.bank_account_holder or '',
                'categories': categories,
            }
            # Chỉ trả số dư Ví doanh thu (chỉ đọc) đối với vai trò Provider
            if obj.role == UserRole.PROVIDER:
                data['revenue_wallet_balance'] = str(obj.wallet_balance)
            return data
        return None

    def get_activity_stats(self, obj):
        bookings_cnt = getattr(obj, 'bookings_count', None)
        if bookings_cnt is None:
            bookings_cnt = obj.bookings.count()

        services_cnt = getattr(obj, 'services_count', None)
        if services_cnt is None:
            services_cnt = (
                obj.provider_profile.services.count()
                if hasattr(obj, 'provider_profile')
                else 0
            )

        articles_cnt = (
            obj.authored_articles.count()
            if hasattr(obj, 'authored_articles')
            else 0
        )

        return {
            'bookings_count': bookings_cnt,
            'services_count': services_cnt,
            'articles_count': articles_cnt,
        }


class AdminUserUpdateSerializer(serializers.Serializer):
    role = serializers.ChoiceField(choices=UserRole.choices, required=False)
    is_active = serializers.BooleanField(required=False)
    preferred_language = serializers.ChoiceField(
        choices=['vi', 'en', 'ko', 'ja', 'zh', 'ru'],
        required=False,
    )
    country_of_origin = serializers.CharField(
        max_length=100, required=False, allow_blank=True
    )
    full_name = serializers.CharField(
        max_length=255, required=False, allow_blank=True
    )
    nationality = serializers.CharField(
        max_length=100, required=False, allow_blank=True
    )
    business_name = serializers.CharField(
        max_length=255, required=False, allow_blank=True
    )

