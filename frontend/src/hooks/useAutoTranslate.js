import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { translateBatch } from '../api/translate';

const MEMORY_CACHE = new Map();

function getCacheKey(lang, text) {
  return `${lang}::${text}`;
}

function readSessionCache(key) {
  if (MEMORY_CACHE.has(key)) return MEMORY_CACHE.get(key);
  try {
    const val = sessionStorage.getItem(`vt_tr_${key}`);
    if (val) {
      MEMORY_CACHE.set(key, val);
      return val;
    }
  } catch {
    // Ignore storage quota errors
  }
  return null;
}

function writeSessionCache(key, value) {
  MEMORY_CACHE.set(key, value);
  try {
    sessionStorage.setItem(`vt_tr_${key}`, value);
  } catch {
    // Ignore storage quota errors
  }
}

/**
 * Hook tự động dịch danh sách văn bản động từ Database theo ngôn ngữ hiện tại.
 * Giữ nguyên tên địa danh & tên nhà cung cấp thông qua preserveTerms.
 */
export function useAutoTranslate(texts = [], preserveTerms = []) {
  const { i18n } = useTranslation();
  const targetLang = (i18n.language || 'vi').split('-')[0].toLowerCase();
  const [translatedMap, setTranslatedMap] = useState({});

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
  }, [JSON.stringify(texts)]);

  const cleanPreserve = useMemo(
    () => Array.from(new Set((preserveTerms || []).filter((p) => typeof p === 'string' && p.trim()))),
    [JSON.stringify(preserveTerms)]
  );

  useEffect(() => {
    if (targetLang === 'vi' || uniqueTexts.length === 0) {
      setTranslatedMap({});
      return undefined;
    }

    let isMounted = true;
    const initialMap = {};
    const missing = [];

    for (const txt of uniqueTexts) {
      const cached = readSessionCache(getCacheKey(targetLang, txt));
      if (cached) {
        initialMap[txt] = cached;
      } else {
        missing.push(txt);
      }
    }

    setTranslatedMap(initialMap);

    if (missing.length === 0) return undefined;

    translateBatch(missing, targetLang, cleanPreserve).then((results) => {
      if (!isMounted || !Array.isArray(results)) return;
      const nextMap = { ...initialMap };
      missing.forEach((orig, idx) => {
        const val = results[idx] || orig;
        nextMap[orig] = val;
        if (val !== orig) {
          writeSessionCache(getCacheKey(targetLang, orig), val);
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

  return { tr, targetLang };
}
