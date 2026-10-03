from django.contrib import admin
from .models import ProviderVideo, VideoLike, VideoView
admin.site.register([ProviderVideo, VideoLike, VideoView])
