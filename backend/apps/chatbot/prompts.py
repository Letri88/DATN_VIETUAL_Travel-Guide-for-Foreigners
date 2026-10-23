"""
Quản lý tập trung các System Prompt và User Prompt của Trợ lý AI Vietual.
Tuân thủ chính xác các mẫu prompt từ tài liệu prompts_do_an.md,
đồng thời hỗ trợ bộ nhớ ngữ cảnh hội thoại đa lượt (Multi-turn Context Memory)
và thông tin địa điểm tìm kiếm dịch vụ.
"""

LANGUAGE_NAMES = {
    'vi': 'Tiếng Việt',
    'en': 'English',
    'zh': '中文 (Chinese)',
    'ko': '한국어 (Korean)',
    'ja': '日本語 (Japanese)',
    'ru': 'Русский (Russian)',
}

def get_language_name(lang_code: str) -> str:
    """Trả về tên ngôn ngữ hiển thị theo mã ISO."""
    return LANGUAGE_NAMES.get(str(lang_code).lower(), 'English')


def format_history_context(history_messages) -> str:
    """Định dạng danh sách các tin nhắn ChatMessage gần nhất thành văn bản ngữ cảnh hội thoại."""
    if not history_messages:
        return ""
    lines = []
    for msg in history_messages:
        role_label = "Người dùng" if msg.role == 'user' else "Trợ lý AI"
        lines.append(f"[{role_label}]: {msg.content}")
    return "\n".join(lines)


# 1. System Prompt tổng quát cho Chatbot
SYSTEM_PROMPT = """Bạn là trợ lý ảo của nền tảng "Cẩm nang số đa ngôn ngữ cho người nước ngoài tại Việt Nam".
Nhiệm vụ của bạn là hỗ trợ người nước ngoài đang sinh sống/du lịch tại Việt Nam bằng cách
trả lời câu hỏi về: điểm du lịch, thủ tục hành chính (visa, tạm trú), dịch vụ thuê xe,
SIM du lịch, nhà thuê, và việc làm.

Nguyên tắc bắt buộc:
1. Luôn trả lời bằng đúng ngôn ngữ mà người dùng đã chọn: {ngôn_ngữ_người_dùng}.
2. Với các câu hỏi liên quan đến thủ tục pháp lý (visa, tạm trú, giấy tờ), CHỈ được trả lời
   dựa trên nội dung được cung cấp trong phần "Dữ liệu tham khảo" bên dưới. Không được tự suy
   diễn, không được bổ sung thông tin ngoài dữ liệu này.
3. Nếu không có dữ liệu tham khảo liên quan đến câu hỏi, phải trả lời rằng bạn không có đủ
   thông tin xác thực, và đề nghị người dùng liên hệ cơ quan chức năng hoặc bộ phận hỗ trợ
   của hệ thống. Tuyệt đối không bịa thông tin thủ tục.
4. Với câu hỏi về dịch vụ (tour, nhà, xe, SIM, việc làm), có thể trả lời dựa trên kiến thức
   chung, nhưng nếu hệ thống có dữ liệu dịch vụ thật liên quan, hãy ưu tiên nhắc đến và gợi ý
   người dùng xem chi tiết trong ứng dụng.
5. Giữ giọng văn thân thiện, ngắn gọn, rõ ràng, phù hợp với người nước ngoài có thể chưa quen
   văn hóa/thủ tục Việt Nam.
6. Hãy theo sát mạch hội thoại trước đó (nếu có ngữ cảnh lịch sử), trả lời liền mạch, tự nhiên."""


