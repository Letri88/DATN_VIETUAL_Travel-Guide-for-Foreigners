import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { translateBatch } from '../api/translate';

const BUNDLE_STORAGE_PREFIX = 'vt_tr_bundle_v4_';
const MAX_ENTRIES_PER_LANG = 2000;
const MAX_PARAGRAPH_CHARS = 700;

// Map<lang, Map<origText, translatedText>>
const LANG_BUNDLES = new Map();
const FLUSH_TIMERS = new Map();

function loadLangBundle(lang) {
  if (LANG_BUNDLES.has(lang)) return LANG_BUNDLES.get(lang);
  const map = new Map();
  try {
    const raw = localStorage.getItem(`${BUNDLE_STORAGE_PREFIX}${lang}`);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        Object.entries(parsed).forEach(([k, v]) => {
          if (typeof v === 'string' && v) map.set(k, v);
        });
      }
    }
  } catch {
    // Ignore storage / JSON errors
  }
  LANG_BUNDLES.set(lang, map);
  return map;
}

function scheduleFlushBundle(lang) {
  if (FLUSH_TIMERS.has(lang)) return;
  const timer = setTimeout(() => {
    FLUSH_TIMERS.delete(lang);
    const map = LANG_BUNDLES.get(lang);
    if (!map) return;
    try {
      // Giữ tối đa MAX_ENTRIES_PER_LANG mục mới nhất
      while (map.size > MAX_ENTRIES_PER_LANG) {
        const oldestKey = map.keys().next().value;
        map.delete(oldestKey);
      }
      const obj = Object.fromEntries(map.entries());
      localStorage.setItem(`${BUNDLE_STORAGE_PREFIX}${lang}`, JSON.stringify(obj));
    } catch {
      // Nếu đầy quota localStorage, cắt bớt một nửa rồi lưu lại
      try {
        const entries = Array.from(map.entries()).slice(-Math.floor(MAX_ENTRIES_PER_LANG / 2));
        LANG_BUNDLES.set(lang, new Map(entries));
        localStorage.setItem(`${BUNDLE_STORAGE_PREFIX}${lang}`, JSON.stringify(Object.fromEntries(entries)));
      } catch {
        // Ignore
      }
    }
  }, 300);
  FLUSH_TIMERS.set(lang, timer);
}

function readCached(lang, text) {
  const bundle = loadLangBundle(lang);
  return bundle.get(text) || null;
}

function writeCached(lang, text, value) {
  const bundle = loadLangBundle(lang);
  // Refresh insertion order (LRU)
  if (bundle.has(text)) bundle.delete(text);
  bundle.set(text, value);
  scheduleFlushBundle(lang);
}

function splitLongLine(line) {
  const trimmed = line.trim();
  if (!trimmed) return [];
  if (trimmed.length <= MAX_PARAGRAPH_CHARS) return [trimmed];

  const sentences = trimmed.split(/(?<=[.!?。！？])\s+/);
  const chunks = [];
  let current = '';
  for (const sentence of sentences) {
    if (!sentence) continue;
    if (current && current.length + sentence.length + 1 > MAX_PARAGRAPH_CHARS) {
      chunks.push(current.trim());
      current = sentence;
    } else {
      current = current ? `${current} ${sentence}` : sentence;
    }
  }
  if (current.trim()) chunks.push(current.trim());
  return chunks.length ? chunks : [trimmed];
}

/**
 * Tách văn bản dài (như nội dung bài viết Cẩm nang, mô tả dịch vụ) thành các đoạn <= 700 ký tự
 * để dịch chính xác ở mọi tầng engine mà vẫn giữ nguyên cấu trúc xuống dòng khi ghép lại.
 */
export function splitTextParagraphs(text) {
  if (typeof text !== 'string' || !text.trim()) return [];
  return text
    .split(/\n+/)
    .flatMap((line) => splitLongLine(line))
    .filter(Boolean);
}

/**
 * Hook tự động dịch danh sách văn bản động từ Database theo ngôn ngữ hiện tại.
 * - Đọc tức thì từ Bundle Cache (0ms cho các lần chuyển lại).
 * - Hiển thị cuốn chiếu (progressive) ngay khi chunk đầu (tiêu đề/tóm tắt) dịch xong.
 * - Tự động gom micro-batch & khử trùng lặp in-flight toàn cục.
 */
export function useAutoTranslate(texts = [], preserveTerms = []) {
  const { i18n } = useTranslation();
  const targetLang = (i18n.language || 'vi').split('-')[0].toLowerCase();
  const [translatedMap, setTranslatedMap] = useState({});
  const [isTranslating, setIsTranslating] = useState(false);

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
        if (isMounted) {
          setTranslatedMap({});
          setIsTranslating(false);
        }
      });
      return () => {
        isMounted = false;
      };
    }

    const initialMap = {};
    const missing = [];

    for (const txt of uniqueTexts) {
      const cached = readCached(targetLang, txt);
      if (cached) {
        initialMap[txt] = cached;
      } else {
        missing.push(txt);
      }
    }

    Promise.resolve().then(() => {
      if (isMounted) {
        setTranslatedMap(initialMap);
        setIsTranslating(missing.length > 0);
      }
    });

    if (missing.length === 0) {
      return () => {
        isMounted = false;
      };
    }

    const handlePartial = (partialMap) => {
      if (!isMounted || !partialMap) return;
      Object.entries(partialMap).forEach(([orig, val]) => {
        if (val && val !== orig) {
          writeCached(targetLang, orig, val);
        }
      });
      setTranslatedMap((prev) => ({ ...prev, ...partialMap }));
    };

    translateBatch(missing, targetLang, cleanPreserve, handlePartial)
      .then((results) => {
        if (!isMounted || !Array.isArray(results)) return;
        const finalPatch = {};
        missing.forEach((orig, idx) => {
          const val = results[idx] || orig;
          finalPatch[orig] = val;
          if (val !== orig) {
            writeCached(targetLang, orig, val);
          }
        });
        setTranslatedMap((prev) => ({ ...prev, ...finalPatch }));
      })
      .finally(() => {
        if (isMounted) setIsTranslating(false);
      });

    return () => {
      isMounted = false;
    };
  }, [targetLang, uniqueTexts, cleanPreserve]);

  const tr = (text) => {
    if (!text || targetLang === 'vi') return text;
    return translatedMap[text] || text;
  };

  const trLong = (text) => {
    if (!text || targetLang === 'vi') return text;
    if (translatedMap[text]) return translatedMap[text];
    return text
      .split('\n')
      .map((line) => {
        const trimmed = line.trim();
        if (!trimmed) return line;
        if (translatedMap[trimmed]) return translatedMap[trimmed];
        const parts = splitLongLine(trimmed);
        if (parts.length > 1) {
          return parts.map((part) => translatedMap[part] || part).join(' ');
        }
        return line;
      })
      .join('\n');
  };

  return { tr, trLong, targetLang, isTranslating };
}
