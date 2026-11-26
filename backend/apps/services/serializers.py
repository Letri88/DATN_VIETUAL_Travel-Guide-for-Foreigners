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

    def to_representation(self, instance):
        ret = super().to_representation(instance)
        request = self.context.get('request') if hasattr(self, 'context') else None
        for field in ['file_url', 'thumbnail_url']:
            val = ret.get(field)
            if val and val.startswith('/'):
                if request:
                    ret[field] = request.build_absolute_uri(val)
                else:
                    ret[field] = f"http://localhost:8000{val}"
        return ret


class TourDepartureSerializer(serializers.ModelSerializer):
    seats_available = serializers.IntegerField(required=False, default=20)

    class Meta:
        model = TourDeparture
        fields = ['id', 'departure_date', 'seats_available']


class TourDetailSerializer(serializers.ModelSerializer):
    tour_category = serializers.CharField(required=False, default='Văn hóa & Khám phá', allow_blank=True)
    duration_days = serializers.IntegerField(required=False, default=1, min_value=1)
    duration_nights = serializers.IntegerField(required=False, default=0, min_value=0)
    duration_display = serializers.CharField(read_only=True)
    child_price = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, default=0)
    refund_policy = serializers.CharField(required=False, allow_blank=True, default='')
    is_active_visibility = serializers.BooleanField(required=False, default=True)
    max_seats_per_departure = serializers.IntegerField(required=False, default=20)
    itinerary = serializers.JSONField(required=False, default=list)
    departures = TourDepartureSerializer(many=True, required=False)

    class Meta:
        model = TourDetail
        fields = [
            'tour_category', 'duration_days', 'duration_nights', 'duration_display',
            'child_price', 'refund_policy', 'is_active_visibility',
            'itinerary', 'max_seats_per_departure', 'departures'
        ]


class ListingDetailSerializer(serializers.ModelSerializer):
    area_sqm = serializers.DecimalField(max_digits=8, decimal_places=2, required=False, allow_null=True)
    min_lease_months = serializers.IntegerField(required=False, allow_null=True, default=1)
    deposit_amount = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, allow_null=True)
    extra_attributes = serializers.JSONField(required=False, default=dict)

    class Meta:
        model = ListingDetail
        fields = ['area_sqm', 'min_lease_months', 'deposit_amount', 'extra_attributes']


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

    def validate_category(self, value):
        if not value.is_active:
            raise serializers.ValidationError("Danh mục dịch vụ này hiện đang ngưng hoạt động, không thể chọn.")
        return value

    def validate_region(self, value):
        if not value.is_active:
            raise serializers.ValidationError("Khu vực địa lý này hiện đang ngưng hoạt động, không thể chọn.")
        return value

    def validate(self, attrs):
        category = attrs.get('category') or (self.instance.category if self.instance else None)
        service_type = attrs.get('service_type') or (self.instance.service_type if self.instance else None)

        if category and service_type:
            cat_type = str(category.service_type).lower()
            bookable_types = {'bookable', 'tour'}
            listing_types = {'listing', 'house', 'vehicle', 'sim', 'job'}

            if service_type == ServiceType.TOUR:
                if cat_type not in bookable_types:
                    raise serializers.ValidationError({
                        "category": f"Danh mục '{category.name}' không áp dụng cho Tour du lịch (cần danh mục dạng Bookable/Tour)."
                    })
            else:
                if cat_type not in listing_types:
                    raise serializers.ValidationError({
                        "category": f"Danh mục '{category.name}' không áp dụng cho dịch vụ tin đăng '{service_type}' (cần danh mục dạng Listing)."
                    })

        return super().validate(attrs)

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
                # Cơ chế Upsert thông minh: Tránh lỗi ProtectedError khi có Booking tham chiếu đến ngày khởi hành
                incoming_dates = set()
                for dep in departures_data:
                    dep_date = dep.get('departure_date')
                    if not dep_date:
                        continue
                    incoming_dates.add(dep_date)
                    existing_dep = tour_detail.departures.filter(departure_date=dep_date).first()
                    if existing_dep:
                        # Cập nhật số chỗ trống nếu có
                        if 'seats_available' in dep:
                            existing_dep.seats_available = dep['seats_available']
                            existing_dep.save(update_fields=['seats_available'])
                    else:
                        TourDeparture.objects.create(tour_detail=tour_detail, **dep)

                # Với các ngày khởi hành cũ không còn trong danh sách gửi lên:
                # Chỉ xóa an toàn nếu ngày đó CHƯA CÓ đơn đặt tour nào (tránh lỗi ProtectedError)
                obsolete_departures = tour_detail.departures.exclude(departure_date__in=incoming_dates)
                for old_dep in obsolete_departures:
                    if not old_dep.bookings.exists():
                        old_dep.delete()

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


