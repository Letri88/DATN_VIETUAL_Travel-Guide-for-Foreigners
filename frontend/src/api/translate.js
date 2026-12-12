import apiClient from './client';

const FIRST_CHUNK_SIZE = 6;
const CLIENT_CHUNK_SIZE = 20;
const PARALLEL_CONCURRENCY = 3;
const MICRO_BATCH_DELAY_MS = 25;

// Khử trùng lặp các chuỗi đang được dịch dở (in-flight) theo key `${lang}::${text}`
const IN_FLIGHT_PROMISES = new Map();

// Micro-batcher toàn cục gom các request rời rạc (VD nhiều ArticleCard cùng mount) trong 25ms
const PENDING_QUEUES = new Map();

async function fetchSingleChunk(items, cleanLang, cleanPreserve) {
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
      return res.data.translations.map((val, idx) => val || items[idx]);
    }
  } catch (err) {
    console.warn('[i18n] Batch translation fallback to original text:', err?.message || err);
  }
  return [...items];
}

function enqueueSmallRequest(items, cleanLang, cleanPreserve) {
  const preserveSig = [...cleanPreserve].sort().join('|');
  const queueKey = `${cleanLang}::${preserveSig}`;

  return new Promise((resolve) => {
    let bucket = PENDING_QUEUES.get(queueKey);
    if (!bucket) {
      bucket = {
        lang: cleanLang,
        preserve: cleanPreserve,
        entries: [],
        timer: null,
      };
      PENDING_QUEUES.set(queueKey, bucket);
    }

    bucket.entries.push({ items, resolve });

    if (!bucket.timer) {
      bucket.timer = setTimeout(async () => {
        PENDING_QUEUES.delete(queueKey);
        const allUnique = [];
        const seen = new Set();
        for (const entry of bucket.entries) {
          for (const txt of entry.items) {
            if (!seen.has(txt)) {
              seen.add(txt);
              allUnique.push(txt);
            }
          }
        }

        const translatedMap = new Map();
        const chunks = [];
        for (let i = 0; i < allUnique.length; i += CLIENT_CHUNK_SIZE) {
          chunks.push(allUnique.slice(i, i + CLIENT_CHUNK_SIZE));
        }

        for (let i = 0; i < chunks.length; i += PARALLEL_CONCURRENCY) {
          const group = chunks.slice(i, i + PARALLEL_CONCURRENCY);
          const groupResults = await Promise.all(
            group.map((chunk) => fetchSingleChunk(chunk, bucket.lang, bucket.preserve))
          );
          group.forEach((chunk, gIdx) => {
            const trs = groupResults[gIdx];
            chunk.forEach((orig, idx) => {
              translatedMap.set(orig, trs[idx] || orig);
            });
          });
        }

        for (const entry of bucket.entries) {
          entry.resolve(entry.items.map((txt) => translatedMap.get(txt) || txt));
        }
      }, MICRO_BATCH_DELAY_MS);
    }
  });
}

/**
 * Dịch hàng loạt văn bản động (bài viết cẩm nang, dịch vụ, đơn đặt, SOS...) sang ngôn ngữ đích.
 * - Ưu tiên 6 chuỗi đầu (tiêu đề, tóm tắt, mở đầu) hiển thị tức thì qua callback `onPartial`.
 * - Gom micro-batch 25ms cho các request nhỏ từ nhiều card rời rạc.
 * - Khử trùng lặp chuỗi đang dịch dở (in-flight deduplication).
 */
