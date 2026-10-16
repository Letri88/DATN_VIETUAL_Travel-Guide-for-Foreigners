"""
Module tích hợp LLM cho Trợ lý AI Vietual.
Tuân thủ cơ chế Primary (Gemini) -> Backup (Groq) -> Intelligent Rule/RAG Generator -> Static Busy Fallback,
quản lý timeout nghiêm ngặt trong 8 giây và bảo mật dữ liệu người dùng.
"""
import re
import logging
import requests
from django.conf import settings

logger = logging.getLogger(__name__)

# Mock handler phục vụ unit testing
_MOCK_LLM_HANDLER = None

def set_mock_llm_handler(handler):
    """Thiết lập mock handler cho unit test."""
    global _MOCK_LLM_HANDLER
    _MOCK_LLM_HANDLER = handler

def get_mock_llm_handler():
    return _MOCK_LLM_HANDLER


class LLMTimeoutException(Exception):
    """Ngoại lệ khi gọi LLM vượt quá ngưỡng thời gian quy định (8 giây)."""
    pass


class LLMException(Exception):
    """Ngoại lệ chung khi gọi dịch vụ LLM."""
    pass


# Thông điệp tĩnh khi toàn bộ dịch vụ AI bận (không để lộ 500 ra người dùng)
STATIC_BUSY_MESSAGES = {
    'vi': "Hệ thống trợ lý AI hiện đang bận. Vui lòng thử lại sau ít phút.",
    'en': "The AI assistant is currently busy. Please try again in a moment.",
    'ru': "AI-ассистент в настоящее время занят. Пожалуйста, повторите попытку через минуту.",
    'ko': "현재 AI 비서 시스템이 혼잡합니다. 잠시 후 다시 시도해 주세요.",
    'ja': "AIアシスタントは現在混雑しています。しばらくしてからもう一度お試しください。",
    'zh': "AI助手当前繁忙，请稍后再试。",
}

def get_static_busy_message(lang_code: str = 'en') -> str:
    """Trả về câu thông báo bận tĩnh thân thiện theo ngôn ngữ người dùng."""
    code = str(lang_code).lower()
    return STATIC_BUSY_MESSAGES.get(code, STATIC_BUSY_MESSAGES['en'])