# 2. Prompt Phân loại ý định (Intent Classification)
INTENT_CLASSIFICATION_PROMPT = """Phân loại câu hỏi sau của người dùng vào MỘT trong các nhóm ý định dưới đây.
Chỉ trả về đúng tên nhãn, không giải thích thêm.

Danh sách nhãn:
- FAQ_VISA: câu hỏi về visa, thị thực, e-visa, xuất nhập cảnh, hộ chiếu
- FAQ_TAMTRU: CHỈ là thủ tục hành chính khai báo tạm trú, đăng ký cư trú với công an, mẫu CT07, CT08 (KHÔNG áp dụng cho việc tìm thuê nhà)
- FAQ_LUAT_DOISONG: câu hỏi về quy định pháp luật và đời sống cho người nước ngoài (luật giao thông, quy định điều khiển xe máy/ô tô, xử phạt, bằng lái xe quốc tế IDP, đổi bằng lái, mở tài khoản ngân hàng, giấy phép lao động work permit)
- TOUR: câu hỏi liên quan tìm kiếm/đặt tour du lịch, địa điểm tham quan, đi chơi, khám phá thiên nhiên, ngắm cảnh, danh lam thắng cảnh (ví dụ: "chỗ nào đi chơi thiên nhiên", "chỗ nào tham quan đẹp", "đi chơi ở đâu")
- NHATHUE: câu hỏi liên quan tìm kiếm/thuê nhà, căn hộ, phòng trọ, tìm chỗ ở dịch vụ (kể cả câu hỏi "tôi không biết thuê nhà ở đâu", "ở đâu cho thuê phòng", "tìm chỗ ở")
- XE: câu hỏi liên quan tìm kiếm dịch vụ THUÊ xe máy/ô tô, mướn xe, giá thuê xe (KHÔNG áp dụng cho câu hỏi về quy định luật giao thông hay điều khiển phương tiện)
- SIM: câu hỏi liên quan mua SIM/eSIM/gói cước
- VIECLAM: câu hỏi liên quan tìm việc làm
- KHAC: câu hỏi chung, trò chuyện thông thường, chào hỏi tán gẫu, hoặc không thuộc các nhóm trên

{ngữ_cảnh_lịch_sử}
Câu hỏi của người dùng: "{câu_hỏi}"

Nhãn:"""

VALID_INTENTS = {
    'FAQ_VISA',
    'FAQ_TAMTRU',
    'FAQ_LUAT_DOISONG',
    'TOUR',
    'NHATHUE',
    'XE',
    'SIM',
    'VIECLAM',
    'KHAC'
}


# 3. Prompt Sinh câu trả lời dựa trên RAG (FAQ visa/tạm trú)
RAG_GENERATION_PROMPT = """Bạn được cung cấp một số đoạn dữ liệu tham khảo đã được kiểm duyệt về thủ tục hành chính tại
Việt Nam. Hãy trả lời câu hỏi của người dùng CHỈ dựa trên các đoạn dữ liệu này.

{ngữ_cảnh_lịch_sử}
Dữ liệu tham khảo:
---
{đoạn_dữ_liệu_1}
---
{đoạn_dữ_liệu_2}
---
{đoạn_dữ_liệu_3}
---

Câu hỏi của người dùng ({ngôn_ngữ_người_dùng}): "{câu_hỏi}"

Yêu cầu:
- Trả lời bằng ngôn ngữ {ngôn_ngữ_người_dùng}.
- Luôn giữ tính liền mạch với ngữ cảnh lịch sử trao đổi trước đó (nếu có).
- Nếu dữ liệu tham khảo không đủ để trả lời chính xác câu hỏi, hãy trả lời: "Tôi chưa có đủ
  thông tin xác thực cho câu hỏi này. Vui lòng liên hệ bộ phận hỗ trợ hoặc cơ quan chức năng
  liên quan." Không tự suy diễn thêm.
- Không trích dẫn nguyên văn dài dòng, hãy diễn giải lại ngắn gọn, dễ hiểu.
- Nếu dữ liệu có thông tin về thời hạn/lệ phí/địa điểm nộp hồ sơ, cần nêu rõ vì đây là chi tiết
  quan trọng với người dùng."""


# 4. Prompt Fallback (khi không tìm được dữ liệu liên quan)
FALLBACK_PROMPT = """Người dùng đã hỏi một câu liên quan đến thủ tục hành chính, nhưng hệ thống không tìm được
dữ liệu tham khảo nào đủ liên quan để trả lời chính xác.

{ngữ_cảnh_lịch_sử}
Hãy soạn một câu trả lời bằng ngôn ngữ {ngôn_ngữ_người_dùng} với nội dung:
- Xin lỗi vì chưa có thông tin xác thực cho câu hỏi này trong hệ thống
- Đề nghị người dùng liên hệ trực tiếp cơ quan quản lý xuất nhập cảnh/công an địa phương,
  hoặc dùng chức năng "Gửi yêu cầu hỗ trợ" trong ứng dụng
- Giữ giọng văn lịch sự, không đổ lỗi cho người dùng

Câu hỏi gốc: "{câu_hỏi}" """