export async function translateBatch(texts, targetLang, preserveTerms = [], onPartial = null) {
  const cleanLang = (targetLang || 'vi').split('-')[0].toLowerCase();
  if (!Array.isArray(texts) || texts.length === 0 || cleanLang === 'vi') {
    return texts || [];
  }

  const cleanPreserve = (preserveTerms || []).filter(Boolean);
  const results = [...texts];

  // Tách các chuỗi đang bay (in-flight) và chuỗi cần gửi mới
  const waitingInFlight = [];
  const toFetch = [];
  const toFetchIndices = [];

  texts.forEach((txt, idx) => {
    const key = `${cleanLang}::${txt}`;
    if (IN_FLIGHT_PROMISES.has(key)) {
      waitingInFlight.push({ idx, txt, promise: IN_FLIGHT_PROMISES.get(key) });
    } else {
      toFetch.push(txt);
      toFetchIndices.push(idx);
    }
  });

  // Nếu có chuỗi đang dịch dở từ component khác, tái sử dụng kết quả
  const inFlightPromise =
    waitingInFlight.length > 0
      ? Promise.all(
          waitingInFlight.map(async ({ idx, txt, promise }) => {
            const val = await promise;
            results[idx] = val || txt;
            if (onPartial && val && val !== txt) {
              onPartial({ [txt]: val });
            }
          })
        )
      : Promise.resolve();

  if (toFetch.length === 0) {
    await inFlightPromise;
    return results;
  }

  // Request nhỏ (<= 10 chuỗi, ví dụ các ArticleCard): đi qua Global Micro-Batcher để gom 1 HTTP call
  if (toFetch.length <= 10) {
    const resolvers = new Map();
    toFetch.forEach((txt) => {
      const key = `${cleanLang}::${txt}`;
      let resFn;
      const p = new Promise((r) => {
        resFn = r;
      });
      IN_FLIGHT_PROMISES.set(key, p);
      resolvers.set(txt, { key, resFn });
    });

    try {
      const translated = await enqueueSmallRequest(toFetch, cleanLang, cleanPreserve);
      const partialMap = {};
      translated.forEach((val, i) => {
        const orig = toFetch[i];
        const finalVal = val || orig;
        results[toFetchIndices[i]] = finalVal;
        partialMap[orig] = finalVal;
        const entry = resolvers.get(orig);
        if (entry) {
          entry.resFn(finalVal);
          IN_FLIGHT_PROMISES.delete(entry.key);
        }
      });
      if (onPartial) onPartial(partialMap);
    } catch {
      resolvers.forEach((entry, orig) => {
        entry.resFn(orig);
        IN_FLIGHT_PROMISES.delete(entry.key);
      });
    }

    await inFlightPromise;
    return results;
  }

  // Request lớn (bài viết Cẩm nang, Chi tiết Dịch vụ):
  // Chunk 1 nhỏ (6 chuỗi đầu: tiêu đề/tóm tắt/mở đầu) để cập nhật UI siêu nhanh, các chunk sau chạy song song 3 luồng.
  const chunks = [];
  chunks.push({
    indices: toFetchIndices.slice(0, FIRST_CHUNK_SIZE),
    items: toFetch.slice(0, FIRST_CHUNK_SIZE),
  });
  for (let i = FIRST_CHUNK_SIZE; i < toFetch.length; i += CLIENT_CHUNK_SIZE) {
    chunks.push({
      indices: toFetchIndices.slice(i, i + CLIENT_CHUNK_SIZE),
      items: toFetch.slice(i, i + CLIENT_CHUNK_SIZE),
    });
  }

  const resolvers = new Map();
  toFetch.forEach((txt) => {
    const key = `${cleanLang}::${txt}`;
    let resFn;
    const p = new Promise((r) => {
      resFn = r;
    });
    IN_FLIGHT_PROMISES.set(key, p);
    resolvers.set(txt, { key, resFn });
  });

  const runChunk = async ({ indices, items }) => {
    const translated = await fetchSingleChunk(items, cleanLang, cleanPreserve);
    const partialMap = {};
    translated.forEach((val, idx) => {
      const orig = items[idx];
      const finalVal = val || orig;
      results[indices[idx]] = finalVal;
      partialMap[orig] = finalVal;
      const entry = resolvers.get(orig);
      if (entry) {
        entry.resFn(finalVal);
        IN_FLIGHT_PROMISES.delete(entry.key);
      }
    });
    if (onPartial) onPartial(partialMap);
  };

  try {
    // Bắn đồng thời Chunk 1 (nhỏ, về rất nhanh) cùng nhóm đầu tiên để giảm tối đa tổng thời gian chờ
    for (let i = 0; i < chunks.length; i += PARALLEL_CONCURRENCY) {
      const group = chunks.slice(i, i + PARALLEL_CONCURRENCY);
      await Promise.all(group.map(runChunk));
    }
  } finally {
    resolvers.forEach((entry, orig) => {
      entry.resFn(orig);
      IN_FLIGHT_PROMISES.delete(entry.key);
    });
  }

  await inFlightPromise;
  return results;
}