def _generate_smart_offline_reply(prompt: str, lang_code: str = 'vi') -> str:
    """
    Tự động sinh phản hồi thông minh dựa trên nội dung prompt khi chưa cấu hình API key.
    Giúp hệ thống luôn phản hồi mạch lạc, trả lời đúng FAQ và dịch vụ mà không bị chặn.
    """
    code = (lang_code or 'vi').lower()

    # Trường hợp 1: Phân loại ý định (Intent Classification)
    if "Phân loại câu hỏi" in prompt or "Intent Classification" in prompt:
        p_lower = prompt.lower()
        if any(w in p_lower for w in ['visa', 'e-visa', 'evisa', 'thị thực', 'виз', 'ビザ', '비자', '签证']):
            return "FAQ_VISA"
        if any(w in p_lower for w in ['tạm trú', 'tam tru', 'residence', 'проживан', '滞在', '거주', '暂住']):
            return "FAQ_TAMTRU"
        if any(w in p_lower for w in ['tour', 'du lịch', 'hạ long', 'ha long', 'тур', 'ツアー', '여행', '旅游']):
            return "TOUR"
        if any(w in p_lower for w in ['nhà', 'căn hộ', 'apartment', 'house', 'квартир', 'アパート', '주택', '租房']):
            return "NHATHUE"
        if any(w in p_lower for w in ['xe', 'car', 'bike', 'motor', 'авто', 'レンタカー', '렌트', '租车']):
            return "XE"
        if any(w in p_lower for w in ['sim', '4g', 'data', 'сим', '유심', '电话卡']):
            return "SIM"
        if any(w in p_lower for w in ['việc', 'job', 'work', 'работ', '仕事', '구인', '工作']):
            return "VIECLAM"
        return "KHAC"

    # Trường hợp 2: Trả lời RAG FAQ từ dữ liệu tham khảo
    if "Dữ liệu tham khảo:" in prompt:
        parts = prompt.split("Dữ liệu tham khảo:")
        passage = ""
        if len(parts) > 1:
            raw_box = parts[1].split("Câu hỏi của người dùng")[0]
            lines = [l.strip() for l in raw_box.splitlines() if l.strip() and not l.strip().startswith('---')]
            passage = "\n\n".join(lines)

        intros = {
            'vi': "Dưới đây là thông tin hướng dẫn chính thức từ cơ sở dữ liệu xuất nhập cảnh Việt Nam:\n\n",
            'en': "Here is the official guidance from our Vietnamese immigration database:\n\n",
            'ru': "Ниже приведена официальная информация из базы данных иммиграционной службы Вьетнама:\n\n",
            'ja': "ベトナム出入国管理データベースからの公式情報は以下の通りです：\n\n",
            'ko': "베트남 출입국 관리 데이터베이스의 공식 안내 정보입니다:\n\n",
            'zh': "以下是来自越南出入境管理数据库的官方指南信息：\n\n",
        }
        intro = intros.get(code, intros['en'])
        return f"{intro}{passage}" if passage else intro

    # Trường hợp 3: Fallback khi câu hỏi không có trong FAQ
    if "hệ thống không tìm được" in prompt or "FALLBACK" in prompt:
        fallbacks = {
            'vi': "Xin lỗi, hiện tại cơ sở dữ liệu của chúng tôi chưa có thông tin chính thức được xác thực về trường hợp này. Để đảm bảo tính chính xác, bạn vui lòng liên hệ trực tiếp với Cục Quản lý Xuất nhập cảnh hoặc cơ quan chức năng có thẩm quyền.",
            'en': "We apologize, but our database currently does not have verified official information regarding this specific case. For accurate assistance, please contact the Vietnam Immigration Department directly.",
            'ru': "К сожалению, в нашей базе данных в настоящее время нет подтвержденной официальной информации по этому вопросу. Рекомендуем обратиться напрямую в иммиграционную службу Вьетнама.",
            'ja': "申し訳ございませんが、現在この件に関する公式な確認データがございません。正確な情報についてはベトナム出入国管理局に直接お問い合わせください。",
            'ko': "죄송합니다만, 현재 해당 내용에 대한 공식 인증 정보가 데이터베이스에 없습니다. 정확한 안내를 위해 베트남 출입국 관리국에 직접 문의해 주시기 바랍니다.",
            'zh': "抱歉，目前我们的数据库中暂无关于此情况的官方认证信息。为确保准确，请直接联系越南出入境管理局了解详情。",
        }
        return fallbacks.get(code, fallbacks['en'])

    # Trường hợp 4: Gợi ý dịch vụ (Service Recommendation)
    if "Dưới đây là một số dịch vụ liên quan" in prompt:
        service_intros = {
            'vi': "Vietual đã tìm thấy các dịch vụ uy tín được chứng nhận rất phù hợp với nhu cầu của bạn. Bạn có thể tham khảo danh sách các dịch vụ gợi ý ngay bên dưới câu trả lời này!",
            'en': "Vietual has found verified services that match your request. Please take a look at the recommended services listed below!",
            'ru': "Vietual нашел проверенные услуги, соответствующие вашему запросу. Вы можете ознакомиться с ними ниже!",
            'ja': "Vietualでご要望に合ったおすすめの認証サービスを見つけました。以下の推奨サービス一覧をご覧ください！",
            'ko': "Vietual에서 요청하신 조건에 맞는 신뢰할 수 있는 서비스를 찾았습니다. 아래 추천 서비스 목록을 확인해 보세요!",
            'zh': "Vietual 为您找到了符合需求的精选认证服务。请查看下方为您推荐的服务列表！",
        }
        return service_intros.get(code, service_intros['en'])

    # Trường hợp 5: Trò chuyện thông thường (General Conversation)
    greetings = {
        'vi': "Xin chào bạn! Tôi là Trợ lý AI của Vietual. Tôi có thể hỗ trợ giải đáp thủ tục thị thực E-visa, khai báo tạm trú và gợi ý các tour du lịch, nhà ở, thuê xe, SIM 4G tại Việt Nam. Bạn cần tôi hỗ trợ điều gì hôm nay?",
        'en': "Hello! I am your Vietual AI Assistant. I can help you with Vietnam E-visa procedures, temporary residence registration, and recommend travel tours, housing, vehicle rentals, and 4G SIM cards. How can I assist you today?",
        'ru': "Здравствуйте! Я ваш виртуальный помощник Vietual. Я помогу вам с визовыми вопросами (E-visa), регистрацией проживания, а также подберу туры, аренду жилья, транспорта и SIM-карты во Вьетнаме. Чем я могу помочь?",
        'ja': "こんにちは！VietualのAIアシスタントです。ベトナムのEビザ申請、一時滞在登録、おすすめの観光ツアー、賃貸住宅、レンタカー、4G SIMカードのご案内が可能です。どのようなご用件でしょうか？",
        'ko': "안녕하세요! Vietual AI 비서입니다. 베트남 90일 전자비자(E-visa), 임시 거주 신고 절차 및 여행 투어, 주택 임대, 차량 렌트, 4G 유심 카드 추천을 도와드릴 수 있습니다. 무엇을 도와드릴까요?",
        'zh': "您好！我是 Vietual AI 助手。我可以为您解答越南电子签证（E-visa）、暂住申报手续，并为您推荐旅游、租房、租车以及 4G 电话卡。今天有什么可以帮您的吗？",
    }
    return greetings.get(code, greetings['en'])


