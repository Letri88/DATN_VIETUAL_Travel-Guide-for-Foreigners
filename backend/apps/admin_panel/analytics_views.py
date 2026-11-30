"""
Enterprise BI Analytics Views cho Cổng Quản trị Admin Vietual:
- Chức năng #29: Lượt sử dụng (Booking + ContactRequest) theo từng khách Foreigner, lọc khoảng thời gian.
- Chức năng #30: Doanh thu & số đơn theo từng Provider, group theo tháng/năm (chỉ tính Booking paid/completed).
- Chức năng #31: Tổng số khách Foreigner toàn hệ thống & số lượng hoạt động trong khoảng thời gian chọn.
- Chức năng #32: Tổng doanh thu (GMV) & hoa hồng hệ thống nhân tỷ lệ CommissionConfig, group theo thời gian vẽ biểu đồ.
"""
from collections import defaultdict
from datetime import date, datetime, time, timedelta
from decimal import Decimal
import math

from django.db.models import Count, Sum, Max, Q, Value, DecimalField
from django.db.models.functions import Coalesce
from django.utils import timezone
from rest_framework import status
from rest_framework.response import Response
from rest_framework.views import APIView

from apps.common.models import CommissionConfig
from apps.users.models import User, UserRole, ForeignerProfile, ProviderProfile
from apps.users.permissions import IsAdmin
from apps.interactions.models import (
    Booking,
    BookingStatus,
    BookingType,
    ContactRequest,
)
from apps.chatbot.models import Conversation, ChatMessage


PAID_BOOKING_STATUSES = [BookingStatus.CONFIRMED, BookingStatus.COMPLETED]


def _parse_iso_date(val):
    if not val:
        return None
    try:
        return datetime.strptime(str(val).strip()[:10], '%Y-%m-%d').date()
    except (ValueError, TypeError):
        return None


def _resolve_date_window(request, default_preset='all'):
    """
    Trích xuất khoảng thời gian lọc [start_date, end_date] và datetime tương ứng theo timezone hệ thống.
    Hỗ trợ preset: 7d, 30d, 90d, this_month, this_quarter, this_year, all, hoặc custom start_date & end_date.
    """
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
    """
    Đảm bảo luôn có ít nhất 1 cấu hình CommissionConfig mặc định (10.00%) và trả về danh sách giảm dần theo effective_from.
    """
    configs = list(CommissionConfig.objects.order_by('-effective_from', '-id'))
    if not configs:
        default_cfg = CommissionConfig.objects.create(
            rate_percent=Decimal('10.00'),
            effective_from=date(2024, 1, 1),
        )
        configs = [default_cfg]
    return configs


def _lookup_commission_rate_percent(tx_date: date, configs_desc: list) -> Decimal:
    """
    Tìm tỷ lệ hoa hồng (%) có effective_from <= tx_date gần nhất trong CommissionConfig.
    """
    for cfg in configs_desc:
        if cfg.effective_from <= tx_date:
            return Decimal(str(cfg.rate_percent))
    if configs_desc:
        return Decimal(str(configs_desc[-1].rate_percent))
    return Decimal('10.00')


def _extract_booking_provider(booking):
    if booking.service_id and booking.service and booking.service.provider_id:
        return booking.service.provider
    if (
        booking.tour_departure_id
        and booking.tour_departure
        and booking.tour_departure.tour_detail
        and booking.tour_departure.tour_detail.service
    ):
        return booking.tour_departure.tour_detail.service.provider
    return None


def _booking_effective_datetime(booking):
    return booking.paid_at or booking.booked_at


