"""
Django Management Command: seed_vehicles_and_jobs
Seed / Mock dữ liệu chuẩn cho hai hệ sinh thái:
1. Phương tiện di chuyển (vehicle) - Xe máy tay ga, xe côn, ô tô tự lái, xe điện EV, xe 7-16 chỗ.
2. Việc làm & Tuyển dụng Expat (job) - Giáo viên quốc tế, Bếp trưởng món Âu, Kỹ sư AI/ML, Marketing.
"""

import sys
from decimal import Decimal
from django.core.management.base import BaseCommand
from django.db import transaction

# Đảm bảo stdout ghi nhận chuẩn UTF-8 trên Windows console
if sys.platform == 'win32':
    try:
        sys.stdout.reconfigure(encoding='utf-8')
    except Exception:
        pass

from apps.users.models import ProviderProfile, User
from apps.common.models import Category, Region
from apps.services.models import (
    Service,
    ServiceType,
    ServiceStatus,
    ListingDetail,
    ServiceMedia,
    MediaTypeEnum,
)


VEHICLE_DATA = [
    {
        "title": "Honda Air Blade 160cc ABS (2024) - Thuê Xe Máy Du Lịch",
        "description": "Dòng xe tay ga thể thao Honda Air Blade 160cc ABS đời mới 2024, động cơ eSP+ 4 van mạnh mẽ, êm ái và tiết kiệm nhiên liệu tối ưu. Thiết kế hiện đại, cốp rộng chứa vừa 2 nón bảo hiểm và nhiều vật dụng cá nhân. Xe được bảo dưỡng định kỳ tại Head Honda chính hãng, vỏ không săm chống đinh an toàn, sẵn sàng đồng hành cùng du khách khám phá từng con phố và bãi biển tuyệt đẹp.",
        "price": Decimal("180000.00"),
        "deposit": Decimal("1000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=1000&q=80",
        ],
        "extra_attributes": {
            "vehicle_model": "Honda Air Blade 160cc ABS 2024",
            "vehicle_transmission": "Tự động (Tay ga)",
            "vehicle_seats": "2 chỗ",
            "vehicle_fuel": "Xăng",
            "vehicle_engine": "160cc eSP+",
            "min_rental_days": 1,
            "delivery_available": True,
            "included_helmets": True,
            "included_phone_mount": True,
            "deposit_required": 1000000,
            "amenities": [
                "Trang bị sẵn 2 mũ bảo hiểm đạt chuẩn an toàn giao thông",
                "Gắn sẵn giá đỡ điện thoại hợp kim nhôm xem Google Maps tiện lợi",
                "Kèm 2 áo mưa tiện lợi trong cốp xe",
                "Hỗ trợ giao xe tận nơi tại Khách sạn hoặc Sân bay trung tâm",
                "Cứu hộ kỹ thuật và hỗ trợ vá xe lưu động 24/7"
            ],
            "requirements": [
                "Bằng lái xe máy hợp lệ: Bằng A1/A2 Việt Nam hoặc Bằng lái quốc tế IDP (Công ước Vienna 1968)",
                "Hộ chiếu (Passport) bản gốc còn hạn hoặc CCCD/ID card",
                "Tiền đặt cọc thế chấp xe: 1.000.000 VNĐ (Hoàn trả ngay sau khi kiểm tra xe khi trả)"
            ]
        }
    },
    {
        "title": "Vespa Sprint S 150cc TFT (2024) - Xe Ga Cổ Điển Sang Trọng",
        "description": "Vespa Sprint S 150cc TFT phiên bản đặc biệt 2024 mang phong cách Ý sang trọng, thanh lịch. Xe được trang bị màn hình màu điện tử TFT thông minh, động cơ i-Get êm ái, hệ thống chống bó cứng phanh ABS an toàn trên bánh trước. Rất được du khách quốc tế ưa chuộng để dạo phố ngắm cảnh và chụp những bộ ảnh kỷ niệm tuyệt đẹp.",
        "price": Decimal("350000.00"),
        "deposit": Decimal("2000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "vehicle_model": "Vespa Sprint S 150cc TFT 2024",
            "vehicle_transmission": "Tự động (Tay ga)",
            "vehicle_seats": "2 chỗ",
            "vehicle_fuel": "Xăng",
            "vehicle_engine": "150cc i-Get ABS",
            "min_rental_days": 1,
            "delivery_available": True,
            "included_helmets": True,
            "included_phone_mount": True,
            "deposit_required": 2000000,
            "amenities": [
                "Kèm 2 nón bảo hiểm 3/4 phong cách Retro vintage thời thượng",
                "Giao xe tận nơi miễn phí tại Sân bay hoặc Khách sạn trong bán kính 5km",
                "Tặng kèm bản đồ hướng dẫn các quán cafe đẹp và cung đường ngắm hoàng hôn",
                "Hỗ trợ đổi xe ngay nếu có phát sinh sự cố kỹ thuật"
            ],
            "requirements": [
                "Bằng lái xe máy quốc tế (IDP 1968) hoặc Bằng A1/A2 Việt Nam",
                "Hộ chiếu bản gốc còn hạn trên 6 tháng",
                "Tiền đặt cọc giữ xe 2.000.000 VNĐ hoặc thế chấp tài sản tương đương"
            ]
        }
    },
    {
        "title": "Honda Winner X 150cc Côn Tay ABS - Xe Phượt Đèo Chuyên Dụng",
        "description": "Honda Winner X 150cc côn tay phiên bản thể thao ABS, động cơ DOHC 6 số uy lực, chuyên dụng cho các chuyến phượt đèo dốc như Đèo Hải Vân, Bán đảo Sơn Trà, Đèo Ngoạn Mục. Khung gầm đầm chắc, lốp kích thước lớn bám đường tuyệt hảo trong mọi điều kiện thời tiết.",
        "price": Decimal("220000.00"),
        "deposit": Decimal("1500000.00"),
        "primary_image": "https://images.unsplash.com/photo-1568772585407-9361f9bf3a87?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1558981403-c5f9899a28bc?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "vehicle_model": "Honda Winner X 150cc ABS 2024",
            "vehicle_transmission": "Số côn tay (Manual)",
            "vehicle_seats": "2 chỗ",
            "vehicle_fuel": "Xăng",
            "vehicle_engine": "150cc DOHC 6 cấp",
            "min_rental_days": 1,
            "delivery_available": True,
            "included_helmets": True,
            "included_phone_mount": True,
            "deposit_required": 1500000,
            "amenities": [
                "2 mũ bảo hiểm thể thao 3/4 kính chắn gió",
                "Kèm bộ vá xe mini và bơm lốp khẩn cấp bỏ túi",
                "Baga sau kim loại kiên cố buộc balo hành lý",
                "Giá đỡ điện thoại chống rung cao cấp"
            ],
            "requirements": [
                "Bằng lái xe máy có khả năng vận hành xe côn tay",
                "Hộ chiếu hoặc CCCD gốc",
                "Tiền cọc giữ xe 1.500.000 VNĐ"
            ]
        }
    },
    {
        "title": "VinFast VF8 Plus EV (2024) - Ô Tô Điện Tự Lái Thông Minh (Smart EV)",
        "description": "SUV thuần điện 5 chỗ hạng D cao cấp VinFast VF8 Plus 2024. Động cơ điện kép 402 mã lực dẫn động 4 bánh toàn thời gian (AWD), tăng tốc từ 0-100 km/h chỉ trong 5.5 giây. Tích hợp hệ thống hỗ trợ lái tự động ADAS thông minh, màn hình giải trí 15.6 inch, cửa sổ trời toàn cảnh panorama và nội thất da cao cấp. Đặc biệt: Miễn phí sạc pin tại mạng lưới trạm sạc V-Green toàn quốc.",
        "price": Decimal("1200000.00"),
        "deposit": Decimal("15000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1503376780353-7e6692767b70?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "vehicle_model": "VinFast VF8 Plus EV 2024",
            "vehicle_transmission": "Tự động (Automatic)",
            "vehicle_seats": "5 chỗ",
            "vehicle_fuel": "Điện (EV)",
            "vehicle_engine": "Dual Motor 402 HP (AWD)",
            "min_rental_days": 1,
            "delivery_available": True,
            "deposit_required": 15000000,
            "amenities": [
                "Gói trợ lái ADAS cấp độ 2: Tự giữ làn đường, bám xe trước và hỗ trợ đỗ xe tự động",
                "Miễn phí 100% chi phí sạc pin tại trạm sạc công cộng VinFast",
                "Bảo hiểm vật chất xe 2 chiều toàn diện với mức khấu trừ tối thiểu",
                "Giao nhận xe tận nơi tại Sân bay hoặc sảnh Khách sạn/Resort",
                "Trang bị sẵn thảm trải sàn cao cấp và dây sạc di động 220V dự phòng"
            ],
            "requirements": [
                "Bằng lái xe ô tô hợp lệ: Bằng B2 trở lên hoặc Giấy phép lái xe quốc tế (IDP)",
                "Hộ chiếu (Passport) bản gốc đối với du khách nước ngoài",
                "Tiền đặt cọc thế chấp xe: 15.000.000 VNĐ (giữ tiền mặt hoặc khóa hạn mức thẻ tín dụng Visa/MasterCard)"
            ]
        }
    },
    {
        "title": "Toyota Fortuner 2.4G Diesel (2023) - SUV 7 Chỗ Gầm Cao Gia Đình",
        "description": "Toyota Fortuner 2.4G số tự động 7 chỗ máy dầu đời mới, thiết kế gầm cao mạnh mẽ, khoang nội thất và cốp hành lý cực kỳ rộng rãi cho gia đình hoặc nhóm bạn du lịch đông người. Động cơ dầu Turbo bền bỉ, tiết kiệm nhiên liệu, khả năng leo dốc vượt trội trên mọi cung đường từ đồng bằng đến đồi núi.",
        "price": Decimal("1400000.00"),
        "deposit": Decimal("20000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1533473359331-0135ef1b58bf?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1549399542-7e3f8b79c341?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "vehicle_model": "Toyota Fortuner 2.4G 2023",
            "vehicle_transmission": "Tự động (Automatic)",
            "vehicle_seats": "7 chỗ",
            "vehicle_fuel": "Dầu Diesel",
            "vehicle_engine": "2.4L Turbo Diesel",
            "min_rental_days": 1,
            "delivery_available": True,
            "deposit_required": 20000000,
            "amenities": [
                "Camera hành trình ghi hình độ nét cao 4K trước & sau",
                "Dán sẵn thẻ thu phí tự động không dừng ePass / VETC",
                "Bảo hiểm vật chất xe 2 chiều toàn diện",
                "Khoang hành lý rộng rãi chứa được 5-6 vali du lịch cỡ lớn",
                "Hỗ trợ giao xe tận Sân bay 24/7"
            ],
            "requirements": [
                "Bằng lái xe B2 trở lên hoặc Bằng lái quốc tế IDP",
                "Hộ chiếu bản gốc hoặc Căn cước công dân gắn chip",
                "Tiền cọc thế chấp: 20.000.000 VNĐ hoặc xe máy chính chủ kèm cà vẹt gốc"
            ]
        }
    },
    {
        "title": "Hyundai Solati Limousine 16 Chỗ (Kèm Tài Xế Riêng / Private Chauffeur)",
        "description": "Dịch vụ thuê xe Limousine 16 chỗ Hyundai Solati cao cấp có kèm tài xế riêng chuyên nghiệp, nói tiếng Anh giao tiếp lưu loát, lịch sự và am hiểu địa phương. Khoang nội thất chuyên cơ mặt đất bọc da thượng hạng, trần sao LED lung linh, ghế massage êm ái. Thích hợp cho đoàn gia đình lớn, khách hội thảo MICE, tour liên tỉnh Đà Nẵng - Hội An - Huế.",
        "price": Decimal("2500000.00"),
        "deposit": Decimal("0.00"),
        "primary_image": "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1544620347-c4fd4a3d5957?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "vehicle_model": "Hyundai Solati Limousine 2023",
            "vehicle_transmission": "Số sàn (Manual)",
            "vehicle_seats": "16 chỗ",
            "vehicle_fuel": "Dầu Diesel",
            "vehicle_engine": "2.5L CRDi",
            "min_rental_days": 1,
            "delivery_available": True,
            "deposit_required": 0,
            "amenities": [
                "Đã bao gồm tài xế chuyên nghiệp, lịch sự, nói tiếng Anh tốt",
                "Ghế da cao cấp chỉnh điện tích hợp tính năng massage thư giãn",
                "Cổng sạc USB và sạc nhanh không dây tại từng vị trí ghế ngồi",
                "Phát sóng WiFi 4G tốc độ cao miễn phí không giới hạn trên xe",
                "Phục vụ nước khoáng đóng chai và khăn lạnh miễn phí suốt chuyến đi",
                "Đón trả khách đúng giờ tại sảnh khách sạn hoặc nhà ga sân bay"
            ],
            "requirements": [
                "Đặt lịch trước tối thiểu 24 giờ để nhà xe bố trí tài xế",
                "Không yêu cầu bằng lái và không cần đặt cọc thế chấp xe"
            ]
        }
    }
]


