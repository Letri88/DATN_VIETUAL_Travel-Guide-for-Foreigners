from datetime import timedelta
from django.core.management.base import BaseCommand
from django.utils import timezone
from django.db.models import Count
from apps.chatbot.models import ChatMessage, Conversation


class Command(BaseCommand):
    help = (
        "Don dep lich su tin nhan tro chuyen thong thuong (needs_review=False) cu hon X ngay "
        "nham toi uu dung luong DB, dong thoi BAO LUU TUYET DOI cac cau hoi phap luat can ra soat (needs_review=True)."
    )

    def add_arguments(self, parser):
        parser.add_argument(
            '--days',
            type=int,
            default=30,
            help="So ngay luu giu tin nhan thong thuong (mac dinh: 30 ngay). Cac tin cu hon se bi xoa."
        )
        parser.add_argument(
            '--dry-run',
            action='store_true',
            help="Chi kiem tra va in so luong ban ghi se bi anh huong ma khong xoa that."
        )

    def handle(self, *args, **options):
        days = options['days']
        dry_run = options['dry_run']
        cutoff_date = timezone.now() - timedelta(days=days)

        self.stdout.write(self.style.NOTICE(f"=== BAT DAU DON DEP LICH SU CHAT (Truoc: {cutoff_date.strftime('%Y-%m-%d %H:%M:%S')}) ==="))

        # 1. Thong ke tin nhan ra soat phap luat duoc BAO LUU TUYET DOI
        protected_count = ChatMessage.objects.filter(needs_review=True).count()
        self.stdout.write(self.style.SUCCESS(f"-> [BAO LUU AN TOAN] {protected_count} tin nhan phap luat can ra soat (needs_review=True) duoc giu nguyen."))

        # 2. Truy van tin nhan thong thuong can don dep
        # Chi xoa cac tin nhan thong thuong (needs_review=False)
        msgs_to_delete = ChatMessage.objects.filter(
            needs_review=False,
            created_at__lt=cutoff_date
        )
        total_msgs_to_delete = msgs_to_delete.count()

        if dry_run:
            self.stdout.write(self.style.WARNING(f"[DRY RUN] Se xoa {total_msgs_to_delete} tin nhan thong thuong cu hon {days} ngay."))
            return

        # 3. Thuc hien xoa tin nhan
        deleted_msgs_count, _ = msgs_to_delete.delete()
        self.stdout.write(self.style.SUCCESS(f"-> [THANH CONG] Da xoa {deleted_msgs_count} tin nhan thong thuong cu hon {days} ngay."))

        # 4. Don dep cac Conversation rong (khong con tin nhan nao)
        empty_convs = Conversation.objects.annotate(msg_count=Count('messages')).filter(msg_count=0)
        empty_conv_count = empty_convs.count()
        if empty_conv_count > 0:
            deleted_convs_count, _ = empty_convs.delete()
            self.stdout.write(self.style.SUCCESS(f"-> [THANH CONG] Da don dep {deleted_convs_count} phien hoi thoai rong."))

        self.stdout.write(self.style.SUCCESS("=== HOAN TAT DON DEP LICH SU CHAT ==="))