def _call_gemini_api(prompt: str, system_instruction: str = None, timeout: float = 12.0) -> str:
    """Gọi Primary LLM: Google Gemini REST API với danh sách model hỗ trợ (gemini-3.5-flash, gemini-3.7-flash, gemini-3.1-flash-lite)."""
    api_key = getattr(settings, 'GEMINI_API_KEY', '')
    if not api_key:
        raise LLMException("GEMINI_API_KEY is not configured")

    models_to_try = [
        getattr(settings, 'GEMINI_MODEL', 'gemini-3.1-flash-lite'),
        'gemini-3.1-flash-lite',
        'gemini-3.7-flash',
        'gemini-3.5-flash-lite',
        'gemini-3.5-flash',
    ]
    # Loai bo trung lap nhung giu thu tu uu tien
    seen = set()
    models_to_try = [m for m in models_to_try if not (m in seen or seen.add(m))]

    payload = {
        "contents": [
            {
                "role": "user",
                "parts": [{"text": prompt}]
            }
        ],
        "generationConfig": {
            "temperature": 0.2,
            "maxOutputTokens": 1024,
        }
    }

    if system_instruction:
        payload["systemInstruction"] = {
            "parts": [{"text": system_instruction}]
        }

    last_error = None
    for model_name in models_to_try:
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model_name}:generateContent?key={api_key}"
        try:
            resp = requests.post(url, json=payload, timeout=timeout)
            if resp.status_code == 429:
                logger.warning("[LLM] Gemini %s trả về mã 429 (Rate Limit).", model_name)
                raise requests.exceptions.HTTPError(response=resp)
            if resp.status_code in (404, 503):
                logger.warning("[LLM] Gemini %s trả về %s. Thử model tiếp theo...", model_name, resp.status_code)
                continue
            resp.raise_for_status()
            data = resp.json()
            candidates = data.get("candidates", [])
            if candidates and "content" in candidates[0]:
                parts = candidates[0]["content"].get("parts", [])
                if parts:
                    return parts[0].get("text", "").strip()
            return ""
        except requests.exceptions.Timeout:
            logger.error("[LLM] Gemini API timeout sau %s giây với model %s", timeout, model_name)
            last_error = LLMTimeoutException(f"Gemini API timeout after {timeout}s")
            continue
        except Exception as e:
            last_error = e
            logger.warning("[LLM] Lỗi khi gọi Gemini (%s): %s", model_name, type(e).__name__)
            continue

    if last_error:
        raise last_error
    return ""


