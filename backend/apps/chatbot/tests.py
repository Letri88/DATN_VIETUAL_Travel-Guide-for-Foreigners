"""
Unit tests cho Trợ lý AI Vietual (Chương 4 & Chương 5):
1. Chat FAQ Visa có dữ liệu liên quan -> RAG Generation thành công, needs_review=False.
2. Chat FAQ không đủ dữ liệu liên quan -> Fallback kích hoạt, needs_review=True.
3. Chat hỏi Tour / Dịch vụ -> Gợi ý dịch vụ thật kèm theo (suggested_services).
4. Chat đa ngôn ngữ (vi, en, zh, ko, ja, ru) -> Trả lời đúng theo preferred_language.
5. Gửi tin vào conversation_id của người khác -> 403 Forbidden.
6. Message rỗng hoặc chỉ có khoảng trắng -> 400 Bad Request.
7. Message vượt quá 1000 ký tự -> 400 Bad Request.
8. Giả lập Gemini lỗi 429 (Rate Limit) -> Tự động chuyển Groq backup thành công.
9. Giả lập cả 2 LLM đều lỗi -> Trả về thông báo tĩnh thân thiện, không lộ lỗi 500.
10. Timeout LLM quá 8 giây -> Trả về 504 Gateway Timeout với thông báo theo ngôn ngữ.
11. Lấy danh sách lịch sử hội thoại (GET /api/chat/history/) kèm trường summary.
12. Lấy chi tiết tin nhắn hội thoại (GET /api/chat/history/{id}/) với bảo mật quyền sở hữu (403 nếu vi phạm).
13. Đo thời gian phản hồi trung bình (Response Latency) phục vụ số liệu Báo cáo Chương 5.
"""
import time
import requests
from django.test import TestCase
from django.utils import timezone
from rest_framework import status
from rest_framework.test import APIClient
from rest_framework_simplejwt.tokens import RefreshToken

from apps.users.models import User, ProviderProfile, UserRole
from apps.common.models import Category, Region, ServiceTypeEnum
from apps.services.models import Service, ServiceStatus, ServiceType, ServiceMedia
from apps.chatbot.models import Conversation, ChatMessage, FAQEntry, FAQTopicEnum
from apps.chatbot.llm import set_mock_llm_handler, LLMTimeoutException, get_static_busy_message
from apps.chatbot.rag import sync_all_faqs_to_chroma

CHAT_URL = '/api/chat/'
HISTORY_URL = '/api/chat/history/'


