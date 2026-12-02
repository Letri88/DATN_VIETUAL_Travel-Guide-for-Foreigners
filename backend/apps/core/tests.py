from unittest.mock import MagicMock, patch
from django.core.cache import cache
from django.test import override_settings
from rest_framework import status
from rest_framework.test import APITestCase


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
    @patch('apps.core.views.requests.post')
    def test_translate_and_cache_preserves_terms(self, mock_post):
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

        # Second call should hit cache without calling Gemini again
        res2 = self.client.post(self.url, payload, format='json')
        self.assertEqual(res2.status_code, status.HTTP_200_OK)
        self.assertEqual(res2.data['translations'], ['Explore Đà Nẵng with VietTravel'])
        self.assertEqual(mock_post.call_count, 1)