class AdminCustomerUsageAnalyticsView(APIView):
    """
    Chức năng #29:
    GET /api/admin/analytics/customer-usage/
    Thống kê số Booking + ContactRequest theo từng Foreigner, lọc theo khoảng thời gian.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        start_d, end_d, start_dt, end_dt = _resolve_date_window(request, default_preset='all')
        search = (request.query_params.get('search') or '').strip()
        sort_by = (request.query_params.get('sort_by') or 'total_usage').strip().lower()
        only_active = (request.query_params.get('only_active') or '').strip().lower() in ('1', 'true', 'yes')

        try:
            page = max(1, int(request.query_params.get('page', 1)))
        except (ValueError, TypeError):
            page = 1
        try:
            page_size = min(max(1, int(request.query_params.get('page_size', 15))), 100)
        except (ValueError, TypeError):
            page_size = 15

        booking_time_q = Q()
        contact_time_q = Q()
        if start_dt and end_dt:
            booking_time_q = Q(bookings__booked_at__gte=start_dt, bookings__booked_at__lte=end_dt)
            contact_time_q = Q(contact_requests__created_at__gte=start_dt, contact_requests__created_at__lte=end_dt)

        paid_q = Q(bookings__status__in=PAID_BOOKING_STATUSES) & booking_time_q

        qs = (
            User.objects.filter(role=UserRole.FOREIGNER)
            .select_related('foreigner_profile')
            .annotate(
                booking_count=Count('bookings', filter=booking_time_q, distinct=True),
                paid_booking_count=Count('bookings', filter=paid_q, distinct=True),
                contact_request_count=Count('contact_requests', filter=contact_time_q, distinct=True),
                total_spent=Coalesce(
                    Sum('bookings__total_amount', filter=paid_q),
                    Value(Decimal('0.00')),
                    output_field=DecimalField(max_digits=14, decimal_places=2),
                ),
                last_booking_at=Max('bookings__booked_at', filter=booking_time_q),
                last_contact_at=Max('contact_requests__created_at', filter=contact_time_q),
            )
        )

        if search:
            qs = qs.filter(
                Q(email__icontains=search)
                | Q(username__icontains=search)
                | Q(foreigner_profile__full_name__icontains=search)
                | Q(foreigner_profile__nationality__icontains=search)
            )

        rows = []
        agg_bookings = 0
        agg_contacts = 0
        agg_spent = Decimal('0.00')
        engaged_customers = 0

        for u in qs:
            b_cnt = int(u.booking_count or 0)
            paid_cnt = int(u.paid_booking_count or 0)
            c_cnt = int(u.contact_request_count or 0)
            total_usage = b_cnt + c_cnt
            spent = Decimal(str(u.total_spent or 0))

            if only_active and total_usage == 0:
                continue

            agg_bookings += b_cnt
            agg_contacts += c_cnt
            agg_spent += spent
            if total_usage > 0:
                engaged_customers += 1

            profile = getattr(u, 'foreigner_profile', None)
            full_name = (profile.full_name if profile and profile.full_name else '') or u.username

            timestamps = [t for t in [u.last_booking_at, u.last_contact_at, u.last_login] if t is not None]
            last_activity = max(timestamps) if timestamps else u.date_joined

            if spent >= Decimal('5000000') or total_usage >= 5:
                segment = 'VIP'
            elif total_usage >= 2:
                segment = 'Tích cực'
            elif total_usage == 1:
                segment = 'Đã trải nghiệm'
            else:
                segment = 'Mới đăng ký'

            rows.append({
                'user_id': u.id,
                'username': u.username,
                'email': u.email,
                'full_name': full_name,
                'nationality': (profile.nationality if profile and profile.nationality else 'Chưa khai báo'),
                'preferred_language': u.preferred_language,
                'booking_count': b_cnt,
                'paid_booking_count': paid_cnt,
                'contact_request_count': c_cnt,
                'total_usage': total_usage,
                'total_spent': float(spent),
                'segment': segment,
                'date_joined': u.date_joined,
                'last_activity_at': last_activity,
            })

        if sort_by == 'total_spent':
            rows.sort(key=lambda x: (x['total_spent'], x['total_usage']), reverse=True)
        elif sort_by == 'booking_count':
            rows.sort(key=lambda x: (x['booking_count'], x['total_spent']), reverse=True)
        elif sort_by == 'contact_request_count':
            rows.sort(key=lambda x: (x['contact_request_count'], x['booking_count']), reverse=True)
        elif sort_by == 'newest':
            rows.sort(key=lambda x: x['date_joined'], reverse=True)
        else:
            rows.sort(key=lambda x: (x['total_usage'], x['total_spent']), reverse=True)

        total_items = len(rows)
        total_pages = math.ceil(total_items / page_size) if total_items > 0 else 1
        start_idx = (page - 1) * page_size
        paged_rows = rows[start_idx: start_idx + page_size]

        return Response({
            'status': 'success',
            'filter': {
                'start_date': start_d.isoformat() if start_d else None,
                'end_date': end_d.isoformat() if end_d else None,
            },
            'summary': {
                'total_customers_matched': total_items,
                'customers_with_usage': engaged_customers,
                'total_bookings': agg_bookings,
                'total_contact_requests': agg_contacts,
                'total_interactions': agg_bookings + agg_contacts,
                'total_spent': float(agg_spent),
            },
            'count': total_items,
            'total_pages': total_pages,
            'current_page': page,
            'page_size': page_size,
            'results': paged_rows,
        }, status=status.HTTP_200_OK)


class AdminProviderRevenueAnalyticsView(APIView):
    """
    Chức năng #30:
    GET /api/admin/analytics/provider-revenue/
    Group doanh thu & số đơn theo từng Provider và theo tháng/năm, chỉ tính Booking paid/completed.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        group_by = (request.query_params.get('group_by') or 'month').strip().lower()
        if group_by not in ('month', 'year'):
            group_by = 'month'

        year_param = (request.query_params.get('year') or '').strip()
        month_param = (request.query_params.get('month') or '').strip()
        provider_id_param = (request.query_params.get('provider_id') or '').strip()
        start_d, end_d, start_dt, end_dt = _resolve_date_window(request, default_preset='all')

        configs = _get_commission_configs()

        qs = Booking.objects.filter(status__in=PAID_BOOKING_STATUSES).select_related(
            'service__provider__user',
            'tour_departure__tour_detail__service__provider__user',
        )

        # Lấy danh sách toàn bộ Provider để hiển thị cả đối tác chưa phát sinh đơn khi cần đối chiếu
        all_providers = {
            p.id: p for p in ProviderProfile.objects.select_related('user').all()
        }

        provider_totals = {}
        period_groups = defaultdict(lambda: {
            'booking_count': 0,
            'gmv': Decimal('0.00'),
            'commission': Decimal('0.00'),
            'provider_payout': Decimal('0.00'),
        })

        tz = timezone.get_current_timezone()
        grand_gmv = Decimal('0.00')
        grand_orders = 0
        grand_commission = Decimal('0.00')

        for b in qs:
            provider = _extract_booking_provider(b)
            if not provider:
                continue
            if provider_id_param and str(provider.id) != provider_id_param:
                continue

            eff_dt = _booking_effective_datetime(b)
            local_dt = timezone.localtime(eff_dt, tz) if timezone.is_aware(eff_dt) else eff_dt
            tx_date = local_dt.date()

            if year_param and year_param.isdigit() and tx_date.year != int(year_param):
                continue
            if month_param and month_param.isdigit() and tx_date.month != int(month_param):
                continue
            if start_d and tx_date < start_d:
                continue
            if end_d and tx_date > end_d:
                continue

            gmv = Decimal(str(b.total_amount or 0))
            rate_pct = _lookup_commission_rate_percent(tx_date, configs)
            comm = (gmv * rate_pct / Decimal('100.00')).quantize(Decimal('1.00'))
            net = gmv - comm

            grand_gmv += gmv
            grand_commission += comm
            grand_orders += 1

            if provider.id not in provider_totals:
                provider_totals[provider.id] = {
                    'provider_id': provider.id,
                    'business_name': provider.business_name,
                    'email': provider.user.email if provider.user else '',
                    'booking_count': 0,
                    'tour_orders': 0,
                    'listing_orders': 0,
                    'gmv': Decimal('0.00'),
                    'commission': Decimal('0.00'),
                    'provider_payout': Decimal('0.00'),
                }

            pt = provider_totals[provider.id]
            pt['booking_count'] += 1
            if b.booking_type == BookingType.TOUR:
                pt['tour_orders'] += 1
            else:
                pt['listing_orders'] += 1
            pt['gmv'] += gmv
            pt['commission'] += comm
            pt['provider_payout'] += net

            period_key = f"{tx_date.year}-{tx_date.month:02d}" if group_by == 'month' else f"{tx_date.year}"
            grp = period_groups[(period_key, provider.id)]
            grp['booking_count'] += 1
            grp['gmv'] += gmv
            grp['commission'] += comm
            grp['provider_payout'] += net

        leaderboard = []
        for pid, data in provider_totals.items():
            gmv_val = float(data['gmv'])
            cnt = data['booking_count']
            share = round((float(data['gmv']) / float(grand_gmv)) * 100, 1) if grand_gmv > 0 else 0.0
            leaderboard.append({
                'provider_id': pid,
                'business_name': data['business_name'],
                'email': data['email'],
                'booking_count': cnt,
                'tour_orders': data['tour_orders'],
                'listing_orders': data['listing_orders'],
                'gmv': gmv_val,
                'commission': float(data['commission']),
                'provider_payout': float(data['provider_payout']),
                'avg_order_value': round(gmv_val / cnt, 0) if cnt > 0 else 0.0,
                'share_pct': share,
            })
        leaderboard.sort(key=lambda x: (x['gmv'], x['booking_count']), reverse=True)

        period_breakdown = []
        for (period_str, pid), vals in period_groups.items():
            prov = all_providers.get(pid)
            period_breakdown.append({
                'period': period_str,
                'provider_id': pid,
                'business_name': prov.business_name if prov else f'Provider #{pid}',
                'booking_count': vals['booking_count'],
                'gmv': float(vals['gmv']),
                'commission': float(vals['commission']),
                'provider_payout': float(vals['provider_payout']),
            })
        period_breakdown.sort(key=lambda x: (x['period'], x['gmv']), reverse=True)

        return Response({
            'status': 'success',
            'group_by': group_by,
            'summary': {
                'total_providers_registered': len(all_providers),
                'active_revenue_providers': len(leaderboard),
                'total_paid_orders': grand_orders,
                'total_gmv': float(grand_gmv),
                'total_commission': float(grand_commission),
                'total_provider_payout': float(grand_gmv - grand_commission),
            },
            'providers_options': [
                {'id': p.id, 'business_name': p.business_name}
                for p in sorted(all_providers.values(), key=lambda x: x.business_name.lower())
            ],
            'provider_leaderboard': leaderboard,
            'period_breakdown': period_breakdown,
        }, status=status.HTTP_200_OK)


