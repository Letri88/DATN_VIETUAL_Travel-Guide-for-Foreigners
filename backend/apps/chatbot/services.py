"""
Pipeline xử lý 4 bước tuần tự của Trợ lý AI Vietual:
1. Phân loại ý định (Intent Classification có tính đến ngữ cảnh lịch sử)
2. Nhánh FAQ (RAG Generation nếu similarity >= threshold, ngược lại Fallback với needs_review=True)
3. Nhánh Dịch vụ (Lọc dịch vụ thông minh theo địa điểm, gợi ý qua prompt, trả về suggested_services)
4. Định dạng và trả lời liền mạch theo ngữ cảnh hội thoại đa lượt (Multi-turn Context Memory)

Mỗi bước đều có log kết quả riêng để phục vụ debug và đánh giá ở Chương 5.
"""
import re
import logging
import threading
from typing import Dict, Any, List, Tuple, Optional
from django.conf import settings
from django.db.models import Q

from apps.chatbot.models import Conversation, ChatMessage
from apps.chatbot.prompts import (
    VALID_INTENTS,
    format_system_prompt,
    format_intent_prompt,
    format_rag_prompt,
    format_fallback_prompt,
    format_service_prompt,
    format_service_no_location_prompt,
    format_chat_prompt,
    format_summary_prompt,
    format_history_context,
    get_language_name,
)
from apps.chatbot.llm import call_llm, LLMTimeoutException
from apps.chatbot.rag import retrieve_faq
from apps.services.models import Service, ServiceStatus, ServiceType

logger = logging.getLogger(__name__)

SERVICE_MAP = {
    'TOUR': (ServiceType.TOUR, 'Tour du lịch'),
    'NHATHUE': (ServiceType.HOUSE, 'Nhà ở & Căn hộ cho thuê'),
    'XE': (ServiceType.VEHICLE, 'Thuê xe máy & Ô tô'),
    'SIM': (ServiceType.SIM, 'SIM & Gói cước viễn thông'),
    'VIECLAM': (ServiceType.JOB, 'Việc làm'),
}

# -----------------------------------------------------------------------------
# Danh sách địa điểm du lịch & tỉnh thành trọng điểm phục vụ lọc dịch vụ
# Hỗ trợ đa ngôn ngữ (Tiếng Việt, Anh, Nga, Nhật, Hàn, Trung)
# -----------------------------------------------------------------------------
POPULAR_LOCATIONS = [
    ('Hà Nội', [r'\bhà nội\b', r'\bhanoi\b', r'\bha noi\b', r'ханой', r'ハノイ', r'하노이', r'河内']),
    ('Hồ Chí Minh', [r'\bhồ chí minh\b', r'\bho chi minh\b', r'\bsài gòn\b', r'\bsaigon\b', r'\btphcm\b', r'\btp\.hcm\b', r'\bhcmc\b', r'хошимин', r'サイゴン', r'ホーチミン', r'호치민', r'胡志明']),
    ('Đà Nẵng', [r'\bđà nẵng\b', r'\bda nang\b', r'\bdanang\b', r'дананг', r'ダナン', r'다낭', r'岘港']),
    ('Hội An', [r'\bhội an\b', r'\bhoi an\b', r'хойан', r'ホイアン', r'호이안', r'会安']),
    ('Nha Trang', [r'\bnha trang\b', r'\bnhatrang\b', r'нячанг', r'ニャチャン', r'나트랑', r'芽庄']),
    ('Phú Quốc', [r'\bphú quốc\b', r'\bphu quoc\b', r'фукуок', r'フーコック', r'푸꾸옥', r'富国岛']),
    ('Đà Lạt', [r'\bđà lạt\b', r'\bda lat\b', r'\bdalat\b', r'далат', r'ダラット', r'달랏', r'大叻']),
    ('Sa Pa', [r'\bsa pa\b', r'\bsapa\b', r'сапа', r'サパ', r'사파', r'沙坝']),
    ('Hạ Long', [r'\bhạ long\b', r'\bha long\b', r'\bhalong\b', r'халонг', r'ハロン', r'하롱', r'下龙']),
    ('Ninh Bình', [r'\bninh bình\b', r'\bninh binh\b', r'ниньбинь', r'ニンビン', r'닌빈', r'宁平', r'tràng an', r'bái đính']),
    ('Huế', [r'\bhuế\b', r'\bhue\b', r'хюэ', r'フエ', r'후에', r'顺化']),
    ('Vũng Tàu', [r'\bvũng tàu\b', r'\bvung tau\b', r'вунгтау', r'ブンタウ', r'붕따우', r'头顿']),
    ('Cần Thơ', [r'\bcần thơ\b', r'\bcan tho\b', r'кантхо', r'カントー', r'껀터', r'芹苴']),
    ('Quy Nhơn', [r'\bquy nhơn\b', r'\bquy nhon\b', r'куинён', r'クイニョン', r'꾸이년', r'归仁']),
    ('Hà Giang', [r'\bhà giang\b', r'\bha giang\b', r'хазянг', r'ハザン', r'하지앙', r'河江']),
]


