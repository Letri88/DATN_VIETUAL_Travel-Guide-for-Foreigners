from django.contrib import admin
from .models import Conversation, ChatMessage, FAQEntry
admin.site.register([Conversation, ChatMessage, FAQEntry])