class AdminCustomerOverviewAnalyticsView(APIView):
    """
    Chức năng #31:
    GET /api/admin/analytics/customer-overview/
    Đếm tổng Foreigner đã đăng ký toàn hệ thống và số lượng hoạt động trong khoảng thời gian chọn.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        start_d, end_d, start_dt, end_dt = _resolve_date_window(request, default_preset='30d')
        foreigners_qs = User.objects.filter(role=UserRole.FOREIGNER, is_active=True)
        total_registered = foreigners_qs.count()

        if start_dt and end_dt:
            new_in_period = foreigners_qs.filter(date_joined__gte=start_dt, date_joined__lte=end_dt).count()

            # So sánh tăng trưởng với kỳ liền trước cùng độ dài
            span_days = max(1, (end_d - start_d).days + 1)
            prev_end_d = start_d - timedelta(days=1)
            prev_start_d = prev_end_d - timedelta(days=span_days - 1)
            tz = timezone.get_current_timezone()
            prev_start_dt = timezone.make_aware(datetime.combine(prev_start_d, time.min), tz)
            prev_end_dt = timezone.make_aware(datetime.combine(prev_end_d, time.max), tz)
            prev_new = foreigners_qs.filter(date_joined__gte=prev_start_dt, date_joined__lte=prev_end_dt).count()

            # Tập hợp ID Foreigner hoạt động trong kỳ (đăng nhập, đặt chỗ, gửi hỏi đáp, hoặc chat AI)
            login_ids = set(
                foreigners_qs.filter(last_login__gte=start_dt, last_login__lte=end_dt).values_list('id', flat=True)
            )
            booking_ids = set(
                Booking.objects.filter(
                    user__role=UserRole.FOREIGNER,
                    booked_at__gte=start_dt,
                    booked_at__lte=end_dt,
                ).values_list('user_id', flat=True)
            )
            contact_ids = set(
                ContactRequest.objects.filter(
                    user__role=UserRole.FOREIGNER,
                    created_at__gte=start_dt,
                    created_at__lte=end_dt,
                ).values_list('user_id', flat=True)
            )
            chat_ids = set(
                ChatMessage.objects.filter(
                    conversation__user__role=UserRole.FOREIGNER,
                    created_at__gte=start_dt,
                    created_at__lte=end_dt,
                ).values_list('conversation__user_id', flat=True)
            ) | set(
                Conversation.objects.filter(
                    user__role=UserRole.FOREIGNER,
                    created_at__gte=start_dt,
                    created_at__lte=end_dt,
                ).values_list('user_id', flat=True)
            )
            active_ids = login_ids | booking_ids | contact_ids | chat_ids
            transacting_ids = booking_ids | contact_ids
        else:
            new_in_period = total_registered
            prev_new = 0
            login_ids = set(foreigners_qs.filter(last_login__isnull=False).values_list('id', flat=True))
            booking_ids = set(Booking.objects.filter(user__role=UserRole.FOREIGNER).values_list('user_id', flat=True))
            contact_ids = set(ContactRequest.objects.filter(user__role=UserRole.FOREIGNER).values_list('user_id', flat=True))
            chat_ids = set(Conversation.objects.filter(user__role=UserRole.FOREIGNER).values_list('user_id', flat=True))
            active_ids = login_ids | booking_ids | contact_ids | chat_ids
            transacting_ids = booking_ids | contact_ids

        active_count = len(active_ids)
        active_rate = round((active_count / total_registered) * 100, 1) if total_registered > 0 else 0.0
        new_growth_pct = (
            round(((new_in_period - prev_new) / prev_new) * 100, 1)
            if prev_new > 0
            else (100.0 if new_in_period > 0 else 0.0)
        )

        # Cơ cấu Quốc tịch & Thống kê mức độ sử dụng dịch vụ theo từng Quốc gia (Country Usage Analytics)
        user_country_map = {}
        nat_buckets = defaultdict(lambda: {
            'registered_customers': 0,
            'active_customers': 0,
            'booking_count': 0,
            'paid_booking_count': 0,
            'contact_request_count': 0,
            'ai_chat_count': 0,
            'total_spent': Decimal('0.00'),
        })

        for u in foreigners_qs.select_related('foreigner_profile'):
            prof = getattr(u, 'foreigner_profile', None)
            raw_nat = (prof.nationality if prof and prof.nationality else '') or (u.country_of_origin or '')
            nat_name = raw_nat.strip() or 'Chưa cập nhật'
            user_country_map[u.id] = nat_name
            nat_buckets[nat_name]['registered_customers'] += 1
            if u.id in active_ids:
                nat_buckets[nat_name]['active_customers'] += 1

        # Thống kê Booking & Chi tiêu Paid theo Quốc gia trong kỳ chọn
        bookings_for_country_qs = Booking.objects.filter(user_id__in=user_country_map.keys())
        if start_dt and end_dt:
            bookings_for_country_qs = bookings_for_country_qs.filter(booked_at__gte=start_dt, booked_at__lte=end_dt)

        for b in bookings_for_country_qs.only('user_id', 'status', 'total_amount'):
            c_name = user_country_map.get(b.user_id, 'Chưa cập nhật')
            nat_buckets[c_name]['booking_count'] += 1
            if b.status in PAID_BOOKING_STATUSES:
                nat_buckets[c_name]['paid_booking_count'] += 1
                nat_buckets[c_name]['total_spent'] += Decimal(str(b.total_amount or 0))

        # Thống kê ContactRequest theo Quốc gia trong kỳ chọn
        contacts_for_country_qs = ContactRequest.objects.filter(user_id__in=user_country_map.keys())
        if start_dt and end_dt:
            contacts_for_country_qs = contacts_for_country_qs.filter(created_at__gte=start_dt, created_at__lte=end_dt)

        for uid in contacts_for_country_qs.values_list('user_id', flat=True):
            c_name = user_country_map.get(uid, 'Chưa cập nhật')
            nat_buckets[c_name]['contact_request_count'] += 1

        # Thống kê lượt hỏi đáp AI Chatbot của khách theo Quốc gia trong kỳ chọn
        chats_for_country_qs = ChatMessage.objects.filter(
            conversation__user_id__in=user_country_map.keys(),
            role='user',
        )
        if start_dt and end_dt:
            chats_for_country_qs = chats_for_country_qs.filter(created_at__gte=start_dt, created_at__lte=end_dt)

        for uid in chats_for_country_qs.values_list('conversation__user_id', flat=True):
            c_name = user_country_map.get(uid, 'Chưa cập nhật')
            nat_buckets[c_name]['ai_chat_count'] += 1

        grand_country_usage = sum(
            v['booking_count'] + v['contact_request_count'] for v in nat_buckets.values()
        )

        country_usage_stats = []
        for nat_name, vals in nat_buckets.items():
            total_usage_val = vals['booking_count'] + vals['contact_request_count']
            reg_share = (
                round((vals['registered_customers'] / total_registered) * 100, 1)
                if total_registered > 0
                else 0.0
            )
            usage_share = (
                round((total_usage_val / grand_country_usage) * 100, 1)
                if grand_country_usage > 0
                else reg_share
            )
            country_usage_stats.append({
                'nationality': nat_name,
                'registered_customers': vals['registered_customers'],
                'active_customers': vals['active_customers'],
                'booking_count': vals['booking_count'],
                'paid_booking_count': vals['paid_booking_count'],
                'contact_request_count': vals['contact_request_count'],
                'ai_chat_count': vals['ai_chat_count'],
                'total_usage': total_usage_val,
                'usage_share_pct': usage_share,
                'registered_share_pct': reg_share,
                'total_spent': float(vals['total_spent']),
            })

        # Sắp xếp ưu tiên quốc gia có tổng lượt sử dụng cao nhất -> chi tiêu cao nhất -> khách hoạt động -> tổng đăng ký
        country_usage_stats.sort(
            key=lambda x: (
                x['total_usage'],
                x['total_spent'],
                x['active_customers'],
                x['registered_customers'],
            ),
            reverse=True,
        )

        top_nationalities = [
            {
                'nationality': item['nationality'],
                'count': item['registered_customers'],
                'total_usage': item['total_usage'],
                'share_pct': item['usage_share_pct'],
                'registered_share_pct': item['registered_share_pct'],
            }
            for item in country_usage_stats[:8]
        ]

        return Response({
            'status': 'success',
            'filter': {
                'start_date': start_d.isoformat() if start_d else None,
                'end_date': end_d.isoformat() if end_d else None,
            },
            'summary': {
                'total_registered_foreigners': total_registered,
                'active_foreigners_in_period': active_count,
                'transacting_foreigners_in_period': len(transacting_ids),
                'active_rate_pct': active_rate,
                'new_registered_in_period': new_in_period,
                'prev_period_new_registered': prev_new,
                'new_growth_pct': new_growth_pct,
                'total_country_count': len([c for c in country_usage_stats if c['nationality'] != 'Chưa cập nhật']) or len(country_usage_stats),
                'total_usage_interactions': grand_country_usage,
                'activity_channels': {
                    'logged_in': len(login_ids),
                    'booked_service': len(booking_ids),
                    'sent_inquiry': len(contact_ids),
                    'used_ai_chatbot': len(chat_ids),
                },
            },
            'top_nationalities': top_nationalities,
            'country_usage_stats': country_usage_stats,
        }, status=status.HTTP_200_OK)


class AdminPlatformRevenueAnalyticsView(APIView):
    """
    Chức năng #32:
    GET /api/admin/analytics/platform-revenue/
    Tính tổng giá trị Booking paid/completed nhân tỷ lệ hoa hồng cấu hình sẵn (CommissionConfig),
    group theo thời gian (day | month | year), trả về định dạng chuẩn vẽ biểu đồ.
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        granularity = (request.query_params.get('granularity') or 'month').strip().lower()
        if granularity not in ('day', 'month', 'year'):
            granularity = 'month'

        start_d, end_d, start_dt, end_dt = _resolve_date_window(request, default_preset='all')
        configs = _get_commission_configs()
        current_rate = float(configs[0].rate_percent) if configs else 10.0

        paid_qs = Booking.objects.filter(status__in=PAID_BOOKING_STATUSES)
        tz = timezone.get_current_timezone()

        buckets = defaultdict(lambda: {
            'gmv': Decimal('0.00'),
            'commission': Decimal('0.00'),
            'provider_payout': Decimal('0.00'),
            'booking_count': 0,
            'rates_used': set(),
        })

        service_mix_map = {
            BookingType.TOUR: {'key': 'tour', 'label': 'Tour du lịch', 'gmv': Decimal('0.00'), 'commission': Decimal('0.00'), 'count': 0},
            BookingType.HOUSE_DEPOSIT: {'key': 'house_deposit', 'label': 'Căn hộ & Nhà ở', 'gmv': Decimal('0.00'), 'commission': Decimal('0.00'), 'count': 0},
            BookingType.VEHICLE_RENTAL: {'key': 'vehicle_rental', 'label': 'Thuê phương tiện', 'gmv': Decimal('0.00'), 'commission': Decimal('0.00'), 'count': 0},
            BookingType.SIM_PURCHASE: {'key': 'sim_purchase', 'label': 'SIM & eSIM 4G', 'gmv': Decimal('0.00'), 'commission': Decimal('0.00'), 'count': 0},
        }

        total_gmv = Decimal('0.00')
        total_commission = Decimal('0.00')
        total_orders = 0

        # Phục vụ tính tăng trưởng kỳ liền trước
        prev_start_d, prev_end_d = None, None
        if start_d and end_d:
            span = max(1, (end_d - start_d).days + 1)
            prev_end_d = start_d - timedelta(days=1)
            prev_start_d = prev_end_d - timedelta(days=span - 1)
        prev_gmv = Decimal('0.00')
        prev_commission = Decimal('0.00')

        for b in paid_qs:
            eff_dt = _booking_effective_datetime(b)
            local_dt = timezone.localtime(eff_dt, tz) if timezone.is_aware(eff_dt) else eff_dt
            tx_date = local_dt.date()

            gmv = Decimal(str(b.total_amount or 0))
            rate_pct = _lookup_commission_rate_percent(tx_date, configs)
            comm = (gmv * rate_pct / Decimal('100.00')).quantize(Decimal('1.00'))

            if prev_start_d and prev_end_d and prev_start_d <= tx_date <= prev_end_d:
                prev_gmv += gmv
                prev_commission += comm

            if start_d and tx_date < start_d:
                continue
            if end_d and tx_date > end_d:
                continue

            net = gmv - comm
            total_gmv += gmv
            total_commission += comm
            total_orders += 1

            if granularity == 'day':
                p_key = tx_date.isoformat()
            elif granularity == 'year':
                p_key = f"{tx_date.year}"
            else:
                p_key = f"{tx_date.year}-{tx_date.month:02d}"

            slot = buckets[p_key]
            slot['gmv'] += gmv
            slot['commission'] += comm
            slot['provider_payout'] += net
            slot['booking_count'] += 1
            slot['rates_used'].add(float(rate_pct))

            mix_entry = service_mix_map.get(b.booking_type)
            if mix_entry:
                mix_entry['gmv'] += gmv
                mix_entry['commission'] += comm
                mix_entry['count'] += 1

        # Zero-fill thông minh cho chuỗi ngày ngắn (<= 45 ngày) hoặc 12 tháng trong năm để biểu đồ mượt mà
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

            rates = sorted(val['rates_used'])
            applied_rate = rates[-1] if rates else current_rate

            series.append({
                'period': p_key,
                'label': label,
                'gmv': float(val['gmv']),
                'commission': float(val['commission']),
                'provider_payout': float(val['provider_payout']),
                'booking_count': val['booking_count'],
                'applied_rate_percent': applied_rate,
            })

        service_mix = []
        for item in service_mix_map.values():
            g_val = float(item['gmv'])
            service_mix.append({
                'key': item['key'],
                'label': item['label'],
                'count': item['count'],
                'gmv': g_val,
                'commission': float(item['commission']),
                'share_pct': round((g_val / float(total_gmv)) * 100, 1) if total_gmv > 0 else 0.0,
            })
        service_mix.sort(key=lambda x: x['gmv'], reverse=True)

        gmv_growth = (
            round(((float(total_gmv - prev_gmv)) / float(prev_gmv)) * 100, 1)
            if prev_gmv > 0
            else (100.0 if total_gmv > 0 and start_d else 0.0)
        )
        comm_growth = (
            round(((float(total_commission - prev_commission)) / float(prev_commission)) * 100, 1)
            if prev_commission > 0
            else (100.0 if total_commission > 0 and start_d else 0.0)
        )

        return Response({
            'status': 'success',
            'granularity': granularity,
            'filter': {
                'start_date': start_d.isoformat() if start_d else None,
                'end_date': end_d.isoformat() if end_d else None,
            },
            'summary': {
                'total_gmv': float(total_gmv),
                'total_commission': float(total_commission),
                'total_provider_payout': float(total_gmv - total_commission),
                'total_paid_bookings': total_orders,
                'avg_order_value': round(float(total_gmv) / total_orders, 0) if total_orders > 0 else 0.0,
                'current_commission_rate_percent': current_rate,
                'gmv_growth_pct': gmv_growth,
                'commission_growth_pct': comm_growth,
            },
            'chart_data': {
                'labels': [s['label'] for s in series],
                'gmv_series': [s['gmv'] for s in series],
                'commission_series': [s['commission'] for s in series],
                'payout_series': [s['provider_payout'] for s in series],
                'booking_count_series': [s['booking_count'] for s in series],
            },
            'series': series,
            'service_mix': service_mix,
            'commission_configs': [
                {
                    'id': c.id,
                    'rate_percent': float(c.rate_percent),
                    'effective_from': c.effective_from.isoformat(),
                }
                for c in configs
            ],
        }, status=status.HTTP_200_OK)


