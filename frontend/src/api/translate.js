import apiClient from './client';

const CLIENT_CHUNK_SIZE = 25;

/**
 * Dịch hàng loạt văn bản động (bài viết cẩm nang, dịch vụ, đơn đặt, SOS...) sang ngôn ngữ đích.
 * Tự động chia nhỏ thành các chunk <= 25 chuỗi để tránh quá tải token / timeout.
 */
export async function translateBatch(texts, targetLang, preserveTerms = []) {
  const cleanLang = (targetLang || 'vi').split('-')[0].toLowerCase();
  if (!Array.isArray(texts) || texts.length === 0 || cleanLang === 'vi') {
    return texts || [];
  }

  const cleanPreserve = (preserveTerms || []).filter(Boolean);
  const results = [...texts];

  const chunks = [];
  for (let i = 0; i < texts.length; i += CLIENT_CHUNK_SIZE) {
    chunks.push({ start: i, items: texts.slice(i, i + CLIENT_CHUNK_SIZE) });
  }

  // Xử lý theo nhóm 2 chunk song song để tăng tốc nhưng không gây quá tải rate-limit
  for (let i = 0; i < chunks.length; i += 2) {
    const group = chunks.slice(i, i + 2);
    await Promise.all(
      group.map(async ({ start, items }) => {
        try {
          const res = await apiClient.post(
            '/api/v1/core/translate-batch/',
            {
              target_lang: cleanLang,
              texts: items,
              preserve_terms: cleanPreserve,
            },
            { timeout: 25000 }
          );
          if (Array.isArray(res?.data?.translations) && res.data.translations.length === items.length) {
            res.data.translations.forEach((val, idx) => {
              results[start + idx] = val || items[idx];
            });
          }
        } catch (err) {
          console.warn('[i18n] Batch translation fallback to original text:', err?.message || err);
        }
      })
    );
  }

  return results;
}
