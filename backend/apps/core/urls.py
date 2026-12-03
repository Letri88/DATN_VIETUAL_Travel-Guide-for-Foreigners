from django.urls import path
from .views import HealthCheckView, TranslateBatchView

app_name = 'core'

urlpatterns = [
    path('health/', HealthCheckView.as_view(), name='health-check'),
    path('translate-batch/', TranslateBatchView.as_view(), name='translate-batch'),
]
