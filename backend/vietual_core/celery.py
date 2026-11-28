"""
Cấu hình Celery & Celery Beat cho dự án Vietual (Chức năng #14 - Nhận nhắc nhở tự động).
"""
import os
from celery import Celery

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'vietual_core.settings.dev')

app = Celery('vietual')

# Đọc cấu hình có tiền tố CELERY_ từ Django settings
app.config_from_object('django.conf:settings', namespace='CELERY')

# Tự động phát hiện tasks.py trong toàn bộ INSTALLED_APPS
app.autodiscover_tasks()


@app.task(bind=True, ignore_result=True)
def debug_task(self):
    print(f'Celery Request: {self.request!r}')
