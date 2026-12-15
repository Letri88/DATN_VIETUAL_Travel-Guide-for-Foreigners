"""
Partner BI & Revenue Analytics API cho Cổng Đối tác Nhà cung cấp (Provider Portal):
- GET /api/provider/analytics/dashboard/
Cung cấp số liệu thời gian thực (cô lập tuyệt đối theo Provider đang đăng nhập):
1. Doanh thu Gộp (GMV), Thực nhận (Net), Hoa hồng Sàn theo CommissionConfig & tăng trưởng cùng kỳ.
2. Sức khỏe dòng tiền Escrow, Đã quyết toán về STK, Chờ giải ngân & Số dư Ví nội bộ.
3. Chuỗi thời gian (day | month | year) sẵn sàng vẽ biểu đồ Combo Cột + Đường xu hướng.
4. Phễu chuyển đổi vận hành: Đơn đặt chỗ (Paid/Pending/Cancelled) & Hỏi đáp ContactRequest (Mới / Đã phản hồi / Đã chốt).
5. Hiệu suất chi tiết từng Dịch vụ / Tour & Điểm đánh giá uy tín (1-5 sao).
6. Chân dung khách hàng nước ngoài (Foreigner) thân thiết & Bảng kê đối soát giải ngân.
"""
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal

from django.db.models import Q
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.models import CommissionConfig
from apps.interactions.models import (
    Booking,
    BookingStatus,
    ContactRequest,
    ContactRequestStatus,
    PayoutStatus,
    Review,
    ReviewContentType,
)
from apps.services.models import Service, ServiceStatus
from apps.users.models import ProviderProfile
from apps.users.permissions import IsProvider


PAID_STATUSES = (BookingStatus.CONFIRMED, BookingStatus.COMPLETED)


def _parse_iso_date(val):
    if not val:
        return None
    try:
        return datetime.strptime(str(val).strip()[:10], '%Y-%m-%d').date()
    except (ValueError, TypeError):
        return None


