from rest_framework import serializers
from apps.users.models import ProviderServiceCategory, ProviderProfile
from apps.services.models import (
    Service, ServiceType, ServiceStatus,
    TourDetail, TourDeparture, ListingDetail,
    ServiceMedia
)


class ProviderProfileAdminSerializer(serializers.ModelSerializer):
    verification_document_url = serializers.SerializerMethodField()

    class Meta:
        model = ProviderProfile
        fields = [
            'id', 
            'business_name', 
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
    departures = AdminTourDepartureSerializer(many=True, read_only=True)

    class Meta:
        model = TourDetail
        fields = ['itinerary', 'max_seats_per_departure', 'departures']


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
        Trích xuất phân loại cụm Pháp luật (Visa hoặc Tạm trú) phục vụ việc hiển thị
        và tự động gán danh mục FAQ khi Admin tạo mới từ câu hỏi chưa trả lời được.
        """
        prev_user_msg = self.get_user_question(obj)
        user_text = (prev_user_msg or "").lower()
        bot_text = (obj.content or "").lower()
        combined = f"{user_text} {bot_text}"

        tam_tru_keywords = [
            'tạm trú', 'tam tru', 'thường trú', 'thuong tru', 'cư trú', 'cu tru',
            'khai báo tạm trú', 'khai bao tam tru', 'sổ tạm trú', 'so tam tru',
            'công an phường', 'cong an phuong', 'công an xã', 'cong an xa',
            'công an', 'cong an', 'residence', 'temporary residence',
            'регистрац', '暂住', '居留', 'ct07', 'ct08'
        ]
        if any(kw in user_text for kw in tam_tru_keywords):
            return {
                'code': 'tam_tru',
                'name': 'Đăng ký Tạm trú & Cư trú'
            }

        visa_keywords = [
            'visa', 'thị thực', 'thi thuc', 'nhập cảnh', 'nhap canh', 'xuất cảnh', 'xuat canh',
            'hộ chiếu', 'ho chieu', 'passport', 'e-visa', 'evisa', 'lao động', 'lao dong',
            'work permit', 'gia hạn', 'gia han', 'виз', '签证'
        ]
        if any(kw in user_text for kw in visa_keywords):
            return {
                'code': 'visa',
                'name': 'Thị thực & Xuất nhập cảnh'
            }

        if any(kw in combined for kw in tam_tru_keywords):
            return {
                'code': 'tam_tru',
                'name': 'Đăng ký Tạm trú & Cư trú'
            }

        return {
            'code': 'visa',
            'name': 'Thị thực & Xuất nhập cảnh'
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
