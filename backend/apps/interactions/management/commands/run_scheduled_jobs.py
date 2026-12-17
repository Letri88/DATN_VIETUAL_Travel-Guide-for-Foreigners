"""
Management command chạy toàn bộ hoặc từng tác vụ định kỳ của Celery Beat trực tiếp:
  python manage.py run_scheduled_jobs
  python manage.py run_scheduled_jobs --job expire_unpaid
  python manage.py run_scheduled_jobs --job auto_complete
  python manage.py run_scheduled_jobs --job reminders
"""
from django.core.management.base import BaseCommand

from apps.interactions.tasks import (
    auto_complete_bookings_task,
    dispatch_all_scheduled_reminders,
    expire_unpaid_bookings_task,
    run_all_background_maintenance,
)


class Command(BaseCommand):
    help = 'Chạy các tác vụ nền định kỳ (tự hủy đơn 15 phút, tự hoàn tất 2 ngày, nhắc nhở lịch trình/Visa).'

    def add_arguments(self, parser):
        parser.add_argument(
            '--job',
            type=str,
            default='all',
            choices=['all', 'expire_unpaid', 'auto_complete', 'reminders'],
            help='Chọn tác vụ cần chạy (mặc định: all).',
        )

    def handle(self, *args, **options):
        job = options['job']
        if job == 'expire_unpaid':
            result = expire_unpaid_bookings_task()
        elif job == 'auto_complete':
            result = auto_complete_bookings_task()
        elif job == 'reminders':
            result = dispatch_all_scheduled_reminders()
        else:
            result = run_all_background_maintenance()

        self.stdout.write(self.style.SUCCESS(f'[run_scheduled_jobs:{job}] Completed: {result}'))