def _call_groq_api(prompt: str, system_instruction: str = None, timeout: float = 8.0) -> str:
    """Gọi Backup LLM: Groq OpenAI-compatible REST API."""
    api_key = getattr(settings, 'GROQ_API_KEY', '')
    if not api_key:
        raise LLMException("GROQ_API_KEY is not configured")

    url = "https://api.groq.com/openai/v1/chat/completions"
    headers = {
        "Authorization": f"Bearer {api_key}",
        "Content-Type": "application/json",
    }

    messages = []
    if system_instruction:
        messages.append({"role": "system", "content": system_instruction})
    messages.append({"role": "user", "content": prompt})

    payload = {
        "model": "llama-3.3-70b-versatile",
        "messages": messages,
        "temperature": 0.2,
        "max_tokens": 1024,
    }

    try:
        resp = requests.post(url, json=payload, headers=headers, timeout=timeout)
        resp.raise_for_status()
        data = resp.json()
        choices = data.get("choices", [])
        if choices and "message" in choices[0]:
            return choices[0]["message"].get("content", "").strip()
        return ""
    except requests.exceptions.Timeout:
        logger.error("[LLM] Groq API timeout sau %s giây", timeout)
        raise LLMTimeoutException(f"Groq API timeout after {timeout}s")
    except Exception as e:
        logger.warning("[LLM] Lỗi khi gọi Groq backup: %s", type(e).__name__)
        raise e


def call_llm(prompt: str, system_instruction: str = None, timeout: float = None, lang_code: str = 'en') -> str:
    """
    Hàm gọi LLM hợp nhất:
    1. Kiểm tra mock handler (nếu đang chạy unit test).
    2. Thử gọi Gemini (Primary).
    3. Nếu Gemini lỗi (429 rate limit, 500, mạng) -> Tự động chuyển Groq (Backup).
    4. Nếu timeout vượt 8 giây -> Bắn ngoại lệ LLMTimeoutException để API trả 504.
    5. Nếu chưa cấu hình API key -> Tự động kích hoạt bộ sinh nội dung RAG thông minh theo ngữ cảnh.
    6. Nếu cả hai lỗi khác -> Trả thông báo tĩnh thân thiện.
    """
    if _MOCK_LLM_HANDLER is not None:
        return _MOCK_LLM_HANDLER(prompt, system_instruction=system_instruction, lang_code=lang_code)

    timeout_seconds = timeout or getattr(settings, 'LLM_TIMEOUT_SECONDS', 8.0)
    has_gemini = bool(getattr(settings, 'GEMINI_API_KEY', ''))
    has_groq = bool(getattr(settings, 'GROQ_API_KEY', ''))

    # Nếu cả 2 key đều chưa cấu hình trong .env -> sử dụng Smart Offline Responder
    if not has_gemini and not has_groq:
        logger.info("[LLM] Chưa cấu hình GEMINI_API_KEY/GROQ_API_KEY. Dùng Smart Offline Generator (lang=%s).", lang_code)
        return _generate_smart_offline_reply(prompt, lang_code=lang_code)

    # Bước 1: Thử gọi Gemini
    if has_gemini:
        try:
            return _call_gemini_api(prompt, system_instruction=system_instruction, timeout=timeout_seconds)
        except LLMTimeoutException:
            raise
        except Exception:
            pass

    # Bước 2: Thử gọi Groq Backup
    if has_groq:
        try:
            logger.info("[LLM] Đang thử kết nối Groq backup...")
            return _call_groq_api(prompt, system_instruction=system_instruction, timeout=timeout_seconds)
        except LLMTimeoutException:
            raise
        except Exception:
            pass

    # Nếu gọi live LLM thất bại, trả lời bằng Smart Generator hoặc Static Busy
    smart_reply = _generate_smart_offline_reply(prompt, lang_code=lang_code)
    if smart_reply:
        return smart_reply
    return get_static_busy_message(lang_code)
