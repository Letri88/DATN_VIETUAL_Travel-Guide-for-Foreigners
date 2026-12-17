"""
Module sinh Vé điện tử / Hóa đơn PDF chuẩn A4 kèm mã QR (Tour Check-in & eSIM LPA Activation)
sử dụng ReportLab + QRCode + Pillow. Hỗ trợ đầy đủ tiếng Việt Unicode.
"""
from io import BytesIO
import hashlib
import hmac
import os
import qrcode
from django.conf import settings
from django.utils import timezone
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfgen import canvas


_FONTS_REGISTERED = False
_FONT_REGULAR = 'Helvetica'
_FONT_BOLD = 'Helvetica-Bold'


def _ensure_unicode_fonts():
    global _FONTS_REGISTERED, _FONT_REGULAR, _FONT_BOLD
    if _FONTS_REGISTERED:
        return _FONT_REGULAR, _FONT_BOLD

    candidates = [
        # Windows system fonts (đầy đủ tiếng Việt Unicode)
        (r'C:\Windows\Fonts\arial.ttf', r'C:\Windows\Fonts\arialbd.ttf', 'VietualArial', 'VietualArialBold'),
        (r'C:\Windows\Fonts\segoeui.ttf', r'C:\Windows\Fonts\segoeuib.ttf', 'VietualSegoe', 'VietualSegoeBold'),
        (r'C:\Windows\Fonts\tahoma.ttf', r'C:\Windows\Fonts\tahomabd.ttf', 'VietualTahoma', 'VietualTahomaBold'),
        # Linux fallback fonts
        ('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf', 'VietualDejaVu', 'VietualDejaVuBold'),
    ]
    for reg_path, bold_path, reg_name, bold_name in candidates:
        if os.path.exists(reg_path):
            try:
                pdfmetrics.registerFont(TTFont(reg_name, reg_path))
                _FONT_REGULAR = reg_name
                if os.path.exists(bold_path):
                    pdfmetrics.registerFont(TTFont(bold_name, bold_path))
                    _FONT_BOLD = bold_name
                else:
                    _FONT_BOLD = reg_name
                break
            except Exception:
                continue

    _FONTS_REGISTERED = True
    return _FONT_REGULAR, _FONT_BOLD


def _format_vnd(amount) -> str:
    try:
        return f"{int(round(float(amount or 0))):,} VND".replace(',', '.')
    except Exception:
        return "0 VND"


def _wrap_text(c, text, font_name, font_size, max_width):
    if not text:
        return ['']
    words = str(text).split()
    lines = []
    cur = ''
    for w in words:
        trial = f"{cur} {w}".strip()
        if c.stringWidth(trial, font_name, font_size) <= max_width:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = w
    if cur:
        lines.append(cur)
    return lines or ['']


def compute_eticket_signature(booking) -> str:
    """
    Tính chữ ký HMAC-SHA256 (12 ký tự hex viết hoa) chống giả mạo vé điện tử.
    """
    secret_key = (getattr(settings, 'SECRET_KEY', 'vietual-secret') or 'vietual-secret').encode('utf-8')
    raw_msg = f"VIETUAL|{booking.id}|{booking.booking_type}|{booking.user_id}|{int(float(booking.total_amount or 0))}"
    return hmac.new(secret_key, raw_msg.encode('utf-8'), hashlib.sha256).hexdigest()[:12].upper()


def verify_eticket_signature(booking, provided_sig: str) -> bool:
    """
    So sánh chữ ký HMAC an toàn thời gian (constant-time) bằng hmac.compare_digest.
    """
    if not provided_sig:
        return False
    expected = compute_eticket_signature(booking)
    return hmac.compare_digest(expected, str(provided_sig).strip().upper())


