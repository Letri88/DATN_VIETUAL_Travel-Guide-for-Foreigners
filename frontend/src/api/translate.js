import apiClient from './client';

/**
 * Dịch hàng loạt văn bản động (tiêu đề, mô tả dịch vụ...) sang ngôn ngữ đích,
 * giữ nguyên tên địa danh và tên nhà cung cấp.
 */
export async function translateBatch(texts, targetLang, preserveTerms = []) {
  const cleanLang = (targetLang || 'vi').split('-')[0].toLowerCase();
  if (!Array.isArray(texts) || texts.length === 0 || cleanLang === 'vi') {
    return texts || [];
  }

  try {
    const res = await apiClient.post('/api/v1/core/translate-batch/', {
      target_lang: cleanLang,
      texts,
      preserve_terms: preserveTerms.filter(Boolean),
    });
    if (Array.isArray(res?.data?.translations) && res.data.translations.length === texts.length) {
      return res.data.translations;
    }
  } catch (err) {
    console.warn('[i18n] Batch translation fallback to original text:', err?.message || err);
  }
  return texts;
}