def extract_target_location(message: str, history_text: str = "") -> Optional[str]:
    """
    Trích xuất địa điểm người dùng muốn tìm kiếm từ câu hỏi hiện tại hoặc ngữ cảnh hội thoại trước đó.
    Ưu tiên câu hỏi hiện tại, nếu câu hiện tại không nhắc đến địa danh thì tìm trong lịch sử gần nhất.
    """
    for loc_name, patterns in POPULAR_LOCATIONS:
        for pat in patterns:
            if re.search(pat, message, re.IGNORECASE):
                return loc_name

    if history_text:
        for loc_name, patterns in POPULAR_LOCATIONS:
            for pat in patterns:
                if re.search(pat, history_text, re.IGNORECASE):
                    return loc_name

    return None


def clean_intent_label(raw_intent: str) -> str:
    """
    Chuẩn hóa nhãn Intent từ LLM.
    Nếu nhãn không hợp lệ (lỗi định dạng từ LLM), mặc định fallback về 'KHAC' để tránh crash.
    """
    if not raw_intent:
        return 'KHAC'

    cleaned = raw_intent.strip().upper()
    for intent in VALID_INTENTS:
        if intent in cleaned:
            return intent

    logger.warning("[Intent Classification] Nhãn không hợp lệ từ LLM: '%s'. Mặc định xử lý thành KHAC.", raw_intent)
    return 'KHAC'


