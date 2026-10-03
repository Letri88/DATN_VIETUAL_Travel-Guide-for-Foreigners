/**
 * Localized Number, Currency, and Date formatters for VietMate.
 * Uses browser-native Intl.NumberFormat and Intl.DateTimeFormat.
 */

const LOCALE_MAP = {
  vi: 'vi-VN',
  en: 'en-US',
  zh: 'zh-CN',
  ko: 'ko-KR',
  ja: 'ja-JP',
  ru: 'ru-RU',
};

/**
 * Get standardized BCP 47 language tag from app language code.
 */
export function getLocale(langCode = 'en') {
  return LOCALE_MAP[langCode] || LOCALE_MAP[langCode?.split('-')[0]] || 'en-US';
}

/**
 * Format numbers with locale-appropriate decimal and grouping separators.
 */
export function formatNumber(value, langCode = 'en', options = {}) {
  if (value === null || value === undefined || isNaN(value)) return '';
  const locale = getLocale(langCode);
  return new Intl.NumberFormat(locale, options).format(value);
}

/**
 * Format currency with locale-appropriate currency symbol and formatting.
 * Default currency is VND for Vietnam-based platform.
 */
export function formatCurrency(value, currency = 'VND', langCode = 'en', options = {}) {
  if (value === null || value === undefined || isNaN(value)) return '';
  const locale = getLocale(langCode);
  return new Intl.NumberFormat(locale, {
    style: 'currency',
    currency,
    maximumFractionDigits: currency === 'VND' ? 0 : 2,
    ...options,
  }).format(value);
}

/**
 * Format date/time with locale-appropriate formatting.
 */
export function formatDate(dateValue, langCode = 'en', options = { dateStyle: 'medium' }) {
  if (!dateValue) return '';
  const date = typeof dateValue === 'string' || typeof dateValue === 'number' ? new Date(dateValue) : dateValue;
  if (isNaN(date.getTime())) return '';
  const locale = getLocale(langCode);
  return new Intl.DateTimeFormat(locale, options).format(date);
}

/**
 * Format date and time together.
 */
export function formatDateTime(dateValue, langCode = 'en', options = { dateStyle: 'medium', timeStyle: 'short' }) {
  return formatDate(dateValue, langCode, options);
}
