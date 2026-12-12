from unittest.mock import MagicMock, patch
from django.core.cache import cache
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase

from apps.core.models import TranslationEntry


class TranslateBatchViewTests(APITestCase):
    def setUp(self):
        cache.clear()
        self.url = '/api/v1/core/translate-batch/'

    def test_vietnamese_target_returns_original_texts(self):
        res = self.client.post(
            self.url,
            {
                'target_lang': 'vi',
                'texts': ['Tour khám phá Đà Nẵng'],
                'preserve_terms': ['Đà Nẵng'],
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['translations'], ['Tour khám phá Đà Nẵng'])

    def test_invalid_language_returns_400(self):
        res = self.client.post(
            self.url,
            {'target_lang': 'fr', 'texts': ['Xin chào']},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_400_BAD_REQUEST)

    @override_settings(GEMINI_API_KEY='test-key')
    @patch('apps.core.services.translator.requests.post')
    def test_translate_and_persist_in_db_and_cache(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            'candidates': [{
                'content': {
                    'parts': [{
                        'text': '["Explore Đà Nẵng with VietTravel"]'
                    }]
                }
            }]
        }
        mock_post.return_value = mock_resp

        payload = {
            'target_lang': 'en',
            'texts': ['Khám phá Đà Nẵng cùng VietTravel'],
            'preserve_terms': ['Đà Nẵng', 'VietTravel'],
        }
        res1 = self.client.post(self.url, payload, format='json')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data['translations'], ['Explore Đà Nẵng with VietTravel'])
        self.assertEqual(mock_post.call_count, 1)
        self.assertEqual(TranslationEntry.objects.count(), 1)

        # Clear RAM cache -> second call must read from DB TranslationEntry without calling API
        cache.clear()
        res2 = self.client.post(self.url, payload, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data['translations'], ['Explore Đà Nẵng with VietTravel'])
        self.assertEqual(mock_post.call_count, 1)

    @override_settings(GEMINI_API_KEY='test-key')
    @patch('apps.core.services.translator.requests.post')
    def test_large_batch_splits_into_sub_batches(self, mock_post):
        def fake_post(url, json=None, timeout=15, **kwargs):
            prompt_text = json['contents'][0]['parts'][0]['text']
            arr_start = prompt_text.rfind('[')
            items = __import__('json').loads(prompt_text[arr_start:])
            translated = [f'EN: {item}' for item in items]
            resp = MagicMock()
            resp.status_code = 200
            resp.json.return_value = {
                'candidates': [{'content': {'parts': [{'text': __import__('json').dumps(translated)}]}}]
            }
            return resp

        mock_post.side_effect = fake_post
        texts = [f'Đoạn văn số {i}' for i in range(55)]
        res = self.client.post(self.url, {'target_lang': 'en', 'texts': texts}, format='json')
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(len(res.data['translations']), 55)
        self.assertEqual(res.data['translations'][0], 'EN: Đoạn văn số 0')
        self.assertEqual(res.data['translations'][54], 'EN: Đoạn văn số 54')
        # 55 items with sub-batch size 20 -> 3 parallel calls
        self.assertEqual(mock_post.call_count, 3)

    @override_settings(GEMINI_API_KEY='', GROQ_API_KEY='groq-test-key')
    @patch('apps.core.services.translator.requests.post')
    def test_fallback_to_groq_when_gemini_unavailable(self, mock_post):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = {
            'choices': [{'message': {'content': '["Emergency hotline in Vietnam"]'}}]
        }
        mock_post.return_value = mock_resp

        res = self.client.post(
            self.url,
            {'target_lang': 'en', 'texts': ['Đường dây nóng khẩn cấp tại Việt Nam']},
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['translations'], ['Emergency hotline in Vietnam'])
        self.assertEqual(mock_post.call_count, 1)

    @override_settings(GEMINI_API_KEY='', GROQ_API_KEY='')
    @patch('apps.core.services.translator.requests.get')
    def test_fallback_to_google_free_when_llms_unavailable(self, mock_get):
        mock_resp = MagicMock()
        mock_resp.status_code = 200
        mock_resp.json.return_value = [
            [['Visa guide for expats in __VTKEEP0__', 'Hướng dẫn Visa cho người nước ngoài tại __VTKEEP0__']]
        ]
        mock_get.return_value = mock_resp

        res = self.client.post(
            self.url,
            {
                'target_lang': 'en',
                'texts': ['Hướng dẫn Visa cho người nước ngoài tại Đà Nẵng'],
                'preserve_terms': ['Đà Nẵng'],
            },
            format='json',
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        self.assertEqual(res.data['translations'], ['Visa guide for expats in Đà Nẵng'])
        self.assertEqual(mock_get.call_count, 1)
        entry = TranslationEntry.objects.get()
        self.assertEqual(entry.provider, 'google_free')

    @override_settings(GEMINI_API_KEY='bad-key', GROQ_API_KEY='')
    @patch('apps.core.services.translator.requests.get')
    @patch('apps.core.services.translator.requests.post')
    def test_circuit_breaker_skips_failed_gemini_on_next_request(self, mock_post, mock_get):
        bad_resp = MagicMock()
        bad_resp.status_code = 403
        mock_post.return_value = bad_resp

        google_resp = MagicMock()
        google_resp.status_code = 200
        google_resp.json.return_value = [[['Translated text 1', 'Văn bản 1']]]
        mock_get.return_value = google_resp

        res1 = self.client.post(self.url, {'target_lang': 'en', 'texts': ['Văn bản 1']}, format='json')
        self.assertEqual(res1.status_code, status.HTTP_200_OK)
        self.assertEqual(res1.data['translations'], ['Translated text 1'])
        self.assertEqual(mock_post.call_count, 1)

        # Second request with new text must skip Gemini immediately due to circuit-breaker
        google_resp.json.return_value = [[['Translated text 2', 'Văn bản 2']]]
        res2 = self.client.post(self.url, {'target_lang': 'en', 'texts': ['Văn bản 2']}, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data['translations'], ['Translated text 2'])
        self.assertEqual(mock_post.call_count, 1)