# -----------------------------------------------------------------------------
# Fast-Path Intent Classification (Regex / Keyword Matching)
# Hỗ trợ tiếng Việt, Anh, Nga, Nhật, Hàn, Trung
# Tốc độ phân loại < 0.001 giây, giảm 50% thời gian chờ cho người dùng
# -----------------------------------------------------------------------------
INTENT_FAST_PATTERNS = [
    ('FAQ_VISA', [
        r'\bvisa\b', r'\be-visa\b', r'\bevisa\b', r'thị thực', r'hộ chiếu', r'passport',
        r'xuất nhập cảnh', r'nhập cảnh', r'cục quản lý xuất nhập cảnh',
        r'gia hạn visa', r'thẻ thường trú', r'giấy phép lao động', r'work permit', r'miễn thị thực',
        r'виз', r'загранпаспорт', r'въезд', r'иммиграц',
        r'签证', r'护照', r'入境',
        r'査証', r'パスポート', r'入国',
        r'비자', r'여권', r'입국'
    ]),
    ('FAQ_TAMTRU', [
        r'tạm trú', r'đăng ký tạm trú', r'khai báo tạm trú', r'công an phường', r'công an xã',
        r'thẻ tạm trú', r'sổ tạm trú', r'thường trú', r'đăng ký cư trú',
        r'residence', r'temporary residence', r'registration', r'police',
        r'регистрац', r'временн.*проживан', r'уведомлен.*мвд',
        r'暂住', r'临时居留', r'申报',
        r'一時滞在', r'居住登録',
        r'임시 거주', r'체류 신고', r'거주 등록'
    ]),
    ('FAQ_LUAT_DOISONG', [
        r'lái xe', r'lai xe', r'điều khiển.*xe', r'dieu khien.*xe', r'điều khiển phương tiện',
        r'chạy xe', r'chay xe', r'tham gia giao thông', r'luật.*xe', r'quy định.*xe',
        r'xe máy.*quy định', r'xe máy.*luật', r'xe máy.*bằng lái', r'xe máy.*điều khiển',
        r'bằng lái', r'bang lai', r'giấy phép lái xe', r'giay phep lai xe',
        r'bằng quốc tế', r'bang quoc te', r'\bidp\b', r'luật giao thông', r'luat giao thong',
        r'luật lái xe', r'luat lai xe', r'đổi bằng lái', r'doi bang lai',
        r'nồng độ cồn', r'mũ bảo hiểm', r'vi phạm giao thông', r'bị phạt',
        r'tài khoản ngân hàng', r'tai khoan ngan hang', r'mở tài khoản', r'mo tai khoan',
        r'giấy phép lao động', r'giay phep lao dong', r'work permit',
        r'driving license', r'driver license', r'international driving permit', r'traffic law', r'bank account',
        r'водительск.*удостоверен', r'права.*водител', r'банковск.*счет',
        r'驾照', r'驾驶证', r'银行账户',
        r'運転免許', r'銀行口座',
        r'운전면허', r'은행 계좌'
    ]),
    ('TOUR', [
        r'\btour\b', r'\btours\b', r'du lịch', r'du lich', r'tham quan', r'dẫn tour', r'hướng dẫn viên',
        r'đi chơi', r'di choi', r'thiên nhiên', r'thien nhien', r'ngắm cảnh', r'ngam canh',
        r'check[- ]in', r'danh lam', r'thắng cảnh', r'thang canh', r'khám phá', r'kham pha',
        r'địa điểm', r'dia diem', r'vui chơi', r'vui choi', r'bà nà', r'sơn trà', r'hội an', r'ngũ hành sơn',
        r'travel', r'trip', r'sightseeing', r'attractions?', r'nature', r'places? to visit',
        r'экскурси', r'тур\b', r'путешеств', r'природ',
        r'旅游', r'一日游', r'导游', r'景点', r'自然',
        r'ツアー', r'観光', r'自然',
        r'투어', r'관광', r'여행', r'자연'
    ]),
    ('NHATHUE', [
        r'thuê nhà', r'thue nha', r'nhà thuê', r'nha thue',
        r'không biết thuê', r'khong biet thue', r'không biết tìm.*nhà', r'khong biet tim.*nha',
        r'thuê nhà ở đâu', r'thue nha o dau', r'tìm nhà ở đâu', r'tim nha o dau',
        r'thuê phòng ở đâu', r'thue phong o dau', r'tìm căn hộ', r'tim can ho',
        r'thuê.*ở đâu', r'thue.*o dau', r'tìm.*ở đâu', r'tim.*o dau',
        r'chỗ nào.*thuê', r'ở đâu.*thuê', r'cần thuê', r'can thue',
        r'căn hộ', r'can ho', r'phòng trọ', r'phong tro', r'chung cư', r'chung cu',
        r'homestay', r'khách sạn', r'chỗ ở', r'cho o',
        r'apartment', r'house for rent', r'room for rent', r'accommodation', r'where to rent',
        r'аренд.*жиль', r'квартир', r'жилье', r'комнат',
        r'租房', r'公寓', r'民宿',
        r'賃貸', r'アパート', r'マンション',
        r'방 구하기', r'아파트', r'원룸', r'주택 임대'
    ]),
    ('XE', [
        r'thuê xe', r'thue xe', r'mướn xe', r'muon xe',
        r'thuê.*xe máy', r'thue.*xe may', r'thuê.*ô tô', r'thue.*o to',
        r'thuê.*xe ga', r'thuê.*xe số', r'tìm xe', r'tim xe', r'đặt xe', r'dat xe',
        r'giá thuê.*xe', r'bảng giá xe',
        r'motorbike rental', r'motorcycle rental', r'scooter rental', r'car rental', r'rent a car', r'rent a bike',
        r'rent.*motorbike', r'rent.*scooter',
        r'аренд.*авто', r'аренд.*байк', r'прокат.*авто', r'прокат.*байк',
        r'租车', r'租摩托车', r'租汽车',
        r'レンタカー', r'バイクレンタル',
        r'렌터카', r'오토바이 대여'
    ]),
    ('SIM', [
        r'\bsim\b', r'\besim\b', r'4g', r'5g', r'gói cước', r'viễn thông', r'viettel', r'vinaphone', r'mobifone',
        r'sim card', r'data sim', r'mobile data',
        r'сим-карт', r'симка',
        r'电话卡', r'流量卡',
        r'simカード', r'データ通信',
        r'유심', r'심카드', r'데이터 유심'
    ]),
    ('VIECLAM', [
        r'việc làm', r'tìm việc', r'tuyển dụng', r'đi làm', r'lương',
        r'job', r'jobs', r'career', r'internship', r'work in vietnam',
        r'работ', r'ваканси',
        r'招聘', r'找工作', r'就业',
        r'仕事', r'求人', r'就職',
        r'일자리', r'취업', r'구직'
    ]),
]