def _resolve_date_window(request, default_preset='all'):
    tz = timezone.get_current_timezone()
    today = timezone.localdate()

    raw_start = _parse_iso_date(request.query_params.get('start_date'))
    raw_end = _parse_iso_date(request.query_params.get('end_date'))
    preset = (request.query_params.get('preset') or '').strip().lower()

    if raw_start or raw_end:
        start_d = raw_start or date(2024, 1, 1)
        end_d = raw_end or today
        if start_d > end_d:
            start_d, end_d = end_d, start_d
    else:
        effective_preset = preset or default_preset
        if effective_preset in ('24h', '1d'):
            start_d, end_d = today - timedelta(days=1), today
        elif effective_preset == '7d':
            start_d, end_d = today - timedelta(days=6), today
        elif effective_preset == '30d':
            start_d, end_d = today - timedelta(days=29), today
        elif effective_preset == '90d':
            start_d, end_d = today - timedelta(days=89), today
        elif effective_preset == 'this_month':
            start_d, end_d = today.replace(day=1), today
        elif effective_preset == 'this_quarter':
            q_month = ((today.month - 1) // 3) * 3 + 1
            start_d, end_d = date(today.year, q_month, 1), today
        elif effective_preset == 'this_year':
            start_d, end_d = date(today.year, 1, 1), today
        else:
            return None, None, None, None

    start_dt = timezone.make_aware(datetime.combine(start_d, time.min), tz)
    end_dt = timezone.make_aware(datetime.combine(end_d, time.max), tz)
    return start_d, end_d, start_dt, end_dt


def _get_commission_configs():
    configs = list(CommissionConfig.objects.order_by('-effective_from', '-id'))
    if not configs:
        default_cfg = CommissionConfig.objects.create(
            rate_percent=Decimal('10.00'),
            effective_from=date(2024, 1, 1),
        )
        configs = [default_cfg]
    return configs


def _lookup_commission_rate_percent(tx_date: date, configs_desc: list) -> Decimal:
    for cfg in configs_desc:
        if cfg.effective_from <= tx_date:
            return Decimal(str(cfg.rate_percent))
    if configs_desc:
        return Decimal(str(configs_desc[-1].rate_percent))
    return Decimal('10.00')


def _extract_booking_service(booking):
    if booking.service_id and booking.service:
        return booking.service
    if (
        booking.tour_departure_id
        and booking.tour_departure
        and booking.tour_departure.tour_detail
        and booking.tour_departure.tour_detail.service
    ):
        return booking.tour_departure.tour_detail.service
    return None


def _compute_booking_financials(booking, tx_date: date, configs_desc: list):
    """
    Trả về (gross, commission, net_payout, rate_pct) nhất quán giữa dữ liệu lưu sẵn trên Booking
    và cấu hình CommissionConfig theo ngày hiệu lực.
    """
    gross = Decimal(str(booking.total_amount or 0))
    stored_comm = Decimal(str(booking.commission_amount or 0))
    stored_net = Decimal(str(booking.provider_payout_amount or 0))

    if gross > 0 and (stored_comm > 0 or stored_net > 0):
        comm = stored_comm
        net = stored_net if stored_net > 0 else (gross - comm)
        rate_pct = round(float((comm / gross) * Decimal('100.0')), 2)
    else:
        rate_dec = _lookup_commission_rate_percent(tx_date, configs_desc)
        comm = (gross * rate_dec / Decimal('100.00')).quantize(Decimal('1.00')) if gross > 0 else Decimal('0.00')
        net = gross - comm
        rate_pct = float(rate_dec)

    return gross, comm, net, rate_pct


class ProviderAnalyticsDashboardView(APIView):
    """
    GET /api/provider/analytics/dashboard/
    API Dashboard BI & Đối soát tài chính dành riêng cho Nhà cung cấp (Provider).
    """
    permission_classes = [IsProvider]

    def get(self, request):
        provider = ProviderProfile.objects.filter(user=request.user).first()
        if not provider:
            return Response(
                {'status': 'error', 'message': 'Không tìm thấy hồ sơ Nhà cung cấp (ProviderProfile).'},
                status=status.HTTP_404_NOT_FOUND,
            )

        granularity = (request.query_params.get('granularity') or 'month').strip().lower()
        if granularity not in ('day', 'month', 'year'):
            granularity = 'month'

        payout_filter = (request.query_params.get('payout_status') or 'all').strip().lower()
        start_d, end_d, start_dt, end_dt = _resolve_date_window(request, default_preset='all')
        tz = timezone.get_current_timezone()

        configs = _get_commission_configs()
        current_rate = float(configs[0].rate_percent) if configs else 10.0

        # 1. Danh mục Dịch vụ của Provider (kèm prefetch lịch khởi hành Tour để tính lấp đầy)
        services_qs = list(
            Service.objects.filter(provider=provider)
            .select_related('tour_detail', 'region')
            .prefetch_related('tour_detail__departures')
            .order_by('-created_at')
        )
        service_map = {}
        departure_map = {}  # departure_id -> dict stats
        for s in services_qs:
            td = getattr(s, 'tour_detail', None) if s.service_type == 'tour' else None
            max_seats = int(td.max_seats_per_departure or 0) if td else 0
            deps_list = list(td.departures.all().order_by('-departure_date', '-departure_time')) if td else []

            dep_entries = {}
            for dep in deps_list:
                # Lọc các đợt khởi hành nằm trong khoảng lọc ngày nếu có (hoặc giữ tất cả khi preset=all)
                cap = max(max_seats, int(dep.seats_available or 0))
                dep_time_obj = dep.get_effective_departure_time()
                dep_entry = {
                    'departure_id': dep.id,
                    'departure_date': dep.departure_date.isoformat() if dep.departure_date else None,
                    'departure_time': dep_time_obj.strftime('%H:%M') if dep_time_obj else '08:00',
                    'capacity': cap,
                    'seats_available': int(dep.seats_available or 0),
                    'booked_seats': 0,
                    'paid_orders': 0,
                    'adult_guests': 0,
                    'child_guests': 0,
                    'free_child_guests': 0,
                    'total_guests': 0,
                    'gross_gmv': Decimal('0.00'),
                    'net_revenue': Decimal('0.00'),
                    'commission': Decimal('0.00'),
                }
                dep_entries[dep.id] = dep_entry
                departure_map[dep.id] = dep_entry

            service_map[s.id] = {
                'service_id': s.id,
                'title': s.title,
                'service_type': s.service_type,
                'region_name': s.region.name if getattr(s, 'region', None) else '',
                'status': s.status,
                'price': float(s.price or 0),
                'booking_count': 0,
                'paid_booking_count': 0,
                'confirmed_count': 0,
                'completed_count': 0,
                'cancelled_count': 0,
                'refunded_count': 0,
                'inquiry_count': 0,
                'adult_guests': 0,
                'child_guests': 0,
                'free_child_guests': 0,
                'total_guests': 0,
                'total_units': 0,
                'gross_gmv': Decimal('0.00'),
                'net_revenue': Decimal('0.00'),
                'commission': Decimal('0.00'),
                'ratings': [],
                'departures_dict': dep_entries,
                'bookings_detail': [],
            }

        portfolio_counts = {
            'total_services': len(services_qs),
            'published_services': sum(1 for s in services_qs if s.status == ServiceStatus.PUBLISHED),
            'pending_services': sum(1 for s in services_qs if s.status == ServiceStatus.PENDING_REVIEW),
            'rejected_services': sum(1 for s in services_qs if s.status == ServiceStatus.REJECTED),
            'hidden_services': sum(1 for s in services_qs if s.status == ServiceStatus.HIDDEN),
        }

        # 2. Toàn bộ Booking & ContactRequest thuộc về Provider này
        all_bookings = list(
            Booking.objects.filter(
                Q(service__provider=provider) | Q(tour_departure__tour_detail__service__provider=provider)
            )
            .select_related(
                'user__foreigner_profile',
                'service',
                'tour_departure__tour_detail__service',
            )
            .order_by('-booked_at')
        )

        all_contacts = list(
            ContactRequest.objects.filter(service__provider=provider)
            .select_related('user__foreigner_profile', 'service')
            .order_by('-created_at')
        )

        # 3. Tính toán Sức khỏe Ví & Quyết toán Escrow (luôn tính trên toàn bộ đơn Paid để khớp số dư thực tế)
        settled_payout_total = Decimal('0.00')
        eligible_payout_total = Decimal('0.00')
        locked_escrow_total = Decimal('0.00')

        booking_to_service_id = {}
        for b in all_bookings:
            svc = _extract_booking_service(b)
            if svc:
                booking_to_service_id[b.id] = svc.id

            if b.status in PAID_STATUSES:
                eff_dt = b.paid_at or b.booked_at
                local_dt = timezone.localtime(eff_dt, tz) if timezone.is_aware(eff_dt) else eff_dt
                _, _, net_val, _ = _compute_booking_financials(b, local_dt.date(), configs)
                if b.payout_status == PayoutStatus.PAID:
                    settled_payout_total += net_val
                elif b.payout_status == PayoutStatus.ELIGIBLE:
                    eligible_payout_total += net_val
                elif b.payout_status == PayoutStatus.PENDING:
                    locked_escrow_total += net_val

        contact_to_service_id = {c.id: c.service_id for c in all_contacts}

        # 4. Khoảng thời gian kỳ liền trước để tính % tăng trưởng
        prev_start_d, prev_end_d = None, None
        if start_d and end_d:
            span = max(1, (end_d - start_d).days + 1)
            prev_end_d = start_d - timedelta(days=1)
            prev_start_d = prev_end_d - timedelta(days=span - 1)

        prev_gross = Decimal('0.00')
        prev_net = Decimal('0.00')

        # Bộ đếm trong kỳ lọc [start_d, end_d]
        period_gross = Decimal('0.00')
        period_comm = Decimal('0.00')
        period_net = Decimal('0.00')
        paid_orders_count = 0
        period_adult_guests = 0
        period_child_guests = 0
        period_free_child_guests = 0
        period_total_guests = 0

        funnel_counts = {
            'total_bookings': 0,
            'confirmed': 0,
            'completed': 0,
            'pending_or_awaiting': 0,
            'cancelled_or_refunded': 0,
        }

        buckets = defaultdict(lambda: {
            'gross_gmv': Decimal('0.00'),
            'net_revenue': Decimal('0.00'),
            'commission': Decimal('0.00'),
            'booking_count': 0,
            'inquiries_count': 0,
        })

        customer_stats = {}
        settlement_ledger = []

        def _bucket_key(d: date) -> str:
            if granularity == 'day':
                return d.isoformat()
            if granularity == 'year':
                return f"{d.year}"
            return f"{d.year}-{d.month:02d}"

        def _ensure_customer_entry(u):
            if not u:
                return None
            if u.id not in customer_stats:
                prof = getattr(u, 'foreigner_profile', None)
                customer_stats[u.id] = {
                    'user_id': u.id,
                    'full_name': (prof.full_name if prof and prof.full_name else '') or u.username,
                    'email': u.email,
                    'nationality': (prof.nationality if prof and prof.nationality else 'Quốc tế'),
                    'booking_count': 0,
                    'paid_booking_count': 0,
                    'inquiry_count': 0,
                    'total_spent': Decimal('0.00'),
                    'last_interaction_at': None,
                }
            return customer_stats[u.id]

        # Duyệt Booking
        for b in all_bookings:
            eff_dt = b.paid_at or b.booked_at
            local_dt = timezone.localtime(eff_dt, tz) if timezone.is_aware(eff_dt) else eff_dt
            tx_date = local_dt.date()

            booked_local = timezone.localtime(b.booked_at, tz) if timezone.is_aware(b.booked_at) else b.booked_at
            booked_date = booked_local.date()

            is_paid = b.status in PAID_STATUSES
            gross, comm, net, rate_pct = _compute_booking_financials(b, tx_date, configs)

            if is_paid and prev_start_d and prev_end_d and prev_start_d <= tx_date <= prev_end_d:
                prev_gross += gross
                prev_net += net

            # Kiểm tra điều kiện thuộc kỳ lọc
            check_d = tx_date if is_paid else booked_date
            if start_d and check_d < start_d:
                continue
            if end_d and check_d > end_d:
                continue

            funnel_counts['total_bookings'] += 1
            if b.status == BookingStatus.CONFIRMED:
                funnel_counts['confirmed'] += 1
            elif b.status == BookingStatus.COMPLETED:
                funnel_counts['completed'] += 1
            elif b.status in (BookingStatus.PENDING, BookingStatus.AWAITING_PAYMENT):
                funnel_counts['pending_or_awaiting'] += 1
            else:
                funnel_counts['cancelled_or_refunded'] += 1

            svc = _extract_booking_service(b)
            svc_entry = service_map.get(svc.id) if svc else None
            if svc_entry:
                svc_entry['booking_count'] += 1
                if b.status == BookingStatus.CONFIRMED:
                    svc_entry['confirmed_count'] += 1
                elif b.status == BookingStatus.COMPLETED:
                    svc_entry['completed_count'] += 1
                elif b.status == BookingStatus.CANCELLED:
                    svc_entry['cancelled_count'] += 1
                elif b.status == BookingStatus.REFUNDED:
                    svc_entry['refunded_count'] += 1

            c_entry = _ensure_customer_entry(b.user)
            if c_entry:
                c_entry['booking_count'] += 1
                if not c_entry['last_interaction_at'] or b.booked_at > c_entry['last_interaction_at']:
                    c_entry['last_interaction_at'] = b.booked_at

            is_tour_booking = (b.booking_type == 'tour') or (svc and svc.service_type == 'tour')
            adult_q = int(b.adult_quantity or 0) if is_tour_booking else 0
            child_q = int(b.child_quantity or 0) if is_tour_booking else 0
            free_q = int(b.free_child_quantity or 0) if is_tour_booking else 0
            qty_units = int(b.quantity or 1)
            if is_tour_booking:
                if adult_q == 0 and child_q == 0:
                    adult_q = qty_units
                booking_guests = adult_q + child_q + free_q
            else:
                booking_guests = qty_units

            prof_b = getattr(b.user, 'foreigner_profile', None) if b.user else None
            cust_name_b = (prof_b.full_name if prof_b and prof_b.full_name else '') or (b.user.username if b.user else 'Khách hàng')
            cust_nat_b = (prof_b.nationality if prof_b and prof_b.nationality else 'Quốc tế')
            dep_date_str = None
            dep_time_str = None
            if b.tour_departure_id and b.tour_departure:
                dep_date_str = b.tour_departure.departure_date.isoformat() if b.tour_departure.departure_date else None
                eff_t = b.tour_departure.get_effective_departure_time()
                dep_time_str = eff_t.strftime('%H:%M') if eff_t else None
            elif b.move_in_date:
                dep_date_str = b.move_in_date.isoformat()

            if svc_entry:
                svc_entry['bookings_detail'].append({
                    'id': b.id,
                    'customer_name': cust_name_b,
                    'customer_email': b.user.email if b.user else '',
                    'nationality': cust_nat_b,
                    'departure_date': dep_date_str,
                    'departure_time': dep_time_str,
                    'booked_at': b.booked_at,
                    'status': b.status,
                    'payout_status': b.payout_status,
                    'adult_quantity': adult_q,
                    'child_quantity': child_q,
                    'free_child_quantity': free_q,
                    'total_guests': booking_guests,
                    'quantity': qty_units,
                    'gross_amount': float(gross) if is_paid else float(b.total_amount or 0),
                    'commission_amount': float(comm) if is_paid else 0.0,
                    'net_payout_amount': float(net) if is_paid else 0.0,
                })

            if is_paid:
                paid_orders_count += 1
                period_gross += gross
                period_comm += comm
                period_net += net
                period_total_guests += booking_guests
                if is_tour_booking:
                    period_adult_guests += adult_q
                    period_child_guests += child_q
                    period_free_child_guests += free_q

                slot = buckets[_bucket_key(tx_date)]
                slot['gross_gmv'] += gross
                slot['net_revenue'] += net
                slot['commission'] += comm
                slot['booking_count'] += 1

                if svc_entry:
                    svc_entry['paid_booking_count'] += 1
                    svc_entry['gross_gmv'] += gross
                    svc_entry['net_revenue'] += net
                    svc_entry['commission'] += comm
                    svc_entry['total_guests'] += booking_guests
                    svc_entry['total_units'] += qty_units
                    if is_tour_booking:
                        svc_entry['adult_guests'] += adult_q
                        svc_entry['child_guests'] += child_q
                        svc_entry['free_child_guests'] += free_q

                if b.tour_departure_id and b.tour_departure_id in departure_map:
                    dep_stat = departure_map[b.tour_departure_id]
                    dep_stat['paid_orders'] += 1
                    dep_stat['booked_seats'] += (adult_q + child_q) if is_tour_booking else qty_units
                    dep_stat['adult_guests'] += adult_q
                    dep_stat['child_guests'] += child_q
                    dep_stat['free_child_guests'] += free_q
                    dep_stat['total_guests'] += booking_guests
                    dep_stat['gross_gmv'] += gross
                    dep_stat['net_revenue'] += net
                    dep_stat['commission'] += comm

                if c_entry:
                    c_entry['paid_booking_count'] += 1
                    c_entry['total_spent'] += gross

                if payout_filter == 'all' or b.payout_status == payout_filter:
                    prof = getattr(b.user, 'foreigner_profile', None) if b.user else None
                    cust_name = (prof.full_name if prof and prof.full_name else '') or (b.user.username if b.user else 'Khách hàng')
                    qty_label = (
                        f"{b.adult_quantity} người lớn, {b.child_quantity} trẻ em"
                        if b.booking_type == 'tour'
                        else f"{b.quantity} đơn vị"
                    )
                    settlement_ledger.append({
                        'id': b.id,
                        'service_title': svc.title if svc else f'Đơn #{b.id}',
                        'booking_type': b.booking_type,
                        'customer_name': cust_name,
                        'customer_email': b.user.email if b.user else '',
                        'quantity_label': qty_label,
                        'booked_at': b.booked_at,
                        'status': b.status,
                        'payout_status': b.payout_status,
                        'applied_rate_percent': rate_pct,
                        'gross_amount': float(gross),
                        'commission_amount': float(comm),
                        'net_payout_amount': float(net),
                    })

        # Duyệt ContactRequest (Hỏi đáp / Tư vấn / Hẹn xem nhà / Ứng tuyển)
        inquiry_counts = {
            'total': 0,
            'new': 0,
            'responded': 0,
            'converted': 0,
        }
        for c in all_contacts:
            c_local = timezone.localtime(c.created_at, tz) if timezone.is_aware(c.created_at) else c.created_at
            c_date = c_local.date()
            if start_d and c_date < start_d:
                continue
            if end_d and c_date > end_d:
                continue

            inquiry_counts['total'] += 1
            if c.status == ContactRequestStatus.NEW:
                inquiry_counts['new'] += 1
            elif c.status == ContactRequestStatus.RESPONDED:
                inquiry_counts['responded'] += 1
            elif c.status == ContactRequestStatus.CONVERTED:
                inquiry_counts['converted'] += 1

            buckets[_bucket_key(c_date)]['inquiries_count'] += 1

            if c.service_id in service_map:
                service_map[c.service_id]['inquiry_count'] += 1

            c_entry = _ensure_customer_entry(c.user)
            if c_entry:
                c_entry['inquiry_count'] += 1
                if not c_entry['last_interaction_at'] or c.created_at > c_entry['last_interaction_at']:
                    c_entry['last_interaction_at'] = c.created_at

        # 5. Đánh giá 1-5 sao (Review) của khách hàng đối với dịch vụ của Provider
        booking_ids = list(booking_to_service_id.keys())
        contact_ids = list(contact_to_service_id.keys())
        reviews_qs = []
        if booking_ids or contact_ids:
            rev_q = Q()
            if booking_ids:
                rev_q |= Q(content_type=ReviewContentType.BOOKING, object_id__in=booking_ids)
            if contact_ids:
                rev_q |= Q(content_type=ReviewContentType.CONTACT_REQUEST, object_id__in=contact_ids)
            reviews_qs = list(
                Review.objects.filter(rev_q, is_hidden=False)
                .select_related('user__foreigner_profile')
                .order_by('-created_at')
            )

        rating_dist = {5: 0, 4: 0, 3: 0, 2: 0, 1: 0}
        recent_reviews = []
        for rev in reviews_qs:
            r_val = int(rev.rating)
            if r_val in rating_dist:
                rating_dist[r_val] += 1

            svc_id = (
                booking_to_service_id.get(rev.object_id)
                if rev.content_type == ReviewContentType.BOOKING
                else contact_to_service_id.get(rev.object_id)
            )
            if svc_id and svc_id in service_map:
                service_map[svc_id]['ratings'].append(r_val)

            if len(recent_reviews) < 5:
                prof = getattr(rev.user, 'foreigner_profile', None) if rev.user else None
                reviewer_name = (prof.full_name if prof and prof.full_name else '') or (rev.user.username if rev.user else 'Du khách')
                svc_title = service_map[svc_id]['title'] if (svc_id and svc_id in service_map) else 'Dịch vụ đối tác'
                recent_reviews.append({
                    'id': rev.id,
                    'rating': r_val,
                    'comment': rev.comment or '',
                    'reviewer_name': reviewer_name,
                    'service_title': svc_title,
                    'created_at': rev.created_at,
                })

        total_reviews = len(reviews_qs)
        avg_rating = (
            round(sum(int(r.rating) for r in reviews_qs) / total_reviews, 2)
            if total_reviews > 0
            else 0.0
        )

        # 6. Zero-fill chuỗi thời gian cho biểu đồ mượt
        if granularity == 'day' and start_d and end_d and (end_d - start_d).days <= 45:
            cur = start_d
            while cur <= end_d:
                _ = buckets[cur.isoformat()]
                cur += timedelta(days=1)
        elif granularity == 'month' and start_d and end_d and start_d.year == end_d.year:
            for m in range(start_d.month, end_d.month + 1):
                _ = buckets[f"{start_d.year}-{m:02d}"]

        series = []
        for p_key in sorted(buckets.keys()):
            val = buckets[p_key]
            if granularity == 'day':
                parts = p_key.split('-')
                label = f"{parts[2]}/{parts[1]}"
            elif granularity == 'month':
                parts = p_key.split('-')
                label = f"T{int(parts[1])}/{parts[0]}"
            else:
                label = f"Năm {p_key}"

            series.append({
                'period': p_key,
                'label': label,
                'gross_gmv': float(val['gross_gmv']),
                'net_revenue': float(val['net_revenue']),
                'commission': float(val['commission']),
                'booking_count': val['booking_count'],
                'inquiries_count': val['inquiries_count'],
            })

        # 7. Xếp hạng hiệu suất từng Dịch vụ / Tour (kèm lượng khách, tỷ lệ lấp đầy & chi tiết đợt khởi hành)
        service_performance = []
        tour_occupancy_ratios = []
        for s_data in service_map.values():
            g_val = float(s_data['gross_gmv'])
            r_list = s_data['ratings']
            paid_cnt = s_data['paid_booking_count']
            total_b = s_data['booking_count']
            cancel_refund_cnt = s_data['cancelled_count'] + s_data['refunded_count']

            departures_breakdown = []
            total_cap = 0
            total_booked_seats = 0
            for d_stat in s_data['departures_dict'].values():
                cap = max(d_stat['capacity'], d_stat['booked_seats'] + d_stat['seats_available'])
                occ_pct = round((d_stat['booked_seats'] / cap) * 100, 1) if cap > 0 else 0.0
                total_cap += cap
                total_booked_seats += d_stat['booked_seats']
                departures_breakdown.append({
                    'departure_id': d_stat['departure_id'],
                    'departure_date': d_stat['departure_date'],
                    'departure_time': d_stat['departure_time'],
                    'capacity': cap,
                    'booked_seats': d_stat['booked_seats'],
                    'seats_available': d_stat['seats_available'],
                    'occupancy_pct': occ_pct,
                    'paid_orders': d_stat['paid_orders'],
                    'adult_guests': d_stat['adult_guests'],
                    'child_guests': d_stat['child_guests'],
                    'free_child_guests': d_stat['free_child_guests'],
                    'total_guests': d_stat['total_guests'],
                    'gross_gmv': float(d_stat['gross_gmv']),
                    'net_revenue': float(d_stat['net_revenue']),
                    'commission': float(d_stat['commission']),
                })

            svc_occupancy_pct = round((total_booked_seats / total_cap) * 100, 1) if total_cap > 0 else 0.0
            if s_data['service_type'] == 'tour' and total_cap > 0:
                tour_occupancy_ratios.append(svc_occupancy_pct)

            service_performance.append({
                'service_id': s_data['service_id'],
                'title': s_data['title'],
                'service_type': s_data['service_type'],
                'region_name': s_data['region_name'],
                'status': s_data['status'],
                'price': s_data['price'],
                'booking_count': total_b,
                'paid_booking_count': paid_cnt,
                'confirmed_count': s_data['confirmed_count'],
                'completed_count': s_data['completed_count'],
                'cancelled_count': s_data['cancelled_count'],
                'refunded_count': s_data['refunded_count'],
                'cancellation_rate_pct': round((cancel_refund_cnt / total_b) * 100, 1) if total_b > 0 else 0.0,
                'inquiry_count': s_data['inquiry_count'],
                'adult_guests': s_data['adult_guests'],
                'child_guests': s_data['child_guests'],
                'free_child_guests': s_data['free_child_guests'],
                'total_guests': s_data['total_guests'],
                'total_units': s_data['total_units'],
                'gross_gmv': g_val,
                'net_revenue': float(s_data['net_revenue']),
                'commission': float(s_data['commission']),
                'avg_order_value': round(g_val / paid_cnt, 0) if paid_cnt > 0 else 0.0,
                'share_pct': round((g_val / float(period_gross)) * 100, 1) if period_gross > 0 else 0.0,
                'avg_rating': round(sum(r_list) / len(r_list), 1) if r_list else None,
                'review_count': len(r_list),
                'departures_count': len(departures_breakdown),
                'total_capacity': total_cap,
                'booked_seats': total_booked_seats,
                'occupancy_pct': svc_occupancy_pct,
                'departures_breakdown': departures_breakdown,
                'bookings_detail': s_data['bookings_detail'],
            })
        service_performance.sort(
            key=lambda x: (x['gross_gmv'], x['total_guests'], x['paid_booking_count'], x['inquiry_count']),
            reverse=True,
        )
        avg_tour_occupancy_pct = (
            round(sum(tour_occupancy_ratios) / len(tour_occupancy_ratios), 1)
            if tour_occupancy_ratios
            else 0.0
        )

        # 8. Top Khách hàng nước ngoài tương tác & đặt chỗ + Thống kê theo Quốc gia
        top_customers = []
        country_buckets = defaultdict(lambda: {
            'customers_count': 0,
            'repeat_customers': 0,
            'booking_count': 0,
            'paid_booking_count': 0,
            'inquiry_count': 0,
            'total_spent': Decimal('0.00'),
        })

        for c_val in customer_stats.values():
            total_inter = c_val['booking_count'] + c_val['inquiry_count']
            is_rep = c_val['paid_booking_count'] >= 2 or total_inter >= 3
            nat_label = (c_val['nationality'] or '').strip() or 'Quốc tế'

            cb = country_buckets[nat_label]
            cb['customers_count'] += 1
            if is_rep:
                cb['repeat_customers'] += 1
            cb['booking_count'] += c_val['booking_count']
            cb['paid_booking_count'] += c_val['paid_booking_count']
            cb['inquiry_count'] += c_val['inquiry_count']
            cb['total_spent'] += c_val['total_spent']

            top_customers.append({
                'user_id': c_val['user_id'],
                'full_name': c_val['full_name'],
                'email': c_val['email'],
                'nationality': nat_label,
                'booking_count': c_val['booking_count'],
                'paid_booking_count': c_val['paid_booking_count'],
                'inquiry_count': c_val['inquiry_count'],
                'total_interactions': total_inter,
                'total_spent': float(c_val['total_spent']),
                'is_repeat': is_rep,
                'last_interaction_at': c_val['last_interaction_at'],
            })
        top_customers.sort(key=lambda x: (x['total_spent'], x['total_interactions']), reverse=True)

        grand_country_usage = sum(
            v['booking_count'] + v['inquiry_count'] for v in country_buckets.values()
        )
        total_unique_cust = len(top_customers)

        country_usage_stats = []
        for nat_name, vals in country_buckets.items():
            usage_cnt = vals['booking_count'] + vals['inquiry_count']
            cust_share = (
                round((vals['customers_count'] / total_unique_cust) * 100, 1)
                if total_unique_cust > 0
                else 0.0
            )
            usage_share = (
                round((usage_cnt / grand_country_usage) * 100, 1)
                if grand_country_usage > 0
                else cust_share
            )
            country_usage_stats.append({
                'nationality': nat_name,
                'customers_count': vals['customers_count'],
                'repeat_customers': vals['repeat_customers'],
                'booking_count': vals['booking_count'],
                'paid_booking_count': vals['paid_booking_count'],
                'inquiry_count': vals['inquiry_count'],
                'total_usage': usage_cnt,
                'usage_share_pct': usage_share,
                'customers_share_pct': cust_share,
                'total_spent': float(vals['total_spent']),
            })
        country_usage_stats.sort(
            key=lambda x: (x['total_usage'], x['total_spent'], x['customers_count']),
            reverse=True,
        )

        gmv_growth_pct = (
            round(((float(period_gross - prev_gross)) / float(prev_gross)) * 100, 1)
            if prev_gross > 0
            else (100.0 if period_gross > 0 and start_d else 0.0)
        )
        net_growth_pct = (
            round(((float(period_net - prev_net)) / float(prev_net)) * 100, 1)
            if prev_net > 0
            else (100.0 if period_net > 0 and start_d else 0.0)
        )

        handled_inquiries = inquiry_counts['responded'] + inquiry_counts['converted']
        inquiry_response_rate = (
            round((handled_inquiries / inquiry_counts['total']) * 100, 1)
            if inquiry_counts['total'] > 0
            else 100.0
        )
        cancellation_rate = (
            round((funnel_counts['cancelled_or_refunded'] / funnel_counts['total_bookings']) * 100, 1)
            if funnel_counts['total_bookings'] > 0
            else 0.0
        )

        return Response({
            'status': 'success',
            'granularity': granularity,
            'filter': {
                'start_date': start_d.isoformat() if start_d else None,
                'end_date': end_d.isoformat() if end_d else None,
            },
            'provider_info': {
                'id': provider.id,
                'business_name': provider.business_name,
                'bank_code': provider.bank_code or '',
                'bank_account_no': provider.bank_account_no or '',
                'bank_account_holder': provider.bank_account_holder or '',
            },
            'summary': {
                'gross_gmv': float(period_gross),
                'net_revenue': float(period_net),
                'platform_commission': float(period_comm),
                'current_commission_rate_percent': current_rate,
                'paid_orders_count': paid_orders_count,
                'avg_order_value': round(float(period_gross) / paid_orders_count, 0) if paid_orders_count > 0 else 0.0,
                'gmv_growth_pct': gmv_growth_pct,
                'net_growth_pct': net_growth_pct,
                'unique_customers_count': len(top_customers),
                'repeat_customers_count': sum(1 for c in top_customers if c['is_repeat']),
                'total_country_count': len(country_usage_stats),
                'total_guests_served': period_total_guests,
                'total_adult_guests': period_adult_guests,
                'total_child_guests': period_child_guests,
                'total_free_child_guests': period_free_child_guests,
                'avg_tour_occupancy_pct': avg_tour_occupancy_pct,
            },
            'escrow_wallet': {
                'wallet_balance': float(request.user.wallet_balance or 0),
                'settled_payout_total': float(settled_payout_total),
                'eligible_payout_total': float(eligible_payout_total),
                'locked_escrow_total': float(locked_escrow_total),
                'pending_escrow_total': float(eligible_payout_total + locked_escrow_total),
            },
            'operations': {
                'portfolio': portfolio_counts,
                'booking_funnel': {
                    **funnel_counts,
                    'cancellation_rate_pct': cancellation_rate,
                },
                'inquiries': {
                    **inquiry_counts,
                    'response_rate_pct': inquiry_response_rate,
                },
            },
            'reputation': {
                'total_reviews': total_reviews,
                'avg_rating': avg_rating,
                'rating_distribution': rating_dist,
                'recent_reviews': recent_reviews,
            },
            'chart_data': {
                'labels': [s['label'] for s in series],
                'gross_series': [s['gross_gmv'] for s in series],
                'net_series': [s['net_revenue'] for s in series],
                'booking_count_series': [s['booking_count'] for s in series],
                'inquiries_series': [s['inquiries_count'] for s in series],
            },
            'series': series,
            'service_performance': service_performance,
            'country_usage_stats': country_usage_stats,
            'top_customers': top_customers[:12],
            'settlement_ledger': settlement_ledger,
        }, status=status.HTTP_200_OK)
