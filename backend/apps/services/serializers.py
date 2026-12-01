import datetime
from django.utils import timezone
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
    departure_time = serializers.TimeField(
        required=False,
        allow_null=True,
        format='%H:%M',
        input_formats=['%H:%M', '%H:%M:%S', 'iso-8601']
    )
    seats_available = serializers.IntegerField(required=False, default=20)
    cutoff_hours = serializers.SerializerMethodField()
    departure_datetime = serializers.SerializerMethodField()
    cutoff_datetime = serializers.SerializerMethodField()
    is_past_cutoff = serializers.SerializerMethodField()
    is_booking_open = serializers.SerializerMethodField()

    class Meta:
        model = TourDeparture
        fields = [
            'id', 'departure_date', 'departure_time', 'seats_available',
            'cutoff_hours', 'departure_datetime', 'cutoff_datetime',
            'is_past_cutoff', 'is_booking_open'
        ]

    def get_cutoff_hours(self, obj):
        return obj.get_cutoff_hours()

    def get_departure_datetime(self, obj):
        return timezone.localtime(obj.get_departure_datetime()).isoformat()

    def get_cutoff_datetime(self, obj):
        return timezone.localtime(obj.get_cutoff_datetime()).isoformat()

    def get_is_past_cutoff(self, obj):
        return obj.is_past_cutoff()

    def get_is_booking_open(self, obj):
        return (not obj.is_past_cutoff()) and (obj.seats_available > 0)


class TourDetailSerializer(serializers.ModelSerializer):
    tour_category = serializers.CharField(required=False, default='Văn hóa & Khám phá', allow_blank=True)
    duration_days = serializers.IntegerField(required=False, default=1, min_value=1)
    duration_nights = serializers.IntegerField(required=False, default=0, min_value=0)
    duration_display = serializers.CharField(read_only=True)
    default_departure_time = serializers.TimeField(
        required=False,
        default=datetime.time(8, 0),
        format='%H:%M',
        input_formats=['%H:%M', '%H:%M:%S', 'iso-8601']
    )
    booking_cutoff_hours = serializers.IntegerField(read_only=True)
    has_child_pricing = serializers.BooleanField(required=False, default=False)
    child_free_under_age = serializers.IntegerField(required=False, default=5, min_value=0, max_value=17)
    child_min_age = serializers.IntegerField(required=False, default=5, min_value=0, max_value=17)
    child_max_age = serializers.IntegerField(required=False, default=11, min_value=1, max_value=17)
    child_price = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, default=0)
    pickup_type = serializers.ChoiceField(
        choices=['meeting_point', 'customer_location'],
        required=False,
        default='meeting_point'
    )
    meeting_point_address = serializers.CharField(required=False, allow_blank=True, default='')
    cancellation_policy_tier = serializers.ChoiceField(
        choices=['flexible', 'moderate', 'strict'],
        required=False,
        default='moderate'
    )
    refund_policy = serializers.CharField(required=False, allow_blank=True, default='')
    is_active_visibility = serializers.BooleanField(required=False, default=True)
    max_seats_per_departure = serializers.IntegerField(required=False, default=20)
    itinerary = serializers.JSONField(required=False, default=list)
    departures = TourDepartureSerializer(many=True, required=False)

    class Meta:
        model = TourDetail
        fields = [
            'tour_category', 'duration_days', 'duration_nights', 'duration_display',
            'default_departure_time', 'booking_cutoff_hours',
            'has_child_pricing', 'child_free_under_age', 'child_min_age', 'child_max_age',
            'child_price', 'pickup_type', 'meeting_point_address',
            'cancellation_policy_tier', 'refund_policy', 'is_active_visibility',
            'itinerary', 'max_seats_per_departure', 'departures'
        ]

    def validate(self, attrs):
        p_type = attrs.get('pickup_type')
        if p_type is None and self.instance:
            p_type = self.instance.pickup_type
        m_addr = attrs.get('meeting_point_address')
        if m_addr is None and self.instance:
            m_addr = self.instance.meeting_point_address

        if p_type == 'meeting_point' and m_addr is not None and not str(m_addr).strip():
            attrs['meeting_point_address'] = ''
        elif m_addr is not None:
            attrs['meeting_point_address'] = str(m_addr).strip()

        has_child = attrs.get('has_child_pricing')
        if has_child is None and self.instance:
            has_child = self.instance.has_child_pricing
        free_under = attrs.get('child_free_under_age')
        if free_under is None and self.instance:
            free_under = self.instance.child_free_under_age
        min_age = attrs.get('child_min_age')
        if min_age is None and self.instance:
            min_age = self.instance.child_min_age
        max_age = attrs.get('child_max_age')
        if max_age is None and self.instance:
            max_age = self.instance.child_max_age
        c_price = attrs.get('child_price')
        if c_price is None and self.instance:
            c_price = self.instance.child_price

        if has_child:
            if min_age is not None and max_age is not None and min_age > max_age:
                raise serializers.ValidationError({
                    'child_max_age': 'Tuổi tối đa của trẻ em phải lớn hơn hoặc bằng tuổi bắt đầu tính vé trẻ em.'
                })
            if free_under is not None and min_age is not None and free_under > min_age:
                raise serializers.ValidationError({
                    'child_free_under_age': 'Độ tuổi miễn phí (dưới X tuổi) không được vượt quá tuổi bắt đầu tính vé trẻ em.'
                })
            if c_price is not None and float(c_price) < 0:
                raise serializers.ValidationError({
                    'child_price': 'Giá vé trẻ em không được nhỏ hơn 0.'
                })
        else:
            if 'child_price' not in attrs and not self.instance:
                attrs['child_price'] = 0

        return attrs