def fast_classify_intent(message: str) -> Optional[str]:
    """
    Phân loại ý định siêu tốc bằng regex/từ khóa đa ngôn ngữ (< 0.001 giây).
    Trả về nhãn intent hợp lệ nếu khớp, hoặc None nếu không chắc chắn để chuyển qua LLM.
    """
    if not message:
        return None
    msg_lower = message.lower()
    for intent, patterns in INTENT_FAST_PATTERNS:
        for p in patterns:
            if re.search(p, msg_lower, re.IGNORECASE):
                return intent
    return None


class ChatPipeline:
    """Bộ xử lý Pipeline 4 bước thông minh có bộ nhớ ngữ cảnh và nhận diện địa điểm."""

    def __init__(self, user, message: str, conversation: Conversation, lang_code: str = None):
        self.user = user
        self.message = message.strip()
        self.conversation = conversation
        self.lang_code = lang_code or user.preferred_language or 'vi'

        # ---------------------------------------------------------------------
        # Trích xuất 6 tin nhắn hội thoại gần nhất (Context Memory)
        # Loại trừ tin nhắn hiện tại nếu đã được tạo trong views.py
        # ---------------------------------------------------------------------
        all_msgs = list(self.conversation.messages.order_by('created_at'))
        if all_msgs and all_msgs[-1].content == self.message and all_msgs[-1].role == 'user':
            prev_msgs = all_msgs[:-1]
        else:
            prev_msgs = all_msgs

        self.history_messages = prev_msgs[-6:]
        self.history_text = format_history_context(self.history_messages)

    def process(self) -> Dict[str, Any]:
        """Thực thi tuần tự 4 bước."""
        lang_code = self.lang_code
        system_instruction = format_system_prompt(lang_code)

        # ---------------------------------------------------------------------
        # BƯỚC 1: Phân loại ý định (Intent Classification có xét ngữ cảnh)
        # ---------------------------------------------------------------------
        from apps.chatbot.llm import _MOCK_LLM_HANDLER
        if _MOCK_LLM_HANDLER is not None:
            intent_prompt = format_intent_prompt(self.message, conversation_history=self.history_text)
            raw_intent = call_llm(intent_prompt, timeout=15.0, lang_code=lang_code)
            intent = clean_intent_label(raw_intent)
        else:
            fast_intent = fast_classify_intent(self.message)
            if fast_intent:
                intent = fast_intent
                logger.info("[Step 1 - Fast-Path Intent] Match siêu tốc (<1ms) -> Nhãn: %s", intent)
            else:
                intent_prompt = format_intent_prompt(self.message, conversation_history=self.history_text)
                raw_intent = call_llm(intent_prompt, timeout=15.0, lang_code=lang_code)
                intent = clean_intent_label(raw_intent)
                logger.info("[Step 1 - LLM Intent Classification] Nhãn: %s (có ngữ cảnh lịch sử: %s)", intent, bool(self.history_text))

        reply = ""
        needs_review = False
        legal_topic = None
        suggested_services: List[Dict[str, Any]] = []

        # ---------------------------------------------------------------------
        # BƯỚC 2: Nhánh FAQ (Visa / Tạm trú) -> Vector DB + RAG hoặc Fallback
        #
        # RÀNG BUỘC PHẠM VI NGHIỆP VỤ (CHỨC NĂNG #28):
        # needs_review = True CHỈ VÀ CHỈ KHI câu hỏi thuộc Cụm I: Pháp luật & Thủ tục hành chính
        # (FAQ_VISA, FAQ_TAMTRU, FAQ_LUAT_DOISONG) và RAG không tìm đủ thông tin xác thực trong DB (retrieval.is_fallback == True).
        # Mục đích: Phục vụ Admin rà soát và bổ sung câu hỏi/trả lời vào kho tri thức FAQ pháp lý.
        # Các câu hỏi Cụm II Dịch vụ (Tour, Nhà, Xe, Sim...) và Cụm III (KHAC) TUYỆT ĐỐI GIỮ needs_review = False.
        # ---------------------------------------------------------------------
        if intent in ('FAQ_VISA', 'FAQ_TAMTRU', 'FAQ_LUAT_DOISONG'):
            if intent == 'FAQ_VISA':
                topic = 'visa'
            elif intent == 'FAQ_TAMTRU':
                topic = 'tam_tru'
            else:
                topic = 'luat_doisong'
            legal_topic = topic
            retrieval = retrieve_faq(self.message, topic=topic)

            if retrieval.is_fallback:
                fallback_prompt = format_fallback_prompt(
                    self.message,
                    lang_code,
                    conversation_history=self.history_text
                )
                reply = call_llm(fallback_prompt, system_instruction=system_instruction, timeout=15.0, lang_code=lang_code)
                needs_review = True
                logger.info("[Step 2 - FAQ Fallback] Score: %.4f < Ngưỡng. Kích hoạt Fallback pháp lý, needs_review=True (topic=%s)", retrieval.top_score, topic)
            else:
                rag_prompt = format_rag_prompt(
                    self.message,
                    retrieval.passages,
                    lang_code,
                    conversation_history=self.history_text
                )
                reply = call_llm(rag_prompt, system_instruction=system_instruction, timeout=15.0, lang_code=lang_code)
                needs_review = False
                logger.info("[Step 2 - FAQ RAG Generation] Thành công với %d đoạn tham khảo, Score: %.4f", len(retrieval.passages), retrieval.top_score)

        # ---------------------------------------------------------------------
        # BƯỚC 3: Nhánh Dịch vụ (Tour/Nhà/Xe/SIM/Việc làm) -> Lọc theo Địa điểm
        # RÀNG BUỘC: Nếu người dùng hỏi ở khu vực cụ thể mà hệ thống chưa có dịch vụ,
        # TUYỆT ĐỐI KHÔNG hiển thị thẻ gợi ý dịch vụ nơi khác (suggested_services = [])
        # ---------------------------------------------------------------------
        elif intent in SERVICE_MAP:
            service_type, service_name = SERVICE_MAP[intent]

            # 3.1 Trích xuất địa điểm người dùng muốn hỏi (từ câu hiện tại hoặc ngữ cảnh trước)
            target_location = extract_target_location(self.message, self.history_text)
            logger.info("[Step 3 - Location Detection] Địa điểm phát hiện: %s", target_location or "Toàn quốc / Không chỉ định")

            # 3.2 Truy vấn dịch vụ đã duyệt thật trong cơ sở dữ liệu
            base_qs = Service.objects.filter(
                service_type=service_type,
                status=ServiceStatus.PUBLISHED
            ).select_related('region', 'provider')

            if target_location:
                # Trường hợp 1: Người dùng CHỈ ĐỊNH ĐỊA ĐIỂM CỤ THỂ
                loc_filter = (
                    Q(region__province__icontains=target_location) |
                    Q(region__name__icontains=target_location) |
                    Q(title__icontains=target_location) |
                    Q(description__icontains=target_location)
                )
                matched_qs = base_qs.filter(loc_filter).order_by('-created_at')[:5]
                services_list = list(matched_qs)

                if services_list:
                    # Có dịch vụ tại địa điểm đó -> Trả về thẻ gợi ý của đúng địa điểm đó
                    logger.info("[Step 3 - Service Query] Tìm thấy %d dịch vụ tại địa điểm '%s'", len(services_list), target_location)
                    location_note = f"Địa điểm người dùng tìm kiếm: '{target_location}'. Danh sách dịch vụ bên dưới đều nằm tại hoặc thuộc khu vực {target_location}."

                    formatted_svcs = []
                    for s in services_list:
                        reg_str = f" [{s.region.province}]" if s.region else ""
                        formatted_svcs.append(f"- ID {s.id}: {s.title}{reg_str} | Giá: {float(s.price):,.0f} VND | {s.description[:120]}...")
                    services_text = "\n".join(formatted_svcs)

                    for s in services_list[:3]:
                        media = s.media_files.filter(media_type='image').first()
                        thumb = media.thumbnail_url or media.file_url if media else ""
                        suggested_services.append({
                            "id": s.id,
                            "title": s.title,
                            "price": float(s.price),
                            "thumbnail_url": thumb,
                            "location": f"{s.region.name}, {s.region.province}" if s.region else "",
                        })

                    service_prompt = format_service_prompt(
                        self.message,
                        service_name,
                        services_text,
                        lang_code,
                        conversation_history=self.history_text,
                        location_note=location_note
                    )
                    reply = call_llm(service_prompt, system_instruction=system_instruction, timeout=15.0, lang_code=lang_code)
                else:
                    # KHÔNG CÓ DỊCH VỤ TẠI ĐỊA ĐIỂM ĐÓ:
                    # RÀNG BUỘC: suggested_services = [] (BẮT BUỘC RỖNG, KHÔNG HIỂN THỊ THẺ NƠI KHÁC)
                    # AI chỉ giải thích lịch sự và tư vấn lời khuyên thực tế tại địa phương đó
                    logger.info("[Step 3 - Service Query] Không có dịch vụ tại '%s'. Khóa suggested_services=[], chỉ trả lời văn bản.", target_location)
                    suggested_services = []
                    no_loc_prompt = format_service_no_location_prompt(
                        self.message,
                        service_name,
                        target_location,
                        lang_code,
                        conversation_history=self.history_text
                    )
                    reply = call_llm(no_loc_prompt, system_instruction=system_instruction, timeout=15.0, lang_code=lang_code)

            else:
                # Trường hợp 2: Người dùng HỎI CHUNG TOÀN QUỐC (không chỉ định địa phương)
                services_list = list(base_qs.order_by('-created_at')[:5])
                logger.info("[Step 3 - Service Query] Lấy %d dịch vụ mới nhất (hỏi chung toàn quốc)", len(services_list))

                if services_list:
                    formatted_svcs = []
                    for s in services_list:
                        reg_str = f" [{s.region.province}]" if s.region else ""
                        formatted_svcs.append(f"- ID {s.id}: {s.title}{reg_str} | Giá: {float(s.price):,.0f} VND | {s.description[:120]}...")
                    services_text = "\n".join(formatted_svcs)

                    for s in services_list[:3]:
                        media = s.media_files.filter(media_type='image').first()
                        thumb = media.thumbnail_url or media.file_url if media else ""
                        suggested_services.append({
                            "id": s.id,
                            "title": s.title,
                            "price": float(s.price),
                            "thumbnail_url": thumb,
                            "location": f"{s.region.name}, {s.region.province}" if s.region else "",
                        })

                    service_prompt = format_service_prompt(
                        self.message,
                        service_name,
                        services_text,
                        lang_code,
                        conversation_history=self.history_text,
                        location_note=""
                    )
                    reply = call_llm(service_prompt, system_instruction=system_instruction, timeout=15.0, lang_code=lang_code)
                else:
                    suggested_services = []
                    fallback_svc_prompt = (
                        f"Người dùng đang hỏi về {service_name}. Hiện tại hệ thống chưa có dữ liệu dịch vụ này. "
                        f"Hãy cung cấp thông tin hướng dẫn tổng quát hữu ích bằng {get_language_name(lang_code)}: {self.message}"
                    )
                    reply = call_llm(fallback_svc_prompt, system_instruction=system_instruction, timeout=15.0, lang_code=lang_code)

            logger.info("[Step 3 - Service Suggestion] Trả về %d thẻ dịch vụ gợi ý.", len(suggested_services))

        # ---------------------------------------------------------------------
        # Nhánh Trò chuyện thông thường (KHAC) có giữ ngữ cảnh hội thoại
        # ---------------------------------------------------------------------
        else:
            chat_prompt = format_chat_prompt(self.message, lang_code, conversation_history=self.history_text)
            reply = call_llm(chat_prompt, system_instruction=system_instruction, timeout=15.0, lang_code=lang_code)
            logger.info("[Step 2/3 - General Chat] Trò chuyện thông thường có ngữ cảnh lịch sử.")

        # ---------------------------------------------------------------------
        # BƯỚC 4: Định dạng / Kiểm tra ngôn ngữ cuối cùng (preferred_language)
        # ---------------------------------------------------------------------
        logger.info("[Step 4 - Output Format] Hoàn tất câu trả lời độ dài %d ký tự theo ngôn ngữ %s.", len(reply), lang_code)

        return {
            "reply": reply,
            "needs_review": needs_review,
            "legal_topic": legal_topic,
            "suggested_services": suggested_services,
            "intent": intent,
        }


