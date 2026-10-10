from rest_framework import serializers
from .models import (
    Service, ServiceType, ServiceStatus,
    TourDetail, TourDeparture, ListingDetail,
    ServiceMedia, MediaTypeEnum
)
from apps.common.models import Category, Region

class ServiceMediaSerializer(serializers.ModelSerializer):
    media_type = serializers.CharField(default=MediaTypeEnum.IMAGE, required=False)
    file_url = serializers.CharField(max_length=500, required=True)
    thumbnail_url = serializers.CharField(max_length=500, required=False, allow_blank=True, allow_null=True, default='')
    order_index = serializers.IntegerField(required=False, default=0)

    class Meta:
        model = ServiceMedia
        fields = ['id', 'media_type', 'file_url', 'thumbnail_url', 'duration_seconds', 'order_index']


class TourDepartureSerializer(serializers.ModelSerializer):
    seats_available = serializers.IntegerField(required=False, default=20)

    class Meta:
        model = TourDeparture
        fields = ['id', 'departure_date', 'seats_available']


class TourDetailSerializer(serializers.ModelSerializer):
    max_seats_per_departure = serializers.IntegerField(required=False, default=20)
    itinerary = serializers.JSONField(required=False, default=list)
    departures = TourDepartureSerializer(many=True, required=False)

    class Meta:
        model = TourDetail
        fields = ['itinerary', 'max_seats_per_departure', 'departures']


class ListingDetailSerializer(serializers.ModelSerializer):
    area_sqm = serializers.DecimalField(max_digits=8, decimal_places=2, required=False, allow_null=True)
    min_lease_months = serializers.IntegerField(required=False, allow_null=True, default=1)
    extra_attributes = serializers.JSONField(required=False, default=dict)

    class Meta:
        model = ListingDetail
        fields = ['area_sqm', 'min_lease_months', 'extra_attributes']


class ServiceSerializer(serializers.ModelSerializer):
    description = serializers.CharField(required=False, allow_blank=True, default='')
    tour_detail = TourDetailSerializer(required=False, allow_null=True)
    listing_detail = ListingDetailSerializer(required=False, allow_null=True)
    media_files = ServiceMediaSerializer(many=True, required=False)
    
    category_name = serializers.CharField(source='category.name', read_only=True)
    region_name = serializers.CharField(source='region.name', read_only=True)
    provider_business_name = serializers.CharField(source='provider.business_name', read_only=True)

    class Meta:
        model = Service
        fields = [
            'id', 'provider', 'provider_business_name',
            'category', 'category_name',
            'region', 'region_name',
            'service_type', 'title', 'description', 'price',
            'status', 'rejection_reason', 'created_at', 'updated_at',
            'tour_detail', 'listing_detail', 'media_files'
        ]
        read_only_fields = ['id', 'provider', 'status', 'rejection_reason', 'created_at', 'updated_at']

    def validate_price(self, value):
        if value < 0:
            raise serializers.ValidationError("Giá dịch vụ không được nhỏ hơn 0.")
        return value

    def create(self, validated_data):
        tour_detail_data = validated_data.pop('tour_detail', None)
        listing_detail_data = validated_data.pop('listing_detail', None)
        media_files_data = validated_data.pop('media_files', None)

        # Mọi dịch vụ khi tạo mới luôn ở trạng thái pending_review
        validated_data['status'] = ServiceStatus.PENDING_REVIEW
        validated_data['rejection_reason'] = None
        service = Service.objects.create(**validated_data)

        # Xử lý đa hình cho Tour
        if service.service_type == ServiceType.TOUR:
            departures_data = []
            if tour_detail_data:
                departures_data = tour_detail_data.pop('departures', [])
                tour_detail = TourDetail.objects.create(service=service, **tour_detail_data)
            else:
                tour_detail = TourDetail.objects.create(service=service, itinerary=[], max_seats_per_departure=20)
                
            for dep in departures_data:
                TourDeparture.objects.create(tour_detail=tour_detail, **dep)

        # Xử lý đa hình cho Listing (House, Vehicle, Sim, Job)
        elif service.service_type in [ServiceType.HOUSE, ServiceType.VEHICLE, ServiceType.SIM, ServiceType.JOB]:
            if listing_detail_data:
                ListingDetail.objects.create(service=service, **listing_detail_data)
            else:
                ListingDetail.objects.create(service=service)

        # Xử lý media files
        if media_files_data:
            for idx, media_item in enumerate(media_files_data):
                if 'order_index' not in media_item:
                    media_item['order_index'] = idx
                ServiceMedia.objects.create(service=service, **media_item)

        return service

    def update(self, instance, validated_data):
        tour_detail_data = validated_data.pop('tour_detail', None)
        listing_detail_data = validated_data.pop('listing_detail', None)
        media_files_data = validated_data.pop('media_files', None)

        # Không cho phép thay đổi loại hình service_type sau khi tạo để bảo toàn tính toàn vẹn dữ liệu đa hình
        validated_data.pop('service_type', None)

        # QUY TẮC CỐT LÕI CHỨC NĂNG #17: Mọi thay đổi đều chuyển về trạng thái pending_review và xóa lý do từ chối cũ
        instance.status = ServiceStatus.PENDING_REVIEW
        instance.rejection_reason = None

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        # Cập nhật chi tiết Tour
        if instance.service_type == ServiceType.TOUR and tour_detail_data is not None:
            departures_data = tour_detail_data.pop('departures', None)
            tour_detail, _ = TourDetail.objects.get_or_create(service=instance)
            for attr, val in tour_detail_data.items():
                setattr(tour_detail, attr, val)
            tour_detail.save()

            if departures_data is not None:
                tour_detail.departures.all().delete()
                for dep in departures_data:
                    TourDeparture.objects.create(tour_detail=tour_detail, **dep)

        # Cập nhật chi tiết Listing
        elif instance.service_type in [ServiceType.HOUSE, ServiceType.VEHICLE, ServiceType.SIM, ServiceType.JOB] and listing_detail_data is not None:
            listing_detail, _ = ListingDetail.objects.get_or_create(service=instance)
            for attr, val in listing_detail_data.items():
                setattr(listing_detail, attr, val)
            listing_detail.save()

        # Cập nhật media files
        if media_files_data is not None:
            instance.media_files.all().delete()
            for idx, media_item in enumerate(media_files_data):
                if 'order_index' not in media_item:
                    media_item['order_index'] = idx
                ServiceMedia.objects.create(service=instance, **media_item)

        return instance