JOB_DATA = [
    {
        "title": "Senior IELTS & ESL English Teacher (Full Work Permit & TRC Sponsorship)",
        "description": "Hệ thống trung tâm Anh ngữ quốc tế hàng đầu tại Việt Nam tuyển dụng 03 Giáo viên Tiếng Anh bản ngữ / thành thạo chuyên giảng dạy các lớp IELTS học thuật và ESL giao tiếp cho học sinh, sinh viên và người đi làm. Cam kết môi trường làm việc chuyên nghiệp, trang thiết bị giảng dạy hiện đại và đầy đủ chế độ đãi ngộ, bảo trợ pháp lý cho giáo viên nước ngoài.",
        "price": Decimal("45000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1577896851231-70ef18881754?auto=format&fit=crop&w=1000&q=80",
            "https://images.unsplash.com/photo-1524178232363-1fb2b075b655?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "job_position": "Senior IELTS & ESL English Teacher",
            "job_type": "full_time",
            "salary_min": 40000000,
            "salary_max": 55000000,
            "salary_display": "40.000.000 - 55.000.000 VND / tháng",
            "experience_level": "1 - 3 năm kinh nghiệm giảng dạy",
            "language_required": "Tiếng Anh bản xứ (Native English) / Fluent",
            "working_location": "Quận 1 & Quận 7, TP. Hồ Chí Minh",
            "work_permit_sponsorship": True,
            "trc_sponsorship": True,
            "requirements": [
                "Bằng Cử nhân Đại học (Bachelor Degree) trở lên",
                "Chứng chỉ giảng dạy quốc tế: TESOL, TEFL (tối thiểu 120 giờ) hoặc CELTA",
                "Lý lịch tư pháp sạch (Criminal Background Check) và giấy khám sức khỏe đạt tiêu chuẩn",
                "Nhiệt huyết, yêu thích giảng dạy và khả năng truyền cảm hứng cho học viên"
            ],
            "benefits": [
                "Bảo trợ 100% chi phí làm Giấy phép lao động (Work Permit) và Thẻ tạm trú TRC 2 năm",
                "Phụ cấp tiền thuê nhà: 5.000.000 VNĐ / tháng",
                "Gói bảo hiểm sức khỏe quốc tế PTI / Bảo Việt Care",
                "Thưởng hoàn thành hợp đồng tương đương 1 tháng lương thứ 13",
                "Nghỉ phép có lương 20 ngày/năm và các ngày lễ Tết Việt Nam"
            ]
        }
    },
    {
        "title": "Lead Full-Stack Web Developer (React & Python Django) - Remote Vietnam",
        "description": "Công ty công nghệ du lịch & dịch vụ quốc tế tuyển dụng Trưởng nhóm Lập trình Full-Stack Web (Lead Full-Stack Developer). Đội ngũ phân tán đa quốc gia làm việc từ xa (Remote). Chịu trách nhiệm kiến trúc hệ thống, phát triển nền tảng đặt dịch vụ du lịch, xử lý thanh toán đa tiền tệ và tối ưu trải nghiệm người dùng.",
        "price": Decimal("65000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1498050108023-c5249f4df085?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1461749280684-dccba630e2f6?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "job_position": "Lead Full-Stack Web Developer",
            "job_type": "remote",
            "salary_min": 55000000,
            "salary_max": 75000000,
            "salary_display": "55.000.000 - 75.000.000 VND / tháng",
            "experience_level": "3 - 5 năm kinh nghiệm React / Node / Python",
            "language_required": "Tiếng Anh thành thạo (Professional Working)",
            "working_location": "Làm việc từ xa (Remote) / Văn phòng Hà Nội & Đà Nẵng",
            "work_permit_sponsorship": True,
            "trc_sponsorship": True,
            "requirements": [
                "Tối thiểu 3 năm kinh nghiệm với React.js, Tailwind CSS và Python Django / FastAPI",
                "Kinh nghiệm làm việc với cơ sở dữ liệu PostgreSQL, Redis caching và Docker container",
                "Khả năng giao tiếp kỹ thuật và làm việc nhóm hoàn toàn bằng Tiếng Anh",
                "Tư duy giải quyết vấn đề tốt và tính tự giác cao trong môi trường làm việc từ xa"
            ],
            "benefits": [
                "Làm việc từ xa linh hoạt (Work from anywhere in Vietnam)",
                "Cấp máy tính xách tay cấu hình cao MacBook Pro M3 và trợ cấp thiết bị làm việc",
                "Bảo trợ Giấy phép lao động (Work Permit) cho chuyên gia công nghệ nước ngoài tại Việt Nam",
                "20 ngày phép năm hưởng nguyên lương và ngân sách học tập công nghệ hàng năm"
            ]
        }
    },
    {
        "title": "Head Chef - Western & Mediterranean Cuisine (Bếp Trưởng Món Âu)",
        "description": "Nhà hàng ẩm thực Địa Trung Hải & Âu cao cấp tại khu Thảo Điền (TP. Thủ Đức, TP.HCM) cần tuyển 01 Bếp trưởng (Head Chef) giàu kinh nghiệm. Chịu trách nhiệm thiết kế thực đơn mùa vụ, quản lý bếp, định mức chi phí thực phẩm và đào tạo đội ngũ đầu bếp trẻ Việt Nam.",
        "price": Decimal("50000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1577219491135-ce391730fb2c?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1555396273-367ea4eb4db5?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "job_position": "Head Chef (Western & Mediterranean Dining)",
            "job_type": "full_time",
            "salary_min": 45000000,
            "salary_max": 60000000,
            "salary_display": "45.000.000 - 60.000.000 VND / tháng",
            "experience_level": "Tối thiểu 5 năm làm Bếp trưởng Âu",
            "language_required": "Tiếng Anh (English Fluent)",
            "working_location": "Thảo Điền, TP. Thủ Đức, TP. Hồ Chí Minh",
            "work_permit_sponsorship": True,
            "trc_sponsorship": True,
            "requirements": [
                "Tối thiểu 5 năm kinh nghiệm làm Head Chef tại nhà hàng Fine Dining hoặc Khách sạn 4-5 sao",
                "Kỹ năng quản lý chi phí thực phẩm (Food Cost Control) và tiêu chuẩn vệ sinh HACCP",
                "Khả năng sáng tạo món ăn và đào tạo đội ngũ phụ bếp"
            ],
            "benefits": [
                "Bảo lãnh 100% Giấy phép lao động (Work Permit) và Thẻ tạm trú TRC 2 năm",
                "Hỗ trợ phụ cấp thuê nhà 8.000.000 VNĐ / tháng",
                "Thưởng phần trăm doanh thu nhà hàng hàng tháng",
                "Vé máy bay khứ hồi về nước thăm gia đình mỗi năm 1 lần"
            ]
        }
    },
    {
        "title": "International School Primary Homeroom Teacher (Cambridge Curriculum)",
        "description": "Trường Quốc tế Song ngữ tuyển dụng Giáo viên Chủ nhiệm Tiểu học (Primary Homeroom Teacher) giảng dạy chương trình Cambridge Primary cho năm học mới. Môi trường giáo dục tân tiến, cơ sở vật chất chuẩn quốc tế tại Hà Nội.",
        "price": Decimal("62000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1580582932707-520aed937b7b?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1509062522246-3755977927d7?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "job_position": "Primary Homeroom Teacher (Cambridge Curriculum)",
            "job_type": "full_time",
            "salary_min": 55000000,
            "salary_max": 70000000,
            "salary_display": "55.000.000 - 70.000.000 VND / tháng",
            "experience_level": "2 - 5 năm kinh nghiệm giảng dạy",
            "language_required": "Tiếng Anh bản xứ (Native English)",
            "working_location": "Khu đô thị Ciputra, Tây Hồ, Hà Nội",
            "work_permit_sponsorship": True,
            "trc_sponsorship": True,
            "requirements": [
                "Bằng Cử nhân Giáo dục Tiểu học hoặc tương đương (B.Ed / PGCE / BA Education)",
                "Chứng chỉ sư phạm hợp lệ (Teaching License / QTS)",
                "Lý lịch tư pháp sạch (Clean Criminal Record Check / Police Check)"
            ],
            "benefits": [
                "Miễn 100% học phí cho tối đa 2 con ruột theo học tại trường",
                "Phụ cấp tiền thuê căn hộ 12.000.000 VNĐ / tháng",
                "Bảo hiểm sức khỏe quốc tế Liberty / Bảo Việt toàn cầu",
                "Bảo lãnh Work Permit và Thẻ tạm trú TRC cho cả gia đình"
            ]
        }
    },
    {
        "title": "Digital Marketing & SEO Growth Lead (Remote / Part-time)",
        "description": "Công ty du lịch công nghệ hướng đến khách quốc tế tại Đà Nẵng tuyển chuyên viên Growth & SEO Marketing làm việc từ xa hoặc bán thời gian. Thích hợp cho Digital Nomads sống tại Việt Nam muốn chủ động thời gian tự do khám phá văn hóa bản địa.",
        "price": Decimal("32000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1551836022-d5d88e9218df?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "job_position": "Digital Marketing & SEO Growth Lead",
            "job_type": "part_time",
            "salary_min": 25000000,
            "salary_max": 38000000,
            "salary_display": "25.000.000 - 38.000.000 VND / tháng",
            "experience_level": "2+ năm kinh nghiệm SEO quốc tế",
            "language_required": "Tiếng Anh (English)",
            "working_location": "Làm việc từ xa (Remote / Work from anywhere)",
            "work_permit_sponsorship": False,
            "trc_sponsorship": False,
            "requirements": [
                "Kinh nghiệm triển khai chiến dịch SEO quốc tế và quảng cáo Google Search / Meta",
                "Kỹ năng phân tích số liệu với Google Analytics 4, Search Console, Ahrefs",
                "Khả năng làm việc độc lập và báo cáo tiến độ qua Slack / Notion"
            ],
            "benefits": [
                "Thời gian làm việc linh hoạt, chỉ yêu cầu 20 giờ / tuần",
                "Thưởng theo hiệu quả tăng trưởng chuyển đổi organic",
                "Làm việc từ xa hoàn toàn, tự do di chuyển khắp Việt Nam"
            ]
        }
    },
    {
        "title": "Senior AI / ML Research & Deployment Engineer (Python & LLM Fine-tuning)",
        "description": "Startup AI chuyên về du lịch & văn hóa bản địa tuyển Senior AI Engineer phát triển các trợ lý ảo AI thông minh, tinh chỉnh mô hình ngôn ngữ lớn (LLMs) và hệ thống tìm kiếm ngữ nghĩa RAG phục vụ hàng triệu du khách quốc tế đến Việt Nam.",
        "price": Decimal("85000000.00"),
        "primary_image": "https://images.unsplash.com/photo-1618005182384-a83a8bd57fbe?auto=format&fit=crop&w=1000&q=80",
        "gallery": [
            "https://images.unsplash.com/photo-1526374965328-7f61d4dc18c5?auto=format&fit=crop&w=1000&q=80"
        ],
        "extra_attributes": {
            "job_position": "Senior AI / ML Research & Deployment Engineer",
            "job_type": "contract",
            "salary_min": 75000000,
            "salary_max": 95000000,
            "salary_display": "75.000.000 - 95.000.000 VND / tháng",
            "experience_level": "3+ năm kinh nghiệm AI/ML",
            "language_required": "Tiếng Anh (English)",
            "working_location": "Quận 1, TP. Hồ Chí Minh (Hybrid / 2 ngày remote)",
            "work_permit_sponsorship": True,
            "trc_sponsorship": True,
            "requirements": [
                "Thành thạo Python, PyTorch, Docker, FastEmbed, LangChain hoặc LlamaIndex",
                "Kinh nghiệm thực tế Fine-tuning mô hình ngôn ngữ mở (Llama, Mistral, Qwen)",
                "Hiểu sâu về Vector Database (Qdrant, pgvector, Milvus) và tối ưu hóa suy luận (vLLM, TensorRT-LLM)"
            ],
            "benefits": [
                "Tài trợ 100% chi phí cấp Work Permit và Thẻ tạm trú TRC 2 năm",
                "Cấp máy tính cấu hình cao hoặc MacBook Pro M3 Max",
                "Ngân sách điện toán đám mây GPU chuyên dụng (AWS / RunPod)",
                "Gói bảo hiểm sức khỏe VIP cho cá nhân"
            ]
        }
    }
]