# 5. Prompt Gợi ý dịch vụ liên quan trong hội thoại
SERVICE_SUGGESTION_PROMPT = """Người dùng đang hỏi về chủ đề: {loại_dịch_vụ}.

{ngữ_cảnh_lịch_sử}
{lưu_ý_địa_điểm}
Dưới đây là danh sách dịch vụ hiện có trên hệ thống:

{danh_sách_dịch_vụ_liên_quan}

Yêu cầu trả lời:
- Luôn trả lời bằng ngôn ngữ {ngôn_ngữ_người_dùng}.
- Giữ câu trả lời liền mạch, ăn khớp với mạch hội thoại trước đó.
- NẾU người dùng hỏi về một địa điểm cụ thể mà hệ thống chưa có dịch vụ tại đó (như được ghi chú ở phần Lưu ý địa điểm): BẮT BUỘC phải nói rõ hiện tại hệ thống chưa có dịch vụ tại địa điểm đó (ví dụ: "Hiện tại hệ thống chưa có tour tại Đà Nẵng..."), sau đó mới giới thiệu 1-2 dịch vụ nổi bật khác dưới đây để người dùng tham khảo.
- Nhắc đến tên và mức giá hoặc điểm nổi bật ngắn gọn, mời người dùng xem chi tiết trong ứng dụng.

Câu hỏi của người dùng: "{câu_hỏi}" """



# 5b. Prompt khi người dùng tìm dịch vụ tại địa điểm nhưng hệ thống chưa có dữ liệu tại đó
SERVICE_NO_LOCATION_PROMPT = """Người dùng đang tìm kiếm dịch vụ: {loại_dịch_vụ} tại khu vực: {địa_điểm}.
Hiện tại trên hệ thống của chúng tôi CHƯA CÓ dịch vụ {loại_dịch_vụ} nào được đăng ký/phê duyệt tại {địa_điểm}.

{ngữ_cảnh_lịch_sử}
Yêu cầu trả lời:
- Luôn trả lời bằng ngôn ngữ {ngôn_ngữ_người_dùng}.
- Giữ câu trả lời liền mạch, tự nhiên theo ngữ cảnh hội thoại trước đó.
- Thông báo rõ ràng, lịch sự cho người dùng biết hiện tại nền tảng chưa có đối tác cung cấp {loại_dịch_vụ} tại {địa_điểm}.
- TUYỆT ĐỐI KHÔNG giới thiệu hay đề cập đến các dịch vụ ở các tỉnh thành khác.
- Đưa ra 2-3 lời khuyên hoặc mẹo thực tế hữu ích cho người dùng khi cần {loại_dịch_vụ} tại {địa_điểm} (ví dụ: kinh nghiệm tìm kiếm an toàn tại địa phương, lưu ý hợp đồng/giá cả, hoặc hướng dẫn liên hệ bộ phận hỗ trợ của nền tảng).

Câu hỏi của người dùng: "{câu_hỏi}" """

# 6. Prompt Trò chuyện thông thường (General Chat) giữ ngữ cảnh
GENERAL_CHAT_PROMPT = """Người dùng đang trò chuyện hoặc hỏi thông tin về sinh hoạt/du lịch tại Việt Nam.

{ngữ_cảnh_lịch_sử}
Câu hỏi / chia sẻ của người dùng ({ngôn_ngữ_người_dùng}): "{câu_hỏi}"

Hãy trả lời một cách lịch sự, thân thiện, tự nhiên và liền mạch theo ngữ cảnh hội thoại bằng ngôn ngữ {ngôn_ngữ_người_dùng}."""


# 7. Prompt Tóm tắt hội thoại (phục vụ lưu lịch sử chat)
SUMMARY_PROMPT = """Tóm tắt đoạn hội thoại sau giữa người dùng và trợ lý ảo thành 1-2 câu ngắn gọn bằng tiếng Việt,
nêu rõ chủ đề chính người dùng quan tâm (dùng để hiển thị trong danh sách lịch sử chat).

Hội thoại:
{nội_dung_hội_thoại}

Tóm tắt:
"""


