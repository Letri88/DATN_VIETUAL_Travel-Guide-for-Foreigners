from django.db import models


class TimeStampedModel(models.Model):
    """
    Abstract base model cung cấp tự động created_at và updated_at.
    """
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày tạo")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Ngày cập nhật")

    class Meta:
        abstract = True


class TranslationEntry(TimeStampedModel):
    """
    Kho lưu trữ bền vững các bản dịch nội dung động (dịch vụ, cẩm nang, ẩm thực, video, SOS).
    Giúp mỗi nội dung chỉ cần dịch 1 lần duy nhất và không mất bản dịch khi khởi động lại server.
    """
    source_hash = models.CharField(max_length=64, db_index=True, verbose_name="SHA-256 nguồn")
    target_lang = models.CharField(max_length=12, db_index=True, verbose_name="Ngôn ngữ đích")
    preserve_hash = models.CharField(max_length=64, default='', verbose_name="Hash từ khóa giữ nguyên")
    source_text = models.TextField(verbose_name="Văn bản gốc")
    translated_text = models.TextField(verbose_name="Văn bản đã dịch")
    provider = models.CharField(max_length=32, default='gemini', verbose_name="Nguồn dịch")

    class Meta:
        verbose_name = "Bản dịch nội dung"
        verbose_name_plural = "Kho bản dịch nội dung"
        constraints = [
            models.UniqueConstraint(
                fields=['source_hash', 'target_lang', 'preserve_hash'],
                name='uniq_translation_entry_key',
            )
        ]
        indexes = [
            models.Index(
                fields=['target_lang', 'source_hash', 'preserve_hash'],
                name='idx_tr_lang_src_pres',
            )
        ]

    def __str__(self):
        return f"[{self.target_lang}] {self.source_text[:45]}"