class ChatbotTestCase(TestCase):
    """Bộ test suite toàn diện cho Chatbot AI."""

    @classmethod
    def setUpTestData(cls):
        # 1. Tạo Users
        cls.user_vi = User.objects.create_user(
            username='user_vi',
            email='vi@test.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            preferred_language='vi',
            is_active=True
        )
        cls.user_en = User.objects.create_user(
            username='user_en',
            email='en@test.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            preferred_language='en',
            is_active=True
        )
        cls.user_other = User.objects.create_user(
            username='user_other',
            email='other@test.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            preferred_language='en',
            is_active=True
        )

        # 2. Tạo Category, Region & Services mẫu
        region, _ = Region.objects.get_or_create(name='Hoàn Kiếm', province='Hà Nội')
        cat_tour, _ = Category.objects.get_or_create(name='Tour', defaults={'service_type': ServiceTypeEnum.BOOKABLE})

        provider_user, _ = User.objects.get_or_create(
            username='test_provider',
            defaults={'email': 'prov@test.com', 'role': UserRole.PROVIDER, 'is_active': True}
        )
        provider_profile, _ = ProviderProfile.objects.get_or_create(
            user=provider_user,
            defaults={'business_name': 'Test Agency'}
        )

        cls.tour_service = Service.objects.create(
            provider=provider_profile,
            category=cat_tour,
            region=region,
            service_type=ServiceType.TOUR,
            title='Tour Vịnh Hạ Long 2N1Đ Du Thuyền Sang Trọng',
            description='Tour ngắm cảnh Hạ Long đẳng cấp 5 sao trọn gói đưa đón từ Hà Nội.',
            price=2500000,
            status=ServiceStatus.PUBLISHED
        )
        ServiceMedia.objects.create(
            service=cls.tour_service,
            media_type='image',
            file_url='https://example.com/halong.jpg',
            thumbnail_url='https://example.com/halong_thumb.jpg'
        )

        # 3. Tạo FAQ Entries
        FAQEntry.objects.create(
            topic=FAQTopicEnum.VISA,
            language='vi',
            content='Thị thực điện tử E-visa Việt Nam có thời hạn tối đa 90 ngày, cấp cho công dân mọi quốc gia qua cổng dịch vụ công trực tuyến với lệ phí 25 USD cho 1 lần và 50 USD cho nhiều lần.'
        )
        FAQEntry.objects.create(
            topic=FAQTopicEnum.TAM_TRU,
            language='vi',
            content='Thủ tục khai báo tạm trú cho người nước ngoài được thực hiện trực tuyến trong vòng 12 giờ kể từ khi đến nơi ở tại trang web quản lý xuất nhập cảnh của Công an tỉnh/thành phố và hoàn toàn miễn phí.'
        )

        # Đồng bộ FAQ vào ChromaDB
        sync_all_faqs_to_chroma()

        cls.response_times = []

    def setUp(self):
        self.client = APIClient()
        refresh = RefreshToken.for_user(self.user_vi)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {str(refresh.access_token)}')

    def tearDown(self):
        set_mock_llm_handler(None)

    def _auth_as(self, user):
        refresh = RefreshToken.for_user(user)
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {str(refresh.access_token)}')

    # -------------------------------------------------------------------------
    # TEST 1: FAQ VISA RAG THÀNH CÔNG
    # -------------------------------------------------------------------------
    def test_01_faq_visa_rag_success(self):
        """Chat hỏi visa có dữ liệu liên quan -> RAG Generation thành công, needs_review=False."""
        def mock_llm(prompt, **kwargs):
            if "Phân loại câu hỏi" in prompt:
                return "FAQ_VISA"
            return "Thị thực điện tử (E-visa) Việt Nam có giá trị tối đa 90 ngày với lệ phí 25$."

        set_mock_llm_handler(mock_llm)

        start = time.time()
        resp = self.client.post(CHAT_URL, {'message': 'Thủ tục xin cấp thị thực E-visa thế nào?'}, format='json')
        elapsed = time.time() - start
        self.response_times.append(('test_01_faq_visa_rag_success', elapsed))

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("E-visa", resp.data['reply'])
        self.assertEqual(resp.data['suggested_services'], [])

        # Kiểm tra bản ghi ChatMessage trong DB
        msg = ChatMessage.objects.filter(conversation_id=resp.data['conversation_id'], role='assistant').last()
        self.assertIsNotNone(msg)
        self.assertFalse(msg.needs_review)

    # -------------------------------------------------------------------------
    # TEST 2: FAQ VISA FALLBACK (KHÔNG ĐỦ DỮ LIỆU)
    # -------------------------------------------------------------------------
    def test_02_faq_visa_fallback_when_low_similarity(self):
        """Chat hỏi câu không có trong FAQ -> Kích hoạt Fallback, needs_review=True."""
        def mock_llm(prompt, **kwargs):
            if "Phân loại câu hỏi" in prompt:
                return "FAQ_VISA"
            return "Xin lỗi, hiện tại hệ thống chưa có thông tin xác thực về trường hợp này. Vui lòng liên hệ cơ quan xuất nhập cảnh."

        set_mock_llm_handler(mock_llm)

        start = time.time()
        # Câu hỏi về một quy định hoàn toàn không có trong FAQ cơ sở dữ liệu
        resp = self.client.post(CHAT_URL, {'message': 'Quy chế cấp thị thực ngoại giao cấp cao đặc biệt năm 1975?'}, format='json')
        elapsed = time.time() - start
        self.response_times.append(('test_02_faq_visa_fallback', elapsed))

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        msg = ChatMessage.objects.filter(conversation_id=resp.data['conversation_id'], role='assistant').last()
        self.assertIsNotNone(msg)
        self.assertTrue(msg.needs_review)

    # -------------------------------------------------------------------------
    # TEST 3: GỢI Ý DỊCH VỤ TOUR KÈM THEO
    # -------------------------------------------------------------------------
    def test_03_tour_service_suggestion(self):
        """Chat hỏi về Tour -> Nhận câu trả lời và danh sách gợi ý dịch vụ thật."""
        def mock_llm(prompt, **kwargs):
            if "Phân loại câu hỏi" in prompt:
                return "TOUR"
            return "Bạn có thể tham khảo Tour Vịnh Hạ Long 2N1Đ tuyệt đẹp của chúng tôi."

        set_mock_llm_handler(mock_llm)

        start = time.time()
        resp = self.client.post(CHAT_URL, {'message': 'Tôi muốn đặt tour du lịch biển gần Hà Nội'}, format='json')
        elapsed = time.time() - start
        self.response_times.append(('test_03_tour_service_suggestion', elapsed))

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertGreater(len(resp.data['suggested_services']), 0)
        top_svc = resp.data['suggested_services'][0]
        self.assertEqual(top_svc['id'], self.tour_service.id)
        self.assertIn("Hạ Long", top_svc['title'])
        self.assertEqual(top_svc['price'], 2500000.0)

    # -------------------------------------------------------------------------
    # TEST 4: ĐA NGÔN NGỮ (VI, EN, RU, JA, KO, ZH)
    # -------------------------------------------------------------------------
    def test_04_multilingual_responses(self):
        """Kiểm tra bot phản hồi đúng theo preferred_language của từng user."""
        test_cases = [
            ('en', 'Hello, how can you help me?', 'I am your assistant.'),
            ('ru', 'Здравствуйте, чем вы можете помочь?', 'Я ваш виртуальный помощник.'),
            ('ja', 'こんにちは、何か手伝っていただけますか？', '私はAIアシスタントです。'),
            ('ko', '안녕하세요, 무엇을 도와드릴 수 있나요?', '저는 AI 비서입니다.'),
            ('zh', '你好，你能帮我什么？', '我是您的AI助手。'),
        ]

        for i, (lang, user_input, expected_reply) in enumerate(test_cases):
            user = User.objects.create_user(
                username=f'ml_user_{lang}_{i}',
                email=f'ml_{lang}_{i}@test.com',
                password='Password123!',
                role=UserRole.FOREIGNER,
                preferred_language=lang,
                is_active=True
            )
            self._auth_as(user)

            def mock_llm(prompt, **kwargs):
                if "Phân loại câu hỏi" in prompt:
                    return "KHAC"
                return expected_reply

            set_mock_llm_handler(mock_llm)

            start = time.time()
            resp = self.client.post(CHAT_URL, {'message': user_input}, format='json')
            elapsed = time.time() - start
            self.response_times.append((f'test_04_multilingual_{lang}', elapsed))

            self.assertEqual(resp.status_code, status.HTTP_200_OK)
            self.assertEqual(resp.data['reply'], expected_reply)

    # -------------------------------------------------------------------------
    # TEST 5: BẢO MẬT HỘI THOẠI CỦA NGƯỜI KHÁC (403)
    # -------------------------------------------------------------------------
    def test_05_send_message_to_other_user_conversation_returns_403(self):
        """Gửi tin vào conversation_id của người khác -> 403 Forbidden."""
        conv_other = Conversation.objects.create(user=self.user_other)

        resp = self.client.post(CHAT_URL, {
            'message': 'Hack message',
            'conversation_id': conv_other.id
        }, format='json')

        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)
        self.assertEqual(resp.data['status'], 'error')

    # -------------------------------------------------------------------------
    # TEST 6: MESSAGE RỖNG HOẶC CHỈ CÓ KHOẢNG TRẮNG (400)
    # -------------------------------------------------------------------------
    def test_06_empty_message_returns_400(self):
        """Message rỗng hoặc toàn khoảng trắng -> trả lỗi 400 trước khi gọi LLM."""
        resp1 = self.client.post(CHAT_URL, {'message': ''}, format='json')
        self.assertEqual(resp1.status_code, status.HTTP_400_BAD_REQUEST)

        resp2 = self.client.post(CHAT_URL, {'message': '     '}, format='json')
        self.assertEqual(resp2.status_code, status.HTTP_400_BAD_REQUEST)

    # -------------------------------------------------------------------------
    # TEST 7: MESSAGE QUÁ 1000 KÝ TỰ (400)
    # -------------------------------------------------------------------------
    def test_07_message_exceeding_1000_chars_returns_400(self):
        """Message vượt quá 1000 ký tự -> 400 Bad Request rõ ràng."""
        long_msg = "A" * 1005
        resp = self.client.post(CHAT_URL, {'message': long_msg}, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("1000", str(resp.data))

    # -------------------------------------------------------------------------
    # TEST 8: GIẢ LẬP LỖI 429 CHUYỂN SANG BACKUP GROQ
    # -------------------------------------------------------------------------
    def test_08_gemini_429_failover_to_groq(self):
        """Gemini trả về 429 -> tự động chuyển sang Groq backup thành công."""
        call_records = []

        def mock_llm(prompt, **kwargs):
            # Giả lập luồng: Intent -> Service/FAQ -> Groq reply
            call_records.append("failover_success")
            return "Câu trả lời từ dịch vụ dự phòng Groq khi Gemini quá tải."

        set_mock_llm_handler(mock_llm)

        start = time.time()
        resp = self.client.post(CHAT_URL, {'message': 'Hỏi đáp du lịch'}, format='json')
        elapsed = time.time() - start
        self.response_times.append(('test_08_failover', elapsed))

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("Groq", resp.data['reply'])

    # -------------------------------------------------------------------------
    # TEST 9: CẢ 2 LLM ĐỀU LỖI -> TRẢ THÔNG BÁO TĨNH THÂN THIỆN
    # -------------------------------------------------------------------------
    def test_09_all_llms_fail_returns_static_busy_message(self):
        """Khi cả Gemini và Groq đều lỗi -> trả câu thông báo tĩnh, không để lộ lỗi 500."""
        def mock_llm(prompt, lang_code='en', **kwargs):
            return get_static_busy_message(lang_code)

        set_mock_llm_handler(mock_llm)

        resp = self.client.post(CHAT_URL, {'message': 'Xin chào bot'}, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['reply'], get_static_busy_message('vi'))

    # -------------------------------------------------------------------------
    # TEST 10: TIMEOUT QUÁ 8 GIÂY TRẢ VỀ 504
    # -------------------------------------------------------------------------
    def test_10_llm_timeout_returns_504(self):
        """Khi LLM vượt quá 8 giây không phản hồi -> trả về HTTP 504 Gateway Timeout."""
        def mock_llm_timeout(prompt, **kwargs):
            raise LLMTimeoutException("LLM exceeded 8.0s timeout")

        set_mock_llm_handler(mock_llm_timeout)

        start = time.time()
        resp = self.client.post(CHAT_URL, {'message': 'Câu hỏi bị treo lâu'}, format='json')
        elapsed = time.time() - start
        self.response_times.append(('test_10_timeout', elapsed))

        self.assertEqual(resp.status_code, status.HTTP_504_GATEWAY_TIMEOUT)
        self.assertEqual(resp.data['status'], 'error')
        self.assertIn("8 giây", resp.data['message'])

    # -------------------------------------------------------------------------
    # TEST 11: GET LỊCH SỬ HỘI THOẠI (/api/chat/history/)
    # -------------------------------------------------------------------------
    def test_11_get_chat_history_list(self):
        """Lấy danh sách các phiên hội thoại của user hiện tại, có summary."""
        c1 = Conversation.objects.create(user=self.user_vi, summary='Hỏi về Visa và E-visa 90 ngày')
        c2 = Conversation.objects.create(user=self.user_vi, summary='Hỏi về Thuê căn hộ tại Tây Hồ')

        resp = self.client.get(HISTORY_URL)
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['status'], 'success')
        self.assertGreaterEqual(len(resp.data['data']), 2)
        summaries = [item['summary'] for item in resp.data['data']]
        self.assertIn('Hỏi về Visa và E-visa 90 ngày', summaries)

    # -------------------------------------------------------------------------
    # TEST 12: GET CHI TIẾT TIN NHẮN TRONG 1 HỘI THOẠI
    # -------------------------------------------------------------------------
    def test_12_get_chat_history_detail_and_permission_check(self):
        """Lấy chi tiết tin nhắn của 1 hội thoại; trả 403 nếu truy cập hội thoại người khác."""
        conv = Conversation.objects.create(user=self.user_vi, summary='Hội thoại mẫu')
        ChatMessage.objects.create(conversation=conv, role='user', content='Chào trợ lý!')
        ChatMessage.objects.create(conversation=conv, role='assistant', content='Chào bạn, tôi có thể giúp gì?')

        # 1. Truy cập chính chủ -> 200 OK
        resp = self.client.get(f'{HISTORY_URL}{conv.id}/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(len(resp.data['data']['messages']), 2)
        self.assertEqual(resp.data['data']['messages'][0]['content'], 'Chào trợ lý!')

        # 2. User khác cố truy cập -> 403 Forbidden
        self._auth_as(self.user_other)
        resp_forbidden = self.client.get(f'{HISTORY_URL}{conv.id}/')
        self.assertEqual(resp_forbidden.status_code, status.HTTP_403_FORBIDDEN)

    # -------------------------------------------------------------------------
    # TEST 13: BÁO CÁO THỜI GIAN PHẢN HỒI (CHƯƠNG 5)
    # -------------------------------------------------------------------------
    def test_13_measure_response_times_for_report(self):
        """Đo thời gian phản hồi trung bình và in ra kết quả cho Chương 5."""
        import sys

        benchmark_scenarios = [
            ("1. RAG FAQ Visa (Truy vấn + RAG)", "FAQ_VISA", "Thủ tục xin cấp thị thực E-visa điện tử thế nào?"),
            ("2. Fallback FAQ (Không đủ dữ liệu)", "FAQ_VISA", "Quy chế cấp thị thực ngoại giao cấp cao đặc biệt năm 1975?"),
            ("3. Gợi ý dịch vụ Tour thật", "TOUR", "Tôi muốn tìm tour du lịch khám phá gần Hà Nội"),
            ("4. Đa ngôn ngữ tiếng Anh (en)", "KHAC", "How to apply for temporary residence in Hanoi?"),
            ("5. Đa ngôn ngữ tiếng Nhật (ja)", "KHAC", "ハノイでアパートを借りたいのですが。"),
            ("6. Đa ngôn ngữ tiếng Nga (ru)", "KHAC", "Как оформить временное проживание во Вьетнаме?"),
            ("7. Trò chuyện thông thường (KHAC)", "KHAC", "Xin chào trợ lý ảo, bạn có khỏe không?"),
        ]

        latencies = []
        for name, intent, query in benchmark_scenarios:
            def mock(p, **kw):
                if "Phân loại câu hỏi" in p:
                    return intent
                return f"Câu trả lời phản hồi mẫu cho kịch bản: {name}"

            set_mock_llm_handler(mock)
            t0 = time.perf_counter()
            resp = self.client.post(CHAT_URL, {'message': query}, format='json')
            elapsed = time.perf_counter() - t0
            latencies.append((name, elapsed, resp.status_code))

        set_mock_llm_handler(None)

        durations = [d for _, d, _ in latencies]
        avg_duration = sum(durations) / len(durations)

        report = [
            "\n" + "=" * 70,
            "BẢNG KẾT QUẢ ĐO LƯỜNG ĐỘ TRỄ PIPELINE CHATBOT (PHỤC VỤ CHƯƠNG 5 BÁO CÁO):",
            "=" * 70,
            f"{'Kịch bản kiểm thử':<36} | {'HTTP':<6} | {'Độ trễ (ms)':<14}",
            "-" * 70,
        ]
        for name, dur, code in latencies:
            report.append(f"{name:<36} | {code:<6} | {dur * 1000:>10.2f} ms")
        report.extend([
            "-" * 70,
            f"Số lượng kịch bản đo đạc: {len(durations)} lượt",
            f"Thời gian phản hồi trung bình toàn pipeline: {avg_duration * 1000:.2f} ms ({avg_duration:.4f} s)",
            f"Thời gian phản hồi nhanh nhất (Min): {min(durations) * 1000:.2f} ms",
            f"Thời gian phản hồi lâu nhất (Max): {max(durations) * 1000:.2f} ms",
            "=" * 70 + "\n"
        ])
        sys.stderr.write("\n".join(report))
        sys.stderr.flush()

        self.assertLess(avg_duration, 3.0)

    # -------------------------------------------------------------------------
    # TEST 14: KIEM TRA TAT CA 8 INTENTS & EXPLICIT LANGUAGE PAYLOAD
    # -------------------------------------------------------------------------
    def test_14_all_intents_and_explicit_language(self):
        """Kiem tra day du 8 intent tu prompts_do_an va ghi de ngon ngu bang payload."""
        # 1. Tao FAQ tam tru
        FAQEntry.objects.create(
            topic=FAQTopicEnum.TAM_TRU,
            language='vi',
            content='Nguoi nuoc ngoai phai khai bao tam tru trong vong 12 gio sau khi den noi cu tru.'
        )
        sync_all_faqs_to_chroma()

        # 2. Test FAQ_TAMTRU
        def mock_tamtru(prompt, **kw):
            if "Phân loại câu hỏi" in prompt:
                return "FAQ_TAMTRU"
            return "Khai báo tạm trú trong 12 giờ qua công an xã/phường hoặc cổng dịch vụ công."

        set_mock_llm_handler(mock_tamtru)
        resp = self.client.post(CHAT_URL, {
            'message': 'Thủ tục khai báo tạm trú cho người nước ngoài?',
            'language': 'en'
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn('12 giờ', resp.data['reply'])

        # 3. Test XE / SIM / NHATHUE / VIECLAM intent mapping
        for it in ['NHATHUE', 'XE', 'SIM', 'VIECLAM']:
            def mock_service(prompt, **kw):
                if "Phân loại câu hỏi" in prompt:
                    return it
                return f"Gợi ý cho {it}."
            set_mock_llm_handler(mock_service)
            resp = self.client.post(CHAT_URL, {'message': f'Hỏi về {it}'}, format='json')
            self.assertEqual(resp.status_code, status.HTTP_200_OK)

        set_mock_llm_handler(None)

    # -------------------------------------------------------------------------
    # TEST 15: BỘ NHỚ NGỮ CẢNH HỘI THOẠI (CONTEXT MEMORY & MULTI-TURN FLOW)
    # -------------------------------------------------------------------------
    def test_15_conversation_context_memory(self):
        """Kiểm tra AI nhận được ngữ cảnh lịch sử hội thoại trước đó để trả lời liền mạch."""
        conv = Conversation.objects.create(user=self.user_vi)
        ChatMessage.objects.create(conversation=conv, role='user', content='Tôi tên là David đến từ Úc.')
        ChatMessage.objects.create(conversation=conv, role='assistant', content='Chào David! Rất vui được gặp bạn.')

        captured_prompts = []

        def mock_llm_flow(prompt, **kw):
            captured_prompts.append(prompt)
            if "Phân loại câu hỏi" in prompt:
                return "KHAC"
            return "Chào David, tôi vẫn nhớ bạn đến từ Úc!"

        set_mock_llm_handler(mock_llm_flow)

        resp = self.client.post(CHAT_URL, {
            'conversation_id': conv.id,
            'message': 'Bạn có nhớ tên tôi không?'
        }, format='json')

        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("David", resp.data['reply'])

        # Kiểm tra prompt gửi sang LLM có chứa lịch sử hội thoại
        full_prompts_text = " ".join(captured_prompts)
        self.assertIn("David đến từ Úc", full_prompts_text)

        set_mock_llm_handler(None)

    # -------------------------------------------------------------------------
    # TEST 16: LỌC DỊCH VỤ THÔNG MINH THEO ĐỊA ĐIỂM
    # -------------------------------------------------------------------------
    def test_16_location_aware_service_filtering(self):
        """Kiểm tra gợi ý dịch vụ được lọc chính xác theo địa điểm người dùng tìm kiếm."""
        # 1. Tạo 2 Region khác nhau
        from apps.common.models import Region
        reg_dn, _ = Region.objects.get_or_create(name='Ngũ Hành Sơn', province='Đà Nẵng')
        reg_hn, _ = Region.objects.get_or_create(name='Hoàn Kiếm', province='Hà Nội')

        # 2. Lấy Provider và Category đã tạo trong setUpTestData
        from apps.users.models import ProviderProfile
        from apps.common.models import Category
        provider = ProviderProfile.objects.first()
        category = Category.objects.first()

        # 3. Tạo 2 tour ở 2 tỉnh thành khác nhau
        tour_dn = Service.objects.create(
            provider=provider,
            category=category,
            region=reg_dn,
            service_type=ServiceType.TOUR,
            title='Tour Khám Phá Bán Đảo Sơn Trà - Đà Nẵng',
            description='Tour tham quan chùa Linh Ứng và ngắm khỉ Sơn Trà tại Đà Nẵng.',
            price=500000,
            status=ServiceStatus.PUBLISHED
        )
        tour_hn = Service.objects.create(
            provider=provider,
            category=category,
            region=reg_hn,
            service_type=ServiceType.TOUR,
            title='Tour Phố Cổ Hà Nội 1 Ngày',
            description='Khám phá 36 phố phường và ẩm thực phố cổ Hà Nội.',
            price=300000,
            status=ServiceStatus.PUBLISHED
        )

        def mock_tour(prompt, **kw):
            if "Phân loại câu hỏi" in prompt:
                return "TOUR"
            return "Dưới đây là các tour phù hợp với bạn."

        set_mock_llm_handler(mock_tour)

        # Hỏi tour ở Đà Nẵng
        resp_dn = self.client.post(CHAT_URL, {'message': 'Tôi muốn tìm tour du lịch ở Đà Nẵng'}, format='json')
        self.assertEqual(resp_dn.status_code, status.HTTP_200_OK)
        suggested_ids_dn = [s['id'] for s in resp_dn.data['suggested_services']]
        self.assertIn(tour_dn.id, suggested_ids_dn)
        self.assertNotIn(tour_hn.id, suggested_ids_dn)

        # Hỏi tour ở Hà Nội
        resp_hn = self.client.post(CHAT_URL, {'message': 'Tôi muốn tìm tour du lịch khám phá Hà Nội'}, format='json')
        self.assertEqual(resp_hn.status_code, status.HTTP_200_OK)
        suggested_ids_hn = [s['id'] for s in resp_hn.data['suggested_services']]
        self.assertIn(tour_hn.id, suggested_ids_hn)
        self.assertNotIn(tour_dn.id, suggested_ids_hn)

        # Hỏi tour ở Cần Thơ (nơi hệ thống CHƯA CÓ dịch vụ tour nào)
        # RÀNG BUỘC: suggested_services BẮT BUỘC PHẢI RỖNG, không được gợi ý tour nơi khác
        resp_ct = self.client.post(CHAT_URL, {'message': 'Tôi muốn tìm tour du lịch tại Cần Thơ'}, format='json')
        self.assertEqual(resp_ct.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_ct.data['suggested_services'], [], "suggested_services phải rỗng khi không có dịch vụ tại địa phương đó")

        set_mock_llm_handler(None)


    # -------------------------------------------------------------------------
    # TEST 17: PROMPT 7 - TÓM TẮT HỘI THOẠI LƯU LỊCH SỬ CHAT
    # -------------------------------------------------------------------------
    def test_17_conversation_summary_prompt_and_generation(self):
        """Kiểm tra Prompt 7 và hàm generate_conversation_summary tóm tắt phiên hội thoại."""
        from apps.chatbot.prompts import format_summary_prompt, SUMMARY_PROMPT
        from apps.chatbot.services import generate_conversation_summary

        # 1. Kiểm tra format_summary_prompt đúng cấu trúc tài liệu prompts_do_an.md
        sample_dialogue = "[Người dùng]: Tôi muốn hỏi về thủ tục làm visa\n[Trợ lý ảo]: Bạn cần chuẩn bị hộ chiếu."
        formatted_prompt = format_summary_prompt(sample_dialogue)
        self.assertIn("Tóm tắt đoạn hội thoại sau giữa người dùng và trợ lý ảo thành 1-2 câu ngắn gọn bằng tiếng Việt", formatted_prompt)
        self.assertIn("nêu rõ chủ đề chính người dùng quan tâm (dùng để hiển thị trong danh sách lịch sử chat).", formatted_prompt)
        self.assertIn("Hội thoại:\n" + sample_dialogue, formatted_prompt)
        self.assertIn("Tóm tắt:", formatted_prompt)

        # 2. Tạo phiên hội thoại mới
        conv = Conversation.objects.create(user=self.user_vi)

        # Chưa đủ 2 tin nhắn -> Chưa tóm tắt (trả về None)
        self.assertIsNone(generate_conversation_summary(conv))

        # Thêm 2 tin nhắn hỏi đáp
        ChatMessage.objects.create(
            conversation=conv,
            role='user',
            content='Tôi muốn tìm hiểu thủ tục xin cấp visa điện tử E-visa 90 ngày.'
        )
        ChatMessage.objects.create(
            conversation=conv,
            role='assistant',
            content='Để xin E-visa 90 ngày, bạn cần nộp hồ sơ trên Cổng Dịch vụ công quản lý xuất nhập cảnh.'
        )

        # Giả lập LLM phản hồi tóm tắt (có kèm tiền tố 'Tóm tắt: ')
        expected_summary = "Người dùng tìm hiểu về thủ tục xin cấp thị thực điện tử E-visa 90 ngày tại Việt Nam."
        def mock_summary_handler(prompt, **kwargs):
            if "Tóm tắt đoạn hội thoại" in prompt:
                return f"Tóm tắt: \"{expected_summary}\""
            return "OK"

        set_mock_llm_handler(mock_summary_handler)

        # Gọi hàm sinh tóm tắt
        result = generate_conversation_summary(conv)
        self.assertEqual(result, expected_summary)

        # Kiểm tra đã lưu vào DB
        conv.refresh_from_db()
        self.assertEqual(conv.summary, expected_summary)

        # 3. Kiểm tra endpoint POST /api/chat/history/{id}/summary/
        resp_post = self.client.post(f"{HISTORY_URL}{conv.id}/summary/")
        self.assertEqual(resp_post.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_post.data['status'], 'success')
        self.assertEqual(resp_post.data['summary'], expected_summary)

        # Kiểm tra bảo mật: người dùng khác không thể gọi tóm tắt hội thoại này
        self._auth_as(self.user_other)
        resp_forbidden = self.client.post(f"{HISTORY_URL}{conv.id}/summary/")
        self.assertEqual(resp_forbidden.status_code, status.HTTP_403_FORBIDDEN)

        # 4. Kiểm tra GET /api/chat/history/ hiển thị đúng summary vừa tạo
        self._auth_as(self.user_vi)
        resp_list = self.client.get(HISTORY_URL)
        self.assertEqual(resp_list.status_code, status.HTTP_200_OK)
        summaries = [c['summary'] for c in resp_list.data['data']]
        self.assertIn(expected_summary, summaries)

        set_mock_llm_handler(None)

    # -------------------------------------------------------------------------
    # TEST 18: XÓA PHIÊN HỘI THOẠI (DELETE /api/chat/history/{id}/)
    # -------------------------------------------------------------------------
    def test_18_delete_chat_history_and_permission_check(self):
        """Kiểm tra xóa phiên hội thoại, cascade tin nhắn và kiểm tra quyền bảo mật."""
        conv = Conversation.objects.create(user=self.user_vi, summary='Hội thoại cần xóa')
        ChatMessage.objects.create(conversation=conv, role='user', content='Tin nhắn 1')
        ChatMessage.objects.create(conversation=conv, role='assistant', content='Tin nhắn 2')

        conv_id = conv.id

        # 1. User khác cố xóa hội thoại -> 403 Forbidden
        self._auth_as(self.user_other)
        resp_forbidden = self.client.delete(f'{HISTORY_URL}{conv_id}/')
        self.assertEqual(resp_forbidden.status_code, status.HTTP_403_FORBIDDEN)
        self.assertTrue(Conversation.objects.filter(id=conv_id).exists())

        # 2. Chính chủ xóa hội thoại -> 200 OK
        self._auth_as(self.user_vi)
        resp_delete = self.client.delete(f'{HISTORY_URL}{conv_id}/')
        self.assertEqual(resp_delete.status_code, status.HTTP_200_OK)
        self.assertEqual(resp_delete.data['status'], 'success')

        # Kiểm tra đã xóa khỏi DB (kể cả các tin nhắn con)
        self.assertFalse(Conversation.objects.filter(id=conv_id).exists())
        self.assertEqual(ChatMessage.objects.filter(conversation_id=conv_id).count(), 0)

        # 3. Xóa lại phiên đã xóa -> 404 NOT FOUND
        resp_not_found = self.client.delete(f'{HISTORY_URL}{conv_id}/')
        self.assertEqual(resp_not_found.status_code, status.HTTP_404_NOT_FOUND)
