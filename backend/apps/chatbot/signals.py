import logging
from django.db.models.signals import post_save, post_delete
from django.dispatch import receiver

from apps.chatbot.models import FAQEntry
from apps.chatbot.rag import index_faq_entry, delete_faq_from_chroma

logger = logging.getLogger(__name__)


@receiver(post_save, sender=FAQEntry)
def auto_sync_faq_to_chroma_on_save(sender, instance, update_fields, **kwargs):
    """
    Tự động cập nhật vector embedding trong ChromaDB mỗi khi tạo mới hoặc sửa FAQ.
    """
    if update_fields and list(update_fields) == ['embedding_id']:
        return
    try:
        index_faq_entry(instance)
        logger.info("[Signal] Đã tự động đồng bộ FAQ #%d vào ChromaDB", instance.id)
    except Exception as e:
        logger.error("[Signal] Lỗi tự động đồng bộ FAQ #%d vào ChromaDB: %s", instance.id, e)


@receiver(post_delete, sender=FAQEntry)
def auto_delete_faq_from_chroma_on_delete(sender, instance, **kwargs):
    """
    Tự động xóa vector embedding khỏi ChromaDB khi FAQ bị xóa.
    """
    try:
        delete_faq_from_chroma(instance.id)
        logger.info("[Signal] Đã tự động xóa FAQ #%d khỏi ChromaDB", instance.id)
    except Exception as e:
        logger.error("[Signal] Lỗi tự động xóa FAQ #%d khỏi ChromaDB: %s", instance.id, e)
