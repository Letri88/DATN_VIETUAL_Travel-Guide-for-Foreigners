from rest_framework.permissions import AllowAny
from django.db.models import Q, ProtectedError
from django.core.paginator import Paginator
import os
import uuid
from django.conf import settings
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework import status
from rest_framework.parsers import MultiPartParser, FormParser
from django.db import transaction

from .models import Service, ServiceType, ServiceStatus
from .serializers import ServiceSerializer, PublicServiceListSerializer, PublicServiceDetailSerializer
from apps.common.models import Category, Region
from apps.users.permissions import IsProvider, IsOwnerProvider, IsApprovedForCategory, IsAdmin

class ServiceMediaUploadView(APIView):
    """
    API Tải lên tệp đa phương tiện (hình ảnh) cho dịch vụ Provider.
    Hỗ trợ tải lên 1 hoặc nhiều ảnh cùng lúc (batch upload).
    Lưu trữ file an toàn vào MEDIA_ROOT / 'services' và trả về danh sách URL.
    """
    permission_classes = [IsProvider | IsAdmin]
    parser_classes = [MultiPartParser, FormParser]

    def post(self, request):
        # Lấy danh sách files (hỗ trợ keys 'files', 'images', hoặc fallback 'file', 'image')
        files = request.FILES.getlist('files') or request.FILES.getlist('images')
        if not files:
            single_file = request.FILES.get('file') or request.FILES.get('image')
            if single_file:
                files = [single_file]

        if not files:
            return Response({"error": "Vui lòng chọn ít nhất một tệp ảnh để tải lên."}, status=status.HTTP_400_BAD_REQUEST)

        # Kiểm tra định dạng ảnh
        allowed_extensions = ['.jpg', '.jpeg', '.png', '.webp', '.gif']
        max_size = 10 * 1024 * 1024  # 10MB mỗi file
        upload_dir = os.path.join(settings.MEDIA_ROOT, 'services')
        os.makedirs(upload_dir, exist_ok=True)
        media_url = getattr(settings, 'MEDIA_URL', '/media/').rstrip('/')

        saved_files = []
        for file_obj in files:
            ext = os.path.splitext(file_obj.name)[1].lower()
            if ext not in allowed_extensions:
                return Response(
                    {"error": f"Định dạng tệp '{file_obj.name}' ({ext}) không được hỗ trợ. Vui lòng chọn ảnh định dạng: {', '.join(allowed_extensions)}."},
                    status=status.HTTP_400_BAD_REQUEST
                )
            if file_obj.size > max_size:
                return Response(
                    {"error": f"Tệp '{file_obj.name}' có dung lượng vượt quá giới hạn 10MB."},
                    status=status.HTTP_400_BAD_REQUEST
                )

            safe_filename = f"service_{uuid.uuid4().hex[:12]}{ext}"
            destination_path = os.path.join(upload_dir, safe_filename)
            with open(destination_path, "wb+") as destination:
                for chunk in file_obj.chunks():
                    destination.write(chunk)

            file_url = f"{media_url}/services/{safe_filename}"
            saved_files.append({
                "file_url": file_url,
                "thumbnail_url": file_url,
                "media_type": "image",
                "filename": safe_filename,
                "original_name": file_obj.name
            })

        return Response({
            "message": f"Tải lên {len(saved_files)} hình ảnh thành công.",
            "files": saved_files,
            "file_url": saved_files[0]["file_url"] if saved_files else "",
            "thumbnail_url": saved_files[0]["thumbnail_url"] if saved_files else "",
            "media_type": "image"
        }, status=status.HTTP_201_CREATED)


class ProviderServiceMetaView(APIView):
    """
    API trả về danh sách danh mục chung (Category), khu vực (Region)
    và danh sách loại hình dịch vụ (service_type) để Frontend hiển thị form CRUD.
    """
    permission_classes = [IsProvider | IsAdmin]

    def get(self, request):
        categories = Category.objects.filter(is_active=True).values('id', 'name', 'service_type')
        regions = Region.objects.filter(is_active=True).values('id', 'name', 'province')
        service_types = [
            {'value': choice[0], 'label': choice[1]}
            for choice in ServiceType.choices
        ]
        return Response({
            'categories': list(categories),
            'regions': list(regions),
            'service_types': service_types
        }, status=status.HTTP_200_OK)


