"""
Vietual Core Package
Đảm bảo Celery app luôn được nạp khi Django khởi động để @shared_task hoạt động.
"""
from .celery import app as celery_app

__all__ = ('celery_app',)
