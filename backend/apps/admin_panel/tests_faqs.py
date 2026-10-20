"""
Unit tests cho Chức năng #24: Quản lý nguồn FAQ cho RAG.
- Phân quyền IsAdmin
- CRUD FAQ (GET list, POST create, GET detail, PUT/PATCH update, DELETE)
- Tự động đồng bộ Vector DB Chroma khi thêm, sửa, xóa
- Endpoint POST /api/admin/faqs/sync-chroma/
"""
from django.test import TestCase
from rest_framework.test import APIClient
from rest_framework import status
from rest_framework_simplejwt.tokens import RefreshToken

from apps.users.models import User, UserRole
from apps.chatbot.models import FAQEntry, FAQTopicEnum
from apps.chatbot.rag import get_chroma_collection


class AdminFAQTestCase(TestCase):
    """Bộ test suite toàn diện cho Quản lý FAQ RAG."""

    @classmethod
    def setUpTestData(cls):
        # 1. Tạo tài khoản Admin
        cls.admin_user = User.objects.create_user(
            username='faq_admin',
            email='faq_admin@vietual.com',
            password='Password123!',
            role=UserRole.ADMIN,
            is_active=True
        )

        # 2. Tạo tài khoản Foreigner (user thường)
        cls.foreigner_user = User.objects.create_user(
            username='faq_foreigner',
            email='faq_foreigner@vietual.com',
            password='Password123!',
            role=UserRole.FOREIGNER,
            is_active=True
        )

    def setUp(self):
        self.client = APIClient()
        self._auth_as(self.admin_user)

    def _auth_as(self, user):
        token = RefreshToken.for_user(user).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f'Bearer {token}')

    # -------------------------------------------------------------------------
    # TEST 1: KIỂM TRA PHÂN QUYỀN (PERMISSION CHECKS)
    # -------------------------------------------------------------------------
    def test_01_faq_endpoints_permission_check(self):
        """Chưa đăng nhập -> 401; User thường (không phải admin) -> 403."""
        # 1. Chưa đăng nhập -> 401
        self.client.credentials()  # Xóa token
        resp = self.client.get('/api/admin/faqs/')
        self.assertEqual(resp.status_code, status.HTTP_401_UNAUTHORIZED)

        # 2. User thường (Foreigner) -> 403
        self._auth_as(self.foreigner_user)
        resp = self.client.get('/api/admin/faqs/')
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

        resp_post = self.client.post('/api/admin/faqs/', {
            'topic': 'visa',
            'language': 'vi',
            'content': 'Nội dung test thử nghiệm không được phép.'
        })
        self.assertEqual(resp_post.status_code, status.HTTP_403_FORBIDDEN)

    # -------------------------------------------------------------------------
    # TEST 2: TẠO MỚI FAQ VÀ TỰ ĐỘNG LƯU VECTOR DB CHROMA
    # -------------------------------------------------------------------------
    def test_02_create_faq_and_auto_embed_to_chroma(self):
        """Tạo FAQ mới thành công 201, tự động gán embedding_id và lưu vector vào Chroma."""
        payload = {
            'topic': 'visa',
            'language': 'vi',
            'content': 'Thủ tục cấp thị thực E-visa 90 ngày cho người nước ngoài cần hộ chiếu hợp lệ 6 tháng.'
        }
        resp = self.client.post('/api/admin/faqs/', payload, format='json')
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertEqual(resp.data['status'], 'success')
        faq_data = resp.data['data']

        faq_id = faq_data['id']
        self.assertTrue(faq_data['embedding_id'])
        self.assertEqual(faq_data['created_by'], self.admin_user.id)

        # Kiểm tra CSDL
        faq_obj = FAQEntry.objects.get(id=faq_id)
        self.assertEqual(faq_obj.embedding_id, str(faq_id))

        # Kiểm tra trong Chroma Collection
        collection = get_chroma_collection()
        chroma_res = collection.get(ids=[str(faq_id)])
        self.assertEqual(len(chroma_res['ids']), 1)
        self.assertEqual(chroma_res['ids'][0], str(faq_id))
        self.assertIn("E-visa 90 ngày", chroma_res['documents'][0])

    # -------------------------------------------------------------------------
    # TEST 3: VALIDATION DỮ LIỆU ĐẦU VÀO KHI TẠO FAQ
    # -------------------------------------------------------------------------
    def test_03_create_faq_validation_errors(self):
        """Kiểm tra báo lỗi khi dữ liệu không hợp lệ (nội dung quá ngắn, sai topic/ngôn ngữ)."""
        # Nội dung dưới 10 ký tự
        resp = self.client.post('/api/admin/faqs/', {
            'topic': 'visa',
            'language': 'vi',
            'content': 'Ngắn'
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

        # Ngôn ngữ không hỗ trợ
        resp = self.client.post('/api/admin/faqs/', {
            'topic': 'visa',
            'language': 'invalid_lang',
            'content': 'Nội dung hợp lệ đủ dài nhưng ngôn ngữ sai.'
        }, format='json')
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    # -------------------------------------------------------------------------
    # TEST 4: LẤY DANH SÁCH VÀ BỘ LỌC FAQ (TOPIC, LANGUAGE, SEARCH)
    # -------------------------------------------------------------------------
    def test_04_list_faqs_with_filters_and_search(self):
        """Lọc danh sách FAQ theo chủ đề, ngôn ngữ và tìm kiếm nội dung."""
        FAQEntry.objects.create(
            topic=FAQTopicEnum.VISA,
            language='en',
            content='How to apply for Vietnam Tourist E-visa online.',
            created_by=self.admin_user
        )
        FAQEntry.objects.create(
            topic=FAQTopicEnum.TAM_TRU,
            language='vi',
            content='Quy định khai báo tạm trú cho người nước ngoài tại công an xã phường.',
            created_by=self.admin_user
        )

        # 1. Lấy tất cả
        resp_all = self.client.get('/api/admin/faqs/')
        self.assertEqual(resp_all.status_code, status.HTTP_200_OK)
        self.assertGreaterEqual(resp_all.data['total'], 2)

        # 2. Lọc theo topic=tam_tru
        resp_topic = self.client.get('/api/admin/faqs/?topic=tam_tru')
        self.assertEqual(resp_topic.status_code, status.HTTP_200_OK)
        for item in resp_topic.data['data']:
            self.assertEqual(item['topic'], 'tam_tru')

        # 3. Lọc theo language=en
        resp_lang = self.client.get('/api/admin/faqs/?language=en')
        self.assertEqual(resp_lang.status_code, status.HTTP_200_OK)
        for item in resp_lang.data['data']:
            self.assertEqual(item['language'], 'en')

        # 4. Tìm kiếm từ khóa 'E-visa'
        resp_search = self.client.get('/api/admin/faqs/?search=E-visa')
        self.assertEqual(resp_search.status_code, status.HTTP_200_OK)
        self.assertTrue(any('E-visa' in item['content'] for item in resp_search.data['data']))

    # -------------------------------------------------------------------------
    # TEST 5: CẬP NHẬT FAQ VÀ TỰ ĐỘNG RE-EMBED CHROMA
    # -------------------------------------------------------------------------
    def test_05_update_faq_and_auto_reembed(self):
        """Cập nhật FAQ (PUT/PATCH), nội dung mới được cập nhật ngay trong Chroma DB."""
        faq = FAQEntry.objects.create(
            topic=FAQTopicEnum.VISA,
            language='vi',
            content='Nội dung ban đầu về lệ phí visa 25 USD.',
            created_by=self.admin_user
        )

        update_payload = {
            'topic': 'visa',
            'language': 'vi',
            'content': 'Nội dung cập nhật mới: Lệ phí visa điện tử là 50 USD cho loại nhập cảnh nhiều lần.'
        }
        resp = self.client.put(f'/api/admin/faqs/{faq.id}/', update_payload, format='json')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)

        # Kiểm tra nội dung mới trong Chroma DB
        collection = get_chroma_collection()
        chroma_res = collection.get(ids=[str(faq.id)])
        self.assertEqual(len(chroma_res['ids']), 1)
        self.assertIn("50 USD", chroma_res['documents'][0])
        self.assertNotIn("25 USD", chroma_res['documents'][0])

    # -------------------------------------------------------------------------
    # TEST 6: XÓA FAQ VÀ TỰ ĐỘNG GỠ KHỎI CHROMA DB
    # -------------------------------------------------------------------------
    def test_06_delete_faq_and_auto_remove_from_chroma(self):
        """Xóa FAQ 200 OK, bản ghi bị xóa khỏi PostgreSQL và vector bị xóa khỏi Chroma."""
        faq = FAQEntry.objects.create(
            topic=FAQTopicEnum.TAM_TRU,
            language='vi',
            content='Tài liệu tạm trú tạm thời để kiểm thử xóa.',
            created_by=self.admin_user
        )
        faq_id = faq.id

        # Kiểm tra trước khi xóa: vector đã có trong Chroma
        collection = get_chroma_collection()
        self.assertEqual(len(collection.get(ids=[str(faq_id)])['ids']), 1)

        # Thực hiện DELETE API
        resp_del = self.client.delete(f'/api/admin/faqs/{faq_id}/')
        self.assertEqual(resp_del.status_code, status.HTTP_200_OK)

        # Kiểm tra PostgreSQL đã xóa
        self.assertFalse(FAQEntry.objects.filter(id=faq_id).exists())

        # Kiểm tra Chroma DB đã gỡ bỏ vector
        chroma_after = collection.get(ids=[str(faq_id)])
        self.assertEqual(len(chroma_after['ids']), 0)

    # -------------------------------------------------------------------------
    # TEST 7: ENDPOINT ĐỒNG BỘ TOÀN BỘ CHROMA DB
    # -------------------------------------------------------------------------
    def test_07_sync_chroma_faqs_endpoint(self):
        """POST /api/admin/faqs/sync-chroma/ đồng bộ toàn bộ bảng FAQEntry vào Chroma."""
        resp = self.client.post('/api/admin/faqs/sync-chroma/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['status'], 'success')
        self.assertIn('synced_count', resp.data)

    # -------------------------------------------------------------------------
    # TEST 8: PHÂN TRANG VÀ TRƯỜNG IS_SYNCED
    # -------------------------------------------------------------------------
    def test_08_pagination_and_is_synced(self):
        """Kiểm tra phân trang linh hoạt và trường is_synced phản ánh vector status."""
        for i in range(5):
            FAQEntry.objects.create(
                topic=FAQTopicEnum.VISA,
                language='vi',
                content=f'Nội dung kiểm tra phân trang câu số {i+1} đủ dài 10 ký tự.',
                created_by=self.admin_user
            )

        resp = self.client.get('/api/admin/faqs/?page=1&page_size=3')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn('pagination', resp.data)
        self.assertEqual(resp.data['pagination']['page'], 1)
        self.assertEqual(resp.data['pagination']['page_size'], 3)
        self.assertLessEqual(len(resp.data['data']), 3)

        # Kiểm tra trường is_synced có trong serializer
        first_item = resp.data['data'][0]
        self.assertIn('is_synced', first_item)
        self.assertIsInstance(first_item['is_synced'], bool)

    # -------------------------------------------------------------------------
    # TEST 9: ENDPOINT ĐỒNG BỘ ĐƠN LẺ TỪNG BẢN GHI FAQ
    # -------------------------------------------------------------------------
    def test_09_single_sync_faq_endpoint(self):
        """POST /api/admin/faqs/<pk>/sync/ đồng bộ vector cho riêng 1 bản ghi."""
        faq = FAQEntry.objects.create(
            topic=FAQTopicEnum.TAM_TRU,
            language='vi',
            content='Nội dung kiểm thử đồng bộ đơn lẻ cho một câu FAQ.',
            created_by=self.admin_user
        )

        resp = self.client.post(f'/api/admin/faqs/{faq.id}/sync/')
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data['status'], 'success')
        self.assertTrue(resp.data['data']['is_synced'])
