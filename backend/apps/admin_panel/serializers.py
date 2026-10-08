from rest_framework import serializers
from apps.users.models import ProviderServiceCategory, ProviderProfile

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
                    "rejection_reason": "Lý do từ chối là bắt buộc khi từ chối hồ sơ."
                })
        return attrs
