"""
Management command to seed official FAQ data for RAG Vector Database.
Topics:
- VISA: Vietnam 90-day E-visa regulations, procedures, fees, processing time, official portals.
- TAM_TRU: Foreigner temporary residence registration, 12h deadline, procedures, police jurisdiction.
Languages supported: vi, en, ru, ja, ko, zh.
"""
from django.core.management.base import BaseCommand
from apps.chatbot.models import FAQEntry, FAQTopicEnum
from apps.chatbot.rag import get_chroma_collection, sync_all_faqs_to_chroma

SEED_FAQS = [
    # -------------------------------------------------------------------------
    # VIETNAMESE (VI)
    # -------------------------------------------------------------------------
    {
        'topic': FAQTopicEnum.VISA,
        'language': 'vi',
        'content': (
            "Thủ tục xin cấp thị thực điện tử (E-visa) Việt Nam: Áp dụng cho công dân tất cả các quốc gia trên thế giới. "
            "E-visa có thời hạn tối đa 90 ngày, có giá trị nhập cảnh một lần hoặc nhiều lần. "
            "Người nước ngoài nộp hồ sơ trực tuyến qua Cổng dịch vụ công Bộ Công an hoặc Cổng thông tin điện tử xuất nhập cảnh "
            "(https://evisa.xuatnhapcanh.gov.vn). Thời gian xử lý thông thường là 03 ngày làm việc. "
            "Hồ sơ cần chuẩn bị gồm: File ảnh hộ chiếu còn hạn ít nhất 6 tháng, file ảnh chân dung 4x6 phông nền trắng không đeo kính, "
            "và thẻ thanh toán quốc tế để nộp lệ phí 25 USD (đơn lần) hoặc 50 USD (nhiều lần). Lệ phí nộp trực tuyến và không hoàn lại."
        )
    },
    {
        'topic': FAQTopicEnum.VISA,
        'language': 'vi',
        'content': (
            "Chính sách miễn thị thực vào Việt Nam: Việt Nam hiện miễn thị thực đơn phương cho công dân 13 quốc gia "
            "(Đức, Pháp, Ý, Tây Ban Nha, Anh, Nga, Nhật Bản, Hàn Quốc, Đan Mạch, Thụy Điển, Na Uy, Phần Lan, Belarus) "
            "với thời hạn tạm trú lên đến 45 ngày kể từ ngày nhập cảnh. "
            "Công dân các nước ASEAN được miễn thị thực từ 14 đến 30 ngày tùy theo hiệp định. "
            "Đặc biệt, khách nước ngoài nhập cảnh trực tiếp và chỉ lưu trú tại đảo Phú Quốc được miễn thị thực tối đa 30 ngày."
        )
    },
    {
        'topic': FAQTopicEnum.TAM_TRU,
        'language': 'vi',
        'content': (
            "Thủ tục khai báo tạm trú cho người nước ngoài tại Việt Nam: Người nước ngoài khi đến lưu trú tại Việt Nam "
            "phải thực hiện khai báo tạm trú trong thời hạn 12 giờ (hoặc 24 giờ đối với vùng sâu vùng xa) kể từ khi đến nơi cư trú. "
            "Trách nhiệm khai báo: Khách sạn, nhà nghỉ, chủ nhà cho thuê có trách nhiệm trực tiếp khai báo qua Cổng thông tin "
            "khai báo tạm trú điện tử của Quản lý xuất nhập cảnh Công an tỉnh/thành phố hoặc tại Công an xã, phường, thị trấn. "
            "Người nước ngoài cần xuất trình hộ chiếu và thị thực (visa) còn giá trị cho chủ cơ sở lưu trú để làm thủ tục."
        )
    },
    {
        'topic': FAQTopicEnum.LUAT_DOISONG,
        'language': 'vi',
        'content': (
            "Quy định pháp luật về người nước ngoài lái xe tại Việt Nam: Người nước ngoài muốn điều khiển xe máy hoặc ô tô tại Việt Nam "
            "bắt buộc phải có Giấy phép lái xe quốc tế (IDP - International Driving Permit) được cấp theo Công ước Vienna 1968 "
            "và phải luôn mang kèm Giấy phép lái xe quốc gia còn thời hạn cùng hộ chiếu. "
            "Lưu ý: Bằng lái quốc tế cấp theo Công ước Geneva 1949 (ví dụ của Mỹ, Úc) không được chấp nhận trực tiếp tại Việt Nam. "
            "Trường hợp cư trú từ 03 tháng trở lên, người nước ngoài có thể làm thủ tục chuyển đổi sang Giấy phép lái xe Việt Nam tương ứng "
            "tại Tổng cục Đường bộ Việt Nam hoặc Sở Giao thông Vận tải các tỉnh/thành phố."
        )
    },
    {
        'topic': FAQTopicEnum.LUAT_DOISONG,
        'language': 'vi',
        'content': (
            "Thủ tục mở tài khoản ngân hàng cho người nước ngoài tại Việt Nam: Theo quy định của Ngân hàng Nhà nước, "
            "người nước ngoài được phép mở tài khoản thanh toán tại các ngân hàng thương mại ở Việt Nam nếu đáp ứng điều kiện: "
            "Cư trú hợp pháp tại Việt Nam từ 12 tháng trở lên (xuất trình Hộ chiếu còn hạn và Thị thực/Thẻ tạm trú/Thẻ thường trú "
            "hoặc Giấy phép lao động còn hiệu lực tối thiểu 12 tháng). Tài khoản có thể dùng để nhận lương, thanh toán nội địa và chi tiêu qua thẻ."
        )
    },

    # -------------------------------------------------------------------------
    # ENGLISH (EN)
    # -------------------------------------------------------------------------
    {
        'topic': FAQTopicEnum.VISA,
        'language': 'en',
        'content': (
            "Vietnam 90-day Electronic Visa (E-visa) Procedures: Available for citizens of all countries and territories worldwide. "
            "E-visa is valid for single or multiple entries with a maximum duration of 90 days. "
            "Applicants apply online via the official National Immigration Portal (https://evisa.xuatnhapcanh.gov.vn). "
            "Standard processing time is 3 working days. "
            "Required documents: A valid passport with at least 6 months validity, a 4x6cm digital portrait photo (white background, no glasses), "
            "and an international debit/credit card to pay the fee of $25 USD for single entry or $50 USD for multiple entries (non-refundable)."
        )
    },
    {
        'topic': FAQTopicEnum.VISA,
        'language': 'en',
        'content': (
            "Vietnam Visa Exemption Policy: Citizens of 13 countries (Germany, France, Italy, Spain, UK, Russia, Japan, "
            "South Korea, Denmark, Sweden, Norway, Finland, Belarus) enjoy unilateral visa exemption for up to 45 days. "
            "Citizens of ASEAN countries receive 14 to 30 days visa-free entry. "
            "Foreigners visiting only Phu Quoc Island receive up to 30 days visa exemption."
        )
    },
    {
        'topic': FAQTopicEnum.TAM_TRU,
        'language': 'en',
        'content': (
            "Temporary Residence Registration in Vietnam: Foreigners staying in Vietnam must be registered for temporary residence "
            "within 12 hours of arrival. Accommodation hosts (hotels, landlords) must submit the declaration online via the "
            "Immigration Department web portal or directly to the local ward/commune police station (Công an phường/xã). "
            "Foreigners must provide their valid passport and visa to the host to complete the declaration."
        )
    },
    {
        'topic': FAQTopicEnum.LUAT_DOISONG,
        'language': 'en',
        'content': (
            "Driving Regulations & Driver's License for Foreigners in Vietnam: Foreigners driving motorbikes or cars in Vietnam "
            "must hold an International Driving Permit (IDP) issued under the 1968 Vienna Convention accompanied by their original home country license. "
            "Note that 1949 Geneva Convention IDPs (such as those issued in the USA and Australia) are NOT directly accepted. "
            "Foreigners residing in Vietnam for 3 months or longer can apply to convert their foreign driving license into a Vietnamese driving license "
            "at the local Department of Transport."
        )
    },

    # -------------------------------------------------------------------------
    # RUSSIAN (RU)
    # -------------------------------------------------------------------------
    {
        'topic': FAQTopicEnum.VISA,
        'language': 'ru',
        'content': (
            "Электронная виза (E-visa) во Вьетнам: граждане всех стран мира могут оформить электронную визу сроком до 90 дней "
            "с однократным или многократным въездом через официальный портал (https://evisa.xuatnhapcanh.gov.vn). "
            "Срок оформления: 3 рабочих дня. Стоимость сбора: 25 долларов США (однократная) или 50 долларов США (многократная). "
            "Необходимы: загранпаспорт со сроком действия не менее 6 месяцев и цифровое фото 4х6 на белом фоне."
        )
    },
    {
        'topic': FAQTopicEnum.TAM_TRU,
        'language': 'ru',
        'content': (
            "Регистрация по месту пребывания во Вьетнаме (Tạm trú): Иностранные граждане обязаны зарегистрироваться "
            "в течение 12 часов с момента прибытия. Отель или арендодатель подает данные онлайн через портал полиции "
            "или лично в местном отделении полиции (Công an xã/phường) на основании паспорта и действующей визы."
        )
    },

    # -------------------------------------------------------------------------
    # JAPANESE (JA)
    # -------------------------------------------------------------------------
    {
        'topic': FAQTopicEnum.VISA,
        'language': 'ja',
        'content': (
            "ベトナムの90日間電子ビザ（E-visa）申請手続き：全世界の国民を対象に、最長90日間の滞在が可能なシングルまたはマルチビザが発給されます。"
            "ベトナム出入国管理局の公式ポータル（https://evisa.xuatnhapcanh.gov.vn）よりオンラインで申請します。"
            "審査期間は通常3営業日です。手数料はシングル25ドル、マルチ50ドルです。"
            "必要書類：有効期限6ヶ月以上のパスポート、4×6cmの白背景顔写真データ、オンライン決済カード。"
        )
    },
    {
        'topic': FAQTopicEnum.TAM_TRU,
        'language': 'ja',
        'content': (
            "ベトナムにおける一時滞在登録（Tạm trú）：外国人は滞在地に到着後、12時間以内に一時滞在登録を行う必要があります。"
            "ホテルまたは家主が出入国管理ポータルまたは管轄の公安（警察署）にて登録を行います。"
            "有効なパスポートとビザを提示して手続きを完了します。"
        )
    },

    # -------------------------------------------------------------------------
    # KOREAN (KO)
    # -------------------------------------------------------------------------
    {
        'topic': FAQTopicEnum.VISA,
        'language': 'ko',
        'content': (
            "베트남 90일 전자비자(E-visa) 신청 절차: 전 세계 모든 국가의 국민을 대상으로 최대 90일간 체류 가능한 전자비자가 발급됩니다. "
            "베트남 출입국관리국 공식 포털(https://evisa.xuatnhapcanh.gov.vn)에서 온라인으로 직접 신청합니다. "
            "처리 기간은 통상 3영업일이며, 수수료는 단수 $25, 복수 $50입니다. "
            "준비 서류: 유효기간 6개월 이상 여권, 4x6cm 흰색 배경 사진 파일, 해외 결제 카드."
        )
    },
    {
        'topic': FAQTopicEnum.TAM_TRU,
        'language': 'ko',
        'content': (
            "베트남 외국인 임시 거주 신고(Tạm trú) 절차: 외국인은 체류지 도착 후 12시간 이내에 거주 신고를 해야 합니다. "
            "숙박업소 또는 집주인이 관할 공안 온라인 포털 또는 관할 파출소(Công an xã/phường)에서 대리 신고합니다. "
            "외국인은 유효한 여권과 비자를 제출해야 합니다."
        )
    },

    # -------------------------------------------------------------------------
    # CHINESE (ZH)
    # -------------------------------------------------------------------------
    {
        'topic': FAQTopicEnum.VISA,
        'language': 'zh',
        'content': (
            "越南90天电子签证（E-visa）办理流程：适用于全球所有国家公民，最长停留期限为90天，支持单次或多次出入境。"
            "通过越南出入境管理局官网（https://evisa.xuatnhapcanh.gov.vn）在线申请。常规办理周期为3个工作日。"
            "费用为单次入境25美元，多次入境50美元。所需材料：有效期6个月以上护照扫描件、白底4x6厘米证件照、国际支付卡。"
        )
    },
    {
        'topic': FAQTopicEnum.TAM_TRU,
        'language': 'zh',
        'content': (
            "外国人在越南暂住申报（Tạm trú）指南：外国人抵达住所后12小时内必须办理暂住申报。"
            "酒店、房东应通过当地公安出入境网络系统或前往辖区派出所（Công an xã/phường）协助登记申报。"
            "外国人需出示有效护照及签证配合登记。"
        )
    },
]


class Command(BaseCommand):
    help = "Seed official multilingual FAQ knowledge base and synchronize to ChromaDB vector store"

    def handle(self, *args, **options):
        self.stdout.write(self.style.NOTICE("Dang khoi tao du lieu FAQ mau cho Vector DB..."))

        # Lam sach du lieu cu de tranh trung lap
        FAQEntry.objects.all().delete()
        col = get_chroma_collection()
        try:
            # Xoa toan bo vector cu trong Chroma
            all_ids = col.get().get('ids', [])
            if all_ids:
                col.delete(ids=all_ids)
        except Exception:
            pass

        created_count = 0
        for item in SEED_FAQS:
            FAQEntry.objects.create(
                topic=item['topic'],
                language=item['language'],
                content=item['content']
            )
            created_count += 1

        self.stdout.write(self.style.SUCCESS(f"Da tao thanh cong {created_count} ban ghi FAQ chuan hoa."))

        self.stdout.write(self.style.NOTICE("Dang dong bo vao ChromaDB Vector Store..."))
        synced_count = sync_all_faqs_to_chroma()
        self.stdout.write(self.style.SUCCESS(f"Dong bo thanh cong {synced_count} vector embedding vao ChromaDB!"))