class ProviderServiceListCreateView(APIView):
    """
    API Quản lý danh sách và đăng tải dịch vụ cho Provider (Chức năng #17).
    
    Quy tắc nghiệp vụ:
    - GET: Lấy danh sách dịch vụ thuộc sở hữu của chính Provider đó (chỉ cho phép Provider thao tác trên dịch vụ của chính mình).
           Hỗ trợ query params: service_type, status.
    - POST: Đăng tải dịch vụ mới theo loại hình đã đăng ký (Tour/House/Sims/Vehicle/Job).
            Bắt buộc Provider phải có category tương ứng ở trạng thái approved (kiểm tra qua IsApprovedForCategory).
            Mọi dịch vụ tạo mới luôn ở trạng thái pending_review để Admin kiểm duyệt.
    """
    permission_classes = [IsProvider, IsApprovedForCategory]

    def get(self, request):
        service_type = request.query_params.get('service_type')
        service_status = request.query_params.get('status')

        queryset = Service.objects.filter(provider=request.user.provider_profile).order_by('-created_at')

        if service_type:
            queryset = queryset.filter(service_type=service_type.lower())
        if service_status:
            queryset = queryset.filter(status=service_status.lower())

        serializer = ServiceSerializer(queryset, many=True)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @transaction.atomic
    def post(self, request):
        serializer = ServiceSerializer(data=request.data)
        if serializer.is_valid():
            service = serializer.save(provider=request.user.provider_profile)
            return Response(ServiceSerializer(service).data, status=status.HTTP_201_CREATED)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)


