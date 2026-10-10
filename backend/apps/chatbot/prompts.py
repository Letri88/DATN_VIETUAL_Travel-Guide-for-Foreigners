"""
Quản lý tập trung các System Prompt và User Prompt của Trợ lý AI Vietual.
Tuân thủ chính xác các mẫu prompt từ tài liệu prompts_do_an.md.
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


# 1. System Prompt Tổng quát
SYSTEM_PROMPT = """Bạn là trợ lý ảo hỗ trợ du khách và người nước ngoài tại Việt Nam, thuộc nền tảng Vietual.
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
   văn hóa/thủ tục Việt Nam."""


# 2. Prompt Phân loại ý định (Intent Classification)
INTENT_CLASSIFICATION_PROMPT = """Phân loại câu hỏi sau của người dùng vào MỘT trong các nhóm ý định dưới đây.
Chỉ trả về đúng tên nhãn, không giải thích thêm.

Danh sách nhãn:
- FAQ_VISA: câu hỏi về visa, thị thực nhập cảnh
- FAQ_TAMTRU: câu hỏi về thủ tục tạm trú, đăng ký cư trú
- TOUR: câu hỏi liên quan tìm kiếm/đặt tour du lịch
- NHATHUE: câu hỏi liên quan tìm nhà/phòng cho thuê
- XE: câu hỏi liên quan thuê xe máy/ô tô
- SIM: câu hỏi liên quan mua SIM/gói cước
- VIECLAM: câu hỏi liên quan tìm việc làm
- KHAC: câu hỏi chung, trò chuyện thông thường, hoặc không thuộc các nhóm trên

Câu hỏi của người dùng: "{câu_hỏi}"

Nhãn:"""

VALID_INTENTS = {
    'FAQ_VISA',
    'FAQ_TAMTRU',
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

Dữ liệu tham khảo:
---
{dữ_liệu_tham_khảo}
---

Câu hỏi của người dùng ({ngôn_ngữ_người_dùng}): "{câu_hỏi}"

Yêu cầu:
- Trả lời bằng ngôn ngữ {ngôn_ngữ_người_dùng}.
- Nếu dữ liệu tham khảo không đủ để trả lời chính xác câu hỏi, hãy trả lời: "Tôi chưa có đủ
  thông tin xác thực cho câu hỏi này. Vui lòng liên hệ bộ phận hỗ trợ hoặc cơ quan chức năng
  liên quan." Không tự suy diễn thêm.
- Không trích dẫn nguyên văn dài dòng, hãy diễn giải lại ngắn gọn, dễ hiểu.
- Nếu dữ liệu có thông tin về thời hạn/lệ phí/địa điểm nộp hồ sơ, cần nêu rõ vì đây là chi tiết
  quan trọng với người dùng."""


# 4. Prompt Fallback (khi không tìm được dữ liệu liên quan)
FALLBACK_PROMPT = """Người dùng đã hỏi một câu liên quan đến thủ tục hành chính, nhưng hệ thống không tìm được
dữ liệu tham khảo nào đủ liên quan để trả lời chính xác.

Hãy soạn một câu trả lời bằng ngôn ngữ {ngôn_ngữ_người_dùng} với nội dung:
- Xin lỗi vì chưa có thông tin xác thực cho câu hỏi này trong hệ thống
- Đề nghị người dùng liên hệ trực tiếp cơ quan quản lý xuất nhập cảnh/công an địa phương,
  hoặc dùng chức năng "Gửi yêu cầu hỗ trợ" trong ứng dụng
- Giữ giọng văn lịch sự, không đổ lỗi cho người dùng

Câu hỏi gốc: "{câu_hỏi}" """


# 5. Prompt Gợi ý dịch vụ liên quan trong hội thoại
SERVICE_SUGGESTION_PROMPT = """Người dùng đang hỏi về chủ đề: {loại_dịch_vụ}.
Dưới đây là một số dịch vụ liên quan hiện có trên hệ thống, phù hợp với nội dung câu hỏi:

{danh_sách_dịch_vụ_liên_quan}

Hãy trả lời câu hỏi của người dùng bằng ngôn ngữ {ngôn_ngữ_người_dùng}, đồng thời khéo léo
nhắc đến 1-2 dịch vụ phù hợp nhất trong danh sách trên (nêu tên và điểm nổi bật ngắn gọn),
và mời người dùng xem chi tiết trong ứng dụng. Không liệt kê toàn bộ danh sách, chỉ chọn lọc.

Câu hỏi của người dùng: "{câu_hỏi}" """


# 6. Prompt Dịch (Translation Layer)
TRANSLATION_PROMPT = """Dịch đoạn văn bản sau từ {ngôn_ngữ_nguồn} sang {ngôn_ngữ_đích}.
Giữ nguyên các thuật ngữ riêng (tên địa danh, tên dịch vụ, đơn vị tiền tệ VNĐ).
Chỉ trả về bản dịch, không thêm chú thích hay giải thích.

Văn bản gốc:
"{văn_bản_gốc}" """


# 7. Prompt Tóm tắt hội thoại
SUMMARY_PROMPT = """Tóm tắt đoạn hội thoại sau giữa người dùng và trợ lý ảo thành 1-2 câu ngắn gọn bằng tiếng Việt,
nêu rõ chủ đề chính người dùng quan tâm (dùng để hiển thị trong danh sách lịch sử chat).

Hội thoại:
{nội_dung_hội_thoại}

Tóm tắt:"""


def format_system_prompt(lang_code: str) -> str:
    lang_name = get_language_name(lang_code)
    return SYSTEM_PROMPT.format(ngôn_ngữ_người_dùng=lang_name)

def format_intent_prompt(message: str) -> str:
    return INTENT_CLASSIFICATION_PROMPT.format(câu_hỏi=message)

def format_rag_prompt(message: str, passages: list[str], lang_code: str) -> str:
    lang_name = get_language_name(lang_code)
    formatted_passages = "\n---\n".join(passages) if passages else "Không có dữ liệu"
    return RAG_GENERATION_PROMPT.format(
        dữ_liệu_tham_khảo=formatted_passages,
        câu_hỏi=message,
        ngôn_ngữ_người_dùng=lang_name
    )

def format_fallback_prompt(message: str, lang_code: str) -> str:
    lang_name = get_language_name(lang_code)
    return FALLBACK_PROMPT.format(
        câu_hỏi=message,
        ngôn_ngữ_người_dùng=lang_name
    )

def format_service_prompt(message: str, service_type_name: str, services_text: str, lang_code: str) -> str:
    lang_name = get_language_name(lang_code)
    return SERVICE_SUGGESTION_PROMPT.format(
        loại_dịch_vụ=service_type_name,
        danh_sách_dịch_vụ_liên_quan=services_text,
        ngôn_ngữ_người_dùng=lang_name,
        câu_hỏi=message
    )

def format_summary_prompt(history_text: str) -> str:
    return SUMMARY_PROMPT.format(nội_dung_hội_thoại=history_text)
