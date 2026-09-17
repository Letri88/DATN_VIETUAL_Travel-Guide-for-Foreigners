from django.contrib.auth.models import AbstractUser
from django.db import models


class User(AbstractUser):
    """
    Custom User model hỗ trợ thông tin người dùng quốc tế.
    """
    preferred_language = models.CharField(
        max_length=10,
        default='vi',
        choices=[
            ('vi', 'Tiếng Việt'),
            ('en', 'English'),
            ('ko', '한국어'),
            ('ja', '日本語'),
            ('zh-hans', '简体中文'),
        ],
        verbose_name="Ngôn ngữ ưa thích"
    )
    country_of_origin = models.CharField(
        max_length=100,
        blank=True,
        null=True,
        verbose_name="Quốc gia"
    )
    avatar = models.ImageField(
        upload_to='avatars/',
        blank=True,
        null=True,
        verbose_name="Ảnh đại diện"
    )
    bio = models.TextField(blank=True, verbose_name="Giới thiệu bản thân")

    def __str__(self):
        return self.username