class ProviderServiceDetailView(APIView):
    """
    API Chi tiết, chỉnh sửa và xóa dịch vụ của Provider (Chức năng #17).
    
    Quy tắc nghiệp vụ:
    - GET: Xem chi tiết dịch vụ (chỉ chính Provider hoặc Admin).
    - PUT/PATCH: Chỉnh sửa dịch vụ.
                 QUY TẮC CỐT LÕI: Mọi thay đổi đều tự động chuyển về trạng thái pending_review để kiểm duyệt lại.
                 Chỉ cho phép Provider thao tác trên dịch vụ của chính mình (IsOwnerProvider).
    - DELETE: Xóa dịch vụ của chính mình.
    """
    permission_classes = [IsProvider, IsOwnerProvider, IsApprovedForCategory]

    def get_object(self, pk, request):
        try:
            service = Service.objects.get(pk=pk)
        except Service.DoesNotExist:
            return None
        self.check_object_permissions(request, service)
        return service

    def get(self, request, pk):
        service = self.get_object(pk, request)
        if not service:
            return Response({"error": "Dịch vụ không tồn tại hoặc bạn không có quyền truy cập."}, status=status.HTTP_404_NOT_FOUND)
        serializer = ServiceSerializer(service)
        return Response(serializer.data, status=status.HTTP_200_OK)

    @transaction.atomic
    def put(self, request, pk):
        service = self.get_object(pk, request)
        if not service:
            return Response({"error": "Dịch vụ không tồn tại hoặc bạn không có quyền thao tác."}, status=status.HTTP_404_NOT_FOUND)

        serializer = ServiceSerializer(service, data=request.data)
        if serializer.is_valid():
            updated_service = serializer.save()
            return Response(ServiceSerializer(updated_service).data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    @transaction.atomic
    def patch(self, request, pk):
        service = self.get_object(pk, request)
        if not service:
            return Response({"error": "Dịch vụ không tồn tại hoặc bạn không có quyền thao tác."}, status=status.HTTP_404_NOT_FOUND)

        serializer = ServiceSerializer(service, data=request.data, partial=True)
        if serializer.is_valid():
            updated_service = serializer.save()
            return Response(ServiceSerializer(updated_service).data, status=status.HTTP_200_OK)
        return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def delete(self, request, pk):
        service = self.get_object(pk, request)
        if not service:
            return Response({"error": "Dịch vụ không tồn tại hoặc bạn không có quyền thao tác."}, status=status.HTTP_404_NOT_FOUND)
        
        soft_delete = request.query_params.get('soft_delete', '').lower() in ['true', '1']
        
        try:
            if soft_delete:
                service.status = ServiceStatus.HIDDEN
                service.save(update_fields=['status'])
                if hasattr(service, 'tour_detail') and service.tour_detail:
                    service.tour_detail.is_active_visibility = False
                    service.tour_detail.save(update_fields=['is_active_visibility'])
                return Response({
                    "message": "Dịch vụ đã được chuyển sang trạng thái 'Tạm ẩn' (ngừng nhận khách) thành công.",
                    "status": "hidden",
                    "soft_deleted": True
                }, status=status.HTTP_200_OK)

            service.delete()
            return Response({"message": "Đã xóa dịch vụ thành công."}, status=status.HTTP_200_OK)
        except ProtectedError:
            return Response({
                "error": "Không thể xóa vĩnh viễn dịch vụ này do đã có khách hàng đặt chỗ hoặc phát sinh giao dịch liên kết.",
                "detail": "Để bảo toàn lịch sử kế toán và hóa đơn của khách hàng, bạn vui lòng chuyển trạng thái dịch vụ sang 'Tạm ẩn' (ngừng nhận khách) thay vì xóa vĩnh viễn.",
                "has_bookings": True
            }, status=status.HTTP_400_BAD_REQUEST)


class PublicServiceListView(APIView):
    """
    API Công khai: Xem danh sách dịch vụ đã được duyệt (status = published).
    Hỗ trợ tìm kiếm, lọc theo loại hình, khu vực, khoảng giá và phân trang.
    Không yêu cầu đăng nhập (AllowAny).
    """
    permission_classes = [AllowAny]

    def get(self, request):
        service_type = request.query_params.get('service_type')
        region_id = request.query_params.get('region_id')
        category_id = request.query_params.get('category_id')
        min_price = request.query_params.get('min_price')
        max_price = request.query_params.get('max_price')
        search_query = request.query_params.get('search') or request.query_params.get('q')
        ordering = request.query_params.get('ordering', '-created_at')

        # Parse phân trang phòng vệ (Defensive parsing chống ValueError & DoS)
        try:
            page_number = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page_number = 1

        try:
            page_size = min(max(1, int(request.query_params.get('page_size', 12))), 50)
        except (ValueError, TypeError):
            page_size = 12

        queryset = Service.objects.filter(
            status=ServiceStatus.PUBLISHED,
            category__is_active=True,
            region__is_active=True
        ).select_related(
            'provider', 'category', 'region', 'listing_detail'
        ).prefetch_related(
            'media_files', 'tour_detail__departures'
        )

        if service_type and service_type.lower() != 'all':
            queryset = queryset.filter(service_type=service_type.lower())

        if region_id:
            try:
                queryset = queryset.filter(region_id=int(region_id))
            except (ValueError, TypeError):
                pass

        if category_id:
            try:
                queryset = queryset.filter(category_id=int(category_id))
            except (ValueError, TypeError):
                pass

        if min_price:
            try:
                val = float(min_price)
                if val >= 0:
                    queryset = queryset.filter(price__gte=val)
            except (ValueError, TypeError):
                pass

        if max_price:
            try:
                val = float(max_price)
                if val >= 0:
                    queryset = queryset.filter(price__lte=val)
            except (ValueError, TypeError):
                pass

        if search_query:
            queryset = queryset.filter(
                Q(title__icontains=search_query) |
                Q(description__icontains=search_query) |
                Q(region__name__icontains=search_query) |
                Q(provider__business_name__icontains=search_query)
            )

        departure_date = request.query_params.get('departure_date')
        if departure_date:
            try:
                queryset = queryset.filter(
                    tour_detail__departures__departure_date=departure_date,
                    tour_detail__departures__seats_available__gt=0
                ).distinct()
            except Exception:
                pass

        # Bộ lọc theo loại hình Tour du lịch (Miệt vườn, Văn hóa, Biển đảo, Ẩm thực, Mạo hiểm, City Tour...)
        tour_category = request.query_params.get('tour_category')
        if tour_category:
            tc_raw = str(tour_category).strip()
            tc_low = tc_raw.lower()
            keyword_map = {
                'cultural': ['văn hóa', 'lịch sử', 'cultural', 'di sản'],
                'eco_garden': ['miệt vườn', 'sinh thái', 'eco', 'garden', 'nông trại'],
                'beach_resort': ['biển đảo', 'nghỉ dưỡng', 'beach', 'island', 'resort'],
                'food_street': ['ẩm thực', 'phố cổ', 'food', 'cuisine', 'street'],
                'adventure': ['mạo hiểm', 'khám phá', 'adventure', 'trekking'],
                'city_experience': ['city tour', 'địa phương', 'thành phố', 'local'],
            }
            matched_keywords = None
            for code, kws in keyword_map.items():
                if tc_low == code or any(k in tc_low for k in kws):
                    matched_keywords = kws
                    break
            if matched_keywords:
                q_tc = Q(tour_detail__tour_category__icontains=tc_raw)
                for kw in matched_keywords:
                    q_tc |= Q(tour_detail__tour_category__icontains=kw) | Q(title__icontains=kw)
                queryset = queryset.filter(q_tc)
            else:
                queryset = queryset.filter(tour_detail__tour_category__icontains=tc_raw)

        allows_short_term = request.query_params.get('allows_short_term')
        if str(allows_short_term).strip().lower() in ['true', '1']:
            queryset = queryset.filter(listing_detail__allows_short_term=True)

        # Bo loc chuyen sau cho Nha & Can ho (Chuc nang #10)
        min_area = request.query_params.get('min_area')
        if min_area:
            try:
                val = float(min_area)
                if val >= 0:
                    queryset = queryset.filter(listing_detail__area_sqm__gte=val)
            except (ValueError, TypeError):
                pass

        max_area = request.query_params.get('max_area')
        if max_area:
            try:
                val = float(max_area)
                if val >= 0:
                    queryset = queryset.filter(listing_detail__area_sqm__lte=val)
            except (ValueError, TypeError):
                pass

        min_lease_months = request.query_params.get('min_lease_months')
        if min_lease_months:
            try:
                val = int(min_lease_months)
                if val > 0:
                    queryset = queryset.filter(listing_detail__min_lease_months__lte=val)
            except (ValueError, TypeError):
                pass

        bedrooms = request.query_params.get('bedrooms')
        if bedrooms:
            try:
                val = int(str(bedrooms).replace('+', ''))
                if '+' in str(bedrooms) or val >= 3:
                    queryset = queryset.filter(
                        Q(listing_detail__extra_attributes__bedrooms__gte=val) |
                        Q(listing_detail__extra_attributes__bedrooms=str(val)) |
                        Q(listing_detail__extra_attributes__bedrooms=f"{val}+") |
                        Q(listing_detail__extra_attributes__bedrooms=val) |
                        Q(listing_detail__extra_attributes__bedrooms__icontains=f"{val} phòng ngủ") |
                        Q(listing_detail__extra_attributes__bedrooms__icontains="4+ phòng ngủ")
                    )
                elif val == 0:
                    queryset = queryset.filter(
                        Q(listing_detail__extra_attributes__bedrooms=0) |
                        Q(listing_detail__extra_attributes__bedrooms="0") |
                        Q(listing_detail__extra_attributes__bedrooms__icontains="Studio")
                    )
                else:
                    queryset = queryset.filter(
                        Q(listing_detail__extra_attributes__bedrooms=val) |
                        Q(listing_detail__extra_attributes__bedrooms=str(val)) |
                        Q(listing_detail__extra_attributes__bedrooms__icontains=f"{val} phòng ngủ")
                    )
            except (ValueError, TypeError):
                pass

        furnishing = request.query_params.get('furnishing')
        if furnishing:
            f_val = str(furnishing).strip().lower()
            if f_val == 'full':
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__furnishing__icontains='Đầy đủ') |
                    Q(listing_detail__extra_attributes__furnishing__icontains='Full') |
                    Q(listing_detail__extra_attributes__furnishing='full')
                )
            elif f_val == 'basic':
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__furnishing__icontains='cơ bản') |
                    Q(listing_detail__extra_attributes__furnishing__icontains='Partially') |
                    Q(listing_detail__extra_attributes__furnishing='basic')
                )
            elif f_val == 'none':
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__furnishing__icontains='Nhà trống') |
                    Q(listing_detail__extra_attributes__furnishing__icontains='Unfurnished') |
                    Q(listing_detail__extra_attributes__furnishing='none')
                )

        pet_friendly = request.query_params.get('pet_friendly')
        if str(pet_friendly).strip().lower() in ['true', '1']:
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__pet_friendly=True) |
                Q(listing_detail__extra_attributes__pet_friendly='true') |
                Q(listing_detail__extra_attributes__house_rules__pet_friendly=True)
            )

        trc_support = request.query_params.get('trc_support')
        if str(trc_support).strip().lower() in ['true', '1']:
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__trc_support=True) |
                Q(listing_detail__extra_attributes__trc_support='true') |
                Q(listing_detail__extra_attributes__TRC_registration=True) |
                Q(listing_detail__extra_attributes__house_rules__TRC_registration=True)
            )

        state_utility = request.query_params.get('state_utility')
        if str(state_utility).strip().lower() in ['true', '1']:
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__state_utility=True) |
                Q(listing_detail__extra_attributes__state_utility='true') |
                Q(listing_detail__extra_attributes__state_utility_price=True) |
                Q(listing_detail__extra_attributes__house_rules__state_utility_price=True)
            )

        # Bộ lọc chuyên sâu cho Phương tiện di chuyển (Vehicle - Chức năng #12)
        vehicle_transmission = request.query_params.get('vehicle_transmission')
        if vehicle_transmission:
            vt = vehicle_transmission.strip().lower()
            if vt in ['auto', 'automatic']:
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__vehicle_transmission__icontains='Tự động') |
                    Q(listing_detail__extra_attributes__vehicle_transmission__icontains='Automatic') |
                    Q(listing_detail__extra_attributes__vehicle_transmission__icontains='Tay ga')
                )
            elif vt == 'manual':
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__vehicle_transmission__icontains='Số sàn') |
                    Q(listing_detail__extra_attributes__vehicle_transmission__icontains='Manual')
                )
            elif vt in ['clutch', 'semi_auto']:
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__vehicle_transmission__icontains='Số côn tay') |
                    Q(listing_detail__extra_attributes__vehicle_transmission__icontains='Clutch')
                )

        vehicle_seats = request.query_params.get('vehicle_seats')
        if vehicle_seats:
            vs = str(vehicle_seats).strip()
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__vehicle_seats__icontains=f"{vs} chỗ") |
                Q(listing_detail__extra_attributes__vehicle_seats__icontains=vs)
            )

        vehicle_fuel = request.query_params.get('vehicle_fuel')
        if vehicle_fuel:
            vf = str(vehicle_fuel).strip().lower()
            if 'xăng' in vf or 'gasoline' in vf or vf == 'gasoline':
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__vehicle_fuel__icontains='Xăng') |
                    Q(listing_detail__extra_attributes__vehicle_fuel__icontains='Gasoline')
                )
            elif 'điện' in vf or 'electric' in vf or vf == 'electric':
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__vehicle_fuel__icontains='Điện') |
                    Q(listing_detail__extra_attributes__vehicle_fuel__icontains='Electric')
                )
            elif 'dầu' in vf or 'diesel' in vf or vf == 'diesel':
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__vehicle_fuel__icontains='Dầu') |
                    Q(listing_detail__extra_attributes__vehicle_fuel__icontains='Diesel')
                )

        delivery_available = request.query_params.get('delivery_available')
        if str(delivery_available).strip().lower() in ['true', '1']:
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__delivery_available=True) |
                Q(listing_detail__extra_attributes__delivery_available='true')
            )

        included_helmets = request.query_params.get('included_helmets')
        if str(included_helmets).strip().lower() in ['true', '1']:
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__included_helmets=True) |
                Q(listing_detail__extra_attributes__included_helmets='true')
            )

        # Bộ lọc chuyên sâu cho SIM & eSIM Du lịch (Chức năng #12)
        sim_type = request.query_params.get('sim_type')
        if sim_type:
            st = sim_type.strip().lower()
            if st in ['esim', 'digital']:
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__sim_type__iexact='esim') |
                    Q(title__icontains='esim')
                )
            elif st in ['physical', 'vat_ly', 'traditional']:
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__sim_type__iexact='physical') |
                    Q(title__icontains='vật lý') |
                    Q(title__icontains='physical')
                )

        telco = request.query_params.get('telco')
        if telco:
            t = telco.strip().lower()
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__telco__icontains=t) |
                Q(title__icontains=t)
            )

        sim_duration = request.query_params.get('sim_duration')
        if sim_duration:
            try:
                sd = int(sim_duration)
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__validity_days=sd) |
                    Q(listing_detail__extra_attributes__validity_days=str(sd))
                )
            except ValueError:
                pass

        voice_call = request.query_params.get('voice_call')
        if str(voice_call).strip().lower() in ['true', '1']:
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__voice_call_included=True) |
                Q(listing_detail__extra_attributes__voice_call_included='true') |
                Q(listing_detail__extra_attributes__call_sms_included=True) |
                Q(listing_detail__extra_attributes__call_sms_included='true')
            )

        hotspot_sharing = request.query_params.get('hotspot_sharing')
        if str(hotspot_sharing).strip().lower() in ['true', '1']:
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__hotspot_sharing=True) |
                Q(listing_detail__extra_attributes__hotspot_sharing='true')
            )

        # Bộ lọc chuyên sâu cho Việc làm & Tuyển dụng Expat (Chức năng #12)
        job_type = request.query_params.get('job_type')
        if job_type:
            jt = job_type.strip().lower()
            if jt in ['full_time', 'fulltime']:
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__job_type__icontains='full') |
                    Q(listing_detail__extra_attributes__job_type__icontains='Toàn thời gian')
                )
            elif jt in ['part_time', 'parttime']:
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__job_type__icontains='part') |
                    Q(listing_detail__extra_attributes__job_type__icontains='Bán thời gian')
                )
            elif jt in ['remote', 'online']:
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__job_type__icontains='remote') |
                    Q(listing_detail__extra_attributes__job_type__icontains='Từ xa')
                )
            elif jt in ['contract', 'freelance']:
                queryset = queryset.filter(
                    Q(listing_detail__extra_attributes__job_type__icontains='contract') |
                    Q(listing_detail__extra_attributes__job_type__icontains='Hợp đồng')
                )

        work_permit = request.query_params.get('work_permit')
        if str(work_permit).strip().lower() in ['true', '1']:
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__work_permit_sponsorship=True) |
                Q(listing_detail__extra_attributes__work_permit_sponsorship='true') |
                Q(listing_detail__extra_attributes__trc_sponsorship=True) |
                Q(listing_detail__extra_attributes__trc_sponsorship='true')
            )

        job_language = request.query_params.get('job_language')
        if job_language:
            jl = job_language.strip().lower()
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__language_required__icontains=jl)
            )

        experience_level = request.query_params.get('experience_level')
        if experience_level:
            el = experience_level.strip().lower()
            queryset = queryset.filter(
                Q(listing_detail__extra_attributes__experience_level__icontains=el)
            )

        # Sắp xếp an toàn
        valid_orderings = {
            'price_asc': 'price',
            'price_desc': '-price',
            'newest': '-created_at',
            'oldest': 'created_at',
            'price': 'price',
            '-price': '-price',
            '-created_at': '-created_at',
            'area_asc': 'listing_detail__area_sqm',
            'area_desc': '-listing_detail__area_sqm'
        }
        order_field = valid_orderings.get(ordering, '-created_at')
        queryset = queryset.order_by(order_field)

        # Phân trang
        paginator = Paginator(queryset, page_size)
        try:
            page_obj = paginator.page(page_number)
        except Exception:
            page_obj = paginator.page(1)
            page_number = 1

        # Truyền context={'request': request} để serializer build absolute image URL
        serializer = PublicServiceListSerializer(page_obj.object_list, many=True, context={'request': request})
        return Response({
            'count': paginator.count,
            'total_pages': paginator.num_pages,
            'current_page': page_number,
            'page_size': page_size,
            'results': serializer.data
        }, status=status.HTTP_200_OK)