def parse_qr_payload(qr_text: str) -> dict:
    """
    Giải mã chuỗi QR từ vé PDF Vietual.
    Hỗ trợ 2 định dạng:
      1) Tour/Xe/Căn hộ: VIETUAL-ETICKET|ID:<id>|TYPE:<type>|REF:<ref>|SIG:<sig>
      2) eSIM LPA: LPA:1$<smdp>$VM-ESIM-<id>
    Trả về dict {'kind': ..., 'booking_id': int, 'sig': str|None} hoặc raise ValueError.
    """
    raw = (qr_text or '').strip()
    if not raw:
        raise ValueError('Chuỗi mã QR không được để trống.')

    # 1. Định dạng eSIM LPA
    if raw.upper().startswith('LPA:1$'):
        parts = raw.split('$')
        if len(parts) >= 3:
            act_code = parts[2].strip().upper()
            if act_code.startswith('VM-ESIM-'):
                id_part = act_code.replace('VM-ESIM-', '', 1)
                if id_part.isdigit():
                    return {
                        'kind': 'esim_lpa',
                        'booking_id': int(id_part),
                        'sig': None,
                        'activation_code': act_code,
                    }
        raise ValueError('Mã QR eSIM LPA không đúng chuẩn Vietual.')

    # 2. Định dạng chuẩn Vé điện tử Vietual
    if raw.upper().startswith('VIETUAL-ETICKET|'):
        tokens = {}
        for part in raw.split('|')[1:]:
            if ':' in part:
                k, v = part.split(':', 1)
                tokens[k.strip().upper()] = v.strip()
        bid_str = tokens.get('ID', '')
        sig = tokens.get('SIG', '')
        if not bid_str.isdigit() or not sig:
            raise ValueError('Mã QR thiếu mã đơn (ID) hoặc chữ ký xác thực (SIG).')
        return {
            'kind': 'checkin',
            'booking_id': int(bid_str),
            'booking_type': tokens.get('TYPE', '').lower(),
            'ref_code': tokens.get('REF', ''),
            'sig': sig.upper(),
        }

    raise ValueError('Định dạng mã QR không thuộc hệ thống Vietual.')


def build_qr_payload_for_booking(booking):
    """
    Sinh chuỗi nội dung mã QR chuyên biệt:
    - eSIM: Chuẩn LPA quốc tế `LPA:1$<smdp_address>$<activation_code>`
    - Tour / House / Vehicle / Physical SIM: Mã check-in có chữ ký HMAC-SHA256 chống giả mạo
    """
    svc = booking.service
    if not svc and booking.tour_departure_id and booking.tour_departure and booking.tour_departure.tour_detail:
        svc = booking.tour_departure.tour_detail.service

    extra = {}
    if svc and hasattr(svc, 'listing_detail') and svc.listing_detail and isinstance(svc.listing_detail.extra_attributes, dict):
        extra = svc.listing_detail.extra_attributes

    is_sim = booking.booking_type == 'sim_purchase'
    is_esim = is_sim and (
        str(extra.get('sim_type', '')).lower() == 'esim'
        or (svc and 'esim' in (svc.title or '').lower())
    )

    if is_esim:
        smdp = extra.get('smdp_address') or 'smdp.vietual.vn'
        act_code = f"VM-ESIM-{booking.id:06d}"
        return f"LPA:1${smdp}${act_code}", {
            'qr_kind': 'esim_lpa',
            'smdp_address': smdp,
            'activation_code': act_code,
            'hotline': extra.get('hotline') or '1900 6868 (Vietual Support)',
        }

    sig = compute_eticket_signature(booking)
    ref_code = getattr(booking, 'transfer_memo', None) or f"VIETUAL BOOKING {booking.id}"
    payload = f"VIETUAL-ETICKET|ID:{booking.id}|TYPE:{booking.booking_type}|REF:{ref_code}|SIG:{sig}"
    return payload, {
        'qr_kind': 'checkin',
        'verify_sig': sig,
        'ref_code': ref_code,
    }


def _render_qr_png_bytes(payload: str) -> BytesIO:
    qr = qrcode.QRCode(
        version=None,
        error_correction=qrcode.constants.ERROR_CORRECT_M,
        box_size=8,
        border=2,
    )
    qr.add_data(payload)
    qr.make(fit=True)
    img = qr.make_image(fill_color='#0f172a', back_color='#ffffff').convert('RGB')
    buf = BytesIO()
    img.save(buf, format='PNG')
    buf.seek(0)
    return buf