class PublicServiceListSerializer(serializers.ModelSerializer):
    category_name = serializers.CharField(source='category.name', read_only=True)
    region_name = serializers.CharField(source='region.name', read_only=True)
    provider_business_name = serializers.CharField(source='provider.business_name', read_only=True)
    primary_image = serializers.SerializerMethodField()
    next_departure = serializers.SerializerMethodField()
    seats_available = serializers.SerializerMethodField()
    area_sqm = serializers.SerializerMethodField()
    min_lease_months = serializers.SerializerMethodField()
    deposit_amount = serializers.SerializerMethodField()
    extra_attributes = serializers.SerializerMethodField()
    # Các trường mở rộng cho Tour chuyên nghiệp
    tour_category = serializers.SerializerMethodField()
    duration_display = serializers.SerializerMethodField()
    duration_days = serializers.SerializerMethodField()
    duration_nights = serializers.SerializerMethodField()
    child_price = serializers.SerializerMethodField()
    refund_policy = serializers.SerializerMethodField()
    is_active_visibility = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = [
            'id', 'service_type', 'title', 'price', 'description',
            'primary_image', 'region', 'region_name',
            'category', 'category_name',
            'provider', 'provider_business_name',
            'next_departure', 'seats_available',
            'area_sqm', 'min_lease_months', 'deposit_amount', 'extra_attributes',
            'tour_category', 'duration_display', 'duration_days', 'duration_nights',
            'child_price', 'refund_policy', 'is_active_visibility',
            'created_at'
        ]

    def get_primary_image(self, obj):
        # 1. Tận dụng cache in-memory prefetched để khử triệt để N+1 query
        media_list = list(obj.media_files.all()) if hasattr(obj, 'media_files') else []
        file_url = None
        if media_list:
            file_url = media_list[0].file_url

        if file_url:
            request = self.context.get('request') if hasattr(self, 'context') else None
            if file_url.startswith('/'):
                if request:
                    return request.build_absolute_uri(file_url)
                return f"http://localhost:8000{file_url}"
            return file_url

        fallbacks = {
            ServiceType.TOUR: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
            ServiceType.HOUSE: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
            ServiceType.VEHICLE: 'https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=800&q=80',
            ServiceType.SIM: 'https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=800&q=80',
            ServiceType.JOB: 'https://images.unsplash.com/photo-1486312338219-ce68d2c6f44d?auto=format&fit=crop&w=800&q=80',
        }
        return fallbacks.get(obj.service_type, 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80')

    def get_next_departure(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            from django.utils import timezone
            today = timezone.now().date()
            # Dùng cache in-memory thay vì query riêng biệt
            deps = [d for d in obj.tour_detail.departures.all() if d.departure_date >= today and d.seats_available > 0]
            if deps:
                deps.sort(key=lambda x: x.departure_date)
                return deps[0].departure_date.isoformat()
        return None

    def get_seats_available(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            from django.utils import timezone
            today = timezone.now().date()
            deps = [d for d in obj.tour_detail.departures.all() if d.departure_date >= today and d.seats_available > 0]
            if deps:
                return sum(d.seats_available for d in deps)
            return 0
        return None

    def get_area_sqm(self, obj):
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            return obj.listing_detail.area_sqm
        return None

    def get_min_lease_months(self, obj):
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            return obj.listing_detail.min_lease_months
        return None

    def get_deposit_amount(self, obj):
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            if obj.listing_detail.deposit_amount is not None:
                return obj.listing_detail.deposit_amount
            # Mac dinh tien coc la 1 thang tien thue
            return obj.price
        return None

    def get_extra_attributes(self, obj):
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            return obj.listing_detail.extra_attributes or {}
        return {}

    def get_tour_category(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'tour_category', 'Văn hóa & Khám phá')
        return None

    def get_duration_display(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'duration_display', '1 Ngày')
        return None

    def get_duration_days(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'duration_days', 1)
        return None

    def get_duration_nights(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'duration_nights', 0)
        return None

    def get_child_price(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'child_price', 0)
        return 0

    def get_refund_policy(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'refund_policy', '')
        return None

    def get_is_active_visibility(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'is_active_visibility', True)
        return True


class PublicServiceDetailSerializer(PublicServiceListSerializer):
    media_files = ServiceMediaSerializer(many=True, read_only=True)
    itinerary = serializers.SerializerMethodField()
    departures = serializers.SerializerMethodField()
    related_services = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = PublicServiceListSerializer.Meta.fields + [
            'media_files', 'itinerary', 'departures', 'related_services'
        ]

    def get_itinerary(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return obj.tour_detail.itinerary or []
        return []

    def get_departures(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            from django.utils import timezone
            deps = [d for d in obj.tour_detail.departures.all() if d.departure_date >= timezone.now().date()]
            deps.sort(key=lambda x: x.departure_date)
            return TourDepartureSerializer(deps, many=True).data
        return []

    def get_related_services(self, obj):
        # Trả về top 4 dịch vụ cùng loại hình hoặc khu vực để gợi ý
        related_qs = Service.objects.filter(
            status=ServiceStatus.PUBLISHED,
            service_type=obj.service_type
        ).exclude(pk=obj.pk).select_related('provider', 'category', 'region').prefetch_related('media_files')[:4]
        return PublicServiceListSerializer(related_qs, many=True, context=self.context).data