class PublicServiceDetailView(APIView):
    """
    API Công khai: Xem chi tiết dịch vụ đã được xuất bản (status = published).
    Không yêu cầu đăng nhập (AllowAny).
    """
    permission_classes = [AllowAny]

    def get(self, request, pk):
        try:
            service = Service.objects.select_related(
                'provider', 'category', 'region'
            ).prefetch_related(
                'media_files', 'tour_detail__departures'
            ).get(pk=pk, status=ServiceStatus.PUBLISHED, category__is_active=True, region__is_active=True)
        except Service.DoesNotExist:
            return Response(
                {"error": "Dịch vụ không tồn tại hoặc chưa được xuất bản công khai."},
                status=status.HTTP_404_NOT_FOUND
            )

        # Truyền context={'request': request} để serializer build absolute image URL & related services
        serializer = PublicServiceDetailSerializer(service, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)


class PublicServiceMetaView(APIView):
    """
    API Công khai: Lấy danh sách danh mục (Category), khu vực (Region)
    và danh sách loại hình dịch vụ phục vụ bộ lọc tìm kiếm trên Frontend.
    Không yêu cầu đăng nhập (AllowAny).
    """
    permission_classes = [AllowAny]

    def get(self, request):
        categories = Category.objects.filter(is_active=True).values('id', 'name', 'service_type')
        regions = Region.objects.filter(is_active=True).values('id', 'name', 'province')
        service_types = [
            {'value': choice[0], 'label': choice[1]}
            for choice in ServiceType.choices
        ]
        return Response({
            'categories': list(categories),
            'regions': list(regions),
            'service_types': service_types
        }, status=status.HTTP_200_OK)