def generate_booking_eticket_pdf(booking) -> bytes:
    """
    Tạo file PDF Vé điện tử / Hóa đơn xác nhận kèm mã QR chuẩn A4.
    """
    font_reg, font_bold = _ensure_unicode_fonts()
    buf = BytesIO()
    page_w, page_h = A4
    c = canvas.Canvas(buf, pagesize=A4)

    svc = booking.service
    if not svc and booking.tour_departure_id and booking.tour_departure and booking.tour_departure.tour_detail:
        svc = booking.tour_departure.tour_detail.service

    service_title = svc.title if svc else f"Dịch vụ #{booking.id}"
    region_name = svc.region.name if (svc and getattr(svc, 'region', None)) else 'Việt Nam'
    provider_name = svc.provider.business_name if (svc and getattr(svc, 'provider', None)) else 'Đối tác Vietual'
    provider_email = svc.provider.user.email if (svc and getattr(svc, 'provider', None) and svc.provider.user) else ''

    prof = getattr(booking.user, 'foreigner_profile', None) if booking.user else None
    customer_name = (prof.full_name if prof and prof.full_name else '') or (booking.user.username if booking.user else 'Khách hàng')
    customer_email = booking.user.email if booking.user else ''
    customer_nat = (prof.nationality if prof and prof.nationality else 'International')

    b_type = booking.booking_type
    if b_type == 'sim_purchase':
        doc_badge = 'eSIM / 4G SIM ACTIVATION VOUCHER'
        accent_color = colors.HexColor('#059669')
    elif b_type == 'house_deposit':
        doc_badge = 'APARTMENT ESCROW DEPOSIT RECEIPT'
        accent_color = colors.HexColor('#7c3aed')
    elif b_type == 'vehicle_rental':
        doc_badge = 'VEHICLE RENTAL E-VOUCHER'
        accent_color = colors.HexColor('#ea580c')
    else:
        doc_badge = 'TOUR E-TICKET & ESCROW RECEIPT'
        accent_color = colors.HexColor('#0284c7')

    qr_payload, qr_meta = build_qr_payload_for_booking(booking)
    qr_png = _render_qr_png_bytes(qr_payload)

    # 1. HEADER BANNER (Nền xanh đậm sang trọng)
    header_h = 34 * mm
    c.setFillColor(colors.HexColor('#0f172a'))
    c.rect(0, page_h - header_h, page_w, header_h, stroke=0, fill=1)

    c.setFillColor(colors.white)
    c.setFont(font_bold, 20)
    c.drawString(18 * mm, page_h - 14 * mm, "VIETUAL")
    c.setFillColor(colors.HexColor('#38bdf8'))
    c.setFont(font_bold, 10)
    c.drawString(18 * mm, page_h - 21 * mm, doc_badge)
    c.setFillColor(colors.HexColor('#94a3b8'))
    c.setFont(font_reg, 8.5)
    c.drawString(18 * mm, page_h - 27 * mm, "Escrow Certified Digital Ticket • Valid for Direct Check-in / Activation")

    # Right side of header: Order code + PAID pill
    c.setFillColor(colors.white)
    c.setFont(font_bold, 13)
    c.drawRightString(page_w - 18 * mm, page_h - 14 * mm, f"ORDER #{booking.id}")
    paid_dt = booking.paid_at or booking.booked_at
    paid_str = timezone.localtime(paid_dt).strftime('%d/%m/%Y %H:%M') if paid_dt else '---'
    c.setFillColor(colors.HexColor('#cbd5e1'))
    c.setFont(font_reg, 8.5)
    c.drawRightString(page_w - 18 * mm, page_h - 21 * mm, f"Paid at: {paid_str}")
    c.setFillColor(colors.HexColor('#10b981'))
    c.roundRect(page_w - 50 * mm, page_h - 30 * mm, 32 * mm, 6.5 * mm, 3, stroke=0, fill=1)
    c.setFillColor(colors.white)
    c.setFont(font_bold, 8)
    c.drawCentredString(page_w - 34 * mm, page_h - 28 * mm, "CONFIRMED / PAID")

    y = page_h - header_h - 10 * mm
    margin_x = 18 * mm
    content_w = page_w - 2 * margin_x

    # 2. SERVICE TITLE & QR CODE SPLIT CARD
    card_h = 62 * mm
    c.setFillColor(colors.HexColor('#f8fafc'))
    c.setStrokeColor(colors.HexColor('#cbd5e1'))
    c.setLineWidth(0.8)
    c.roundRect(margin_x, y - card_h, content_w, card_h, 6, stroke=1, fill=1)

    # Left: Service Info
    left_w = content_w - 56 * mm
    text_y = y - 8 * mm
    c.setFillColor(accent_color)
    c.setFont(font_bold, 8.5)
    c.drawString(margin_x + 6 * mm, text_y, f"SERVICE / DỊCH VỤ  •  {region_name.upper()}")
    text_y -= 6 * mm

    c.setFillColor(colors.HexColor('#0f172a'))
    c.setFont(font_bold, 12.5)
    title_lines = _wrap_text(c, service_title, font_bold, 12.5, left_w - 8 * mm)[:2]
    for line in title_lines:
        c.drawString(margin_x + 6 * mm, text_y, line)
        text_y -= 5.8 * mm

    text_y -= 2 * mm
    c.setFont(font_reg, 9)
    c.setFillColor(colors.HexColor('#334155'))

    # Event Date / Time
    dep_date_str = '---'
    if booking.tour_departure_id and booking.tour_departure:
        d_date = booking.tour_departure.departure_date
        d_time = booking.tour_departure.get_effective_departure_time()
        dep_date_str = f"{d_date.strftime('%d/%m/%Y')} • {d_time.strftime('%H:%M') if d_time else '08:00'}"
    elif booking.move_in_date:
        dep_date_str = booking.move_in_date.strftime('%d/%m/%Y')

    if b_type == 'tour':
        qty_str = f"{booking.adult_quantity} Người lớn (Adults), {booking.child_quantity} Trẻ em (Children)"
        if booking.free_child_quantity:
            qty_str += f", {booking.free_child_quantity} Miễn phí (Free)"
        date_label = "Ngày & Giờ khởi hành (Departure):"
    elif b_type == 'sim_purchase':
        qty_str = f"{booking.quantity} SIM / eSIM 4G"
        date_label = "Ngày kích hoạt (Activation Date):"
    elif b_type == 'vehicle_rental':
        qty_str = f"{booking.lease_duration_months or 1} ngày ({booking.quantity} xe)"
        date_label = "Ngày nhận xe (Pickup Date):"
    else:
        qty_str = f"{booking.lease_duration_months or 1} tháng"
        date_label = "Ngày nhận nhà (Move-in Date):"

    c.setFont(font_bold, 8.5)
    c.drawString(margin_x + 6 * mm, text_y, date_label)
    c.setFont(font_reg, 9)
    c.drawString(margin_x + 6 * mm, text_y - 4.5 * mm, dep_date_str)
    text_y -= 11 * mm

    c.setFont(font_bold, 8.5)
    c.drawString(margin_x + 6 * mm, text_y, "Số lượng (Quantity / Guests):")
    c.setFont(font_reg, 9)
    c.drawString(margin_x + 6 * mm, text_y - 4.5 * mm, qty_str)
    text_y -= 11 * mm

    ref_memo = getattr(booking, 'transfer_memo', None) or f"VIETUAL BOOKING {booking.id}"
    c.setFont(font_bold, 8.5)
    c.drawString(margin_x + 6 * mm, text_y, f"Mã đối soát (Ref): {ref_memo}")

    # Right: QR Code Box
    qr_box_x = margin_x + content_w - 50 * mm
    qr_box_y = y - card_h + 6 * mm
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor('#94a3b8'))
    c.roundRect(qr_box_x, qr_box_y, 44 * mm, 50 * mm, 5, stroke=1, fill=1)

    c.drawImage(ImageReader(qr_png), qr_box_x + 4 * mm, qr_box_y + 10 * mm, width=36 * mm, height=36 * mm)
    c.setFillColor(colors.HexColor('#0f172a'))
    c.setFont(font_bold, 7.5)
    qr_caption = "SCAN TO INSTALL eSIM" if qr_meta.get('qr_kind') == 'esim_lpa' else "SCAN TO CHECK-IN"
    c.drawCentredString(qr_box_x + 22 * mm, qr_box_y + 5.5 * mm, qr_caption)
    c.setFillColor(colors.HexColor('#64748b'))
    c.setFont(font_reg, 6.8)
    sub_code = qr_meta.get('activation_code') or f"SIG: {qr_meta.get('verify_sig', '')}"
    c.drawCentredString(qr_box_x + 22 * mm, qr_box_y + 2 * mm, sub_code)

    y -= card_h + 8 * mm

    # 3. PASSENGER & PROVIDER TWO-COLUMN BOX
    info_h = 30 * mm
    half_w = (content_w - 6 * mm) / 2

    # Passenger box
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor('#e2e8f0'))
    c.roundRect(margin_x, y - info_h, half_w, info_h, 5, stroke=1, fill=1)
    c.setFillColor(colors.HexColor('#64748b'))
    c.setFont(font_bold, 8)
    c.drawString(margin_x + 5 * mm, y - 6.5 * mm, "HÀNH KHÁCH / CUSTOMER")
    c.setFillColor(colors.HexColor('#0f172a'))
    c.setFont(font_bold, 10)
    c.drawString(margin_x + 5 * mm, y - 13 * mm, customer_name[:34])
    c.setFont(font_reg, 8.5)
    c.setFillColor(colors.HexColor('#475569'))
    c.drawString(margin_x + 5 * mm, y - 19 * mm, f"Email: {customer_email[:36]}")
    c.drawString(margin_x + 5 * mm, y - 24.5 * mm, f"Quốc tịch (Nationality): {customer_nat[:28]}")

    # Provider box
    prov_x = margin_x + half_w + 6 * mm
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor('#e2e8f0'))
    c.roundRect(prov_x, y - info_h, half_w, info_h, 5, stroke=1, fill=1)
    c.setFillColor(colors.HexColor('#64748b'))
    c.setFont(font_bold, 8)
    c.drawString(prov_x + 5 * mm, y - 6.5 * mm, "NHÀ CUNG CẤP / PROVIDER")
    c.setFillColor(colors.HexColor('#0f172a'))
    c.setFont(font_bold, 10)
    c.drawString(prov_x + 5 * mm, y - 13 * mm, provider_name[:34])
    c.setFont(font_reg, 8.5)
    c.setFillColor(colors.HexColor('#475569'))
    c.drawString(prov_x + 5 * mm, y - 19 * mm, f"Email: {provider_email[:36] or 'support@vietual.vn'}")
    c.drawString(prov_x + 5 * mm, y - 24.5 * mm, f"Khu vực (Region): {region_name[:30]}")

    y -= info_h + 8 * mm

    # 4. LOCATION / eSIM ACTIVATION INSTRUCTIONS BOX
    extra_box_h = 28 * mm
    c.setFillColor(colors.HexColor('#eff6ff') if b_type != 'sim_purchase' else colors.HexColor('#ecfdf5'))
    c.setStrokeColor(colors.HexColor('#bfdbfe') if b_type != 'sim_purchase' else colors.HexColor('#a7f3d0'))
    c.roundRect(margin_x, y - extra_box_h, content_w, extra_box_h, 5, stroke=1, fill=1)

    c.setFillColor(colors.HexColor('#1e40af') if b_type != 'sim_purchase' else colors.HexColor('#065f46'))
    c.setFont(font_bold, 9)
    if qr_meta.get('qr_kind') == 'esim_lpa':
        c.drawString(margin_x + 5 * mm, y - 7 * mm, "HƯỚNG DẪN KÍCH HOẠT eSIM / eSIM ACTIVATION GUIDE")
        c.setFont(font_reg, 8.5)
        c.drawString(margin_x + 5 * mm, y - 13.5 * mm, f"SM-DP+ Address: {qr_meta['smdp_address']}   |   Activation Code: {qr_meta['activation_code']}")
        c.drawString(margin_x + 5 * mm, y - 19 * mm, "Cách cài đặt: Mở Cài đặt (Settings) > Di động (Cellular) > Thêm eSIM > Quét mã QR phía trên.")
        c.drawString(margin_x + 5 * mm, y - 24.5 * mm, f"Hotline hỗ trợ kỹ thuật: {qr_meta['hotline']}")
    else:
        c.drawString(margin_x + 5 * mm, y - 7 * mm, "ĐIỂM ĐÓN / ĐỊA CHỈ BÀN GIAO (MEETING / HANDOVER LOCATION)")
        c.setFont(font_reg, 8.5)
        addr_text = ''
        if booking.customer_pickup_address:
            addr_text = f"Đón tận nơi (Doorstep Pickup): {booking.customer_pickup_address}"
        elif svc and getattr(svc, 'tour_detail', None) and (getattr(svc.tour_detail, 'meeting_point_address', '') or getattr(svc.tour_detail, 'meeting_point', '')):
            mp = getattr(svc.tour_detail, 'meeting_point_address', '') or getattr(svc.tour_detail, 'meeting_point', '')
            addr_text = f"Điểm tập trung (Meeting Point): {mp}"
        elif svc and getattr(svc, 'listing_detail', None) and isinstance(svc.listing_detail.extra_attributes, dict):
            addr_text = svc.listing_detail.extra_attributes.get('detailed_address') or svc.listing_detail.extra_attributes.get('address') or f"Khu vực {region_name}"
        else:
            addr_text = f"Khu vực {region_name} — Xuất trình mã QR phía trên cho đối tác khi check-in."
        addr_lines = _wrap_text(c, addr_text, font_reg, 8.5, content_w - 10 * mm)[:2]
        ay = y - 13.5 * mm
        for al in addr_lines:
            c.drawString(margin_x + 5 * mm, ay, al)
            ay -= 5.2 * mm
        c.drawString(margin_x + 5 * mm, y - 24.5 * mm, "Vui lòng có mặt trước giờ khởi hành 15 phút và xuất trình vé PDF này (bản in hoặc trên điện thoại).")

    y -= extra_box_h + 8 * mm

    # 5. PAYMENT SUMMARY TABLE
    pay_h = 38 * mm
    c.setFillColor(colors.white)
    c.setStrokeColor(colors.HexColor('#cbd5e1'))
    c.roundRect(margin_x, y - pay_h, content_w, pay_h, 5, stroke=1, fill=1)

    c.setFillColor(colors.HexColor('#f1f5f9'))
    c.rect(margin_x, y - 9 * mm, content_w, 9 * mm, stroke=0, fill=1)
    c.setFillColor(colors.HexColor('#334155'))
    c.setFont(font_bold, 8.5)
    c.drawString(margin_x + 5 * mm, y - 6 * mm, "CHI TIẾT THANH TOÁN / PAYMENT SUMMARY")
    c.drawRightString(margin_x + content_w - 5 * mm, y - 6 * mm, "THÀNH TIỀN / AMOUNT")

    c.setFillColor(colors.HexColor('#0f172a'))
    c.setFont(font_reg, 9)
    has_discount = bool(getattr(booking, 'discount_amount', 0) and float(booking.discount_amount) > 0)
    base_price_disp = booking.original_amount if (has_discount and getattr(booking, 'original_amount', 0)) else booking.total_amount
    c.drawString(margin_x + 5 * mm, y - 15.5 * mm, f"Giá trị dịch vụ ({qty_str[:48]})")
    c.drawRightString(margin_x + content_w - 5 * mm, y - 15.5 * mm, _format_vnd(base_price_disp))

    if has_discount:
        v_label = f"Giảm giá Voucher ({booking.voucher_code})" if getattr(booking, 'voucher_code', '') else "Giảm giá Voucher"
        c.drawString(margin_x + 5 * mm, y - 22 * mm, v_label)
        c.setFillColor(colors.HexColor('#059669'))
        c.drawRightString(margin_x + content_w - 5 * mm, y - 22 * mm, f"-{_format_vnd(booking.discount_amount)}")
    else:
        c.drawString(margin_x + 5 * mm, y - 22 * mm, "Phí dịch vụ & Bảo chứng Escrow (Escrow Fee)")
        c.setFillColor(colors.HexColor('#059669'))
        c.drawRightString(margin_x + content_w - 5 * mm, y - 22 * mm, "Miễn phí (0 VND)")

    c.setStrokeColor(colors.HexColor('#cbd5e1'))
    c.setDash(2, 2)
    c.line(margin_x + 5 * mm, y - 26 * mm, margin_x + content_w - 5 * mm, y - 26 * mm)
    c.setDash()

    c.setFillColor(colors.HexColor('#0f172a'))
    c.setFont(font_bold, 11)
    c.drawString(margin_x + 5 * mm, y - 33.5 * mm, "TỔNG ĐÃ THANH TOÁN (TOTAL PAID - STRIPE CARD):")
    c.setFillColor(colors.HexColor('#e11d48'))
    c.drawRightString(margin_x + content_w - 5 * mm, y - 33.5 * mm, _format_vnd(booking.total_amount))

    y -= pay_h + 8 * mm

    # 6. FOOTER & ESCROW POLICY
    c.setFillColor(colors.HexColor('#64748b'))
    c.setFont(font_reg, 8)
    stripe_ref = booking.stripe_payment_id or ref_memo
    c.drawString(margin_x, y, f"Payment Channel: Visa / Mastercard (Stripe)  •  Transaction Ref: {stripe_ref}")
    c.drawString(margin_x, y - 5 * mm, "Vietual Escrow Protection: Khoản thanh toán được Sàn Vietual bảo chứng an toàn cho đến khi dịch vụ hoàn tất.")
    c.drawString(margin_x, y - 10 * mm, f"Generated electronically by Vietual Platform on {timezone.localtime(timezone.now()).strftime('%d/%m/%Y %H:%M')}.")

    c.showPage()
    c.save()
    return buf.getvalue()
