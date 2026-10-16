"""
URL routing cho Trợ lý AI Vietual.
"""
from django.urls import path
from apps.chatbot.views import (
    ChatEndpointView,
    ChatHistoryListView,
    ChatHistoryDetailView,
    ChatHistorySummaryView
)

app_name = 'chatbot'

urlpatterns = [
    path('', ChatEndpointView.as_view(), name='chat_endpoint'),
    path('history/', ChatHistoryListView.as_view(), name='chat_history_list'),
    path('history/<int:conversation_id>/', ChatHistoryDetailView.as_view(), name='chat_history_detail'),
    path('history/<int:conversation_id>/summary/', ChatHistorySummaryView.as_view(), name='chat_history_summary'),
]
