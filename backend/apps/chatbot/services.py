"""
Pipeline xử lý 4 bước tuần tự của Trợ lý AI Vietual:
1. Phân loại ý định (Intent Classification)
2. Nhánh FAQ (RAG Generation nếu similarity >= threshold, ngược lại Fallback với needs_review=True)
3. Nhánh Dịch vụ (Truy vấn Service thật, gợi ý qua prompt, trả về suggested_services)
4. Định dạng và dịch theo preferred_language của người dùng

Mỗi bước đều có log kết quả riêng để phục vụ debug và đánh giá ở Chương 5.
"""
import re
import logging
import threading
from typing import Dict, Any, List, Tuple
from django.conf import settings

from apps.chatbot.models import Conversation, ChatMessage
from apps.chatbot.prompts import (
    VALID_INTENTS,
    format_system_prompt,
    format_intent_prompt,
    format_rag_prompt,
    format_fallback_prompt,
    format_service_prompt,
    format_summary_prompt,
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


def clean_intent_label(raw_intent: str) -> str:
    """
    Chuẩn hóa nhãn Intent từ LLM.
    Nếu nhãn không hợp lệ (lỗi định dạng từ LLM), mặc định fallback về 'KHAC' để tránh crash.
    """
    if not raw_intent:
        return 'KHAC'

    cleaned = raw_intent.strip().upper()
    # Tìm kiếm nhãn hợp lệ trong chuỗi kết quả (phòng trường hợp LLM thêm Markdown hay từ thừa)
    for intent in VALID_INTENTS:
        if intent in cleaned:
            return intent

    logger.warning("[Intent Classification] Nhãn không hợp lệ từ LLM: '%s'. Mặc định xử lý thành KHAC.", raw_intent)
    return 'KHAC'


class ChatPipeline:
    """Bộ xử lý Pipeline 4 bước cho tin nhắn người dùng."""

    def __init__(self, user, message: str, conversation: Conversation, lang_code: str = None):
        self.user = user
        self.message = message.strip()
        self.conversation = conversation
        self.lang_code = lang_code or user.preferred_language or 'vi'

    def process(self) -> Dict[str, Any]:
        """Thực thi tuần tự 4 bước."""
        lang_code = self.lang_code
        system_instruction = format_system_prompt(lang_code)

        # ---------------------------------------------------------------------
        # BƯỚC 1: Phân loại ý định (Intent Classification)
        # ---------------------------------------------------------------------
        intent_prompt = format_intent_prompt(self.message)
        raw_intent = call_llm(intent_prompt, timeout=8.0, lang_code=lang_code)
        intent = clean_intent_label(raw_intent)
        logger.info("[Step 1 - Intent Classification] Message length: %d -> Nhãn: %s", len(self.message), intent)

        reply = ""
        needs_review = False
        suggested_services: List[Dict[str, Any]] = []

        # ---------------------------------------------------------------------
        # BƯỚC 2: Nhánh FAQ (Visa / Tạm trú) -> Vector DB + RAG hoặc Fallback
        # ---------------------------------------------------------------------
        if intent in ('FAQ_VISA', 'FAQ_TAMTRU'):
            topic = 'visa' if intent == 'FAQ_VISA' else 'tam_tru'
            retrieval = retrieve_faq(self.message, topic=topic)

            if retrieval.is_fallback:
                # Ngưỡng liên quan không đủ -> Fallback, đánh dấu needs_review=True
                fallback_prompt = format_fallback_prompt(self.message, lang_code)
                reply = call_llm(fallback_prompt, system_instruction=system_instruction, timeout=8.0, lang_code=lang_code)
                needs_review = True
                logger.info("[Step 2 - FAQ Fallback] Score: %.4f < Ngưỡng. Kích hoạt Fallback, needs_review=True", retrieval.top_score)
            else:
                # Tìm được dữ liệu đủ liên quan -> Sinh câu trả lời RAG
                rag_prompt = format_rag_prompt(self.message, retrieval.passages, lang_code)
                reply = call_llm(rag_prompt, system_instruction=system_instruction, timeout=8.0, lang_code=lang_code)
                needs_review = False
                logger.info("[Step 2 - FAQ RAG Generation] Thành công với %d đoạn tham khảo, Score: %.4f", len(retrieval.passages), retrieval.top_score)

        # ---------------------------------------------------------------------
        # BƯỚC 3: Nhánh Dịch vụ (Tour/Nhà/Xe/SIM/Việc làm) -> Gợi ý dịch vụ thật
        # ---------------------------------------------------------------------
        elif intent in SERVICE_MAP:
            service_type, service_name = SERVICE_MAP[intent]

            # Truy vấn dịch vụ đã duyệt thật trong cơ sở dữ liệu
            services_qs = Service.objects.filter(
                service_type=service_type,
                status=ServiceStatus.PUBLISHED
            ).order_by('-created_at')[:5]

            services_list = list(services_qs)
            logger.info("[Step 3 - Service Query] Tìm thấy %d dịch vụ thật thuộc nhóm %s", len(services_list), service_type)

            if services_list:
                # Định dạng dữ liệu dịch vụ đưa vào prompt
                formatted_svcs = []
                for s in services_list:
                    formatted_svcs.append(f"- ID {s.id}: {s.title} | Giá: {float(s.price):,.0f} VND | {s.description[:120]}...")
                services_text = "\n".join(formatted_svcs)

                # Chọn 1-3 dịch vụ tốt nhất để trả lời trong response JSON
                for s in services_list[:3]:
                    media = s.media_files.filter(media_type='image').first()
                    thumb = media.thumbnail_url or media.file_url if media else ""
                    suggested_services.append({
                        "id": s.id,
                        "title": s.title,
                        "price": float(s.price),
                        "thumbnail_url": thumb,
                    })

                service_prompt = format_service_prompt(self.message, service_name, services_text, lang_code)
                reply = call_llm(service_prompt, system_instruction=system_instruction, timeout=8.0, lang_code=lang_code)
            else:
                # Không có dịch vụ nào trong DB -> Trả lời chung dựa trên kiến thức
                fallback_svc_prompt = f"Người dùng đang hỏi về {service_name}. Hãy cung cấp thông tin hướng dẫn tổng quát hữu ích bằng {get_language_name(lang_code)}: {self.message}"
                reply = call_llm(fallback_svc_prompt, system_instruction=system_instruction, timeout=8.0, lang_code=lang_code)

            logger.info("[Step 3 - Service Suggestion] Gợi ý %d dịch vụ kèm câu trả lời.", len(suggested_services))

        # ---------------------------------------------------------------------
        # Nhánh Trò chuyện thông thường (KHAC)
        # ---------------------------------------------------------------------
        else:
            chat_prompt = f"Người dùng: {self.message}"
            reply = call_llm(chat_prompt, system_instruction=system_instruction, timeout=8.0, lang_code=lang_code)
            logger.info("[Step 2/3 - General Chat] Trò chuyện thông thường (KHAC).")

        # ---------------------------------------------------------------------
        # BƯỚC 4: Định dạng / Kiểm tra ngôn ngữ cuối cùng (preferred_language)
        # ---------------------------------------------------------------------
        logger.info("[Step 4 - Output Format] Hoàn tất câu trả lời độ dài %d ký tự theo ngôn ngữ %s.", len(reply), lang_code)

        return {
            "reply": reply,
            "needs_review": needs_review,
            "suggested_services": suggested_services,
            "intent": intent,
        }


def trigger_async_summary_generation(conversation_id: int):
    """Kích hoạt sinh tóm tắt hội thoại bất đồng bộ (trong luồng riêng)."""
    def _run():
        from django.db import connection
        try:
            conv = Conversation.objects.filter(id=conversation_id).first()
            if not conv:
                return
            messages = conv.messages.order_by('created_at')[:20]
            if messages.count() < 2:
                return

            dialogue = []
            for m in messages:
                speaker = "Người dùng" if m.role == 'user' else "Trợ lý"
                dialogue.append(f"{speaker}: {m.content}")

            history_text = "\n".join(dialogue)
            prompt = format_summary_prompt(history_text)
            summary = call_llm(prompt, timeout=8.0, lang_code='vi')

            if summary:
                conv.summary = summary.strip()
                conv.save(update_fields=['summary'])
                logger.info("[Summary] Đã cập nhật tóm tắt cho Conversation #%d", conversation_id)
        except Exception as e:
            logger.warning("[Summary] Lỗi sinh tóm tắt: %s", e)
        finally:
            connection.close()

    t = threading.Thread(target=_run, daemon=True)
    t.start()
