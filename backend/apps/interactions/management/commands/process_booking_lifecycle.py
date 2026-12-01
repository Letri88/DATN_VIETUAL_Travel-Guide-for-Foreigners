from django.core.management.base import BaseCommand
from apps.interactions.views import auto_expire_unpaid_bookings, auto_complete_finished_bookings


class Command(BaseCommand):
    help = (
        "Xử lý vòng đời tự động của đơn đặt chỗ (Booking): "
        "1) Hủy đơn chưa thanh toán quá hạn 24h hoặc đã vượt qua giờ khóa đặt chỗ (cutoff_datetime); "
        "2) Tự động bấm hoàn thành chuyến đi cho khách sau 2 ngày (48h) kể từ lúc NCC bấm hoàn thành mà không khiếu nại."
    )

    def handle(self, *args, **options):
        auto_expire_unpaid_bookings()
        completed_count = auto_complete_finished_bookings()
        self.stdout.write(
            self.style.SUCCESS(
                f"Đã xử lý vòng đời Booking thành công. Số đơn tự động hoàn thành sau 2 ngày: {completed_count}."
            )
        )
