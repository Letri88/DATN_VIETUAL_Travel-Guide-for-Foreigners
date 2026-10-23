from django.test import TestCase
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from rest_framework import status
from unittest.mock import patch

from apps.users.models import UserRole
from apps.chatbot.models import Conversation, ChatMessage, FAQEntry, FAQTopicEnum

User = get_user_model()


class AdminChatbotReviewTestCase(TestCase):
    def setUp(self):
        self.client = APIClient()

        # 1. Admin user
        self.admin = User.objects.create_user(
            username='admin_bot_reviewer',
            email='admin@vietual.com',
            password='AdminPassword123!',
            role=UserRole.ADMIN
        )

        # 2. Regular user (Foreigner)
        self.user = User.objects.create_user(
            username='traveler_amy',
            email='amy@example.com',
            password='UserPassword123!',
            role=UserRole.FOREIGNER,
            first_name='Amy',
            last_name='Watson'
        )

        # 3. Create conversation and chat messages
        self.conv1 = Conversation.objects.create(
            user=self.user,
            summary="Hoi ve visa tham than Viet Nam"
        )

        # Pair 1: User asks, bot fallbacks (needs_review=True)
        self.msg_u1 = ChatMessage.objects.create(
            conversation=self.conv1,
            role='user',
            content="Toi muon xin visa tham than cho chong toi, can ho so gi?"
        )
        self.msg_a1 = ChatMessage.objects.create(
            conversation=self.conv1,
            role='assistant',
            content="Xin loi, hien tai he thong chua co thong tin xac thuc ve truong hop nay.",
            needs_review=True
        )

        # Pair 2: User asks follow-up, bot answers normally (needs_review=False)
        self.msg_u2 = ChatMessage.objects.create(
            conversation=self.conv1,
            role='user',
            content="Co the gia han visa tai Da Nang khong?"
        )
        self.msg_a2 = ChatMessage.objects.create(
            conversation=self.conv1,
            role='assistant',
            content="Ban co the den Phong Quan ly Xuat nhap canh tai 78 Le Loi, Da Nang.",
            needs_review=False
        )

        # Conversation 2: with another unreviewed message
        self.conv2 = Conversation.objects.create(
            user=self.user,
            summary="Hoi ve tam tru khach san"
        )
        self.msg_u3 = ChatMessage.objects.create(
            conversation=self.conv2,
            role='user',
            content="Chu nha tro co can khai bao tam tru cho toi khong?"
        )
        self.msg_a3 = ChatMessage.objects.create(
            conversation=self.conv2,
            role='assistant',
            content="Xin loi, thong tin ve quy dinh tam tru nha tro chua day du trong he thong.",
            needs_review=True
        )

    def test_01_permission_denied_for_non_admin(self):
        """Nguoi dung khong phai Admin bi tu choi quyen truy cap (403)"""
        self.client.force_authenticate(user=self.user)

        res = self.client.get('/api/admin/chatbot-reviews/')
        self.assertEqual(res.status_code, status.HTTP_403_FORBIDDEN)

        res_stats = self.client.get('/api/admin/chatbot-reviews/stats/')
        self.assertEqual(res_stats.status_code, status.HTTP_403_FORBIDDEN)

    def test_02_admin_list_unreviewed_messages(self):
        """Admin xem danh sach tin nhan can ra soat (needs_review=True mac dinh)"""
        self.client.force_authenticate(user=self.admin)

        res = self.client.get('/api/admin/chatbot-reviews/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['count'], 2) # msg_a1 va msg_a3

        # Kiem tra cac truong serializer
        first_item = res.data['results'][0]
        self.assertIn('user_question', first_item)
        self.assertIn('assistant_response', first_item)
        self.assertIn('user_info', first_item)
        self.assertEqual(first_item['user_info']['username'], 'traveler_amy')

    def test_03_filter_by_needs_review_false_and_all(self):
        """Loc theo needs_review=false va needs_review=all"""
        self.client.force_authenticate(user=self.admin)

        # needs_review=false
        res_false = self.client.get('/api/admin/chatbot-reviews/?needs_review=false')
        self.assertEqual(res_false.status_code, status.HTTP_200_OK)
        self.assertEqual(res_false.data['count'], 1) # msg_a2
        self.assertEqual(res_false.data['results'][0]['id'], self.msg_a2.id)

        # needs_review=all
        res_all = self.client.get('/api/admin/chatbot-reviews/?needs_review=all')
        self.assertEqual(res_all.status_code, status.HTTP_200_OK)
        self.assertEqual(res_all.data['count'], 3)

    def test_04_search_in_user_question_and_bot_response(self):
        """Tim kiem theo tu khoa trong cau hoi hoac phan hoi"""
        self.client.force_authenticate(user=self.admin)

        res_search_visa = self.client.get('/api/admin/chatbot-reviews/?search=tham+than')
        self.assertEqual(res_search_visa.status_code, status.HTTP_200_OK)
        self.assertEqual(res_search_visa.data['count'], 1)
        self.assertEqual(res_search_visa.data['results'][0]['id'], self.msg_a1.id)

        res_search_tam_tru = self.client.get('/api/admin/chatbot-reviews/?search=tam+tru')
        self.assertEqual(res_search_tam_tru.status_code, status.HTTP_200_OK)
        self.assertEqual(res_search_tam_tru.data['count'], 1)
        self.assertEqual(res_search_tam_tru.data['results'][0]['id'], self.msg_a3.id)

    def test_05_get_conversation_context(self):
        """Xem toan bo chuoi tin nhan ngu canh cua phien chat"""
        self.client.force_authenticate(user=self.admin)

        res = self.client.get(f'/api/admin/chatbot-reviews/{self.msg_a1.id}/context/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['target_message_id'], self.msg_a1.id)
        self.assertEqual(res.data['conversation']['id'], self.conv1.id)
        self.assertEqual(len(res.data['messages']), 4) # msg_u1, msg_a1, msg_u2, msg_a2

    def test_06_resolve_single_message(self):
        """Danh dau 1 tin nhan la da ra soat (needs_review=False)"""
        self.client.force_authenticate(user=self.admin)

        res = self.client.post(f'/api/admin/chatbot-reviews/{self.msg_a1.id}/resolve/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)

        self.msg_a1.refresh_from_db()
        self.assertFalse(self.msg_a1.needs_review)

    def test_07_bulk_resolve_messages(self):
        """Danh dau hang loat tin nhan da xu ly"""
        self.client.force_authenticate(user=self.admin)

        payload = {"message_ids": [self.msg_a1.id, self.msg_a3.id]}
        res = self.client.post('/api/admin/chatbot-reviews/bulk-resolve/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['affected_count'], 2)

        self.msg_a1.refresh_from_db()
        self.msg_a3.refresh_from_db()
        self.assertFalse(self.msg_a1.needs_review)
        self.assertFalse(self.msg_a3.needs_review)

    @patch('apps.admin_panel.views.index_faq_entry')
    def test_08_create_faq_from_review_message(self, mock_index):
        """Tao FAQ moi tu tin nhan can ra soat, tu dong unmark needs_review va index vao Chroma"""
        mock_index.return_value = "mock_doc_id_999"

        self.client.force_authenticate(user=self.admin)

        payload = {
            "topic": FAQTopicEnum.VISA,
            "language": "vi",
            "question": "Thu tuc xin visa tham than cho vo/chong la nguoi nuoc ngoai?",
            "answer": "Ho so gom: Don xin cap thi thuc, Giay dang ky ket hon hop phap hoa lanh su, Ho chieu con han it nhat 6 thang."
        }

        res = self.client.post(f'/api/admin/chatbot-reviews/{self.msg_a1.id}/create-faq/', payload, format='json')
        self.assertEqual(res.status_code, status.HTTP_201_CREATED)

        # Kiem tra FAQEntry duoc tao
        faq = FAQEntry.objects.filter(topic=FAQTopicEnum.VISA, language="vi").first()
        self.assertIsNotNone(faq)
        self.assertIn("Thu tuc xin visa tham than", faq.content)
        self.assertEqual(faq.created_by, self.admin)

        # Kiem tra index_faq_entry duoc goi
        mock_index.assert_called_once_with(faq)

        # Kiem tra tin nhan da duoc set needs_review=False
        self.msg_a1.refresh_from_db()
        self.assertFalse(self.msg_a1.needs_review)

    def test_09_review_stats_endpoint(self):
        """API /stats tra ve dung so lieu thong ke"""
        self.client.force_authenticate(user=self.admin)

        res = self.client.get('/api/admin/chatbot-reviews/stats/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['total_unresolved'], 2) # msg_a1 va msg_a3
        self.assertEqual(res.data['total_resolved'], 1)   # msg_a2
        self.assertEqual(res.data['total_messages'], 3)

    def test_10_legal_topic_classification_and_filter(self):
        """Phan loai dung nhan phap luat va loc theo legal_topic (visa hoac tam_tru)"""
        self.client.force_authenticate(user=self.admin)

        # 1. Kiem tra serializer tra ve dung legal_topic
        res = self.client.get('/api/admin/chatbot-reviews/')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        results = res.data['results']

        item_a1 = next((x for x in results if x['id'] == self.msg_a1.id), None)
        item_a3 = next((x for x in results if x['id'] == self.msg_a3.id), None)
        self.assertIsNotNone(item_a1)
        self.assertIsNotNone(item_a3)
        self.assertEqual(item_a1['legal_topic']['code'], 'visa')
        self.assertEqual(item_a3['legal_topic']['code'], 'tam_tru')

        # 2. Loc theo legal_topic=tam_tru
        res_tam_tru = self.client.get('/api/admin/chatbot-reviews/?legal_topic=tam_tru')
        self.assertEqual(res_tam_tru.status_code, status.HTTP_200_OK)
        tam_tru_ids = [x['id'] for x in res_tam_tru.data['results']]
        self.assertIn(self.msg_a3.id, tam_tru_ids)
        self.assertNotIn(self.msg_a1.id, tam_tru_ids)

        # 3. Loc theo legal_topic=visa
        res_visa = self.client.get('/api/admin/chatbot-reviews/?legal_topic=visa')
        self.assertEqual(res_visa.status_code, status.HTTP_200_OK)
        visa_ids = [x['id'] for x in res_visa.data['results']]
        self.assertIn(self.msg_a1.id, visa_ids)
        self.assertNotIn(self.msg_a3.id, visa_ids)

    def test_11_cleanup_chat_logs_command_retention(self):
        """Command cleanup_chat_logs xoa tin thong thuong cu hon 30 ngay nhung BAO LUU TUYET DOI tin can ra soat"""
        from datetime import timedelta
        from django.utils import timezone
        from django.core.management import call_command

        old_time = timezone.now() - timedelta(days=45)

        # Tao 1 tin thong thuong cu > 40 ngay
        old_regular_msg = ChatMessage.objects.create(
            conversation=self.conv1,
            role='assistant',
            content="Tin nhan thong thuong cu",
            needs_review=False
        )
        ChatMessage.objects.filter(id=old_regular_msg.id).update(created_at=old_time)

        # Tao 1 tin can ra soat cu > 40 ngay
        old_review_msg = ChatMessage.objects.create(
            conversation=self.conv1,
            role='assistant',
            content="Cau hoi phap luat chua co FAQ cu",
            needs_review=True
        )
        ChatMessage.objects.filter(id=old_review_msg.id).update(created_at=old_time)

        # Chay command don dep 30 ngay
        call_command('cleanup_chat_logs', days=30)

        # Kiem tra: tin thuong cu bi xoa
        self.assertFalse(ChatMessage.objects.filter(id=old_regular_msg.id).exists())

        # Kiem tra: tin phap luat can ra soat van DUOC BAO LUU TUYET DOI
        self.assertTrue(ChatMessage.objects.filter(id=old_review_msg.id).exists())

    def test_12_luat_doisong_and_service_routing(self):
        """Kiem tra phan loai chuan 3 cum: luat lai xe vao luat_doisong va thue nha o dau vao NHATHUE"""
        from apps.chatbot.services import fast_classify_intent

        # 1. Fast classify regex
        intent_driving = fast_classify_intent("Luật Việt Nam quy định như thế nào với người nước ngoài lái xe")
        self.assertEqual(intent_driving, 'FAQ_LUAT_DOISONG')

        intent_rent = fast_classify_intent("tôi không biết thuê nhà ở đâu")
        self.assertEqual(intent_rent, 'NHATHUE')

        # 2. Test serializer legal_topic for driving laws
        conv_driving = Conversation.objects.create(user=self.user, summary="Hoi ve luat lai xe")
        msg_u_drv = ChatMessage.objects.create(
            conversation=conv_driving,
            role='user',
            content="Quy dinh ve bang lai xe quoc te IDP khi lai xe tai Viet Nam nhu the nao?"
        )
        msg_a_drv = ChatMessage.objects.create(
            conversation=conv_driving,
            role='assistant',
            content="Fallback tra loi chua co du lieu",
            needs_review=True
        )

        self.client.force_authenticate(user=self.admin)
        res = self.client.get(f'/api/admin/chatbot-reviews/?legal_topic=luat_doisong')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        ids = [x['id'] for x in res.data['results']]
        self.assertIn(msg_a_drv.id, ids)

        item = next((x for x in res.data['results'] if x['id'] == msg_a_drv.id), None)
        self.assertIsNotNone(item)
        self.assertEqual(item['legal_topic']['code'], 'luat_doisong')
        self.assertEqual(item['legal_topic']['name'], 'Pháp luật & Đời sống')