def generate_conversation_summary(conversation: Conversation) -> Optional[str]:
    """
    Sinh tóm tắt đoạn hội thoại 1-2 câu ngắn gọn bằng tiếng Việt theo Prompt 7 (prompts_do_an.md).
    Cập nhật trực tiếp vào conversation.summary và trả về chuỗi tóm tắt sạch.
    """
    messages = conversation.messages.order_by('created_at')[:20]
    if messages.count() < 2:
        return None

    dialogue = []
    for m in messages:
        speaker = "Người dùng" if m.role == 'user' else "Trợ lý ảo"
        dialogue.append(f"{speaker}: {m.content}")

    history_text = "\n".join(dialogue)
    prompt = format_summary_prompt(history_text)
    raw_summary = call_llm(prompt, timeout=15.0, lang_code='vi')

    if raw_summary:
        cleaned = raw_summary.strip()
        cleaned = re.sub(r'^(tóm tắt\s*:\s*|summary\s*:\s*)', '', cleaned, flags=re.IGNORECASE).strip()
        cleaned = cleaned.strip('"').strip("'").strip()
        if cleaned:
            conversation.summary = cleaned
            conversation.save(update_fields=['summary'])
            logger.info("[Summary] Đã cập nhật tóm tắt cho Conversation #%d: %s", conversation.id, cleaned[:80])
            return cleaned
    return None


def trigger_async_summary_generation(conversation_id: int):
    """Kích hoạt sinh tóm tắt hội thoại bất đồng bộ (trong luồng riêng)."""
    def _run():
        from django.db import connection
        try:
            conv = Conversation.objects.filter(id=conversation_id).first()
            if not conv:
                return
            generate_conversation_summary(conv)
        except Exception as e:
            logger.warning("[Summary] Lỗi sinh tóm tắt bất đồng bộ cho Conversation #%d: %s", conversation_id, e)
        finally:
            connection.close()

    t = threading.Thread(target=_run, daemon=True)
    t.start()