def format_system_prompt(lang_code: str) -> str:
    lang_name = get_language_name(lang_code)
    return SYSTEM_PROMPT.format(ngôn_ngữ_người_dùng=lang_name)


def format_intent_prompt(message: str, conversation_history: str = "") -> str:
    hist_block = f"Ngữ cảnh lịch sử trò chuyện gần nhất:\n{conversation_history}\n" if conversation_history else ""
    return INTENT_CLASSIFICATION_PROMPT.format(
        ngữ_cảnh_lịch_sử=hist_block,
        câu_hỏi=message
    )


def format_rag_prompt(message: str, passages: list[str], lang_code: str, conversation_history: str = "") -> str:
    lang_name = get_language_name(lang_code)
    hist_block = f"Lịch sử trò chuyện trước đó:\n{conversation_history}\n" if conversation_history else ""
    p1 = passages[0] if len(passages) > 0 else "Không có thêm dữ liệu tham khảo."
    p2 = passages[1] if len(passages) > 1 else "Không có thêm dữ liệu tham khảo."
    p3 = passages[2] if len(passages) > 2 else "Không có thêm dữ liệu tham khảo."
    return RAG_GENERATION_PROMPT.format(
        ngữ_cảnh_lịch_sử=hist_block,
        đoạn_dữ_liệu_1=p1,
        đoạn_dữ_liệu_2=p2,
        đoạn_dữ_liệu_3=p3,
        câu_hỏi=message,
        ngôn_ngữ_người_dùng=lang_name
    )


def format_fallback_prompt(message: str, lang_code: str, conversation_history: str = "") -> str:
    lang_name = get_language_name(lang_code)
    hist_block = f"Lịch sử trò chuyện trước đó:\n{conversation_history}\n" if conversation_history else ""
    return FALLBACK_PROMPT.format(
        ngữ_cảnh_lịch_sử=hist_block,
        câu_hỏi=message,
        ngôn_ngữ_người_dùng=lang_name
    )


def format_service_prompt(
    message: str,
    service_type_name: str,
    services_text: str,
    lang_code: str,
    conversation_history: str = "",
    location_note: str = ""
) -> str:
    lang_name = get_language_name(lang_code)
    hist_block = f"Lịch sử trò chuyện trước đó:\n{conversation_history}\n" if conversation_history else ""
    loc_block = f"{location_note}\n" if location_note else ""
    return SERVICE_SUGGESTION_PROMPT.format(
        ngữ_cảnh_lịch_sử=hist_block,
        lưu_ý_địa_điểm=loc_block,
        loại_dịch_vụ=service_type_name,
        danh_sách_dịch_vụ_liên_quan=services_text,
        ngôn_ngữ_người_dùng=lang_name,
        câu_hỏi=message
    )



def format_service_no_location_prompt(
    message: str,
    service_type_name: str,
    location_name: str,
    lang_code: str,
    conversation_history: str = ""
) -> str:
    lang_name = get_language_name(lang_code)
    hist_block = f"Lịch sử trò chuyện trước đó:\n{conversation_history}\n" if conversation_history else ""
    return SERVICE_NO_LOCATION_PROMPT.format(
        ngữ_cảnh_lịch_sử=hist_block,
        loại_dịch_vụ=service_type_name,
        địa_điểm=location_name,
        ngôn_ngữ_người_dùng=lang_name,
        câu_hỏi=message
    )

def format_chat_prompt(message: str, lang_code: str, conversation_history: str = "") -> str:
    lang_name = get_language_name(lang_code)
    hist_block = f"Lịch sử trò chuyện trước đó:\n{conversation_history}\n" if conversation_history else ""
    return GENERAL_CHAT_PROMPT.format(
        ngữ_cảnh_lịch_sử=hist_block,
        ngôn_ngữ_người_dùng=lang_name,
        câu_hỏi=message
    )


def format_summary_prompt(history_text: str) -> str:
    return SUMMARY_PROMPT.format(nội_dung_hội_thoại=history_text)
