from django.db import models


class TimeStampedModel(models.Model):
    """
    Abstract base model cung cấp tự động created_at và updated_at.
    """
    created_at = models.DateTimeField(auto_now_add=True, verbose_name="Ngày tạo")
    updated_at = models.DateTimeField(auto_now=True, verbose_name="Ngày cập nhật")

    class Meta:
        abstract = True
