"""
Dịch vụ tra cứu và quy đổi tỷ giá hối đoái USD - VND theo thời gian thực.
Sử dụng API tỷ giá mở open.er-api.com với cơ chế cache 1 giờ và dự phòng fallback.
"""
from decimal import Decimal, ROUND_HALF_UP
import logging
import requests
from django.core.cache import cache

logger = logging.getLogger(__name__)

CACHE_KEY_USD_VND = "live_exchange_rate_usd_vnd"
CACHE_TIMEOUT = 3600  # 1 giờ
FALLBACK_USD_VND_RATE = Decimal("25450.00")


def get_live_usd_vnd_rate() -> Decimal:
    """
    Lấy tỷ giá 1 USD = ? VND.
    Kiểm tra cache trước, nếu hết hạn thì gọi API open.er-api.com,
    nếu lỗi mạng thì trả về tỷ giá dự phòng an toàn (25,450 VND).
    """
    cached_rate = cache.get(CACHE_KEY_USD_VND)
    if cached_rate:
        try:
            return Decimal(str(cached_rate))
        except Exception:
            pass

    try:
        url = "https://open.er-api.com/v6/latest/USD"
        resp = requests.get(url, timeout=4)
        if resp.status_code == 200:
            data = resp.json()
            vnd_rate = data.get("rates", {}).get("VND")
            if vnd_rate:
                rate_decimal = Decimal(str(vnd_rate)).quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)
                cache.set(CACHE_KEY_USD_VND, str(rate_decimal), timeout=CACHE_TIMEOUT)
                return rate_decimal
    except Exception as exc:
        logger.warning("Không thể lấy tỷ giá USD-VND từ API (dùng fallback 25,450): %s", exc)

    return FALLBACK_USD_VND_RATE


def convert_vnd_to_usd(vnd_amount: Decimal) -> Decimal:
    """
    Quy đổi số tiền VND sang USD (làm tròn 2 chữ số thập phân).
    """
    if not vnd_amount:
        return Decimal("0.00")
    rate = get_live_usd_vnd_rate()
    usd = Decimal(str(vnd_amount)) / rate
    return usd.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)


def convert_usd_to_vnd(usd_amount: Decimal) -> Decimal:
    """
    Quy đổi số tiền USD sang VND (làm tròn số nguyên).
    """
    if not usd_amount:
        return Decimal("0.00")
    rate = get_live_usd_vnd_rate()
    vnd = Decimal(str(usd_amount)) * rate
    return vnd.quantize(Decimal("1.00"), rounding=ROUND_HALF_UP)
