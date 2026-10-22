from rest_framework import serializers
from django.db.models import Count
from .models import Category, Region, ServiceTypeEnum
from apps.services.models import Service


class ServiceMasterDataSimpleSerializer(serializers.ModelSerializer):
    """
    Serializer don gian tra ve thong tin cac bai dang dich vu truc thuoc Category hoac Region.
    """
    provider_name = serializers.CharField(source='provider.business_name', read_only=True)
    provider_id = serializers.IntegerField(source='provider.id', read_only=True)
    status_display = serializers.CharField(source='get_status_display', read_only=True)
    service_type_display = serializers.CharField(source='get_service_type_display', read_only=True)

    class Meta:
        model = Service
        fields = [
            'id', 'title', 'service_type', 'service_type_display',
            'status', 'status_display', 'price', 'provider_id',
            'provider_name', 'created_at'
        ]


class CategorySerializer(serializers.ModelSerializer):
    """
    Serializer cho danh muc dich vu (Category) dung chung toan he thong.
    """
    services_count = serializers.IntegerField(read_only=True, default=0)
    service_type_display = serializers.CharField(source='get_service_type_display', read_only=True)

    class Meta:
        model = Category
        fields = ['id', 'name', 'service_type', 'service_type_display', 'is_active', 'services_count']

    def validate_name(self, value):
        name = value.strip()
        if not name:
            raise serializers.ValidationError("Ten danh muc khong duoc de trong.")
        return name

    def validate(self, attrs):
        name = attrs.get('name', self.instance.name if self.instance else '')
        service_type = attrs.get('service_type', self.instance.service_type if self.instance else '')
        
        qs = Category.objects.filter(name__iexact=name.strip(), service_type=service_type)
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
            
        if qs.exists():
            raise serializers.ValidationError({
                "name": f"Danh muc '{name}' voi loai hinh '{service_type}' da ton tai trong he thong."
            })
            
        return attrs


class RegionSerializer(serializers.ModelSerializer):
    """
    Serializer cho khu vuc dia ly / tinh thanh (Region) dung chung toan he thong.
    """
    services_count = serializers.IntegerField(read_only=True, default=0)

    class Meta:
        model = Region
        fields = ['id', 'name', 'province', 'is_active', 'services_count']

    def validate_name(self, value):
        name = value.strip()
        if not name:
            raise serializers.ValidationError("Ten dia phuong / quan huyen khong duoc de trong.")
        return name

    def validate_province(self, value):
        province = value.strip()
        if not province:
            raise serializers.ValidationError("Ten tinh / thanh pho khong duoc de trong.")
        return province

    def validate(self, attrs):
        name = attrs.get('name', self.instance.name if self.instance else '')
        province = attrs.get('province', self.instance.province if self.instance else '')
        
        qs = Region.objects.filter(name__iexact=name.strip(), province__iexact=province.strip())
        if self.instance:
            qs = qs.exclude(pk=self.instance.pk)
            
        if qs.exists():
            raise serializers.ValidationError({
                "name": f"Khu vuc '{name}, {province}' da ton tai trong he thong."
            })
            
        return attrs