class AdminCommissionConfigListCreateView(APIView):
    """
    GET / POST /api/admin/analytics/commission-configs/
    Xem lịch sử & cập nhật mốc tỷ lệ hoa hồng Sàn (CommissionConfig).
    """
    permission_classes = [IsAdmin]

    def get(self, request):
        configs = _get_commission_configs()
        return Response({
            'status': 'success',
            'results': [
                {
                    'id': c.id,
                    'rate_percent': float(c.rate_percent),
                    'effective_from': c.effective_from.isoformat(),
                }
                for c in configs
            ],
        }, status=status.HTTP_200_OK)

    def post(self, request):
        raw_rate = request.data.get('rate_percent')
        raw_date = _parse_iso_date(request.data.get('effective_from')) or timezone.localdate()

        try:
            rate = Decimal(str(raw_rate))
        except Exception:
            return Response(
                {'status': 'error', 'message': 'Tỷ lệ hoa hồng không hợp lệ.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if rate < Decimal('0.00') or rate > Decimal('50.00'):
            return Response(
                {'status': 'error', 'message': 'Tỷ lệ hoa hồng phải nằm trong khoảng từ 0% đến 50%.'},
                status=status.HTTP_400_BAD_REQUEST,
            )

        cfg, created = CommissionConfig.objects.update_or_create(
            effective_from=raw_date,
            defaults={'rate_percent': rate},
        )
        return Response({
            'status': 'success',
            'message': f"Đã {'thêm' if created else 'cập nhật'} cấu hình hoa hồng {float(cfg.rate_percent)}% hiệu lực từ {cfg.effective_from.strftime('%d/%m/%Y')}.",
            'data': {
                'id': cfg.id,
                'rate_percent': float(cfg.rate_percent),
                'effective_from': cfg.effective_from.isoformat(),
            },
        }, status=status.HTTP_201_CREATED if created else status.HTTP_200_OK)