class Command(BaseCommand):
    help = "Seed mock data chuẩn cho Phương tiện di chuyển (vehicle) và Việc làm Expat (job)"

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("==> Đang khởi tạo dữ liệu mẫu cho Phương tiện (Vehicle) & Việc làm (Job)..."))

        # 1. Tìm hoặc tạo ProviderProfile
        provider = ProviderProfile.objects.first()
        if not provider:
            user, _ = User.objects.get_or_create(
                email="provider.demo@vietual.com",
                defaults={"username": "provider_demo", "role": "provider"}
            )
            provider = ProviderProfile.objects.create(
                user=user,
                business_name="Vietual Ecosystem Partner",
                business_license="GPKD-88888888"
            )

        # 2. Tìm hoặc tạo Category & Region
        cat_vehicle = Category.objects.filter(name__icontains="xe").first()
        if not cat_vehicle:
            cat_vehicle = Category.objects.create(name="Thuê xe", slug="thue-xe")

        cat_job = Category.objects.filter(name__icontains="việc").first()
        if not cat_job:
            cat_job = Category.objects.create(name="Việc làm", slug="viec-lam")

        region = Region.objects.first()
        if not region:
            region = Region.objects.create(name="Hải Châu", code="HAI_CHAU")

        # 3. Tạo / Cập nhật Phương tiện (Vehicle)
        vehicle_count = 0
        with transaction.atomic():
            for item in VEHICLE_DATA:
                service, created = Service.objects.update_or_create(
                    title=item["title"],
                    defaults={
                        "provider": provider,
                        "category": cat_vehicle,
                        "region": region,
                        "service_type": ServiceType.VEHICLE,
                        "description": item["description"],
                        "price": item["price"],
                        "status": ServiceStatus.PUBLISHED,
                    }
                )

                # Cập nhật ListingDetail
                ListingDetail.objects.update_or_create(
                    service=service,
                    defaults={
                        "deposit_amount": item.get("deposit"),
                        "extra_attributes": item["extra_attributes"]
                    }
                )

                # Cập nhật ServiceMedia
                service.media_files.all().delete()
                # Ảnh chính
                ServiceMedia.objects.create(
                    service=service,
                    media_type=MediaTypeEnum.IMAGE,
                    file_url=item["primary_image"],
                    order_index=0
                )
                # Gallery ảnh phụ
                for idx, g_url in enumerate(item.get("gallery", []), start=1):
                    ServiceMedia.objects.create(
                        service=service,
                        media_type=MediaTypeEnum.IMAGE,
                        file_url=g_url,
                        order_index=idx
                    )

                vehicle_count += 1
                action_str = "Tạo mới" if created else "Cập nhật"
                self.stdout.write(f"  [Vehicle] {action_str}: {service.title} (ID: {service.id})")

        # 4. Tạo / Cập nhật Việc làm (Job)
        job_count = 0
        with transaction.atomic():
            for item in JOB_DATA:
                service, created = Service.objects.update_or_create(
                    title=item["title"],
                    defaults={
                        "provider": provider,
                        "category": cat_job,
                        "region": region,
                        "service_type": ServiceType.JOB,
                        "description": item["description"],
                        "price": item["price"],
                        "status": ServiceStatus.PUBLISHED,
                    }
                )

                # Cập nhật ListingDetail
                ListingDetail.objects.update_or_create(
                    service=service,
                    defaults={
                        "deposit_amount": None,
                        "extra_attributes": item["extra_attributes"]
                    }
                )

                # Cập nhật ServiceMedia
                service.media_files.all().delete()
                ServiceMedia.objects.create(
                    service=service,
                    media_type=MediaTypeEnum.IMAGE,
                    file_url=item["primary_image"],
                    order_index=0
                )
                for idx, g_url in enumerate(item.get("gallery", []), start=1):
                    ServiceMedia.objects.create(
                        service=service,
                        media_type=MediaTypeEnum.IMAGE,
                        file_url=g_url,
                        order_index=idx
                    )

                job_count += 1
                action_str = "Tạo mới" if created else "Cập nhật"
                self.stdout.write(f"  [Job] {action_str}: {service.title} (ID: {service.id})")

        self.stdout.write(self.style.SUCCESS(
            f"==> Hoàn tất! Đã seed thành công {vehicle_count} phương tiện và {job_count} việc làm Expat."
        ))