class ListingDetailSerializer(serializers.ModelSerializer):
    area_sqm = serializers.DecimalField(max_digits=8, decimal_places=2, required=False, allow_null=True)
    min_lease_months = serializers.IntegerField(required=False, allow_null=True, default=1)
    allows_short_term = serializers.BooleanField(required=False, default=False)
    daily_price = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, allow_null=True)
    min_lease_days = serializers.IntegerField(required=False, default=1, min_value=1)
    deposit_amount = serializers.DecimalField(max_digits=12, decimal_places=2, required=False, allow_null=True)
    extra_attributes = serializers.JSONField(required=False, default=dict)

    class Meta:
        model = ListingDetail
        fields = [
            'area_sqm', 'min_lease_months',
            'allows_short_term', 'daily_price', 'min_lease_days',
            'deposit_amount', 'extra_attributes'
        ]

    def validate(self, attrs):
        allows_st = attrs.get('allows_short_term')
        if allows_st is None and self.instance:
            allows_st = self.instance.allows_short_term
        d_price = attrs.get('daily_price')
        if d_price is None and self.instance:
            d_price = self.instance.daily_price
        if allows_st and (d_price is None or float(d_price) <= 0):
            raise serializers.ValidationError({
                'daily_price': 'Vui lòng nhập đơn giá thuê theo ngày lớn hơn 0 khi bật cho phép thuê ngắn ngày.'
            })
        return attrs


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
                if not dep.get('departure_time'):
                    dep['departure_time'] = tour_detail.default_departure_time or datetime.time(8, 0)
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
                    dep_time = dep.get('departure_time') or tour_detail.default_departure_time or datetime.time(8, 0)
                    existing_dep = tour_detail.departures.filter(departure_date=dep_date).first()
                    if existing_dep:
                        update_fields = []
                        if 'seats_available' in dep:
                            existing_dep.seats_available = dep['seats_available']
                            update_fields.append('seats_available')
                        if existing_dep.departure_time != dep_time:
                            existing_dep.departure_time = dep_time
                            update_fields.append('departure_time')
                        if update_fields:
                            existing_dep.save(update_fields=update_fields)
                    else:
                        dep['departure_time'] = dep_time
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
    allows_short_term = serializers.SerializerMethodField()
    daily_price = serializers.SerializerMethodField()
    min_lease_days = serializers.SerializerMethodField()
    deposit_amount = serializers.SerializerMethodField()
    extra_attributes = serializers.SerializerMethodField()
    # Các trường mở rộng cho Tour chuyên nghiệp & Đánh giá sao
    tour_category = serializers.SerializerMethodField()
    duration_display = serializers.SerializerMethodField()
    duration_days = serializers.SerializerMethodField()
    duration_nights = serializers.SerializerMethodField()
    has_child_pricing = serializers.SerializerMethodField()
    child_free_under_age = serializers.SerializerMethodField()
    child_min_age = serializers.SerializerMethodField()
    child_max_age = serializers.SerializerMethodField()
    child_price = serializers.SerializerMethodField()
    pickup_type = serializers.SerializerMethodField()
    meeting_point_address = serializers.SerializerMethodField()
    cancellation_policy_tier = serializers.SerializerMethodField()
    refund_policy = serializers.SerializerMethodField()
    is_active_visibility = serializers.SerializerMethodField()
    default_departure_time = serializers.SerializerMethodField()
    booking_cutoff_hours = serializers.SerializerMethodField()
    handover_time = serializers.SerializerMethodField()
    avg_rating = serializers.SerializerMethodField()
    review_count = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = [
            'id', 'service_type', 'title', 'price', 'description',
            'primary_image', 'region', 'region_name',
            'category', 'category_name',
            'provider', 'provider_business_name',
            'next_departure', 'seats_available',
            'area_sqm', 'min_lease_months', 'allows_short_term', 'daily_price', 'min_lease_days',
            'deposit_amount', 'extra_attributes',
            'tour_category', 'duration_display', 'duration_days', 'duration_nights',
            'has_child_pricing', 'child_free_under_age', 'child_min_age', 'child_max_age',
            'child_price', 'pickup_type', 'meeting_point_address',
            'cancellation_policy_tier', 'refund_policy', 'is_active_visibility',
            'default_departure_time', 'booking_cutoff_hours', 'handover_time',
            'avg_rating', 'review_count',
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
            now = timezone.now()
            today = timezone.localdate()
            deps = [
                d for d in obj.tour_detail.departures.all()
                if d.departure_date >= today and d.seats_available > 0 and not d.is_past_cutoff(now)
            ]
            if deps:
                deps.sort(key=lambda x: (x.departure_date, x.get_effective_departure_time()))
                return deps[0].departure_date.isoformat()
        return None

    def get_seats_available(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            now = timezone.now()
            today = timezone.localdate()
            deps = [
                d for d in obj.tour_detail.departures.all()
                if d.departure_date >= today and d.seats_available > 0 and not d.is_past_cutoff(now)
            ]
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

    def get_allows_short_term(self, obj):
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            return bool(getattr(obj.listing_detail, 'allows_short_term', False))
        return False

    def get_daily_price(self, obj):
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            return obj.listing_detail.daily_price
        return None

    def get_min_lease_days(self, obj):
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            return getattr(obj.listing_detail, 'min_lease_days', 1) or 1
        return 1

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

    def get_has_child_pricing(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            td = obj.tour_detail
            if getattr(td, 'has_child_pricing', False):
                return True
            return float(getattr(td, 'child_price', 0) or 0) > 0
        return False

    def get_child_free_under_age(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'child_free_under_age', 5)
        return 5

    def get_child_min_age(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'child_min_age', 5)
        return 5

    def get_child_max_age(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'child_max_age', 11)
        return 11

    def get_child_price(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'child_price', 0)
        return 0

    def get_pickup_type(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'pickup_type', 'meeting_point')
        return None

    def get_meeting_point_address(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'meeting_point_address', '')
        return ''

    def get_cancellation_policy_tier(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'cancellation_policy_tier', 'moderate')
        return None

    def get_refund_policy(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'refund_policy', '')
        return None

    def get_is_active_visibility(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return getattr(obj.tour_detail, 'is_active_visibility', True)
        return True

    def get_default_departure_time(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            dt = getattr(obj.tour_detail, 'default_departure_time', None) or datetime.time(8, 0)
            return dt.strftime('%H:%M')
        return None

    def get_booking_cutoff_hours(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return obj.tour_detail.booking_cutoff_hours
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            return obj.listing_detail.booking_cutoff_hours
        return 0

    def get_handover_time(self, obj):
        if hasattr(obj, 'listing_detail') and obj.listing_detail:
            return obj.listing_detail.get_handover_time().strftime('%H:%M')
        return None

    def _get_service_reviews_qs(self, obj):
        from django.db.models import Q
        from apps.interactions.models import Booking, Review, ReviewContentType
        booking_ids = list(
            Booking.objects.filter(
                Q(service_id=obj.id) | Q(tour_departure__tour_detail__service_id=obj.id)
            ).values_list('id', flat=True)
        )
        if not booking_ids:
            return Review.objects.none()
        return Review.objects.filter(
            content_type=ReviewContentType.BOOKING,
            object_id__in=booking_ids,
            is_hidden=False,
        ).select_related('user', 'user__foreigner_profile').order_by('-created_at')

    def get_avg_rating(self, obj):
        from django.db.models import Avg
        qs = self._get_service_reviews_qs(obj)
        agg = qs.aggregate(avg=Avg('rating'))
        return round(float(agg['avg']), 1) if agg['avg'] is not None else 0.0

    def get_review_count(self, obj):
        return self._get_service_reviews_qs(obj).count()


class PublicServiceDetailSerializer(PublicServiceListSerializer):
    media_files = ServiceMediaSerializer(many=True, read_only=True)
    itinerary = serializers.SerializerMethodField()
    departures = serializers.SerializerMethodField()
    reviews = serializers.SerializerMethodField()
    related_services = serializers.SerializerMethodField()

    class Meta:
        model = Service
        fields = PublicServiceListSerializer.Meta.fields + [
            'media_files', 'itinerary', 'departures', 'reviews', 'related_services'
        ]

    def get_reviews(self, obj):
        qs = self._get_service_reviews_qs(obj)[:20]
        results = []
        for r in qs:
            profile = getattr(r.user, 'foreigner_profile', None)
            display_name = (profile.full_name if profile and profile.full_name else '') or r.user.username
            nationality = (profile.nationality if profile and profile.nationality else '')
            results.append({
                'id': r.id,
                'user_name': display_name,
                'nationality': nationality,
                'rating': r.rating,
                'comment': r.comment or '',
                'created_at': r.created_at,
            })
        return results

    def get_itinerary(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            return obj.tour_detail.itinerary or []
        return []

    def get_departures(self, obj):
        if obj.service_type == ServiceType.TOUR and hasattr(obj, 'tour_detail') and obj.tour_detail:
            today = timezone.localdate()
            deps = [d for d in obj.tour_detail.departures.all() if d.departure_date >= today]
            deps.sort(key=lambda x: (x.departure_date, x.get_effective_departure_time()))
            return TourDepartureSerializer(deps, many=True).data
        return []

    def get_related_services(self, obj):
        # Trả về top 4 dịch vụ cùng loại hình hoặc khu vực để gợi ý
        related_qs = Service.objects.filter(
            status=ServiceStatus.PUBLISHED,
            service_type=obj.service_type
        ).exclude(pk=obj.pk).select_related('provider', 'category', 'region').prefetch_related('media_files')[:4]
        return PublicServiceListSerializer(related_qs, many=True, context=self.context).data
