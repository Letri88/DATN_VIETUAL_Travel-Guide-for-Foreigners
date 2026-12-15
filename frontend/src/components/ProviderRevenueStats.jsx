import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DollarSign,
  TrendingUp,
  Clock,
  CheckCircle2,
  XCircle,
  Calendar,
  RefreshCw,
  FileText,
  CreditCard,
  Download,
  BarChart3,
  Star,
  Users,
  Award,
  Wallet,
  Search,
  ChevronLeft,
  ChevronRight,
  Globe,
  MoreHorizontal,
  ShoppingBag,
  X,
  Eye,
} from 'lucide-react';
import {
  getProviderAnalyticsDashboard,
  getProviderWithdrawals,
  createProviderWithdrawal,
} from '../api/providerAnalytics';
import { exportExcelWorkbook, exportPDFReport } from '../utils/reportExport';
import {
  WORLD_MAP_VIEWBOX,
  WORLD_MAP_COLOR,
  WORLD_MAP_PATH_D,
} from '../utils/worldMapVector';
import notify from '../utils/notify';

const TIME_PRESETS = [
  { id: '24h', label: '24 giờ qua' },
  { id: '7d', label: '7 ngày qua' },
  { id: '30d', label: '30 ngày qua' },
  { id: '90d', label: '90 ngày qua' },
  { id: 'this_month', label: 'Tháng này' },
  { id: 'this_year', label: 'Năm nay' },
  { id: 'all', label: 'Toàn thời gian' },
];

const GRANULARITY_OPTIONS = [
  { id: 'day', label: 'Theo ngày' },
  { id: 'month', label: 'Theo tháng' },
  { id: 'year', label: 'Theo năm' },
];

const SERVICE_TYPE_LABELS = {
  tour: { label: 'Tour du lịch', color: '#0284c7', bg: '#e0f2fe' },
  house: { label: 'Căn hộ & Nhà ở', color: '#7c3aed', bg: '#f3e8ff' },
  vehicle: { label: 'Thuê xe', color: '#ea580c', bg: '#ffedd5' },
  sim: { label: 'SIM / eSIM', color: '#059669', bg: '#d1fae5' },
  job: { label: 'Tuyển dụng', color: '#d97706', bg: '#fef3c7' },
};

const BANK_OPTIONS = [
  'MB (MBBank)',
  'VCB (Vietcombank)',
  'TCB (Techcombank)',
  'ICB (VietinBank)',
  'BIDV',
  'ACB',
  'VPB (VPBank)',
  'TPB (TPBank)',
  'STB (Sacombank)',
  'VBA (Agribank)',
];

const COUNTRY_GEO_MAP = [
  { keys: ['united states', 'usa', 'us', 'america', 'mỹ', 'hoa kỳ'], iso: 'us', x: 185, y: 255, color: '#2563eb' },
  { keys: ['canada', 'ca'], iso: 'ca', x: 185, y: 175, color: '#ef4444' },
  { keys: ['mexico', 'mx'], iso: 'mx', x: 168, y: 325, color: '#16a34a' },
  { keys: ['brazil', 'brasil', 'br'], iso: 'br', x: 325, y: 425, color: '#22c55e' },
  { keys: ['argentina', 'ar'], iso: 'ar', x: 282, y: 505, color: '#38bdf8' },
  { keys: ['united kingdom', 'uk', 'england', 'britain', 'anh'], iso: 'gb', x: 466, y: 212, color: '#1d4ed8' },
  { keys: ['france', 'french', 'pháp'], iso: 'fr', x: 476, y: 240, color: '#2563eb' },
  { keys: ['germany', 'german', 'đức'], iso: 'de', x: 502, y: 224, color: '#f59e0b' },
  { keys: ['spain', 'spanish', 'tây ban nha'], iso: 'es', x: 458, y: 262, color: '#ea580c' },
  { keys: ['italy', 'italian', 'ý'], iso: 'it', x: 510, y: 256, color: '#16a34a' },
  { keys: ['netherlands', 'dutch', 'hà lan'], iso: 'nl', x: 488, y: 216, color: '#f97316' },
  { keys: ['switzerland', 'thụy sĩ'], iso: 'ch', x: 494, y: 240, color: '#ef4444' },
  { keys: ['sweden', 'thụy điển'], iso: 'se', x: 516, y: 168, color: '#0284c7' },
  { keys: ['turkey', 'türkiye', 'thổ nhĩ kỳ'], iso: 'tr', x: 572, y: 268, color: '#e11d48' },
  { keys: ['russia', 'russian', 'nga'], iso: 'ru', x: 690, y: 168, color: '#3b82f6' },
  { keys: ['india', 'indian', 'ấn độ'], iso: 'in', x: 715, y: 336, color: '#f97316' },
  { keys: ['china', 'chinese', 'trung quốc'], iso: 'cn', x: 795, y: 275, color: '#dc2626' },
  { keys: ['taiwan', 'đài loan'], iso: 'tw', x: 854, y: 324, color: '#2563eb' },
  { keys: ['hong kong', 'hồng kông'], iso: 'hk', x: 828, y: 332, color: '#e11d48' },
  { keys: ['japan', 'japanese', 'nhật bản', 'nhật'], iso: 'jp', x: 884, y: 268, color: '#e11d48' },
  { keys: ['south korea', 'korea', 'korean', 'hàn quốc', 'hàn'], iso: 'kr', x: 852, y: 266, color: '#0284c7' },
  { keys: ['singapore', 'sg'], iso: 'sg', x: 796, y: 408, color: '#ef4444' },
  { keys: ['thailand', 'thai', 'thái lan'], iso: 'th', x: 786, y: 356, color: '#2563eb' },
  { keys: ['malaysia', 'my'], iso: 'my', x: 792, y: 398, color: '#0284c7' },
  { keys: ['indonesia', 'id'], iso: 'id', x: 825, y: 424, color: '#ef4444' },
  { keys: ['philippines', 'ph'], iso: 'ph', x: 858, y: 368, color: '#2563eb' },
  { keys: ['vietnam', 'viet nam', 'việt nam'], iso: 'vn', x: 804, y: 355, color: '#e11d48' },
  { keys: ['australia', 'australian', 'úc'], iso: 'au', x: 875, y: 472, color: '#0284c7' },
  { keys: ['new zealand', 'nz'], iso: 'nz', x: 990, y: 542, color: '#1d4ed8' },
  { keys: ['south africa', 'nam phi'], iso: 'za', x: 545, y: 492, color: '#16a34a' },
  { keys: ['uae', 'dubai', 'united arab emirates'], iso: 'ae', x: 632, y: 328, color: '#059669' },
];

function resolveCountryMeta(nationality) {
  const norm = String(nationality || '').trim().toLowerCase();
  if (!norm || norm === 'quốc tế' || norm === 'chưa cập nhật' || norm === 'chưa khai báo') {
    return { iso: null, code: 'GL', x: null, y: null, color: '#64748b' };
  }
  for (const entry of COUNTRY_GEO_MAP) {
    if (entry.keys.some((k) => norm === k || norm.includes(k))) {
      return { iso: entry.iso, code: entry.iso.toUpperCase(), x: entry.x, y: entry.y, color: entry.color };
    }
  }
  const letters = norm.replace(/[^a-zA-Z]/g, '').slice(0, 2).toUpperCase() || 'INT';
  return { iso: null, code: letters, x: 530, y: 250, color: '#6366f1' };
}

