import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { translateBatch } from '../api/translate';

const MEMORY_CACHE = new Map();
const STORAGE_PREFIX = 'vt_tr_v2_';
const MAX_LOCAL_CACHE_KEYS = 450;

function getCacheKey(lang, text) {
  return `${lang}::${text}`;
}

function readPersistentCache(key) {
  if (MEMORY_CACHE.has(key)) return MEMORY_CACHE.get(key);
  try {
    const val = localStorage.getItem(`${STORAGE_PREFIX}${key}`);
    if (val) {
      MEMORY_CACHE.set(key, val);
      return val;
    }
  } catch {
    // Ignore storage quota / privacy mode errors
  }
  return null;
}

function writePersistentCache(key, value) {
  MEMORY_CACHE.set(key, value);
  try {
    if (localStorage.length > MAX_LOCAL_CACHE_KEYS) {
      let removed = 0;
      for (let i = localStorage.length - 1; i >= 0 && removed < 100; i -= 1) {
        const k = localStorage.key(i);
        if (k && k.startsWith(STORAGE_PREFIX)) {
          localStorage.removeItem(k);
          removed += 1;
        }
      }
    }
    localStorage.setItem(`${STORAGE_PREFIX}${key}`, value);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Tách văn bản dài (như nội dung bài viết Cẩm nang) thành các đoạn không rỗng để dịch chính xác
 * mà vẫn giữ nguyên cấu trúc xuống dòng khi ghép lại.
 */
export function splitTextParagraphs(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  return text
    .split(/\n+/)
    .map((line) => line.trim())
    .filter(Boolean);
}

/**
 * Hook tự động dịch danh sách văn bản động từ Database theo ngôn ngữ hiện tại.
 * Hỗ trợ cache bền vững trên localStorage + giữ nguyên tên địa danh & thương hiệu qua preserveTerms.
 */
export function useAutoTranslate(texts = [], preserveTerms = []) {
  const { i18n } = useTranslation();
  const targetLang = (i18n.language || 'vi').split('-')[0].toLowerCase();
  const [translatedMap, setTranslatedMap] = useState({});

  const textsKey = JSON.stringify(texts);
  const preserveKey = JSON.stringify(preserveTerms);

  const uniqueTexts = useMemo(() => {
    const seen = new Set();
    const list = [];
    for (const item of texts) {
      if (typeof item === 'string' && item.trim() && !seen.has(item)) {
        seen.add(item);
        list.push(item);
      }
    }
    return list;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [textsKey]);

  const cleanPreserve = useMemo(
    () => Array.from(new Set((preserveTerms || []).filter((p) => typeof p === 'string' && p.trim()))),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [preserveKey]
  );

  useEffect(() => {
    let isMounted = true;

    if (targetLang === 'vi' || uniqueTexts.length === 0) {
      Promise.resolve().then(() => {
        if (isMounted) setTranslatedMap({});
      });
      return () => {
        isMounted = false;
      };
    }

    const initialMap = {};
    const missing = [];

    for (const txt of uniqueTexts) {
      const cached = readPersistentCache(getCacheKey(targetLang, txt));
      if (cached) {
        initialMap[txt] = cached;
      } else {
        missing.push(txt);
      }
    }

    Promise.resolve().then(() => {
      if (isMounted) setTranslatedMap(initialMap);
    });

    if (missing.length === 0) {
      return () => {
        isMounted = false;
      };
    }

    translateBatch(missing, targetLang, cleanPreserve).then((results) => {
      if (!isMounted || !Array.isArray(results)) return;
      const nextMap = { ...initialMap };
      missing.forEach((orig, idx) => {
        const val = results[idx] || orig;
        nextMap[orig] = val;
        if (val !== orig) {
          writePersistentCache(getCacheKey(targetLang, orig), val);
        }
      });
      setTranslatedMap(nextMap);
    });

    return () => {
      isMounted = false;
    };
  }, [targetLang, uniqueTexts, cleanPreserve]);

  const tr = (text) => {
    if (!text || targetLang === 'vi') return text;
    return translatedMap[text] || text;
  };

  /**
   * Dịch một đoạn văn bản dài có chứa nhiều dòng (\n) bằng cách ghép lại từng dòng đã dịch.
   */
  const trLong = (text) => {
    if (!text || targetLang === 'vi') return text;
    if (translatedMap[text]) return translatedMap[text];
    return text
      .split('\n')
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        return translatedMap[trimmed] || line;
      })
      .join('\n');
  };

  return { tr, trLong, targetLang };
}
