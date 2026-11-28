from django.core.management.base import BaseCommand
from apps.interactions.tasks import dispatch_all_scheduled_reminders


class Command(BaseCommand):
    help = (
        "Quét và tạo ngay các thông báo nhắc nhở tự động (Chức năng #14): "
        "Lịch khởi hành Tour, Hạn Visa trong hồ sơ và Hạn hợp đồng thuê nhà."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--user-id',
            type=int,
            default=None,
            help='Tùy chọn chỉ quét nhắc nhở cho 1 user_id cụ thể.',
        )

    def handle(self, *args, **options):
        user_id = options.get('user_id')
        stats = dispatch_all_scheduled_reminders(user_id=user_id)
        self.stdout.write(
            self.style.SUCCESS(
                f"Hoàn tất quét nhắc nhở: Tour={stats['tour_reminders']}, "
                f"Visa={stats['visa_reminders']}, "
                f"Thuê nhà={stats['lease_reminders']} "
                f"(Tổng mới: {stats['total_created']})"
            )
        )