function CountryFlagBadge({ nationality, size = 34 }) {
  const [imgErr, setImgErr] = useState(false);
  const meta = useMemo(() => resolveCountryMeta(nationality), [nationality]);

  if (meta.iso && !imgErr) {
    return (
      <div
        style={{
          width: `${size}px`,
          height: `${size}px`,
          borderRadius: '50%',
          overflow: 'hidden',
          border: '2px solid #f1f5f9',
          boxShadow: '0 2px 8px rgba(15, 23, 42, 0.08)',
          flexShrink: 0,
          backgroundColor: '#f8fafc',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <img
          src={`https://flagcdn.com/w80/${meta.iso}.png`}
          alt={nationality}
          onError={() => setImgErr(true)}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </div>
    );
  }

  return (
    <div
      style={{
        width: `${size}px`,
        height: `${size}px`,
        borderRadius: '50%',
        backgroundColor: meta.color,
        color: '#ffffff',
        fontWeight: 800,
        fontSize: `${Math.max(10, Math.round(size * 0.34))}px`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        border: '2px solid #f1f5f9',
        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.08)',
        flexShrink: 0,
      }}
    >
      {meta.code}
    </div>
  );
}

const formatVND = (val) => `${Math.round(Number(val || 0)).toLocaleString('vi-VN')} ₫`;

const formatCompactVND = (val) => {
  const num = Number(val || 0);
  if (num >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(2).replace(/\.00$/, '')} Tỷ`;
  if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')}Tr`;
  if (num >= 1_000) return `${Math.round(num / 1_000)}K`;
  return `${Math.round(num)}`;
};

const formatDateVN = (isoStr) => {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', { day: '2-digit', month: '2-digit', year: 'numeric' });
};

const formatDateTimeVN = (isoStr) => {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
};

/**
 * Biểu đồ Cột Bo Tròn kiểu Viên Thuốc (Capsule Pill-Top Bar Chart) cho Provider
 */
function PartnerCapsuleChart({ series = [], hoveredIdx, onHoverIdx }) {
  const width = 620;
  const height = 255;
  const padLeft = 52;
  const padRight = 18;
  const padTop = 36;
  const padBottom = 38;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  if (!series || series.length === 0) {
    return (
      <div
        style={{
          height: '240px',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: '#f8fafc',
          borderRadius: '16px',
          border: '1px dashed #cbd5e1',
          color: '#64748b',
          gap: '8px',
        }}
      >
        <BarChart3 size={32} color="#94a3b8" />
        <div style={{ fontWeight: 700, color: '#334155', fontSize: '0.88rem' }}>
          Chưa phát sinh đơn hàng Paid/Completed trong kỳ này
        </div>
        <div style={{ fontSize: '0.78rem' }}>
          Chọn &ldquo;Toàn thời gian&rdquo; hoặc khoảng ngày rộng hơn để quan sát biểu đồ.
        </div>
      </div>
    );
  }

  const maxGross = Math.max(...series.map((s) => Number(s.gross_gmv || 0)), 1_000_000);
  const niceMax = Math.ceil(maxGross / 500_000) * 500_000;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(niceMax * r));

  let peakIdx = 0;
  series.forEach((item, idx) => {
    if (Number(item.gross_gmv || 0) >= Number(series[peakIdx]?.gross_gmv || 0)) {
      peakIdx = idx;
    }
  });
  const highlightedIdx = hoveredIdx !== null ? hoveredIdx : peakIdx;

  const count = series.length;
  const slotW = plotW / count;
  const barW = Math.min(34, Math.max(10, slotW * 0.5));

  const points = series.map((item, idx) => {
    const cx = padLeft + slotW * idx + slotW / 2;
    const rawGrossH = (Number(item.gross_gmv || 0) / niceMax) * plotH;
    const grossH = Number(item.gross_gmv || 0) > 0 ? Math.max(14, rawGrossH) : 6;
    const netH = Number(item.net_revenue || 0) > 0 ? Math.max(6, (Number(item.net_revenue || 0) / niceMax) * plotH) : 0;
    return {
      ...item,
      idx,
      cx,
      grossH,
      netH,
      grossY: padTop + plotH - grossH,
      netY: padTop + plotH - netH,
    };
  });

  const showEveryNth = count > 14 ? Math.ceil(count / 8) : count > 9 ? 2 : 1;
  const activePoint = hoveredIdx !== null && points[hoveredIdx] ? points[hoveredIdx] : null;
  const calloutPoint = points[highlightedIdx] || null;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        onMouseLeave={() => onHoverIdx(null)}
      >
        <defs>
          <linearGradient id="partnerSkyCapsule" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2bb3ff" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
          <linearGradient id="partnerIndigoCapsule" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" />
            <stop offset="100%" stopColor="#4338ca" />
          </linearGradient>
        </defs>

        <line x1={padLeft} y1={padTop - 6} x2={padLeft} y2={padTop + plotH} stroke="#cbd5e1" strokeWidth="1" />
        {yTicks.map((tickVal, idx) => {
          const y = padTop + plotH - (tickVal / niceMax) * plotH;
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke={idx === 0 ? '#cbd5e1' : '#f1f5f9'}
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 4}
                textAnchor="end"
                fontSize="10.5"
                fontWeight="600"
                fill="#94a3b8"
              >
                {formatCompactVND(tickVal)}
              </text>
            </g>
          );
        })}

        {points.map((p) => {
          const isHighlighted = p.idx === highlightedIdx;
          const barX = p.cx - barW / 2;
          const radius = Math.min(barW / 2, 14);
          return (
            <g key={p.period}>
              <rect
                x={barX}
                y={p.grossY}
                width={barW}
                height={p.grossH}
                rx={radius}
                ry={radius}
                fill={isHighlighted ? 'url(#partnerIndigoCapsule)' : 'url(#partnerSkyCapsule)'}
                opacity={Number(p.gross_gmv || 0) === 0 ? 0.25 : 1}
                style={{
                  transition: 'all 0.2s ease',
                  filter: isHighlighted ? 'drop-shadow(0 8px 14px rgba(79, 70, 229, 0.28))' : 'none',
                }}
              />

              {p.netH > 0 && (
                <rect
                  x={barX + barW * 0.22}
                  y={p.netY}
                  width={barW * 0.56}
                  height={p.netH}
                  rx={Math.min(6, barW * 0.28)}
                  fill="#10b981"
                />
              )}

              {(p.idx % showEveryNth === 0 || p.idx === count - 1) && (
                <text
                  x={p.cx}
                  y={padTop + plotH + 20}
                  textAnchor="middle"
                  fontSize="10.5"
                  fontWeight={isHighlighted ? '800' : '600'}
                  fill={isHighlighted ? '#0f172a' : '#94a3b8'}
                >
                  {p.label}
                </text>
              )}

              <rect
                x={padLeft + slotW * p.idx}
                y={padTop - 20}
                width={slotW}
                height={plotH + 44}
                fill="transparent"
                style={{ cursor: 'pointer' }}
                onMouseEnter={() => onHoverIdx(p.idx)}
              />
            </g>
          );
        })}

        {calloutPoint && Number(calloutPoint.net_revenue || 0) > 0 && (
          <g style={{ pointerEvents: 'none' }}>
            <rect
              x={calloutPoint.cx - 28}
              y={Math.max(4, calloutPoint.grossY - 28)}
              width="56"
              height="21"
              rx="10.5"
              fill="#1e293b"
            />
            <text
              x={calloutPoint.cx}
              y={Math.max(4, calloutPoint.grossY - 28) + 14}
              textAnchor="middle"
              fontSize="10"
              fontWeight="800"
              fill="#ffffff"
            >
              {formatCompactVND(calloutPoint.net_revenue)}
            </text>
          </g>
        )}
      </svg>

      {activePoint && (
        <div
          style={{
            position: 'absolute',
            top: '4px',
            left: activePoint.idx > count * 0.58 ? '12px' : 'auto',
            right: activePoint.idx > count * 0.58 ? 'auto' : '12px',
            backgroundColor: 'rgba(15, 23, 42, 0.96)',
            color: '#f8fafc',
            padding: '11px 14px',
            borderRadius: '14px',
            boxShadow: '0 14px 28px rgba(15, 23, 42, 0.22)',
            minWidth: '225px',
            zIndex: 15,
            pointerEvents: 'none',
            fontSize: '0.78rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #334155', paddingBottom: '5px', marginBottom: '6px', fontWeight: 800, color: '#38bdf8' }}>
            <span>Kỳ {activePoint.label}</span>
            <span>
              {activePoint.booking_count} đơn • {activePoint.inquiries_count} hỏi đáp
            </span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
            <span style={{ color: '#94a3b8' }}>Doanh thu gộp (GMV):</span>
            <strong style={{ color: '#93c5fd' }}>{formatVND(activePoint.gross_gmv)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
            <span style={{ color: '#94a3b8' }}>Thực nhận ròng (Net):</span>
            <strong style={{ color: '#34d399' }}>{formatVND(activePoint.net_revenue)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#94a3b8' }}>Phí Sàn khấu trừ:</span>
            <strong style={{ color: '#fca5a5' }}>-{formatVND(activePoint.commission)}</strong>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Bản đồ Thế giới Vector chi tiết (1024x605, fillRule="evenodd") cho Provider
 */
function PartnerWorldMapSVG({ countries = [] }) {
  const [hoveredPin, setHoveredPin] = useState(null);

  const pins = useMemo(() => {
    const list = [];
    const seenCoords = new Set();
    countries.slice(0, 10).forEach((c, idx) => {
      const meta = resolveCountryMeta(c.nationality);
      if (meta.x !== null && meta.y !== null) {
        const key = `${meta.x}-${meta.y}`;
        if (!seenCoords.has(key)) {
          seenCoords.add(key);
          list.push({
            nationality: c.nationality,
            share: c.usage_share_pct,
            usage: c.total_usage,
            customers: c.customers_count,
            x: meta.x,
            y: meta.y,
            isPrimary: idx === 0,
          });
        }
      }
    });
    return list;
  }, [countries]);

  return (
    <div style={{ position: 'relative', width: '100%', padding: '2px 0 6px' }}>
      <svg
        viewBox={WORLD_MAP_VIEWBOX}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        onMouseLeave={() => setHoveredPin(null)}
      >
        <path d={WORLD_MAP_PATH_D} fill={WORLD_MAP_COLOR} fillRule="evenodd" />

        {pins.map((pin) => {
          const isHovered = hoveredPin?.nationality === pin.nationality;
          const accent = pin.isPrimary ? '#22c55e' : '#3b82f6';
          return (
            <g
              key={pin.nationality}
              style={{ cursor: 'pointer' }}
              onMouseEnter={() => setHoveredPin(pin)}
            >
              <circle
                cx={pin.x}
                cy={pin.y}
                r={isHovered ? 32 : pin.isPrimary ? 26 : 20}
                fill={accent}
                opacity={isHovered ? 0.34 : 0.24}
              />
              <circle
                cx={pin.x}
                cy={pin.y}
                r={isHovered ? 16 : pin.isPrimary ? 14 : 11}
                fill="#ffffff"
                opacity="0.95"
              />
              <circle
                cx={pin.x}
                cy={pin.y}
                r={isHovered ? 11 : pin.isPrimary ? 9.5 : 7.5}
                fill={accent}
              />
            </g>
          );
        })}
      </svg>

      {hoveredPin && (
        <div
          style={{
            position: 'absolute',
            left: '50%',
            bottom: '4px',
            transform: 'translateX(-50%)',
            backgroundColor: 'rgba(15, 23, 42, 0.94)',
            color: '#ffffff',
            padding: '5px 12px',
            borderRadius: '999px',
            fontSize: '0.73rem',
            fontWeight: 700,
            whiteSpace: 'nowrap',
            pointerEvents: 'none',
            boxShadow: '0 6px 16px rgba(15, 23, 42, 0.22)',
          }}
        >
          {hoveredPin.nationality}: <span style={{ color: '#38bdf8' }}>{hoveredPin.share}%</span> ({hoveredPin.usage} lượt • {hoveredPin.customers} khách)
        </div>
      )}
    </div>
  );
}

/**
 * Lịch Tháng Tương tác (Mini Calendar Widget) đặt ở cột phải
 */
function PartnerCalendarWidget({ activePaidDates = new Set(), selectedDayFilter, onSelectDay }) {
  const today = useMemo(() => new Date(), []);
  const [viewDate, setViewDate] = useState(() => new Date(today.getFullYear(), today.getMonth(), 1));

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();

  const headerTitle = useMemo(() => {
    const weekdayNames = ['Chủ nhật', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'];
    return `${today.getDate()} Thg ${today.getMonth() + 1}, ${weekdayNames[today.getDay()]}`;
  }, [today]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(year, month, 1);
    const startOffset = (firstDayOfMonth.getDay() + 6) % 7;
    const daysInCurrent = new Date(year, month + 1, 0).getDate();
    const daysInPrev = new Date(year, month, 0).getDate();

    const cells = [];
    for (let i = startOffset - 1; i >= 0; i -= 1) {
      cells.push({ day: daysInPrev - i, currentMonth: false, iso: null });
    }
    for (let d = 1; d <= daysInCurrent; d += 1) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
      cells.push({ day: d, currentMonth: true, iso });
    }
    while (cells.length % 7 !== 0) {
      cells.push({ day: cells.length - (startOffset + daysInCurrent) + 1, currentMonth: false, iso: null });
    }
    return cells;
  }, [year, month]);

  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(
    today.getDate()
  ).padStart(2, '0')}`;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 4px' }}>
        <div>
          <div style={{ fontSize: '1.02rem', fontWeight: 800, color: '#0f172a' }}>{headerTitle}</div>
          <div style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>
            Tháng {month + 1} / {year}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '4px' }}>
          <button
            type="button"
            onClick={() => setViewDate(new Date(year, month - 1, 1))}
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            onClick={() => setViewDate(new Date(year, month + 1, 1))}
            style={{
              width: '28px',
              height: '28px',
              borderRadius: '8px',
              border: '1px solid #e2e8f0',
              backgroundColor: '#ffffff',
              color: '#475569',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <ChevronRight size={14} />
          </button>
        </div>
      </div>

      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          padding: '18px 16px',
          border: '1px solid #eef2f6',
          boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(7, 1fr)',
            textAlign: 'center',
            marginBottom: '10px',
          }}
        >
          {['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN'].map((wd, i) => (
            <span
              key={wd}
              style={{
                fontSize: '0.74rem',
                fontWeight: 700,
                color: i === 1 ? '#0f172a' : '#94a3b8',
                paddingBottom: '4px',
              }}
            >
              {wd}
            </span>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', rowGap: '6px', textAlign: 'center' }}>
          {calendarCells.map((cell, idx) => {
            const isToday = cell.iso === todayIso;
            const isSelected = cell.iso && selectedDayFilter === cell.iso;
            const hasPaidOrder = cell.iso && activePaidDates.has(cell.iso);

            return (
              <button
                key={idx}
                type="button"
                disabled={!cell.currentMonth}
                onClick={() => cell.iso && onSelectDay(cell.iso)}
                title={cell.iso ? `Lọc ngày ${cell.iso}` : ''}
                style={{
                  position: 'relative',
                  height: '32px',
                  width: '32px',
                  margin: '0 auto',
                  borderRadius: '50%',
                  border: isSelected && !isToday ? '2px solid #2563eb' : 'none',
                  backgroundColor: isToday ? '#22c55e' : isSelected ? '#eff6ff' : 'transparent',
                  color: isToday
                    ? '#ffffff'
                    : cell.currentMonth
                    ? '#334155'
                    : '#cbd5e1',
                  fontSize: '0.78rem',
                  fontWeight: isToday || isSelected ? 800 : 600,
                  cursor: cell.currentMonth ? 'pointer' : 'default',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  boxShadow: isToday ? '0 4px 10px rgba(34, 197, 94, 0.35)' : 'none',
                }}
              >
                {cell.day}
                {hasPaidOrder && !isToday && (
                  <span
                    style={{
                      position: 'absolute',
                      bottom: '2px',
                      width: '4px',
                      height: '4px',
                      borderRadius: '50%',
                      backgroundColor: '#f97316',
                    }}
                  />
                )}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/**
 * Thẻ Biểu đồ Donut đa sắc kèm chuyển đổi Phễu Vận hành & Đánh giá Uy tín 5 Sao
 */
function PartnerInsightsDonutCard({
  uniqueCustomers = 0,
  mode,
  onChangeMode,
  operations = {},
  reputation = {},
}) {
  const funnelSegments = useMemo(() => {
    const paidCnt = Number((operations.booking_funnel?.confirmed || 0) + (operations.booking_funnel?.completed || 0));
    const pendingCnt = Number(operations.booking_funnel?.pending_or_awaiting || 0);
    const handledInq = Number((operations.inquiries?.responded || 0) + (operations.inquiries?.converted || 0));
    const newInq = Number(operations.inquiries?.new || 0);

    const raw = [
      { label: 'Đơn Paid', val: paidCnt, color: '#fb923c' },
      { label: 'Chờ thanh toán', val: pendingCnt, color: '#38bdf8' },
      { label: 'Đã tư vấn', val: handledInq, color: '#2dd4bf' },
      { label: 'Hỏi đáp mới', val: newInq, color: '#facc15' },
    ];
    const sum = raw.reduce((acc, s) => acc + s.val, 0);
    return raw.map((s) => ({
      ...s,
      pct: sum > 0 ? Math.round((s.val / sum) * 100) : 25,
      displayVal: `${s.val}`,
      isEmpty: sum === 0,
    }));
  }, [operations]);

  const size = 186;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 55;
  const strokeWidth = 27;
  const circumference = 2 * Math.PI * radius;
  let cumulativeRatio = 0;

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '20px',
        padding: '20px',
        border: '1px solid #eef2f6',
        boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
        display: 'flex',
        flexDirection: 'column',
        gap: '14px',
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
        <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#0f172a' }}>
          Tổng Khách: {uniqueCustomers.toLocaleString('vi-VN')}
        </div>
        <div
          style={{
            display: 'inline-flex',
            backgroundColor: '#f1f5f9',
            borderRadius: '999px',
            padding: '2px',
          }}
        >
          {[
            { id: 'funnel', label: 'Phễu đơn' },
            { id: 'reviews', label: `Đánh giá (${reputation.total_reviews || 0})` },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => onChangeMode(t.id)}
              style={{
                padding: '3px 9px',
                borderRadius: '999px',
                border: 'none',
                backgroundColor: mode === t.id ? '#ffffff' : 'transparent',
                color: mode === t.id ? '#0f172a' : '#64748b',
                fontSize: '0.7rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      {mode === 'funnel' ? (
        <>
          <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
            <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
              <circle cx={cx} cy={cy} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={strokeWidth} />
              {funnelSegments.map((seg, idx) => {
                const ratio = seg.isEmpty ? 0.25 : Math.max(0, seg.pct / 100);
                const dashArray = `${ratio * circumference} ${circumference}`;
                const dashOffset = -cumulativeRatio * circumference;
                const midAngle = -Math.PI / 2 + (cumulativeRatio + ratio / 2) * 2 * Math.PI;
                cumulativeRatio += ratio;

                const labelR = radius + strokeWidth / 2 + 15;
                const lx = cx + Math.cos(midAngle) * labelR;
                const ly = cy + Math.sin(midAngle) * labelR;

                return (
                  <g key={idx}>
                    <circle
                      cx={cx}
                      cy={cy}
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth={strokeWidth}
                      strokeDasharray={dashArray}
                      strokeDashoffset={dashOffset}
                      transform={`rotate(-90 ${cx} ${cy})`}
                      opacity={seg.isEmpty ? 0.35 : 1}
                    />
                    {!seg.isEmpty && seg.pct >= 6 && (
                      <text x={lx} y={ly + 3} textAnchor="middle" fontSize="10" fontWeight="800" fill="#0284c7">
                        {seg.pct}%
                      </text>
                    )}
                  </g>
                );
              })}
              <circle cx={cx} cy={cy} r={radius - strokeWidth / 2 + 2} fill="#ffffff" />
            </svg>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 10px' }}>
            {funnelSegments.map((seg) => (
              <div key={seg.label} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.74rem', minWidth: 0 }}>
                <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: seg.color, flexShrink: 0 }} />
                <span style={{ color: '#475569', fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  {seg.label}: <strong style={{ color: '#0f172a' }}>{seg.displayVal}</strong>
                </span>
              </div>
            ))}
          </div>
        </>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
            {[5, 4, 3, 2, 1].map((star) => {
              const cnt = reputation.rating_distribution?.[star] || 0;
              const pct = reputation.total_reviews > 0 ? Math.round((cnt / reputation.total_reviews) * 100) : 0;
              return (
                <div key={star} style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '0.75rem' }}>
                  <span style={{ width: '28px', fontWeight: 700, color: '#475569' }}>{star} ★</span>
                  <div style={{ flex: 1, height: '6px', backgroundColor: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                    <div
                      style={{
                        width: `${pct}%`,
                        height: '100%',
                        backgroundColor: star >= 4 ? '#f59e0b' : star === 3 ? '#0284c7' : '#ef4444',
                        borderRadius: '999px',
                      }}
                    />
                  </div>
                  <span style={{ width: '24px', textAlign: 'right', color: '#64748b', fontWeight: 700 }}>{cnt}</span>
                </div>
              );
            })}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '7px', maxHeight: '150px', overflowY: 'auto' }}>
            {(reputation.recent_reviews || []).length === 0 ? (
              <div style={{ padding: '16px 8px', textAlign: 'center', color: '#94a3b8', fontSize: '0.78rem' }}>
                Chưa có nhận xét nào từ du khách.
              </div>
            ) : (
              (reputation.recent_reviews || []).map((rev) => (
                <div
                  key={rev.id}
                  style={{
                    padding: '8px 10px',
                    borderRadius: '10px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #eef2f6',
                    fontSize: '0.76rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, color: '#0f172a' }}>
                    <span>{rev.reviewer_name}</span>
                    <span style={{ color: '#d97706' }}>{'★'.repeat(rev.rating)}</span>
                  </div>
                  <div style={{ fontSize: '0.7rem', color: '#0284c7', fontWeight: 600 }}>{rev.service_title}</div>
                  {rev.comment && <div style={{ color: '#475569', marginTop: '3px' }}>{rev.comment}</div>}
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function ProviderRevenueStats({ providerProfile, onNavigateTab }) {
  const countryTableRef = useRef(null);

  // Time & Chart Granularity Filters
  const [preset, setPreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [granularity, setGranularity] = useState('month');
  const [payoutFilter, setPayoutFilter] = useState('all');
  const [ledgerSearch, setLedgerSearch] = useState('');
  const [rightInsightTab, setRightInsightTab] = useState('funnel');
  const [hoveredChartIdx, setHoveredChartIdx] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);

  // Country Table Filters
  const [countrySearch, setCountrySearch] = useState('');
  const [countrySortBy, setCountrySortBy] = useState('total_usage');

  // Per-Service / Tour Detailed Analytics Filters & Drill-down Modal
  const [serviceSearch, setServiceSearch] = useState('');
  const [serviceTypeFilter, setServiceTypeFilter] = useState('all');
  const [serviceSortBy, setServiceSortBy] = useState('gross_gmv');
  const [serviceChartMetric, setServiceChartMetric] = useState('gross_gmv');
  const [selectedServiceDetail, setSelectedServiceDetail] = useState(null);
  const [serviceModalTab, setServiceModalTab] = useState('departures');

  const [dashboardData, setDashboardData] = useState(null);
  const [withdrawals, setWithdrawals] = useState([]);
  const [loading, setLoading] = useState(true);

  // Wallet Withdrawal Modal State
  const [isWithdrawModalOpen, setIsWithdrawModalOpen] = useState(false);
  const [withdrawAmount, setWithdrawAmount] = useState('');
  const [withdrawBankCode, setWithdrawBankCode] = useState('');
  const [withdrawAccountNo, setWithdrawAccountNo] = useState('');
  const [withdrawAccountHolder, setWithdrawAccountHolder] = useState('');
  const [submittingWithdrawal, setSubmittingWithdrawal] = useState(false);

  const timeParams = useMemo(() => {
    const params = {};
    if (startDate || endDate) {
      if (startDate) params.start_date = startDate;
      if (endDate) params.end_date = endDate;
    } else if (preset) {
      params.preset = preset;
    }
    return params;
  }, [preset, startDate, endDate]);

  useEffect(() => {
    let cancelled = false;
    const loadDashboardAndWithdrawals = async () => {
      try {
        setLoading(true);
        const [dashRes, wdRes] = await Promise.all([
          getProviderAnalyticsDashboard({
            ...timeParams,
            granularity,
            payout_status: payoutFilter,
          }),
          getProviderWithdrawals().catch(() => ({ data: [] })),
        ]);
        if (!cancelled) {
          setDashboardData(dashRes);
          setWithdrawals(Array.isArray(wdRes?.data) ? wdRes.data : []);
        }
      } catch (err) {
        console.error('Provider analytics error:', err);
        if (!cancelled) {
          notify.error('Không thể tải dữ liệu thống kê doanh thu đối tác.');
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    loadDashboardAndWithdrawals();
    return () => {
      cancelled = true;
    };
  }, [timeParams, granularity, payoutFilter, refreshTick]);

  const summary = dashboardData?.summary || {};
  const escrowWallet = dashboardData?.escrow_wallet || {};
  const operations = dashboardData?.operations || {};
  const reputation = dashboardData?.reputation || {};
  const bankInfo = dashboardData?.provider_info || providerProfile || {};
  const walletBalance = Number(escrowWallet.wallet_balance || 0);
  const rawCountryStats = dashboardData?.country_usage_stats || [];

  const filteredCountryStats = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    const list = q
      ? rawCountryStats.filter((c) => c.nationality.toLowerCase().includes(q))
      : [...rawCountryStats];

    if (countrySortBy === 'total_spent') {
      list.sort((a, b) => b.total_spent - a.total_spent || b.total_usage - a.total_usage);
    } else if (countrySortBy === 'customers_count') {
      list.sort((a, b) => b.customers_count - a.customers_count || b.total_usage - a.total_usage);
    } else {
      list.sort((a, b) => b.total_usage - a.total_usage || b.total_spent - a.total_spent);
    }
    return list;
  }, [rawCountryStats, countrySearch, countrySortBy]);

  const activePaidDates = useMemo(() => {
    const set = new Set();
    (dashboardData?.series || []).forEach((s) => {
      if (s.period && s.period.length === 10 && Number(s.booking_count || 0) > 0) {
        set.add(s.period);
      }
    });
    return set;
  }, [dashboardData]);

  const openWithdrawModal = () => {
    setWithdrawBankCode(bankInfo?.bank_code || providerProfile?.bank_code || 'MB (MBBank)');
    setWithdrawAccountNo(bankInfo?.bank_account_no || providerProfile?.bank_account_no || '');
    setWithdrawAccountHolder(
      bankInfo?.bank_account_holder ||
        providerProfile?.bank_account_holder ||
        bankInfo?.business_name ||
        providerProfile?.business_name ||
        ''
    );
    setWithdrawAmount(walletBalance >= 50000 ? String(Math.floor(walletBalance)) : '');
    setIsWithdrawModalOpen(true);
  };

  const handleCreateWithdrawal = async (e) => {
    e.preventDefault();
    const numericAmount = Number(withdrawAmount);
    if (Number.isNaN(numericAmount) || numericAmount < 50000) {
      notify.warning('Số tiền rút tối thiểu là 50.000 ₫.');
      return;
    }
    if (numericAmount > walletBalance) {
      notify.warning(
        `Số dư Ví hiện tại (${formatVND(walletBalance)}) không đủ để thực hiện lệnh rút ${formatVND(numericAmount)}.`
      );
      return;
    }
    if (!withdrawBankCode.trim() || !withdrawAccountNo.trim() || !withdrawAccountHolder.trim()) {
      notify.warning('Vui lòng điền đầy đủ thông tin Ngân hàng, Số tài khoản và Tên chủ tài khoản nhận tiền.');
      return;
    }

    try {
      setSubmittingWithdrawal(true);
      const res = await createProviderWithdrawal({
        amount: numericAmount,
        bank_code: withdrawBankCode.trim(),
        bank_account_no: withdrawAccountNo.trim(),
        bank_account_holder: withdrawAccountHolder.trim().toUpperCase(),
      });
      notify.success(res?.message || 'Tạo lệnh rút tiền thành công! Ban Quản trị Sàn sẽ chuyển khoản sớm nhất.');
      setIsWithdrawModalOpen(false);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        'Không thể tạo yêu cầu rút tiền. Vui lòng kiểm tra lại số dư và thông tin tài khoản.';
      notify.error(msg);
    } finally {
      setSubmittingWithdrawal(false);
    }
  };

  const handleSelectPreset = (newPreset) => {
    setPreset(newPreset);
    setStartDate('');
    setEndDate('');
    if (newPreset === '24h' || newPreset === '7d' || newPreset === '30d' || newPreset === 'this_month') {
      setGranularity('day');
    } else {
      setGranularity('month');
    }
  };

  const handleSelectCalendarDay = (isoDate) => {
    if (startDate === isoDate && endDate === isoDate) {
      setStartDate('');
      setEndDate('');
      return;
    }
    setStartDate(isoDate);
    setEndDate(isoDate);
    setGranularity('day');
  };

  const filteredLedger = useMemo(() => {
    const raw = dashboardData?.settlement_ledger || [];
    const q = ledgerSearch.trim().toLowerCase();
    if (!q) return raw;
    return raw.filter(
      (item) =>
        String(item.id).includes(q) ||
        (item.service_title || '').toLowerCase().includes(q) ||
        (item.customer_name || '').toLowerCase().includes(q) ||
        (item.customer_email || '').toLowerCase().includes(q)
    );
  }, [dashboardData, ledgerSearch]);

  const filteredServicePerf = useMemo(() => {
    const raw = dashboardData?.service_performance || [];
    const q = serviceSearch.trim().toLowerCase();
    const list = raw.filter((s) => {
      if (serviceTypeFilter !== 'all' && s.service_type !== serviceTypeFilter) return false;
      if (q && !(s.title || '').toLowerCase().includes(q) && !(s.region_name || '').toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
    return [...list].sort((a, b) => {
      if (serviceSortBy === 'total_guests') return (b.total_guests || 0) - (a.total_guests || 0);
      if (serviceSortBy === 'paid_booking_count') return (b.paid_booking_count || 0) - (a.paid_booking_count || 0);
      if (serviceSortBy === 'occupancy_pct') return (b.occupancy_pct || 0) - (a.occupancy_pct || 0);
      if (serviceSortBy === 'avg_rating') return (b.avg_rating || 0) - (a.avg_rating || 0);
      return (b.gross_gmv || 0) - (a.gross_gmv || 0);
    });
  }, [dashboardData, serviceSearch, serviceTypeFilter, serviceSortBy]);

  const openServiceDetailModal = (svc) => {
    setSelectedServiceDetail(svc);
    setServiceModalTab(svc?.service_type === 'tour' ? 'departures' : 'customers');
  };

  const activeFilterLabel = useMemo(() => {
    if (dashboardData?.filter?.start_date && dashboardData?.filter?.end_date) {
      return `${dashboardData.filter.start_date} → ${dashboardData.filter.end_date}`;
    }
    const found = TIME_PRESETS.find((p) => p.id === preset);
    return found ? found.label : 'Toàn thời gian';
  }, [dashboardData, preset]);

  const handleExportExcel = () => {
    const partnerName = bankInfo?.business_name || providerProfile?.business_name || 'Đối tác Vietual';
    const dateStamp = new Date().toISOString().slice(0, 10);

    exportExcelWorkbook({
      filename: `BaoCao_DoanhThu_DoiTac_${dateStamp}.xls`,
      sheets: [
        {
          name: '1_TongQuan_TaiChinh',
          title: `BÁO CÁO TỔNG QUAN DOANH THU & VÍ ĐỐI TÁC - ${partnerName.toUpperCase()}`,
          subtitle: `Kỳ thống kê: ${activeFilterLabel}`,
          columns: [
            { header: 'Chỉ tiêu tài chính & vận hành', width: 250, type: 'string' },
            { header: 'Giá trị', width: 160, type: 'currency' },
            { header: 'Ghi chú chi tiết', width: 260, type: 'string' },
          ],
          rows: [
            ['Tổng doanh thu gộp khách đặt (GMV)', summary.gross_gmv || 0, `${summary.paid_orders_count || 0} đơn đã thanh toán/hoàn tất`],
            ['Doanh thu thực nhận ròng sau phí (Net)', summary.net_revenue || 0, `Tỷ lệ hoa hồng Sàn hiện hành: ${summary.current_commission_rate_percent ?? 10}%`],
            ['Tổng phí hoa hồng Sàn khấu trừ', summary.platform_commission || 0, 'Khấu trừ tự động theo cấu hình Sàn'],
            ['Giá trị đơn hàng trung bình (AOV)', summary.avg_order_value || 0, 'Trung bình trên mỗi đơn Paid'],
            ['Số dư Ví điện tử khả dụng', walletBalance, 'Có thể tạo lệnh rút trực tiếp về STK ngân hàng'],
            ['Tổng tiền đã quyết toán hoàn tất', escrowWallet.settled_payout_total || 0, 'Đã giải ngân về Ví / Tài khoản đối tác'],
            ['Tổng tiền đang giữ bảo lãnh Escrow', escrowWallet.pending_escrow_total || 0, 'Đang chờ hoàn tất chuyến đi / giải ngân'],
          ],
        },
        {
          name: '2_KhachTheo_QuocGia',
          title: `THỐNG KÊ QUỐC GIA KHÁCH HÀNG SỬ DỤNG DỊCH VỤ - ${partnerName.toUpperCase()}`,
          subtitle: `Kỳ thống kê: ${activeFilterLabel}`,
          columns: [
            { header: 'Hạng', width: 65, type: 'number' },
            { header: 'Quốc gia / Quốc tịch', width: 190, type: 'string' },
            { header: 'Số khách hàng', width: 115, type: 'number' },
            { header: 'Khách thân thiết', width: 120, type: 'number' },
            { header: 'Số Booking', width: 105, type: 'number' },
            { header: 'Đơn Paid', width: 95, type: 'number' },
            { header: 'Lượt Hỏi đáp', width: 110, type: 'number' },
            { header: 'Tổng lượt tương tác', width: 130, type: 'number' },
            { header: 'Tỷ trọng (%)', width: 100, type: 'percent' },
            { header: 'Chi tiêu Paid (VND)', width: 155, type: 'currency' },
          ],
          rows: rawCountryStats.map((c, idx) => [
            idx + 1,
            c.nationality,
            c.customers_count,
            c.repeat_customers,
            c.booking_count,
            c.paid_booking_count,
            c.inquiry_count,
            c.total_usage,
            c.usage_share_pct,
            c.total_spent,
          ]),
        },
        {
          name: '3_HieuSuat_DichVu',
          title: `XẾP HẠNG HIỆU SUẤT KINH DOANH & LƯỢNG KHÁCH THEO DỊCH VỤ - ${partnerName.toUpperCase()}`,
          subtitle: `Kỳ thống kê: ${activeFilterLabel}`,
          columns: [
            { header: 'Mã DV', width: 65, type: 'number' },
            { header: 'Tên Dịch vụ / Tour', width: 240, type: 'string' },
            { header: 'Loại hình', width: 110, type: 'string' },
            { header: 'Tổng khách', width: 90, type: 'number' },
            { header: 'Chi tiết khách (NL/TE/MP)', width: 140, type: 'string' },
            { header: 'Đơn Paid', width: 85, type: 'number' },
            { header: 'Đơn Hủy/Hoàn', width: 95, type: 'number' },
            { header: 'Lấp đầy (%)', width: 90, type: 'percent' },
            { header: 'Điểm đánh giá', width: 95, type: 'string' },
            { header: 'Doanh thu GMV (VND)', width: 145, type: 'currency' },
            { header: 'Thực nhận Net (VND)', width: 145, type: 'currency' },
            { header: 'AOV (VND)', width: 125, type: 'currency' },
          ],
          rows: (dashboardData?.service_performance || []).map((s) => [
            s.service_id,
            s.title,
            SERVICE_TYPE_LABELS[s.service_type]?.label || s.service_type,
            s.total_guests || 0,
            s.service_type === 'tour'
              ? `${s.adult_guests || 0} NL / ${s.child_guests || 0} TE / ${s.free_child_guests || 0} MP`
              : `${s.total_units || 0} đơn vị`,
            s.paid_booking_count,
            (s.cancelled_count || 0) + (s.refunded_count || 0),
            s.service_type === 'tour' ? (s.occupancy_pct || 0) : 0,
            s.avg_rating ? `${s.avg_rating} ★ (${s.review_count})` : 'Chưa có',
            s.gross_gmv,
            s.net_revenue,
            s.avg_order_value || 0,
          ]),
        },
        {
          name: '3B_DotKhoiHanh_Tour',
          title: `THỐNG KÊ CHI TIẾT THEO TỪNG ĐỢT KHỞI HÀNH TOUR - ${partnerName.toUpperCase()}`,
          subtitle: `Kỳ thống kê: ${activeFilterLabel}`,
          columns: [
            { header: 'Tên Tour', width: 230, type: 'string' },
            { header: 'Ngày khởi hành', width: 110, type: 'string' },
            { header: 'Giờ đi', width: 70, type: 'string' },
            { header: 'Ghế đã bán', width: 90, type: 'number' },
            { header: 'Sức chứa', width: 85, type: 'number' },
            { header: 'Lấp đầy (%)', width: 90, type: 'percent' },
            { header: 'Tổng khách', width: 90, type: 'number' },
            { header: 'Chi tiết (NL/TE/MP)', width: 135, type: 'string' },
            { header: 'Doanh thu GMV (VND)', width: 145, type: 'currency' },
            { header: 'Thực nhận Net (VND)', width: 145, type: 'currency' },
          ],
          rows: (dashboardData?.service_performance || [])
            .filter((s) => s.service_type === 'tour')
            .flatMap((s) =>
              (s.departures_breakdown || []).map((d) => [
                s.title,
                formatDateVN(d.departure_date),
                d.departure_time || '08:00',
                d.booked_seats || 0,
                d.capacity || 0,
                d.occupancy_pct || 0,
                d.total_guests || 0,
                `${d.adult_guests || 0} NL / ${d.child_guests || 0} TE / ${d.free_child_guests || 0} MP`,
                d.gross_gmv || 0,
                d.net_revenue || 0,
              ])
            ),
        },
        {
          name: '4_BangKe_DoiSoat',
          title: `BẢNG KÊ CHI TIẾT ĐƠN HÀNG & DÒNG TIỀN QUYẾT TOÁN - ${partnerName.toUpperCase()}`,
          subtitle: `Kỳ thống kê: ${activeFilterLabel}`,
          columns: [
            { header: 'Mã đơn', width: 80, type: 'string' },
            { header: 'Dịch vụ / Tour', width: 230, type: 'string' },
            { header: 'Khách hàng', width: 160, type: 'string' },
            { header: 'Email khách', width: 180, type: 'string' },
            { header: 'Ngày đặt', width: 105, type: 'string' },
            { header: 'Tổng tiền GMV (VND)', width: 145, type: 'currency' },
            { header: 'Tỷ lệ phí (%)', width: 95, type: 'percent' },
            { header: 'Phí Sàn (VND)', width: 130, type: 'currency' },
            { header: 'Thực nhận Net (VND)', width: 145, type: 'currency' },
            { header: 'Trạng thái giải ngân', width: 150, type: 'string' },
          ],
          rows: filteredLedger.map((b) => [
            `#${b.id}`,
            b.service_title,
            b.customer_name,
            b.customer_email,
            formatDateVN(b.booked_at),
            b.gross_amount,
            b.applied_rate_percent,
            b.commission_amount,
            b.net_payout_amount,
            b.payout_status === 'paid'
              ? 'Đã quyết toán'
              : b.payout_status === 'eligible'
              ? 'Đủ điều kiện giải ngân'
              : 'Đang giữ Escrow',
          ]),
        },
        {
          name: '5_LichSu_RutTien',
          title: `LỊCH SỬ LỆNH RÚT TIỀN TỪ VÍ VỀ NGÂN HÀNG - ${partnerName.toUpperCase()}`,
          subtitle: `Tổng số lệnh rút: ${withdrawals.length}`,
          columns: [
            { header: 'Mã lệnh', width: 85, type: 'string' },
            { header: 'Số tiền rút (VND)', width: 145, type: 'currency' },
            { header: 'Ngân hàng', width: 130, type: 'string' },
            { header: 'Số tài khoản', width: 145, type: 'string' },
            { header: 'Chủ tài khoản', width: 180, type: 'string' },
            { header: 'Thời gian yêu cầu', width: 145, type: 'string' },
            { header: 'Trạng thái', width: 140, type: 'string' },
            { header: 'Ghi chú đối soát', width: 220, type: 'string' },
          ],
          rows: withdrawals.map((w) => [
            `#${w.id}`,
            Number(w.amount || 0),
            w.bank_code,
            w.bank_account_no,
            w.bank_account_holder,
            formatDateTimeVN(w.created_at),
            w.status_display || w.status,
            w.admin_note || '',
          ]),
        },
      ],
    });
    notify.success('Đã xuất file Excel (.xls) báo cáo tài chính đối tác (5 trang tính).');
  };

  const handleExportPDF = () => {
    const partnerName = bankInfo?.business_name || providerProfile?.business_name || 'Đối tác Vietual';
    exportPDFReport({
      documentTitle: `BaoCao_DoiTac_${partnerName}_${new Date().toISOString().slice(0, 10)}`,
      reportTitle: `BÁO CÁO DOANH THU, THỊ TRƯỜNG QUỐC TẾ & ĐỐI SOÁT — ${partnerName}`,
      subtitle: `Kỳ thống kê: ${activeFilterLabel} • Tài khoản nhận quyết toán: ${
        bankInfo?.bank_account_no ? `${bankInfo.bank_code} - ${bankInfo.bank_account_no}` : 'Chưa cập nhật'
      }`,
      signerRole: `Đại diện Đối tác (${partnerName})`,
      kpis: [
        {
          label: 'Doanh thu gộp (GMV)',
          value: formatVND(summary.gross_gmv),
          subtext: `${summary.paid_orders_count || 0} đơn Paid • Tăng trưởng ${summary.gmv_growth_pct || 0}%`,
        },
        {
          label: 'Thực nhận ròng (Net)',
          value: formatVND(summary.net_revenue),
          subtext: `Đã trừ phí Sàn: ${formatVND(summary.platform_commission)}`,
        },
        {
          label: 'Số dư Ví & Đã quyết toán',
          value: formatVND(walletBalance),
          subtext: `Đã quyết toán lũy kế: ${formatVND(escrowWallet.settled_payout_total)}`,
        },
        {
          label: 'Quốc gia & Đánh giá uy tín',
          value: `${rawCountryStats.length} quốc gia`,
          subtext: `Đánh giá: ${reputation.total_reviews > 0 ? `${reputation.avg_rating} ★` : 'Chưa có'} (${reputation.total_reviews || 0} lượt)`,
        },
      ],
      tables: [
        {
          title: '1. Thống kê Quốc gia khách hàng sử dụng dịch vụ của đại lý',
          headers: [
            { label: 'Hạng', align: 'center' },
            { label: 'Quốc gia / Quốc tịch', align: 'left' },
            { label: 'Số khách', align: 'center' },
            { label: 'Booking (Paid)', align: 'center' },
            { label: 'Hỏi đáp', align: 'center' },
            { label: 'Tổng lượt', align: 'center' },
            { label: 'Tỷ trọng', align: 'center' },
            { label: 'Chi tiêu (Paid)', align: 'right' },
          ],
          rows: rawCountryStats.map((c, idx) => [
            `#${idx + 1}`,
            c.nationality,
            c.customers_count,
            `${c.booking_count} (${c.paid_booking_count} Paid)`,
            c.inquiry_count,
            c.total_usage,
            `${c.usage_share_pct}%`,
            formatVND(c.total_spent),
          ]),
        },
        {
          title: '2. Hiệu suất doanh thu & lượng khách theo từng Dịch vụ / Tour',
          headers: [
            { label: 'Tên Dịch vụ / Tour', align: 'left' },
            { label: 'Loại hình', align: 'left' },
            { label: 'Tổng khách (NL/TE/MP)', align: 'center' },
            { label: 'Đơn Paid / Hủy', align: 'center' },
            { label: 'Lấp đầy', align: 'center' },
            { label: 'Doanh thu GMV', align: 'right' },
            { label: 'Thực nhận Net', align: 'right' },
          ],
          rows: (dashboardData?.service_performance || []).map((s) => [
            s.title,
            SERVICE_TYPE_LABELS[s.service_type]?.label || s.service_type,
            s.service_type === 'tour'
              ? `${s.total_guests || 0} (${s.adult_guests || 0}/${s.child_guests || 0}/${s.free_child_guests || 0})`
              : `${s.total_guests || 0} đv`,
            `${s.paid_booking_count} / ${(s.cancelled_count || 0) + (s.refunded_count || 0)}`,
            s.service_type === 'tour' && s.total_capacity > 0 ? `${s.occupancy_pct}%` : '—',
            formatVND(s.gross_gmv),
            formatVND(s.net_revenue),
          ]),
        },
        {
          title: '3. Bảng kê chi tiết đơn hàng & dòng tiền quyết toán',
          headers: [
            { label: 'Mã đơn', align: 'left' },
            { label: 'Dịch vụ / Tour', align: 'left' },
            { label: 'Khách hàng', align: 'left' },
            { label: 'Ngày đặt', align: 'center' },
            { label: 'Tổng tiền (GMV)', align: 'right' },
            { label: 'Phí Sàn', align: 'right' },
            { label: 'Thực nhận (Net)', align: 'right' },
            { label: 'Trạng thái', align: 'center' },
          ],
          rows: filteredLedger.map((b) => [
            `#${b.id}`,
            b.service_title,
            b.customer_name,
            formatDateVN(b.booked_at),
            formatVND(b.gross_amount),
            `-${formatVND(b.commission_amount)} (${b.applied_rate_percent}%)`,
            formatVND(b.net_payout_amount),
            b.payout_status === 'paid'
              ? 'Đã quyết toán'
              : b.payout_status === 'eligible'
              ? 'Đủ điều kiện'
              : 'Giữ Escrow',
          ]),
        },
      ],
    });
  };

  const pendingWithdrawalsCount = withdrawals.filter((w) => w.status === 'pending').length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* ======================================================================= */}
      {/* 1. HERO TWO-COLUMN GRID (ĐỒNG BỘ MẪU DASHBOARD SÁNG HIỆN ĐẠI)           */}
      {/* ======================================================================= */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr) 334px',
          gap: '24px',
          alignItems: 'start',
        }}
      >
        {/* =================== MAIN LEFT COLUMN =================== */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', minWidth: 0 }}>
          {/* UNDERLINE TIME FILTER TABS + CUSTOM DATE & ACTION TOOLBAR */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '14px',
              borderBottom: '1px solid #e2e8f0',
              paddingBottom: '4px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '20px', flexWrap: 'wrap' }}>
              {TIME_PRESETS.map((p) => {
                const isActive = !startDate && !endDate && preset === p.id;
                return (
                  <button
                    key={p.id}
                    type="button"
                    onClick={() => handleSelectPreset(p.id)}
                    style={{
                      padding: '8px 2px 11px',
                      border: 'none',
                      borderBottom: isActive ? '2.5px solid #0f172a' : '2.5px solid transparent',
                      backgroundColor: 'transparent',
                      color: isActive ? '#0f172a' : '#94a3b8',
                      fontSize: '0.86rem',
                      fontWeight: isActive ? 800 : 600,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {p.label}
                  </button>
                );
              })}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', paddingBottom: '6px' }}>
              <div
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '10px',
                  padding: '4px 8px',
                }}
              >
                <Calendar size={13} color="#64748b" />
                <input
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                  style={{
                    border: 'none',
                    fontSize: '0.76rem',
                    color: '#0f172a',
                    backgroundColor: 'transparent',
                    outline: 'none',
                  }}
                />
                <span style={{ color: '#94a3b8', fontSize: '0.75rem' }}>→</span>
                <input
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                  style={{
                    border: 'none',
                    fontSize: '0.76rem',
                    color: '#0f172a',
                    backgroundColor: 'transparent',
                    outline: 'none',
                  }}
                />
                {(startDate || endDate) && (
                  <button
                    type="button"
                    onClick={() => {
                      setStartDate('');
                      setEndDate('');
                    }}
                    title="Xóa lọc ngày"
                    style={{
                      border: 'none',
                      backgroundColor: '#fee2e2',
                      color: '#dc2626',
                      borderRadius: '6px',
                      padding: '2px 6px',
                      fontSize: '0.7rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    ×
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={openWithdrawModal}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 13px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #059669, #10b981)',
                  border: 'none',
                  color: '#ffffff',
                  fontSize: '0.79rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                  boxShadow: '0 4px 10px rgba(5, 150, 105, 0.22)',
                }}
              >
                <Wallet size={14} /> Rút tiền Ví
              </button>

              <button
                type="button"
                onClick={handleExportExcel}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 12px',
                  borderRadius: '10px',
                  backgroundColor: '#0f172a',
                  border: '1px solid #0f172a',
                  color: '#ffffff',
                  fontSize: '0.79rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Download size={14} /> Excel
              </button>

              <button
                type="button"
                onClick={handleExportPDF}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '7px 12px',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #bfdbfe',
                  color: '#2563eb',
                  fontSize: '0.79rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <FileText size={14} /> PDF
              </button>

              <button
                type="button"
                onClick={() => setRefreshTick((t) => t + 1)}
                title="Làm mới số liệu"
                style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  color: '#334155',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* 4 CLEAN MINIMALIST PARTNER KPI CARDS (GIỮ NGUYÊN 100% CÁC TRƯỜNG TÀI CHÍNH) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))',
              gap: '16px',
            }}
          >
            {/* Card 1: Thực nhận ròng (Net Income) */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                padding: '20px',
                border: '1px solid #eef2f6',
                boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 700, color: '#334155' }}>
                  <DollarSign size={16} color="#059669" /> Thực nhận ròng (Net)
                </span>
                <button
                  type="button"
                  onClick={openWithdrawModal}
                  title="Rút tiền Ví về Ngân hàng"
                  style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 0 }}
                >
                  <MoreHorizontal size={17} />
                </button>
              </div>
              <div>
                <div style={{ fontSize: '1.52rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  {formatVND(summary.net_revenue)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      backgroundColor: (summary.net_growth_pct || 0) >= 0 ? '#dcfce7' : '#fee2e2',
                      color: (summary.net_growth_pct || 0) >= 0 ? '#16a34a' : '#ef4444',
                    }}
                  >
                    {(summary.net_growth_pct || 0) >= 0 ? '+' : ''}
                    {summary.net_growth_pct || 0}%
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500 }}>So với kỳ trước</span>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#64748b', paddingTop: '6px', borderTop: '1px dashed #f1f5f9', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span>
                  Ví: <strong style={{ color: '#0284c7' }}>{formatCompactVND(walletBalance)} ₫</strong>
                </span>
                <button
                  type="button"
                  onClick={openWithdrawModal}
                  style={{
                    padding: '2px 8px',
                    borderRadius: '6px',
                    border: '1px solid #a7f3d0',
                    backgroundColor: '#ecfdf5',
                    color: '#047857',
                    fontSize: '0.7rem',
                    fontWeight: 800,
                    cursor: 'pointer',
                  }}
                >
                  Rút NH →
                </button>
              </div>
            </div>

            {/* Card 2: Doanh thu gộp (GMV) */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                padding: '20px',
                border: '1px solid #eef2f6',
                boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 700, color: '#334155' }}>
                  <TrendingUp size={16} color="#2563eb" /> Doanh thu gộp (GMV)
                </span>
                <MoreHorizontal size={17} color="#94a3b8" />
              </div>
              <div>
                <div style={{ fontSize: '1.52rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  {formatVND(summary.gross_gmv)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      backgroundColor: (summary.gmv_growth_pct || 0) >= 0 ? '#dcfce7' : '#fee2e2',
                      color: (summary.gmv_growth_pct || 0) >= 0 ? '#16a34a' : '#ef4444',
                    }}
                  >
                    {(summary.gmv_growth_pct || 0) >= 0 ? '+' : ''}
                    {summary.gmv_growth_pct || 0}%
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500 }}>So với kỳ trước</span>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#64748b', paddingTop: '6px', borderTop: '1px dashed #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
                <span>Phí Sàn ({summary.current_commission_rate_percent ?? 10}%):</span>
                <strong style={{ color: '#ef4444' }}>-{formatCompactVND(summary.platform_commission)} ₫</strong>
              </div>
            </div>

            {/* Card 3: Giá trị đơn TB & Số đơn Paid */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                padding: '20px',
                border: '1px solid #eef2f6',
                boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 700, color: '#334155' }}>
                  <ShoppingBag size={16} color="#ea580c" /> Đơn Paid &amp; AOV
                </span>
                <MoreHorizontal size={17} color="#94a3b8" />
              </div>
              <div>
                <div style={{ fontSize: '1.52rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  {(summary.paid_orders_count ?? 0).toLocaleString('vi-VN')} đơn
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      backgroundColor: '#e0f2fe',
                      color: '#0284c7',
                    }}
                  >
                    TB: {formatCompactVND(summary.avg_order_value)} ₫
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500 }}>Giá trị đơn TB</span>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#64748b', paddingTop: '6px', borderTop: '1px dashed #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
                <span>Đã quyết toán lũy kế:</span>
                <strong style={{ color: '#4f46e5' }}>{formatCompactVND(escrowWallet.settled_payout_total)} ₫</strong>
              </div>
            </div>

            {/* Card 4: Đánh giá Uy tín & Chờ giải ngân Escrow */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                padding: '20px',
                border: '1px solid #eef2f6',
                boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', borderBottom: '1px solid #f1f5f9', paddingBottom: '10px' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontSize: '0.84rem', fontWeight: 700, color: '#334155' }}>
                  <Star size={16} color="#f59e0b" /> Đánh giá &amp; Escrow
                </span>
                <MoreHorizontal size={17} color="#94a3b8" />
              </div>
              <div>
                <div style={{ fontSize: '1.52rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  {reputation.total_reviews > 0 ? `${reputation.avg_rating} ★` : 'Chưa có ★'}{' '}
                  <span style={{ fontSize: '0.86rem', color: '#64748b', fontWeight: 700 }}>
                    ({reputation.total_reviews ?? 0})
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      backgroundColor: '#dcfce7',
                      color: '#16a34a',
                    }}
                  >
                    {operations.inquiries?.response_rate_pct ?? 100}%
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500 }}>Phản hồi hỏi đáp</span>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#64748b', paddingTop: '6px', borderTop: '1px dashed #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
                <span>Đang giữ Escrow:</span>
                <strong style={{ color: '#d97706' }}>{formatCompactVND(escrowWallet.pending_escrow_total)} ₫</strong>
              </div>
            </div>
          </div>

          <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#64748b', paddingLeft: '2px' }}>
            Tổng quan doanh thu &amp; thị trường khách quốc tế ▾
          </div>

          {/* MIDDLE SPLIT: CAPSULE BAR CHART + CUSTOMER BY COUNTRY WORLD MAP CARD */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(0, 1.48fr) minmax(275px, 1fr)',
              gap: '18px',
              alignItems: 'stretch',
            }}
          >
            {/* LEFT: PILL-TOP CAPSULE BAR CHART */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                padding: '22px',
                border: '1px solid #eef2f6',
                boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '14px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.02rem', fontWeight: 800, color: '#0f172a' }}>
                    Tăng trưởng Doanh thu Gộp (GMV) &amp; Thực nhận (Net)
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '0.71rem',
                        fontWeight: 800,
                        backgroundColor: (summary.net_growth_pct || 0) >= 0 ? '#dcfce7' : '#fee2e2',
                        color: (summary.net_growth_pct || 0) >= 0 ? '#16a34a' : '#ef4444',
                      }}
                    >
                      {(summary.net_growth_pct || 0) >= 0 ? '+' : ''}
                      {summary.net_growth_pct || 0}%
                    </span>
                    <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                      Kỳ thống kê: {activeFilterLabel}
                    </span>
                  </div>
                </div>

                <div
                  style={{
                    display: 'inline-flex',
                    padding: '3px',
                    borderRadius: '999px',
                    backgroundColor: '#f8fafc',
                    border: '1px solid #e2e8f0',
                  }}
                >
                  {GRANULARITY_OPTIONS.map((opt) => {
                    const active = granularity === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setGranularity(opt.id)}
                        style={{
                          padding: '4px 11px',
                          borderRadius: '999px',
                          border: 'none',
                          backgroundColor: active ? '#4f46e5' : 'transparent',
                          color: active ? '#ffffff' : '#64748b',
                          fontWeight: 700,
                          fontSize: '0.73rem',
                          cursor: 'pointer',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <PartnerCapsuleChart
                series={dashboardData?.series || []}
                hoveredIdx={hoveredChartIdx}
                onHoverIdx={setHoveredChartIdx}
              />

              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.74rem', color: '#64748b', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#2bb3ff' }} />
                  Doanh thu gộp (GMV)
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#4f46e5' }} />
                  Kỳ cao điểm / Đang chọn
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                  Thực nhận sau phí (Net)
                </span>
              </div>
            </div>

            {/* RIGHT: CUSTOMER BY COUNTRY (WORLD MAP VECTOR 1024x605 + CIRCULAR FLAGS) */}
            <div
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                padding: '22px 20px',
                border: '1px solid #eef2f6',
                boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '12px',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                <h3 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 800, color: '#0f172a' }}>
                  Khách hàng theo Quốc gia
                </h3>
                <button
                  type="button"
                  onClick={() => countryTableRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
                  style={{
                    padding: '4px 11px',
                    borderRadius: '999px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#4f46e5',
                    fontSize: '0.72rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Xem tất cả
                </button>
              </div>

              <PartnerWorldMapSVG countries={rawCountryStats} />

              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {rawCountryStats.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '18px 8px', color: '#94a3b8', fontSize: '0.8rem' }}>
                    Chưa có dữ liệu quốc tịch khách hàng.
                  </div>
                ) : (
                  rawCountryStats.slice(0, 4).map((item) => (
                    <div
                      key={item.nationality}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '10px',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0 }}>
                        <CountryFlagBadge nationality={item.nationality} size={34} />
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontSize: '0.85rem',
                              fontWeight: 700,
                              color: '#1e293b',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {item.nationality}
                          </div>
                          <div style={{ fontSize: '0.71rem', color: '#94a3b8', fontWeight: 600 }}>
                            {item.total_usage} lượt • {item.customers_count} khách
                          </div>
                        </div>
                      </div>
                      <strong style={{ fontSize: '0.9rem', fontWeight: 800, color: '#334155', flexShrink: 0 }}>
                        {item.usage_share_pct}%
                      </strong>
                    </div>
                  ))
                )}
              </div>
            </div>
          </div>
        </div>

        {/* =================== RIGHT INSIGHTS RAIL (334px) =================== */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* 1. MINI CALENDAR WIDGET */}
          <PartnerCalendarWidget
            activePaidDates={activePaidDates}
            selectedDayFilter={startDate && startDate === endDate ? startDate : null}
            onSelectDay={handleSelectCalendarDay}
          />

          {/* 2. COLORED OPERATIONAL CARDS (CORAL / SKY BLUE / EMERALD) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', paddingLeft: '4px' }}>
              Tác vụ nhanh &amp; Vận hành đại lý
            </div>

            <button
              type="button"
              onClick={() => onNavigateTab && onNavigateTab('contacts')}
              style={{
                width: '100%',
                padding: '13px 16px',
                borderRadius: '14px',
                border: 'none',
                background: 'linear-gradient(135deg, #ef4444, #f87171)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                cursor: 'pointer',
                textAlign: 'left',
                boxShadow: '0 6px 16px rgba(239, 68, 68, 0.24)',
              }}
            >
              <div>
                <div style={{ fontSize: '0.72rem', opacity: 0.9, fontWeight: 600 }}>
                  Hộp thư khách hàng &amp; Đơn chờ
                </div>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, marginTop: '1px' }}>
                  {operations.inquiries?.new || 0} hỏi đáp mới • {operations.booking_funnel?.pending_or_awaiting || 0} đơn chờ TT
                </div>
              </div>
              <ChevronRight size={16} />
            </button>

            <button
              type="button"
              onClick={() => onNavigateTab && onNavigateTab('services')}
              style={{
                width: '100%',
                padding: '13px 16px',
                borderRadius: '14px',
                border: 'none',
                background: 'linear-gradient(135deg, #0ea5e9, #38bdf8)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                cursor: 'pointer',
                textAlign: 'left',
                boxShadow: '0 6px 16px rgba(14, 165, 233, 0.24)',
              }}
            >
              <div>
                <div style={{ fontSize: '0.72rem', opacity: 0.9, fontWeight: 600 }}>
                  Danh mục Dịch vụ &amp; Quốc gia
                </div>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, marginTop: '1px' }}>
                  {operations.portfolio?.published_services || 0}/{operations.portfolio?.total_services || 0} đang bán • {rawCountryStats.length} quốc gia
                </div>
              </div>
              <ChevronRight size={16} />
            </button>

            <button
              type="button"
              onClick={openWithdrawModal}
              style={{
                width: '100%',
                padding: '13px 16px',
                borderRadius: '14px',
                border: 'none',
                background: 'linear-gradient(135deg, #16a34a, #22c55e)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
                cursor: 'pointer',
                textAlign: 'left',
                boxShadow: '0 6px 16px rgba(34, 197, 94, 0.24)',
              }}
            >
              <div>
                <div style={{ fontSize: '0.72rem', opacity: 0.9, fontWeight: 600 }}>
                  Số dư Ví khả dụng rút về NH
                </div>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, marginTop: '1px' }}>
                  {formatVND(walletBalance)}
                </div>
              </div>
              <ChevronRight size={16} />
            </button>
          </div>

          {/* 3. MULTI-SEGMENT DONUT CHART CARD */}
          <PartnerInsightsDonutCard
            uniqueCustomers={summary.unique_customers_count || 0}
            mode={rightInsightTab}
            onChangeMode={setRightInsightTab}
            operations={operations}
            reputation={reputation}
          />
        </div>
      </div>

      {/* ======================================================================= */}
      {/* 2. BẢNG THỐNG KÊ QUỐC GIA KHÁCH HÀNG SỬ DỤNG DỊCH VỤ CỦA ĐẠI LÝ         */}
      {/* ======================================================================= */}
      <div
        ref={countryTableRef}
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          padding: '22px 24px',
          border: '1px solid #eef2f6',
          boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
          display: 'flex',
          flexDirection: 'column',
          gap: '18px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '14px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Globe size={20} color="#0284c7" />
              <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800, color: '#0f172a' }}>
                Bảng Thống kê Quốc gia Khách hàng Sử dụng Dịch vụ
              </h3>
              <span style={{ padding: '3px 10px', borderRadius: '999px', backgroundColor: '#e0f2fe', color: '#0369a1', fontSize: '0.73rem', fontWeight: 800 }}>
                {rawCountryStats.length} quốc gia
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Phân tích thị trường du khách &amp; expat quốc tế đặt chỗ hoặc gửi hỏi đáp tới các bài đăng của đại lý bạn.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', width: '230px' }}>
              <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Tìm quốc gia / quốc tịch..."
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  fontSize: '0.8rem',
                }}
              />
            </div>

            <select
              value={countrySortBy}
              onChange={(e) => setCountrySortBy(e.target.value)}
              style={{
                padding: '8px 12px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#ffffff',
                fontSize: '0.8rem',
                fontWeight: 700,
                color: '#0f172a',
              }}
            >
              <option value="total_usage">Sắp xếp: Nhiều lượt sử dụng nhất</option>
              <option value="total_spent">Sắp xếp: Tổng chi tiêu cao nhất</option>
              <option value="customers_count">Sắp xếp: Số khách nhiều nhất</option>
            </select>
          </div>
        </div>

        <div style={{ borderRadius: '14px', border: '1px solid #eef2f6', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                <th style={{ padding: '11px 14px', fontWeight: 800, width: '64px', textAlign: 'center' }}>Hạng</th>
                <th style={{ padding: '11px 14px', fontWeight: 800 }}>Quốc gia / Quốc tịch</th>
                <th style={{ padding: '11px 12px', fontWeight: 800, textAlign: 'center' }}>Số khách</th>
                <th style={{ padding: '11px 12px', fontWeight: 800, textAlign: 'center' }}>Khách thân thiết</th>
                <th style={{ padding: '11px 12px', fontWeight: 800, textAlign: 'center' }}>Số Booking</th>
                <th style={{ padding: '11px 12px', fontWeight: 800, textAlign: 'center' }}>Lượt Hỏi đáp</th>
                <th style={{ padding: '11px 14px', fontWeight: 800, textAlign: 'center' }}>Tổng lượt tương tác</th>
                <th style={{ padding: '11px 14px', fontWeight: 800, minWidth: '135px' }}>Tỷ trọng</th>
                <th style={{ padding: '11px 16px', fontWeight: 800, textAlign: 'right' }}>Chi tiêu (Paid)</th>
              </tr>
            </thead>
            <tbody>
              {filteredCountryStats.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: '30px', textAlign: 'center', color: '#94a3b8' }}>
                    Chưa có dữ liệu khách hàng theo quốc gia trong kỳ này.
                  </td>
                </tr>
              ) : (
                filteredCountryStats.map((c, idx) => {
                  const rankColors = ['#f59e0b', '#64748b', '#b45309'];
                  return (
                    <tr key={c.nationality} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            width: '25px',
                            height: '25px',
                            borderRadius: '7px',
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: idx < 3 ? rankColors[idx] : '#f1f5f9',
                            color: idx < 3 ? '#ffffff' : '#475569',
                            fontWeight: 800,
                            fontSize: '0.74rem',
                          }}
                        >
                          #{idx + 1}
                        </span>
                      </td>
                      <td style={{ padding: '11px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <CountryFlagBadge nationality={c.nationality} size={30} />
                          <strong style={{ color: '#0f172a' }}>{c.nationality}</strong>
                        </div>
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'center', fontWeight: 700, color: '#334155' }}>
                        {c.customers_count}
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'center', fontWeight: 700, color: '#b45309' }}>
                        {c.repeat_customers}
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'center' }}>
                        <strong style={{ color: '#2563eb' }}>{c.booking_count}</strong>
                        {c.paid_booking_count > 0 && (
                          <div style={{ fontSize: '0.68rem', color: '#059669', fontWeight: 700 }}>
                            ({c.paid_booking_count} Paid)
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '11px 12px', textAlign: 'center', fontWeight: 800, color: '#ea580c' }}>
                        {c.inquiry_count}
                      </td>
                      <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                        <span
                          style={{
                            padding: '3px 11px',
                            borderRadius: '999px',
                            backgroundColor: '#4f46e5',
                            color: '#ffffff',
                            fontWeight: 800,
                            fontSize: '0.78rem',
                          }}
                        >
                          {c.total_usage} lượt
                        </span>
                      </td>
                      <td style={{ padding: '11px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{ flex: 1, height: '6px', backgroundColor: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${Math.max(c.usage_share_pct > 0 ? 4 : 0, c.usage_share_pct)}%`,
                                height: '100%',
                                background: 'linear-gradient(90deg, #2bb3ff, #4f46e5)',
                                borderRadius: '999px',
                              }}
                            />
                          </div>
                          <strong style={{ fontSize: '0.78rem', color: '#0f172a', minWidth: '36px', textAlign: 'right' }}>
                            {c.usage_share_pct}%
                          </strong>
                        </div>
                      </td>
                      <td style={{ padding: '11px 16px', textAlign: 'right', fontWeight: 800, color: '#059669', whiteSpace: 'nowrap' }}>
                        {formatVND(c.total_spent)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ======================================================================= */}
      {/* 3. HIỆU SUẤT DỊCH VỤ & VÍ ĐỐI TÁC / TÀI KHOẢN NAPAS / KHÁCH TIÊU BIỂU   */}
      {/* ======================================================================= */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1.45fr) minmax(320px, 1fr)',
          gap: '20px',
          alignItems: 'start',
        }}
      >
        {/* LEFT: PER-SERVICE / TOUR DETAILED ANALYTICS */}
        <div
          style={{
            backgroundColor: '#ffffff',
            borderRadius: '20px',
            padding: '22px',
            border: '1px solid #eef2f6',
            boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
            display: 'flex',
            flexDirection: 'column',
            gap: '16px',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '12px' }}>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                <Award size={18} color="#f59e0b" /> Thống kê Chi tiết Doanh thu &amp; Lượng khách theo Tour / Dịch vụ
              </h3>
              <p style={{ margin: '3px 0 0', fontSize: '0.79rem', color: '#64748b' }}>
                Theo dõi doanh thu GMV/Net, số khách (Người lớn / Trẻ em / Miễn phí), tỷ lệ lấp đầy ghế và bấm xem danh sách khách từng Tour
              </p>
            </div>
          </div>

          {/* 3 MINI-KPI TỔNG HỢP LƯỢNG KHÁCH & LẤP ĐẦY */}
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px' }}>
            <div style={{ padding: '12px 14px', borderRadius: '14px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0369a1' }}>Tổng lượt khách phục vụ</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#0c4a6e', marginTop: '2px' }}>
                {(summary.total_guests_served || 0).toLocaleString('vi-VN')} khách
              </div>
              <div style={{ fontSize: '0.7rem', color: '#0284c7', fontWeight: 600, marginTop: '2px' }}>
                Tour: {summary.total_adult_guests || 0} NL • {summary.total_child_guests || 0} TE • {summary.total_free_child_guests || 0} MP
              </div>
            </div>

            <div style={{ padding: '12px 14px', borderRadius: '14px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#047857' }}>Tỷ lệ lấp đầy Tour TB</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#065f46', marginTop: '2px' }}>
                {summary.avg_tour_occupancy_pct || 0}%
              </div>
              <div style={{ fontSize: '0.7rem', color: '#059669', fontWeight: 600, marginTop: '2px' }}>
                Trên tổng sức chứa các đợt khởi hành
              </div>
            </div>

            <div style={{ padding: '12px 14px', borderRadius: '14px', backgroundColor: '#fefce8', border: '1px solid #fde68a' }}>
              <div style={{ fontSize: '0.72rem', fontWeight: 700, color: '#a16207' }}>Dịch vụ phát sinh đơn</div>
              <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#713f12', marginTop: '2px' }}>
                {(dashboardData?.service_performance || []).filter((s) => s.paid_booking_count > 0).length} / {(dashboardData?.service_performance || []).length}
              </div>
              <div style={{ fontSize: '0.7rem', color: '#b45309', fontWeight: 600, marginTop: '2px' }}>
                AOV toàn kỳ: {formatCompactVND(summary.avg_order_value || 0)} ₫/đơn
              </div>
            </div>
          </div>

          {/* BIỂU ĐỒ NGANG SO SÁNH TOP 5 TOUR / DỊCH VỤ */}
          {filteredServicePerf.length > 0 && (
            <div style={{ padding: '14px 16px', borderRadius: '14px', backgroundColor: '#f8fafc', border: '1px solid #eef2f6' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '0.8rem', fontWeight: 800, color: '#1e293b' }}>
                  Top 5 Dịch vụ / Tour nổi bật theo {serviceChartMetric === 'gross_gmv' ? 'Doanh thu GMV' : 'Số lượng khách'}
                </span>
                <div style={{ display: 'inline-flex', gap: '4px', backgroundColor: '#e2e8f0', padding: '3px', borderRadius: '8px' }}>
                  <button
                    type="button"
                    onClick={() => setServiceChartMetric('gross_gmv')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      backgroundColor: serviceChartMetric === 'gross_gmv' ? '#ffffff' : 'transparent',
                      color: serviceChartMetric === 'gross_gmv' ? '#0284c7' : '#475569',
                    }}
                  >
                    Doanh thu GMV
                  </button>
                  <button
                    type="button"
                    onClick={() => setServiceChartMetric('total_guests')}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '6px',
                      border: 'none',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                      backgroundColor: serviceChartMetric === 'total_guests' ? '#ffffff' : 'transparent',
                      color: serviceChartMetric === 'total_guests' ? '#059669' : '#475569',
                    }}
                  >
                    Số lượng khách
                  </button>
                </div>
              </div>
              {(() => {
                const top5 = [...filteredServicePerf]
                  .sort((a, b) => Number(b[serviceChartMetric] || 0) - Number(a[serviceChartMetric] || 0))
                  .slice(0, 5);
                const maxVal = Math.max(...top5.map((x) => Number(x[serviceChartMetric] || 0)), 1);
                return (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                    {top5.map((item) => {
                      const val = Number(item[serviceChartMetric] || 0);
                      const pct = Math.max(4, Math.round((val / maxVal) * 100));
                      return (
                        <div
                          key={item.service_id}
                          onClick={() => openServiceDetailModal(item)}
                          style={{ cursor: 'pointer' }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem', marginBottom: '3px', gap: '8px' }}>
                            <span style={{ fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {item.title}
                            </span>
                            <span style={{ fontWeight: 800, color: serviceChartMetric === 'gross_gmv' ? '#0284c7' : '#059669', flexShrink: 0 }}>
                              {serviceChartMetric === 'gross_gmv'
                                ? formatVND(val)
                                : `${val} khách (${item.paid_booking_count} đơn)`}
                            </span>
                          </div>
                          <div style={{ width: '100%', height: '8px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${val > 0 ? pct : 0}%`,
                                height: '100%',
                                borderRadius: '999px',
                                background: serviceChartMetric === 'gross_gmv'
                                  ? 'linear-gradient(90deg, #0284c7, #38bdf8)'
                                  : 'linear-gradient(90deg, #059669, #34d399)',
                                transition: 'width 0.3s ease',
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
            </div>
          )}

          {/* THANH TÌM KIẾM, LỌC LOẠI HÌNH & SẮP XẾP */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ position: 'relative', flex: '1 1 200px', minWidth: '180px' }}>
              <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                value={serviceSearch}
                onChange={(e) => setServiceSearch(e.target.value)}
                placeholder="Tìm theo tên Tour / Dịch vụ..."
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '7px 10px 7px 30px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.8rem',
                  color: '#0f172a',
                  outline: 'none',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center' }}>
              <select
                value={serviceTypeFilter}
                onChange={(e) => setServiceTypeFilter(e.target.value)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                <option value="all">Tất cả loại hình</option>
                <option value="tour">Tour du lịch</option>
                <option value="house">Căn hộ &amp; Nhà ở</option>
                <option value="vehicle">Thuê xe</option>
                <option value="sim">SIM / eSIM</option>
                <option value="job">Tuyển dụng</option>
              </select>

              <select
                value={serviceSortBy}
                onChange={(e) => setServiceSortBy(e.target.value)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  color: '#334155',
                  cursor: 'pointer',
                }}
              >
                <option value="gross_gmv">Sắp xếp: Doanh thu cao nhất</option>
                <option value="total_guests">Sắp xếp: Đông khách nhất</option>
                <option value="paid_booking_count">Sắp xếp: Đơn Paid nhiều nhất</option>
                <option value="occupancy_pct">Sắp xếp: Lấp đầy cao nhất</option>
                <option value="avg_rating">Sắp xếp: Đánh giá cao nhất</option>
              </select>
            </div>
          </div>

          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '10px 10px', fontWeight: 800 }}>Dịch vụ / Tour</th>
                  <th style={{ padding: '10px 8px', fontWeight: 800, textAlign: 'center' }}>Số khách</th>
                  <th style={{ padding: '10px 8px', fontWeight: 800, textAlign: 'center' }}>Đơn Paid / Hủy</th>
                  <th style={{ padding: '10px 8px', fontWeight: 800, textAlign: 'center' }}>Lấp đầy / Sao</th>
                  <th style={{ padding: '10px 10px', fontWeight: 800, textAlign: 'right' }}>Doanh thu GMV</th>
                  <th style={{ padding: '10px 10px', fontWeight: 800, textAlign: 'right' }}>Thực nhận Net</th>
                  <th style={{ padding: '10px 8px', fontWeight: 800, textAlign: 'center' }}>Chi tiết</th>
                </tr>
              </thead>
              <tbody>
                {filteredServicePerf.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '28px', textAlign: 'center', color: '#94a3b8' }}>
                      Không tìm thấy dịch vụ / tour nào khớp bộ lọc.
                    </td>
                  </tr>
                ) : (
                  filteredServicePerf.map((svc) => {
                    const typeMeta = SERVICE_TYPE_LABELS[svc.service_type] || {
                      label: svc.service_type,
                      color: '#475569',
                      bg: '#f1f5f9',
                    };
                    const cancelTotal = (svc.cancelled_count || 0) + (svc.refunded_count || 0);
                    return (
                      <tr key={svc.service_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '11px 10px', maxWidth: '230px' }}>
                          <div style={{ fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {svc.title}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '3px', flexWrap: 'wrap' }}>
                            <span style={{ padding: '1px 7px', borderRadius: '999px', backgroundColor: typeMeta.bg, color: typeMeta.color, fontSize: '0.67rem', fontWeight: 800 }}>
                              {typeMeta.label}
                            </span>
                            {svc.share_pct > 0 && (
                              <span style={{ fontSize: '0.69rem', color: '#64748b', fontWeight: 600 }}>
                                {svc.share_pct}% GMV
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '11px 8px', textAlign: 'center' }}>
                          <div style={{ fontWeight: 800, color: '#0f172a', fontSize: '0.84rem' }}>
                            {svc.total_guests || 0} {svc.service_type === 'tour' ? 'khách' : 'đv'}
                          </div>
                          {svc.service_type === 'tour' && (
                            <div style={{ fontSize: '0.68rem', color: '#64748b', whiteSpace: 'nowrap' }}>
                              {svc.adult_guests || 0} NL • {svc.child_guests || 0} TE{svc.free_child_guests > 0 ? ` • ${svc.free_child_guests} MP` : ''}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '11px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <span style={{ fontWeight: 800, color: '#0284c7' }}>{svc.paid_booking_count}</span>
                          <span style={{ color: '#94a3b8', margin: '0 3px' }}>/</span>
                          <span style={{ fontWeight: 700, color: cancelTotal > 0 ? '#dc2626' : '#94a3b8' }}>{cancelTotal}</span>
                        </td>
                        <td style={{ padding: '11px 8px', textAlign: 'center' }}>
                          {svc.service_type === 'tour' && svc.total_capacity > 0 ? (
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                              <span style={{ fontSize: '0.73rem', fontWeight: 800, color: svc.occupancy_pct >= 70 ? '#059669' : '#0284c7' }}>
                                {svc.occupancy_pct}% ({svc.booked_seats}/{svc.total_capacity})
                              </span>
                              <span style={{ fontSize: '0.68rem', color: '#d97706', fontWeight: 700 }}>
                                {svc.avg_rating ? `${svc.avg_rating} ★ (${svc.review_count})` : 'Chưa có ★'}
                              </span>
                            </div>
                          ) : (
                            <span style={{ fontWeight: 700, color: '#d97706', fontSize: '0.76rem' }}>
                              {svc.avg_rating ? `${svc.avg_rating} ★ (${svc.review_count})` : '—'}
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '11px 10px', textAlign: 'right', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                          <div>{formatVND(svc.gross_gmv)}</div>
                          {svc.avg_order_value > 0 && (
                            <div style={{ fontSize: '0.68rem', color: '#64748b', fontWeight: 600 }}>
                              AOV: {formatCompactVND(svc.avg_order_value)}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '11px 10px', textAlign: 'right', fontWeight: 800, color: '#059669', whiteSpace: 'nowrap' }}>
                          {formatVND(svc.net_revenue)}
                        </td>
                        <td style={{ padding: '11px 8px', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={() => openServiceDetailModal(svc)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '5px 9px',
                              borderRadius: '8px',
                              border: '1px solid #bae6fd',
                              backgroundColor: '#f0f9ff',
                              color: '#0369a1',
                              fontSize: '0.72rem',
                              fontWeight: 700,
                              cursor: 'pointer',
                              whiteSpace: 'nowrap',
                            }}
                          >
                            <Eye size={13} /> Xem
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>

        {/* RIGHT: BANK SETTLEMENT & WITHDRAWAL CARD + TOP FOREIGNER CUSTOMERS */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              border: '1px solid #eef2f6',
              boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CreditCard size={18} color="#2563eb" />
                <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#0f172a' }}>
                  Ví Đối tác &amp; Tài khoản Napas
                </h4>
              </div>
              {onNavigateTab && (
                <button
                  type="button"
                  onClick={() => onNavigateTab('profile')}
                  style={{ background: 'none', border: 'none', color: '#2563eb', fontSize: '0.76rem', fontWeight: 700, cursor: 'pointer' }}
                >
                  Cập nhật STK →
                </button>
              )}
            </div>

            <div
              style={{
                padding: '12px 14px',
                borderRadius: '14px',
                background: 'linear-gradient(135deg, #4f46e5, #2563eb)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '10px',
              }}
            >
              <div>
                <div style={{ fontSize: '0.72rem', opacity: 0.9, fontWeight: 600 }}>Số dư Ví khả dụng</div>
                <div style={{ fontSize: '1.25rem', fontWeight: 800, marginTop: '2px' }}>
                  {formatVND(walletBalance)}
                </div>
              </div>
              <button
                type="button"
                onClick={openWithdrawModal}
                style={{
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: '#ffffff',
                  color: '#4f46e5',
                  fontSize: '0.78rem',
                  fontWeight: 800,
                  cursor: 'pointer',
                }}
              >
                Rút tiền ngay
              </button>
            </div>

            {bankInfo?.bank_account_no ? (
              <div style={{ backgroundColor: '#f8fafc', padding: '12px 14px', borderRadius: '12px', border: '1px solid #eef2f6', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Ngân hàng</div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 800, color: '#0f172a' }}>{bankInfo.bank_code || 'MB'}</div>
                </div>
                <div>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Số tài khoản</div>
                  <div style={{ fontSize: '0.92rem', fontWeight: 800, color: '#0284c7', letterSpacing: '0.5px' }}>
                    {bankInfo.bank_account_no}
                  </div>
                </div>
                <div style={{ gridColumn: '1 / -1' }}>
                  <div style={{ fontSize: '0.72rem', color: '#64748b' }}>Chủ tài khoản thụ hưởng</div>
                  <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#0f172a' }}>
                    {bankInfo.bank_account_holder || bankInfo.business_name}
                  </div>
                </div>
              </div>
            ) : (
              <div style={{ padding: '12px 14px', backgroundColor: '#fffbeb', borderRadius: '12px', border: '1px solid #fde68a', fontSize: '0.79rem', color: '#b45309' }}>
                Bạn chưa cấu hình STK mặc định. Bạn vẫn có thể nhập STK khi bấm <strong>Rút tiền ngay</strong> hoặc cập nhật tại mục <strong>Hồ sơ Đại lý</strong>.
              </div>
            )}
          </div>

          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              border: '1px solid #eef2f6',
              boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
              padding: '20px',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '7px' }}>
              <Users size={17} color="#7c3aed" /> Khách hàng Nước ngoài tiêu biểu
            </h4>

            {(dashboardData?.top_customers || []).length === 0 ? (
              <div style={{ padding: '18px 8px', textAlign: 'center', color: '#94a3b8', fontSize: '0.8rem' }}>
                Chưa có dữ liệu khách hàng tương tác trong kỳ này.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '9px' }}>
                {(dashboardData?.top_customers || []).slice(0, 6).map((cust) => (
                  <div
                    key={cust.user_id}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '12px',
                      backgroundColor: '#f8fafc',
                      border: '1px solid #eef2f6',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '9px', minWidth: 0 }}>
                      <CountryFlagBadge nationality={cust.nationality} size={28} />
                      <div style={{ minWidth: 0 }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontWeight: 800, fontSize: '0.83rem', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            {cust.full_name}
                          </span>
                          {cust.is_repeat && (
                            <span style={{ padding: '1px 6px', borderRadius: '999px', backgroundColor: '#fef3c7', color: '#b45309', fontSize: '0.66rem', fontWeight: 800 }}>
                              Thân thiết
                            </span>
                          )}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                          {cust.nationality} • {cust.booking_count} đơn • {cust.inquiry_count} hỏi đáp
                        </div>
                      </div>
                    </div>
                    <div style={{ textAlign: 'right', flexShrink: 0, fontWeight: 800, fontSize: '0.83rem', color: '#059669' }}>
                      {formatVND(cust.total_spent)}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* ======================================================================= */}
      {/* 4. LỊCH SỬ RÚT TIỀN VÍ VỀ TÀI KHOẢN NGÂN HÀNG                           */}
      {/* ======================================================================= */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          border: '1px solid #eef2f6',
          boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
          padding: '22px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '14px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h3 style={{ fontSize: '1.06rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
                Lịch sử Rút tiền Ví về Ngân hàng ({withdrawals.length})
              </h3>
              {pendingWithdrawalsCount > 0 && (
                <span style={{ padding: '2px 9px', borderRadius: '999px', backgroundColor: '#fef3c7', color: '#b45309', fontSize: '0.73rem', fontWeight: 800 }}>
                  {pendingWithdrawalsCount} lệnh đang chờ Sàn chuyển khoản
                </span>
              )}
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              Theo dõi trạng thái xử lý các lệnh rút tiền từ Ví điện tử đối tác về tài khoản ngân hàng thụ hưởng
            </p>
          </div>

          <button
            type="button"
            onClick={openWithdrawModal}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '10px',
              backgroundColor: '#ecfdf5',
              border: '1px solid #a7f3d0',
              color: '#047857',
              fontSize: '0.8rem',
              fontWeight: 800,
              cursor: 'pointer',
            }}
          >
            <Wallet size={14} /> + Tạo lệnh rút tiền mới
          </button>
        </div>

        {withdrawals.length === 0 ? (
          <div style={{ padding: '28px 16px', textAlign: 'center', backgroundColor: '#f8fafc', borderRadius: '14px', border: '1px dashed #cbd5e1', color: '#64748b', fontSize: '0.84rem' }}>
            Bạn chưa thực hiện lệnh rút tiền Ví nào. Khi Sàn giải ngân doanh thu vào Ví, bạn có thể bấm <strong>Rút tiền Ví</strong> bất cứ lúc nào.
          </div>
        ) : (
          <div style={{ borderRadius: '14px', border: '1px solid #eef2f6', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '10px 12px', fontWeight: 800 }}>Mã lệnh</th>
                  <th style={{ padding: '10px 12px', fontWeight: 800, textAlign: 'right' }}>Số tiền rút</th>
                  <th style={{ padding: '10px 12px', fontWeight: 800 }}>Tài khoản ngân hàng nhận</th>
                  <th style={{ padding: '10px 12px', fontWeight: 800 }}>Thời gian tạo</th>
                  <th style={{ padding: '10px 12px', fontWeight: 800, textAlign: 'center' }}>Trạng thái</th>
                  <th style={{ padding: '10px 12px', fontWeight: 800 }}>Ghi chú đối soát</th>
                </tr>
              </thead>
              <tbody>
                {withdrawals.map((w) => (
                  <tr key={w.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '11px 12px', fontWeight: 800, color: '#0f172a' }}>#{w.id}</td>
                    <td style={{ padding: '11px 12px', textAlign: 'right', fontWeight: 800, color: '#059669', whiteSpace: 'nowrap' }}>
                      {formatVND(w.amount)}
                    </td>
                    <td style={{ padding: '11px 12px' }}>
                      <div style={{ fontWeight: 700, color: '#0f172a' }}>
                        {w.bank_code} • <span style={{ color: '#0284c7' }}>{w.bank_account_no}</span>
                      </div>
                      <div style={{ fontSize: '0.73rem', color: '#64748b' }}>{w.bank_account_holder}</div>
                    </td>
                    <td style={{ padding: '11px 12px', color: '#475569', whiteSpace: 'nowrap' }}>
                      {formatDateTimeVN(w.created_at)}
                    </td>
                    <td style={{ padding: '11px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      {w.status === 'completed' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#dcfce7', color: '#15803d', padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                          <CheckCircle2 size={13} /> Đã chuyển khoản
                        </span>
                      ) : w.status === 'rejected' ? (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fee2e2', color: '#dc2626', padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                          <XCircle size={13} /> Từ chối (Đã hoàn Ví)
                        </span>
                      ) : (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', backgroundColor: '#fef3c7', color: '#b45309', padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                          <Clock size={13} /> Chờ Sàn chuyển khoản
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '11px 12px', color: '#64748b', fontSize: '0.78rem', maxWidth: '240px' }}>
                      {w.admin_note || (w.status === 'pending' ? 'Đang trong hàng đợi kế toán Sàn xử lý' : '—')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ======================================================================= */}
      {/* 5. BẢNG KÊ CHI TIẾT ĐƠN HÀNG & DÒNG TIỀN QUYẾT TOÁN                     */}
      {/* ======================================================================= */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: '20px',
          border: '1px solid #eef2f6',
          boxShadow: '0 6px 24px rgba(15, 23, 42, 0.035)',
          padding: '22px 24px',
          display: 'flex',
          flexDirection: 'column',
          gap: '16px',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px' }}>
          <div>
            <h3 style={{ fontSize: '1.06rem', fontWeight: 800, color: '#0f172a', margin: 0 }}>
              Bảng kê Chi tiết Đơn hàng &amp; Dòng tiền Quyết toán ({filteredLedger.length})
            </h3>
            <p style={{ margin: '3px 0 0', fontSize: '0.8rem', color: '#64748b' }}>
              Danh sách các giao dịch đã được Sàn xác nhận thanh toán và trạng thái giải ngân về tài khoản đối tác
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', width: '230px' }}>
              <Search size={14} color="#94a3b8" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                value={ledgerSearch}
                onChange={(e) => setLedgerSearch(e.target.value)}
                placeholder="Tìm mã đơn, dịch vụ, khách..."
                style={{
                  width: '100%',
                  padding: '7px 10px 7px 30px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  fontSize: '0.8rem',
                }}
              />
            </div>

            <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
              {[
                { key: 'all', label: 'Tất cả' },
                { key: 'eligible', label: 'Đủ điều kiện giải ngân' },
                { key: 'pending', label: 'Đang giữ Escrow' },
                { key: 'paid', label: 'Đã quyết toán' },
              ].map((f) => (
                <button
                  key={f.key}
                  type="button"
                  onClick={() => setPayoutFilter(f.key)}
                  style={{
                    padding: '6px 11px',
                    borderRadius: '999px',
                    border: payoutFilter === f.key ? '1px solid #4f46e5' : '1px solid #e2e8f0',
                    backgroundColor: payoutFilter === f.key ? '#eef4ff' : '#ffffff',
                    color: payoutFilter === f.key ? '#4f46e5' : '#64748b',
                    fontSize: '0.76rem',
                    fontWeight: payoutFilter === f.key ? 800 : 600,
                    cursor: 'pointer',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {filteredLedger.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '44px 20px', color: '#94a3b8' }}>
            <FileText size={38} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
            <p style={{ margin: 0, fontSize: '0.88rem', fontWeight: 600 }}>
              Chưa có giao dịch đối soát nào phù hợp bộ lọc hiện tại.
            </p>
          </div>
        ) : (
          <div style={{ borderRadius: '14px', border: '1px solid #eef2f6', overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                  <th style={{ padding: '11px 12px', fontWeight: 800 }}>Mã đơn</th>
                  <th style={{ padding: '11px 12px', fontWeight: 800 }}>Dịch vụ / Tour</th>
                  <th style={{ padding: '11px 12px', fontWeight: 800 }}>Khách hàng</th>
                  <th style={{ padding: '11px 12px', fontWeight: 800, textAlign: 'right' }}>Tổng tiền (GMV)</th>
                  <th style={{ padding: '11px 12px', fontWeight: 800, textAlign: 'right' }}>Phí Sàn</th>
                  <th style={{ padding: '11px 12px', fontWeight: 800, textAlign: 'right' }}>Thực nhận (Net)</th>
                  <th style={{ padding: '11px 12px', fontWeight: 800, textAlign: 'center' }}>Trạng thái giải ngân</th>
                </tr>
              </thead>
              <tbody>
                {filteredLedger.map((b) => (
                  <tr key={b.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '12px', fontWeight: 800, color: '#0f172a' }}>#{b.id}</td>
                    <td style={{ padding: '12px', maxWidth: '230px' }}>
                      <div style={{ fontWeight: 700, color: '#1e293b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {b.service_title}
                      </div>
                      <span style={{ fontSize: '0.73rem', color: '#64748b' }}>
                        Ngày đặt: {formatDateVN(b.booked_at)}
                      </span>
                    </td>
                    <td style={{ padding: '12px' }}>
                      <div style={{ fontWeight: 700, color: '#334155' }}>{b.customer_name}</div>
                      <span style={{ fontSize: '0.73rem', color: '#64748b' }}>{b.quantity_label}</span>
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                      {formatVND(b.gross_amount)}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right', color: '#ef4444', fontWeight: 600, whiteSpace: 'nowrap' }}>
                      -{formatVND(b.commission_amount)} ({b.applied_rate_percent}%)
                    </td>
                    <td style={{ padding: '12px', textAlign: 'right', fontWeight: 800, color: '#059669', whiteSpace: 'nowrap' }}>
                      {formatVND(b.net_payout_amount)}
                    </td>
                    <td style={{ padding: '12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      {b.payout_status === 'paid' ? (
                        <span style={{ backgroundColor: '#dcfce7', color: '#15803d', padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                          ✓ Đã quyết toán
                        </span>
                      ) : b.payout_status === 'eligible' ? (
                        <span style={{ backgroundColor: '#e0f2fe', color: '#0369a1', padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 800 }}>
                          ⏳ Đủ điều kiện giải ngân
                        </span>
                      ) : (
                        <span style={{ backgroundColor: '#f1f5f9', color: '#475569', padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 700 }}>
                          Đang giữ bảo lãnh Escrow
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ======================================================================= */}
      {/* 6. MODAL RÚT TIỀN TỪ VÍ ĐỐI TÁC VỀ NGÂN HÀNG NAPAS                      */}
      {/* ======================================================================= */}
      {isWithdrawModalOpen && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(4px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999,
            padding: '20px',
          }}
        >
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '20px',
              width: '100%',
              maxWidth: '500px',
              overflow: 'hidden',
              boxShadow: '0 25px 50px -12px rgba(15, 23, 42, 0.35)',
              border: '1px solid #e2e8f0',
            }}
          >
            <div
              style={{
                padding: '18px 22px',
                backgroundColor: '#0f172a',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <Wallet size={20} color="#34d399" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                    Rút tiền Ví Đối tác về Ngân hàng
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    Khấu trừ trực tiếp từ Ví nội bộ và chuyển khoản qua Napas 24/7
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsWithdrawModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleCreateWithdrawal} style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '15px' }}>
              <div
                style={{
                  padding: '12px 16px',
                  borderRadius: '12px',
                  backgroundColor: '#ecfdf5',
                  border: '1px solid #a7f3d0',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ fontSize: '0.84rem', fontWeight: 700, color: '#065f46' }}>Số dư Ví khả dụng:</span>
                <strong style={{ fontSize: '1.2rem', fontWeight: 800, color: '#059669' }}>
                  {formatVND(walletBalance)}
                </strong>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Số tiền muốn rút (VND — tối thiểu 50.000 ₫)
                </label>
                <input
                  type="number"
                  min="50000"
                  step="1000"
                  required
                  value={withdrawAmount}
                  onChange={(e) => setWithdrawAmount(e.target.value)}
                  placeholder="Nhập số tiền muốn rút..."
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.95rem',
                    fontWeight: 800,
                    color: '#0f172a',
                  }}
                />
                {walletBalance >= 50000 && (
                  <div style={{ display: 'flex', gap: '6px', marginTop: '8px', flexWrap: 'wrap' }}>
                    {[
                      { label: '50% số dư', val: Math.max(50000, Math.floor(walletBalance * 0.5)) },
                      { label: 'Rút tối đa 100%', val: Math.floor(walletBalance) },
                    ].map((chip) => (
                      <button
                        key={chip.label}
                        type="button"
                        onClick={() => setWithdrawAmount(String(chip.val))}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#f8fafc',
                          color: '#0284c7',
                          fontSize: '0.74rem',
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        {chip.label} ({formatVND(chip.val)})
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Ngân hàng thụ hưởng
                  </label>
                  <input
                    type="text"
                    list="vietual-bank-codes"
                    required
                    value={withdrawBankCode}
                    onChange={(e) => setWithdrawBankCode(e.target.value)}
                    placeholder="VD: MB, VCB, TCB..."
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      fontWeight: 600,
                    }}
                  />
                  <datalist id="vietual-bank-codes">
                    {BANK_OPTIONS.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Số tài khoản nhận
                  </label>
                  <input
                    type="text"
                    required
                    value={withdrawAccountNo}
                    onChange={(e) => setWithdrawAccountNo(e.target.value)}
                    placeholder="Nhập số tài khoản..."
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                    }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Tên chủ tài khoản (Không dấu / In hoa)
                </label>
                <input
                  type="text"
                  required
                  value={withdrawAccountHolder}
                  onChange={(e) => setWithdrawAccountHolder(e.target.value)}
                  placeholder="VD: CONG TY TNHH DU LICH..."
                  style={{
                    width: '100%',
                    padding: '9px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.85rem',
                    fontWeight: 700,
                    textTransform: 'uppercase',
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIsWithdrawModalOpen(false)}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  Hủy
                </button>
                <button
                  type="submit"
                  disabled={submittingWithdrawal || walletBalance < 50000}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: walletBalance < 50000 ? '#94a3b8' : '#059669',
                    color: '#ffffff',
                    fontSize: '0.84rem',
                    fontWeight: 800,
                    cursor: submittingWithdrawal || walletBalance < 50000 ? 'not-allowed' : 'pointer',
                  }}
                >
                  <CheckCircle2 size={15} />
                  {submittingWithdrawal ? 'Đang gửi yêu cầu...' : 'Xác nhận Rút tiền'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL DRILL-DOWN CHI TIẾT DOANH THU & LƯỢNG KHÁCH THEO TỪNG TOUR / DỊCH VỤ */}
      {selectedServiceDetail &&
        createPortal(
          <div
            onClick={() => setSelectedServiceDetail(null)}
            style={{
              position: 'fixed',
              inset: 0,
              backgroundColor: 'rgba(15, 23, 42, 0.65)',
              backdropFilter: 'blur(4px)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              zIndex: 9999,
              padding: '16px',
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                backgroundColor: '#ffffff',
                borderRadius: '20px',
                width: '100%',
                maxWidth: '880px',
                maxHeight: '90vh',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                boxShadow: '0 25px 60px rgba(15, 23, 42, 0.3)',
              }}
            >
              {/* Modal Header */}
              <div
                style={{
                  padding: '18px 24px',
                  background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
                  color: '#ffffff',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  gap: '12px',
                }}
              >
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                    <span
                      style={{
                        padding: '2px 9px',
                        borderRadius: '999px',
                        backgroundColor: 'rgba(56, 189, 248, 0.2)',
                        color: '#7dd3fc',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                      }}
                    >
                      {SERVICE_TYPE_LABELS[selectedServiceDetail.service_type]?.label || selectedServiceDetail.service_type}
                    </span>
                    <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                      Kỳ thống kê: {activeFilterLabel}
                    </span>
                  </div>
                  <h3 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 800 }}>
                    {selectedServiceDetail.title}
                  </h3>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedServiceDetail(null)}
                  style={{
                    border: 'none',
                    background: 'rgba(255,255,255,0.1)',
                    color: '#e2e8f0',
                    width: '34px',
                    height: '34px',
                    borderRadius: '10px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <X size={18} />
                </button>
              </div>

              {/* Modal Body */}
              <div style={{ padding: '20px 24px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                {/* 4 KPI RIÊNG CỦA TOUR / DỊCH VỤ */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(175px, 1fr))', gap: '12px' }}>
                  <div style={{ padding: '12px 14px', borderRadius: '12px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0' }}>
                    <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 700 }}>Doanh thu Gộp (GMV)</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0f172a', marginTop: '3px' }}>
                      {formatVND(selectedServiceDetail.gross_gmv)}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#64748b', marginTop: '2px' }}>
                      {selectedServiceDetail.paid_booking_count} đơn Paid • AOV {formatCompactVND(selectedServiceDetail.avg_order_value || 0)}
                    </div>
                  </div>

                  <div style={{ padding: '12px 14px', borderRadius: '12px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0' }}>
                    <div style={{ fontSize: '0.72rem', color: '#047857', fontWeight: 700 }}>Thực nhận ròng (Net)</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#065f46', marginTop: '3px' }}>
                      {formatVND(selectedServiceDetail.net_revenue)}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#059669', marginTop: '2px' }}>
                      Phí Sàn: {formatVND(selectedServiceDetail.commission)}
                    </div>
                  </div>

                  <div style={{ padding: '12px 14px', borderRadius: '12px', backgroundColor: '#f0f9ff', border: '1px solid #bae6fd' }}>
                    <div style={{ fontSize: '0.72rem', color: '#0369a1', fontWeight: 700 }}>Tổng số khách phục vụ</div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#0c4a6e', marginTop: '3px' }}>
                      {selectedServiceDetail.total_guests || 0} {selectedServiceDetail.service_type === 'tour' ? 'khách' : 'đơn vị'}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#0284c7', marginTop: '2px' }}>
                      {selectedServiceDetail.service_type === 'tour'
                        ? `${selectedServiceDetail.adult_guests || 0} NL • ${selectedServiceDetail.child_guests || 0} TE • ${selectedServiceDetail.free_child_guests || 0} Miễn phí`
                        : `Tổng đơn vị đã đặt: ${selectedServiceDetail.total_units || 0}`}
                    </div>
                  </div>

                  <div style={{ padding: '12px 14px', borderRadius: '12px', backgroundColor: '#fefce8', border: '1px solid #fde68a' }}>
                    <div style={{ fontSize: '0.72rem', color: '#a16207', fontWeight: 700 }}>
                      {selectedServiceDetail.service_type === 'tour' ? 'Lấp đầy ghế & Đánh giá' : 'Tỷ lệ hủy & Đánh giá'}
                    </div>
                    <div style={{ fontSize: '1.15rem', fontWeight: 800, color: '#713f12', marginTop: '3px' }}>
                      {selectedServiceDetail.service_type === 'tour' && selectedServiceDetail.total_capacity > 0
                        ? `${selectedServiceDetail.occupancy_pct}% (${selectedServiceDetail.booked_seats}/${selectedServiceDetail.total_capacity})`
                        : `${selectedServiceDetail.cancellation_rate_pct || 0}% hủy`}
                    </div>
                    <div style={{ fontSize: '0.7rem', color: '#b45309', marginTop: '2px' }}>
                      {selectedServiceDetail.avg_rating
                        ? `${selectedServiceDetail.avg_rating} ★ (${selectedServiceDetail.review_count} đánh giá)`
                        : 'Chưa có đánh giá'}
                    </div>
                  </div>
                </div>

                {/* TABS CHUYỂN ĐỔI GIỮA ĐỢT KHỞI HÀNH & DANH SÁCH KHÁCH */}
                <div style={{ display: 'flex', gap: '8px', borderBottom: '1px solid #e2e8f0', paddingBottom: '10px' }}>
                  {selectedServiceDetail.service_type === 'tour' && (
                    <button
                      type="button"
                      onClick={() => setServiceModalTab('departures')}
                      style={{
                        padding: '8px 14px',
                        borderRadius: '10px',
                        border: serviceModalTab === 'departures' ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                        backgroundColor: serviceModalTab === 'departures' ? '#f0f9ff' : '#ffffff',
                        color: serviceModalTab === 'departures' ? '#0369a1' : '#475569',
                        fontSize: '0.82rem',
                        fontWeight: 800,
                        cursor: 'pointer',
                      }}
                    >
                      🗓 Đợt khởi hành ({(selectedServiceDetail.departures_breakdown || []).length})
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setServiceModalTab('customers')}
                    style={{
                      padding: '8px 14px',
                      borderRadius: '10px',
                      border: serviceModalTab === 'customers' ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                      backgroundColor: serviceModalTab === 'customers' ? '#f0f9ff' : '#ffffff',
                      color: serviceModalTab === 'customers' ? '#0369a1' : '#475569',
                      fontSize: '0.82rem',
                      fontWeight: 800,
                      cursor: 'pointer',
                    }}
                  >
                    👥 Danh sách khách đặt ({(selectedServiceDetail.bookings_detail || []).length})
                  </button>
                </div>

                {/* TAB 1: THỐNG KÊ TỪNG ĐỢT KHỞI HÀNH */}
                {serviceModalTab === 'departures' && selectedServiceDetail.service_type === 'tour' && (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                          <th style={{ padding: '9px 10px', fontWeight: 800 }}>Ngày &amp; Giờ khởi hành</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'center' }}>Lấp đầy ghế</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'center' }}>Số khách (NL/TE/MP)</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'center' }}>Đơn Paid</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'right' }}>Doanh thu GMV</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'right' }}>Thực nhận Net</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedServiceDetail.departures_breakdown || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                              Tour này chưa có đợt khởi hành nào được thiết lập.
                            </td>
                          </tr>
                        ) : (
                          (selectedServiceDetail.departures_breakdown || []).map((dep) => (
                            <tr key={dep.departure_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                              <td style={{ padding: '10px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                🗓 {formatDateVN(dep.departure_date)} • {dep.departure_time || '08:00'}
                              </td>
                              <td style={{ padding: '10px', textAlign: 'center', minWidth: '130px' }}>
                                <div style={{ fontSize: '0.75rem', fontWeight: 800, color: dep.occupancy_pct >= 75 ? '#059669' : '#0284c7' }}>
                                  {dep.booked_seats}/{dep.capacity} ghế ({dep.occupancy_pct}%)
                                </div>
                                <div style={{ width: '100%', height: '6px', borderRadius: '999px', backgroundColor: '#e2e8f0', overflow: 'hidden', marginTop: '4px' }}>
                                  <div
                                    style={{
                                      width: `${Math.min(100, dep.occupancy_pct || 0)}%`,
                                      height: '100%',
                                      backgroundColor: dep.occupancy_pct >= 75 ? '#10b981' : '#38bdf8',
                                    }}
                                  />
                                </div>
                              </td>
                              <td style={{ padding: '10px', textAlign: 'center' }}>
                                <strong>{dep.total_guests} khách</strong>
                                <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                  {dep.adult_guests} NL • {dep.child_guests} TE{dep.free_child_guests > 0 ? ` • ${dep.free_child_guests} MP` : ''}
                                </div>
                              </td>
                              <td style={{ padding: '10px', textAlign: 'center', fontWeight: 800, color: '#0284c7' }}>
                                {dep.paid_orders}
                              </td>
                              <td style={{ padding: '10px', textAlign: 'right', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                                {formatVND(dep.gross_gmv)}
                              </td>
                              <td style={{ padding: '10px', textAlign: 'right', fontWeight: 800, color: '#059669', whiteSpace: 'nowrap' }}>
                                {formatVND(dep.net_revenue)}
                              </td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                )}

                {/* TAB 2: DANH SÁCH KHÁCH HÀNG TRONG TOUR / DỊCH VỤ */}
                {serviceModalTab === 'customers' && (
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.8rem' }}>
                      <thead>
                        <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', textAlign: 'left' }}>
                          <th style={{ padding: '9px 10px', fontWeight: 800 }}>Đơn</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800 }}>Khách hàng</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'center' }}>Ngày đi / nhận</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'center' }}>Số khách</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'center' }}>Trạng thái</th>
                          <th style={{ padding: '9px 10px', fontWeight: 800, textAlign: 'right' }}>GMV / Thực nhận</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(selectedServiceDetail.bookings_detail || []).length === 0 ? (
                          <tr>
                            <td colSpan={6} style={{ padding: '24px', textAlign: 'center', color: '#94a3b8' }}>
                              Chưa có khách hàng nào đặt dịch vụ này trong kỳ thống kê.
                            </td>
                          </tr>
                        ) : (
                          (selectedServiceDetail.bookings_detail || []).map((bk) => {
                            const statusColors = {
                              completed: { bg: '#ecfdf5', color: '#059669', label: 'Hoàn thành' },
                              confirmed: { bg: '#eff6ff', color: '#0284c7', label: 'Đã thanh toán' },
                              cancelled: { bg: '#fef2f2', color: '#dc2626', label: 'Đã hủy' },
                              refunded: { bg: '#f5f3ff', color: '#7c3aed', label: 'Đã hoàn tiền' },
                            };
                            const st = statusColors[bk.status] || { bg: '#fefce8', color: '#a16207', label: bk.status };
                            return (
                              <tr key={bk.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                <td style={{ padding: '10px', fontWeight: 800, color: '#0284c7' }}>#{bk.id}</td>
                                <td style={{ padding: '10px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <CountryFlagBadge nationality={bk.nationality} size={26} />
                                    <div>
                                      <div style={{ fontWeight: 700, color: '#0f172a' }}>{bk.customer_name}</div>
                                      <div style={{ fontSize: '0.7rem', color: '#64748b' }}>
                                        {bk.nationality} • {bk.customer_email}
                                      </div>
                                    </div>
                                  </div>
                                </td>
                                <td style={{ padding: '10px', textAlign: 'center', whiteSpace: 'nowrap', fontWeight: 600, color: '#334155' }}>
                                  {bk.departure_date ? formatDateVN(bk.departure_date) : formatDateVN(bk.booked_at)}
                                  {bk.departure_time ? ` • ${bk.departure_time}` : ''}
                                </td>
                                <td style={{ padding: '10px', textAlign: 'center' }}>
                                  <strong>{bk.total_guests}</strong>
                                  {selectedServiceDetail.service_type === 'tour' && (
                                    <div style={{ fontSize: '0.69rem', color: '#64748b' }}>
                                      {bk.adult_quantity} NL • {bk.child_quantity} TE{bk.free_child_quantity > 0 ? ` • ${bk.free_child_quantity} MP` : ''}
                                    </div>
                                  )}
                                </td>
                                <td style={{ padding: '10px', textAlign: 'center' }}>
                                  <span style={{ padding: '3px 8px', borderRadius: '999px', backgroundColor: st.bg, color: st.color, fontSize: '0.7rem', fontWeight: 800 }}>
                                    {st.label}
                                  </span>
                                </td>
                                <td style={{ padding: '10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                  <div style={{ fontWeight: 700, color: '#0f172a' }}>{formatVND(bk.gross_amount)}</div>
                                  <div style={{ fontSize: '0.7rem', fontWeight: 800, color: '#059669' }}>
                                    Net: {formatVND(bk.net_payout_amount)}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
}
