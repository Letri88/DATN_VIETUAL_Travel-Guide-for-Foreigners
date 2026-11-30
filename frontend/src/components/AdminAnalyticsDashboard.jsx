import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  TrendingUp,
  TrendingDown,
  DollarSign,
  Percent,
  Users,
  Building2,
  Calendar,
  RefreshCw,
  Download,
  Settings,
  Search,
  Award,
  Globe,
  ShoppingBag,
  ChevronLeft,
  ChevronRight,
  X,
  CheckCircle2,
  BarChart3,
  FileText,
  MoreHorizontal,
  Activity,
} from 'lucide-react';
import {
  getPlatformRevenueAnalytics,
  getCustomerOverviewAnalytics,
  getProviderRevenueAnalytics,
  getCustomerUsageAnalytics,
  saveCommissionConfig,
} from '../api/adminAnalytics';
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

const DONUT_PALETTE = ['#fb923c', '#38bdf8', '#2dd4bf', '#facc15', '#6366f1', '#f43f5e'];

const SEGMENT_STYLES = {
  VIP: { bg: '#fef3c7', color: '#b45309', border: '#fcd34d' },
  'Tích cực': { bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  'Đã trải nghiệm': { bg: '#e0f2fe', color: '#0369a1', border: '#7dd3fc' },
  'Mới đăng ký': { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' },
};

/**
 * Từ điển ánh xạ Quốc gia / Quốc tịch sang mã ISO 2 ký tự (hiển thị cờ tròn) & tọa độ chuẩn trên Bản đồ Thế giới (1024x605)
 */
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
  if (!norm || norm === 'chưa cập nhật' || norm === 'chưa khai báo') {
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
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
          }}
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

const formatDateTimeVN = (isoStr) => {
  if (!isoStr) return '—';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleDateString('vi-VN', {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  });
};

/**
 * Biểu đồ Cột Bo Tròn kiểu Viên Thuốc (Capsule Pill-Top Bar Chart) theo đúng mẫu thiết kế:
 * - Cột thường màu Xanh Da Trời (#2bb3ff)
 * - Cột đang chọn / cao nhất nổi bật màu Tím Indigo (#4f46e5) kèm nhãn đen nổi trên đỉnh cột
 */
function RevenueCapsuleChart({ series = [], hoveredIndex, onHoverIndex }) {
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
          Chưa có giao dịch Paid/Completed trong kỳ này
        </div>
        <div style={{ fontSize: '0.78rem' }}>
          Chọn &ldquo;Toàn thời gian&rdquo; hoặc khoảng ngày rộng hơn để quan sát biểu đồ.
        </div>
      </div>
    );
  }

  const maxGMV = Math.max(...series.map((s) => Number(s.gmv || 0)), 1_000_000);
  const niceMax = Math.ceil(maxGMV / 500_000) * 500_000;
  const yTicks = [0, 0.25, 0.5, 0.75, 1].map((r) => Math.round(niceMax * r));

  // Mặc định làm nổi bật cột có GMV lớn nhất nếu người dùng chưa rê chuột
  let peakIdx = 0;
  series.forEach((item, idx) => {
    if (Number(item.gmv || 0) >= Number(series[peakIdx]?.gmv || 0)) {
      peakIdx = idx;
    }
  });
  const highlightedIdx = hoveredIndex !== null ? hoveredIndex : peakIdx;

  const count = series.length;
  const slotW = plotW / count;
  const barW = Math.min(34, Math.max(10, slotW * 0.5));

  const points = series.map((item, idx) => {
    const cx = padLeft + slotW * idx + slotW / 2;
    const rawGmvH = (Number(item.gmv || 0) / niceMax) * plotH;
    const gmvH = Number(item.gmv || 0) > 0 ? Math.max(14, rawGmvH) : 6;
    const commH = Number(item.commission || 0) > 0 ? Math.max(6, (Number(item.commission || 0) / niceMax) * plotH) : 0;
    return {
      ...item,
      idx,
      cx,
      gmvH,
      commH,
      gmvY: padTop + plotH - gmvH,
      commY: padTop + plotH - commH,
    };
  });

  const showEveryNth = count > 14 ? Math.ceil(count / 8) : count > 9 ? 2 : 1;
  const activePoint = hoveredIndex !== null && points[hoveredIndex] ? points[hoveredIndex] : null;
  const calloutPoint = points[highlightedIdx] || null;

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <svg
        viewBox={`0 0 ${width} ${height}`}
        style={{ width: '100%', height: 'auto', display: 'block', overflow: 'visible' }}
        onMouseLeave={() => onHoverIndex(null)}
      >
        <defs>
          <linearGradient id="skyCapsuleGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#2bb3ff" />
            <stop offset="100%" stopColor="#38bdf8" />
          </linearGradient>
          <linearGradient id="indigoCapsuleGrad" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#4f46e5" />
            <stop offset="100%" stopColor="#4338ca" />
          </linearGradient>
        </defs>

        {/* Trục tung & đường lưới mảnh */}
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

        {/* Các cột bo tròn Capsule */}
        {points.map((p) => {
          const isHighlighted = p.idx === highlightedIdx;
          const barX = p.cx - barW / 2;
          const radius = Math.min(barW / 2, 14);
          return (
            <g key={p.period}>
              <rect
                x={barX}
                y={p.gmvY}
                width={barW}
                height={p.gmvH}
                rx={radius}
                ry={radius}
                fill={isHighlighted ? 'url(#indigoCapsuleGrad)' : 'url(#skyCapsuleGrad)'}
                opacity={Number(p.gmv || 0) === 0 ? 0.25 : 1}
                style={{
                  transition: 'all 0.2s ease',
                  filter: isHighlighted ? 'drop-shadow(0 8px 14px rgba(79, 70, 229, 0.28))' : 'none',
                }}
              />

              {/* Vạch chỉ báo phần Hoa hồng Sàn ở chân cột */}
              {p.commH > 0 && (
                <rect
                  x={barX + barW * 0.22}
                  y={p.commY}
                  width={barW * 0.56}
                  height={p.commH}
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
                onMouseEnter={() => onHoverIndex(p.idx)}
              />
            </g>
          );
        })}

        {/* Nhãn nổi màu đen trên đỉnh cột nổi bật (giống hệt "5.9K" trong mẫu thiết kế) */}
        {calloutPoint && Number(calloutPoint.gmv || 0) > 0 && (
          <g style={{ pointerEvents: 'none' }}>
            <rect
              x={calloutPoint.cx - 28}
              y={Math.max(4, calloutPoint.gmvY - 28)}
              width="56"
              height="21"
              rx="10.5"
              fill="#1e293b"
            />
            <text
              x={calloutPoint.cx}
              y={Math.max(4, calloutPoint.gmvY - 28) + 14}
              textAnchor="middle"
              fontSize="10"
              fontWeight="800"
              fill="#ffffff"
            >
              {formatCompactVND(calloutPoint.gmv)}
            </text>
          </g>
        )}
      </svg>

      {/* Tooltip chi tiết khi rê chuột */}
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
            minWidth: '220px',
            zIndex: 15,
            pointerEvents: 'none',
            fontSize: '0.78rem',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px solid #334155', paddingBottom: '5px', marginBottom: '6px', fontWeight: 800, color: '#38bdf8' }}>
            <span>Kỳ {activePoint.label}</span>
            <span>{activePoint.booking_count} đơn Paid</span>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
            <span style={{ color: '#94a3b8' }}>Tổng GMV:</span>
            <strong style={{ color: '#60a5fa' }}>{formatVND(activePoint.gmv)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '3px' }}>
            <span style={{ color: '#94a3b8' }}>Hoa hồng ({activePoint.applied_rate_percent}%):</span>
            <strong style={{ color: '#34d399' }}>{formatVND(activePoint.commission)}</strong>
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <span style={{ color: '#94a3b8' }}>Đối tác nhận:</span>
            <strong>{formatVND(activePoint.provider_payout)}</strong>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Bản đồ Thế giới Vector chi tiết (1024x605, fillRule="evenodd") + Ghim Tọa độ Quốc gia tương tác
 */
function WorldCustomerMapSVG({ countries = [] }) {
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
            customers: c.registered_customers,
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
        {/* Đường nét Vector chuẩn xác của toàn bộ các Châu lục, Biển nội địa & Quần đảo */}
        <path d={WORLD_MAP_PATH_D} fill={WORLD_MAP_COLOR} fillRule="evenodd" />

        {/* Các điểm ghim Quốc gia có khách sử dụng */}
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
          {hoveredPin.nationality}: <span style={{ color: '#38bdf8' }}>{hoveredPin.share}%</span> ({hoveredPin.usage} lượt dùng • {hoveredPin.customers} khách)
        </div>
      )}
    </div>
  );
}

/**
 * Lịch Tháng Tương tác (Mini Calendar Widget) đặt ở cột phải theo đúng mẫu thiết kế
 */
function MiniCalendarWidget({ activePaidDates = new Set(), selectedDayFilter, onSelectDay }) {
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
    // Chuyển Chủ nhật (0) thành 6, Thứ Hai (1) thành 0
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
 * Biểu đồ Donut đa sắc kèm nhãn % bên ngoài & chú giải 2x2 ở đáy (giống "Total Users" trong mẫu thiết kế)
 */
function MultiSegmentDonutCard({
  totalForeigners = 0,
  mode,
  onChangeMode,
  activityChannels = {},
  serviceMix = [],
}) {
  const segments = useMemo(() => {
    if (mode === 'channels') {
      const raw = [
        { label: 'Đăng nhập', val: Number(activityChannels.logged_in || 0), color: '#fb923c' },
        { label: 'Đặt dịch vụ', val: Number(activityChannels.booked_service || 0), color: '#38bdf8' },
        { label: 'Gửi liên hệ', val: Number(activityChannels.sent_inquiry || 0), color: '#2dd4bf' },
        { label: 'Chat AI RAG', val: Number(activityChannels.used_ai_chatbot || 0), color: '#facc15' },
      ];
      const sum = raw.reduce((acc, s) => acc + s.val, 0);
      return raw.map((s) => ({
        ...s,
        pct: sum > 0 ? Math.round((s.val / sum) * 100) : 25,
        displayVal: `${s.val} khách`,
        isEmpty: sum === 0,
      }));
    }

    const sumGmv = serviceMix.reduce((acc, s) => acc + Number(s.gmv || 0), 0);
    return serviceMix.slice(0, 4).map((s, idx) => ({
      label: s.label,
      val: Number(s.gmv || 0),
      color: DONUT_PALETTE[idx % DONUT_PALETTE.length],
      pct: sumGmv > 0 ? Math.round((Number(s.gmv || 0) / sumGmv) * 100) : 25,
      displayVal: formatCompactVND(s.gmv),
      isEmpty: sumGmv === 0,
    }));
  }, [mode, activityChannels, serviceMix]);

  const size = 190;
  const cx = size / 2;
  const cy = size / 2;
  const radius = 56;
  const strokeWidth = 28;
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
        <div style={{ fontSize: '0.94rem', fontWeight: 800, color: '#0f172a' }}>
          Tổng Khách: {totalForeigners.toLocaleString('vi-VN')}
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
            { id: 'channels', label: 'Hoạt động' },
            { id: 'services', label: 'Dịch vụ' },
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

      {/* Biểu đồ Donut SVG kèm % callout xung quanh */}
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          <circle cx={cx} cy={cy} r={radius} fill="none" stroke="#f1f5f9" strokeWidth={strokeWidth} />
          {segments.map((seg, idx) => {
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
                  <text
                    x={lx}
                    y={ly + 3}
                    textAnchor="middle"
                    fontSize="10"
                    fontWeight="800"
                    fill="#0284c7"
                  >
                    {seg.pct}%
                  </text>
                )}
              </g>
            );
          })}
          <circle cx={cx} cy={cy} r={radius - strokeWidth / 2 + 2} fill="#ffffff" />
        </svg>
      </div>

      {/* Chú giải 2x2 chấm tròn màu ở đáy */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 10px' }}>
        {segments.map((seg) => (
          <div key={seg.label} style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '0.75rem', minWidth: 0 }}>
            <span
              style={{
                width: '8px',
                height: '8px',
                borderRadius: '50%',
                backgroundColor: seg.color,
                flexShrink: 0,
              }}
            />
            <span
              style={{
                color: '#475569',
                fontWeight: 600,
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
              title={`${seg.label}: ${seg.displayVal}`}
            >
              {seg.label}: <strong style={{ color: '#0f172a' }}>{seg.displayVal}</strong>
            </span>
          </div>
        ))}
      </div>
    </div>
  );
}

export default function AdminAnalyticsDashboard({
  onNavigateTab,
  operationalHighlights = {},
}) {
  const countryTableRef = useRef(null);

  // Global Date & Chart Granularity Filters
  const [preset, setPreset] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [granularity, setGranularity] = useState('month');
  const [donutMode, setDonutMode] = useState('channels'); // 'channels' | 'services'
  const [hoveredChartIdx, setHoveredChartIdx] = useState(null);

  // Country Usage Table Controls
  const [countrySearch, setCountrySearch] = useState('');
  const [countrySortBy, setCountrySortBy] = useState('total_usage');

  // Executive & Overview States
  const [platformData, setPlatformData] = useState(null);
  const [customerOverview, setCustomerOverview] = useState(null);
  const [loadingExecutive, setLoadingExecutive] = useState(true);

  // Provider Revenue States
  const [providerGroupBy, setProviderGroupBy] = useState('month');
  const [providerYear, setProviderYear] = useState('');
  const [providerMonth, setProviderMonth] = useState('');
  const [selectedProviderFilter, setSelectedProviderFilter] = useState('');
  const [providerData, setProviderData] = useState(null);
  const [loadingProviders, setLoadingProviders] = useState(true);

  // Customer Usage States
  const [customerSearch, setCustomerSearch] = useState('');
  const [debouncedCustomerSearch, setDebouncedCustomerSearch] = useState('');
  const [customerSortBy, setCustomerSortBy] = useState('total_usage');
  const [onlyActiveCustomers, setOnlyActiveCustomers] = useState(false);
  const [customerPage, setCustomerPage] = useState(1);
  const [customerUsageData, setCustomerUsageData] = useState(null);
  const [loadingCustomerUsage, setLoadingCustomerUsage] = useState(true);

  // CommissionConfig Modal State
  const [isCommissionModalOpen, setIsCommissionModalOpen] = useState(false);
  const [newRatePercent, setNewRatePercent] = useState('10');
  const [newEffectiveFrom, setNewEffectiveFrom] = useState(() => new Date().toISOString().slice(0, 10));
  const [savingCommission, setSavingCommission] = useState(false);

  const [refreshTick, setRefreshTick] = useState(0);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedCustomerSearch(customerSearch.trim());
      setCustomerPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [customerSearch]);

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
    const loadExecutive = async () => {
      try {
        setLoadingExecutive(true);
        const [revRes, custRes] = await Promise.all([
          getPlatformRevenueAnalytics({ ...timeParams, granularity }),
          getCustomerOverviewAnalytics(timeParams),
        ]);
        if (!cancelled) {
          setPlatformData(revRes);
          setCustomerOverview(custRes);
          if (revRes?.summary?.current_commission_rate_percent !== undefined) {
            setNewRatePercent(String(revRes.summary.current_commission_rate_percent));
          }
        }
      } catch (err) {
        console.error('Executive analytics error:', err);
        if (!cancelled) {
          notify.error('Không thể tải dữ liệu tổng quan doanh thu & khách hàng.');
        }
      } finally {
        if (!cancelled) setLoadingExecutive(false);
      }
    };
    loadExecutive();
    return () => {
      cancelled = true;
    };
  }, [timeParams, granularity, refreshTick]);

  useEffect(() => {
    let cancelled = false;
    const loadProviderAnalytics = async () => {
      try {
        setLoadingProviders(true);
        const params = {
          ...timeParams,
          group_by: providerGroupBy,
        };
        if (providerYear) params.year = providerYear;
        if (providerGroupBy === 'month' && providerMonth) params.month = providerMonth;
        if (selectedProviderFilter) params.provider_id = selectedProviderFilter;

        const res = await getProviderRevenueAnalytics(params);
        if (!cancelled) {
          setProviderData(res);
        }
      } catch (err) {
        console.error('Provider revenue analytics error:', err);
        if (!cancelled) {
          notify.error('Không thể tải thống kê doanh thu theo Provider.');
        }
      } finally {
        if (!cancelled) setLoadingProviders(false);
      }
    };
    loadProviderAnalytics();
    return () => {
      cancelled = true;
    };
  }, [timeParams, providerGroupBy, providerYear, providerMonth, selectedProviderFilter, refreshTick]);

  useEffect(() => {
    let cancelled = false;
    const loadCustomerUsage = async () => {
      try {
        setLoadingCustomerUsage(true);
        const params = {
          ...timeParams,
          search: debouncedCustomerSearch,
          sort_by: customerSortBy,
          only_active: onlyActiveCustomers ? 'true' : 'false',
          page: customerPage,
          page_size: 10,
        };
        const res = await getCustomerUsageAnalytics(params);
        if (!cancelled) {
          setCustomerUsageData(res);
        }
      } catch (err) {
        console.error('Customer usage analytics error:', err);
        if (!cancelled) {
          notify.error('Không thể tải thống kê lượt sử dụng theo khách hàng.');
        }
      } finally {
        if (!cancelled) setLoadingCustomerUsage(false);
      }
    };
    loadCustomerUsage();
    return () => {
      cancelled = true;
    };
  }, [timeParams, debouncedCustomerSearch, customerSortBy, onlyActiveCustomers, customerPage, refreshTick]);

  const handleSelectPreset = (newPreset) => {
    setPreset(newPreset);
    setStartDate('');
    setEndDate('');
    setCustomerPage(1);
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
    setCustomerPage(1);
  };

  const handleSaveCommission = async (e) => {
    e.preventDefault();
    const parsed = Number(newRatePercent);
    if (Number.isNaN(parsed) || parsed < 0 || parsed > 50) {
      notify.warning('Tỷ lệ hoa hồng phải nằm trong khoảng từ 0% đến 50%.');
      return;
    }
    try {
      setSavingCommission(true);
      const res = await saveCommissionConfig({
        rate_percent: parsed,
        effective_from: newEffectiveFrom,
      });
      notify.success(res?.message || 'Đã cập nhật cấu hình tỷ lệ hoa hồng hệ thống.');
      setIsCommissionModalOpen(false);
      setRefreshTick((t) => t + 1);
    } catch (err) {
      const msg = err?.response?.data?.message || 'Không thể lưu cấu hình hoa hồng.';
      notify.error(msg);
    } finally {
      setSavingCommission(false);
    }
  };

  const revSummary = platformData?.summary || {};
  const custSummary = customerOverview?.summary || {};
  const provSummary = providerData?.summary || {};
  const usageSummary = customerUsageData?.summary || {};
  const rawCountryStats = customerOverview?.country_usage_stats || [];

  const filteredCountryStats = useMemo(() => {
    const q = countrySearch.trim().toLowerCase();
    const list = q
      ? rawCountryStats.filter((c) => c.nationality.toLowerCase().includes(q))
      : [...rawCountryStats];

    if (countrySortBy === 'total_spent') {
      list.sort((a, b) => b.total_spent - a.total_spent || b.total_usage - a.total_usage);
    } else if (countrySortBy === 'active_customers') {
      list.sort((a, b) => b.active_customers - a.active_customers || b.total_usage - a.total_usage);
    } else if (countrySortBy === 'registered_customers') {
      list.sort((a, b) => b.registered_customers - a.registered_customers || b.total_usage - a.total_usage);
    } else {
      list.sort((a, b) => b.total_usage - a.total_usage || b.total_spent - a.total_spent);
    }
    return list;
  }, [rawCountryStats, countrySearch, countrySortBy]);

  const activePaidDates = useMemo(() => {
    const set = new Set();
    (platformData?.series || []).forEach((s) => {
      if (s.period && s.period.length === 10 && Number(s.booking_count || 0) > 0) {
        set.add(s.period);
      }
    });
    return set;
  }, [platformData]);

  const currentYear = new Date().getFullYear();
  const yearOptions = [currentYear, currentYear - 1, currentYear - 2];

  const activeFilterLabel = useMemo(() => {
    if (platformData?.filter?.start_date && platformData?.filter?.end_date) {
      return `${platformData.filter.start_date} → ${platformData.filter.end_date}`;
    }
    if (startDate || endDate) {
      return `${startDate || 'Đầu kỳ'} → ${endDate || 'Hôm nay'}`;
    }
    const found = TIME_PRESETS.find((p) => p.id === preset);
    return found ? found.label : 'Toàn thời gian';
  }, [platformData, startDate, endDate, preset]);

  const handleExportExcel = async () => {
    try {
      const fullCustRes = await getCustomerUsageAnalytics({
        ...timeParams,
        search: debouncedCustomerSearch,
        sort_by: customerSortBy,
        only_active: onlyActiveCustomers ? 'true' : 'false',
        page: 1,
        page_size: 100,
      }).catch(() => customerUsageData);

      const allCustomers = fullCustRes?.results || customerUsageData?.results || [];
      const dateStamp = new Date().toISOString().slice(0, 10);

      exportExcelWorkbook({
        filename: `BaoCao_ThongKe_HeThong_Vietual_${dateStamp}.xls`,
        sheets: [
          {
            name: '1_TongQuan_HeThong',
            title: 'BÁO CÁO TỔNG QUAN TÀI CHÍNH & KHÁCH HÀNG TOÀN HỆ THỐNG VIETUAL',
            subtitle: `Kỳ báo cáo: ${activeFilterLabel}`,
            columns: [
              { header: 'Chỉ tiêu quản trị cốt lõi', width: 260, type: 'string' },
              { header: 'Số liệu ghi nhận', width: 165, type: 'number' },
              { header: 'Đơn vị / Ghi chú', width: 260, type: 'string' },
            ],
            rows: [
              ['Tổng giá trị giao dịch toàn sàn (GMV)', revSummary.total_gmv || 0, `VND (${revSummary.total_paid_bookings || 0} đơn Paid/Completed)`],
              ['Doanh thu hoa hồng Sàn thu ròng', revSummary.total_commission || 0, `VND (Tỷ lệ cấu hình hiện hành: ${revSummary.current_commission_rate_percent ?? 10}%)`],
              ['Tổng tiền thanh toán cho Đối tác (Net Payout)', revSummary.total_provider_payout || 0, 'VND'],
              ['Giá trị đơn hàng trung bình (AOV)', revSummary.avg_order_value || 0, 'VND / đơn'],
              ['Tổng số khách Foreigner đã đăng ký', custSummary.total_registered_foreigners || 0, 'Tài khoản khách nước ngoài toàn hệ thống'],
              ['Số khách Foreigner hoạt động trong kỳ', custSummary.active_foreigners_in_period || 0, `Tỷ lệ hoạt động: ${custSummary.active_rate_pct || 0}%`],
              ['Số quốc gia/quốc tịch có khách hàng', custSummary.total_country_count || rawCountryStats.length, 'Quốc gia'],
              ['Số đối tác Provider phát sinh doanh thu', provSummary.active_revenue_providers || 0, `Trên tổng ${provSummary.total_providers_registered || 0} đối tác đăng ký`],
            ],
          },
          {
            name: '2_ThongKe_TheoQuocGia',
            title: 'THỐNG KÊ MỨC ĐỘ SỬ DỤNG & CHI TIÊU CỦA KHÁCH HÀNG THEO QUỐC GIA',
            subtitle: `Kỳ báo cáo: ${activeFilterLabel}`,
            columns: [
              { header: 'Hạng', width: 65, type: 'number' },
              { header: 'Quốc gia / Quốc tịch', width: 190, type: 'string' },
              { header: 'Khách đăng ký', width: 115, type: 'number' },
              { header: 'Khách hoạt động', width: 120, type: 'number' },
              { header: 'Số đơn Booking', width: 110, type: 'number' },
              { header: 'Đơn Paid', width: 95, type: 'number' },
              { header: 'ContactRequest', width: 115, type: 'number' },
              { header: 'Hỏi đáp AI Chat', width: 115, type: 'number' },
              { header: 'Tổng lượt sử dụng', width: 130, type: 'number' },
              { header: 'Tỷ trọng (%)', width: 100, type: 'percent' },
              { header: 'Chi tiêu Paid (VND)', width: 160, type: 'currency' },
            ],
            rows: rawCountryStats.map((c, idx) => [
              idx + 1,
              c.nationality,
              c.registered_customers,
              c.active_customers,
              c.booking_count,
              c.paid_booking_count,
              c.contact_request_count,
              c.ai_chat_count,
              c.total_usage,
              c.usage_share_pct,
              c.total_spent,
            ]),
          },
          {
            name: '3_TangTruong_TheoKy',
            title: 'CHUỖI THỜI GIAN TĂNG TRƯỞNG DOANH THU GMV & HOA HỒNG SÀN',
            subtitle: `Kỳ báo cáo: ${activeFilterLabel} | Độ mịn: ${granularity}`,
            columns: [
              { header: 'Kỳ thời gian', width: 120, type: 'string' },
              { header: 'Số đơn Paid', width: 105, type: 'number' },
              { header: 'Tỷ lệ Hoa hồng (%)', width: 120, type: 'percent' },
              { header: 'Tổng GMV (VND)', width: 160, type: 'currency' },
              { header: 'Hoa hồng Sàn (VND)', width: 160, type: 'currency' },
              { header: 'Đối tác Thực nhận (VND)', width: 170, type: 'currency' },
            ],
            rows: (platformData?.series || []).map((s) => [
              s.label,
              s.booking_count,
              s.applied_rate_percent,
              s.gmv,
              s.commission,
              s.provider_payout,
            ]),
          },
          {
            name: '4_DoanhThu_Provider',
            title: `ĐỐI SOÁT DOANH THU & SỐ ĐƠN THEO ĐỐI TÁC PROVIDER (${providerGroupBy === 'month' ? 'THEO THÁNG' : 'THEO NĂM'})`,
            subtitle: `Kỳ báo cáo: ${activeFilterLabel} | Chỉ tính Booking Paid/Completed`,
            columns: [
              { header: 'Kỳ hạch toán', width: 110, type: 'string' },
              { header: 'Mã Provider', width: 90, type: 'number' },
              { header: 'Tên Doanh nghiệp / Đối tác', width: 240, type: 'string' },
              { header: 'Số đơn Paid', width: 105, type: 'number' },
              { header: 'Tổng GMV (VND)', width: 160, type: 'currency' },
              { header: 'Hoa hồng Sàn (VND)', width: 155, type: 'currency' },
              { header: 'Đối tác Thực nhận (VND)', width: 165, type: 'currency' },
            ],
            rows: (providerData?.period_breakdown || []).map((r) => [
              r.period,
              r.provider_id,
              r.business_name,
              r.booking_count,
              r.gmv,
              r.commission,
              r.provider_payout,
            ]),
          },
          {
            name: '5_LuotSuDung_KhachHang',
            title: 'THỐNG KÊ LƯỢT SỬ DỤNG (BOOKING + CONTACT REQUEST) THEO TỪNG KHÁCH NƯỚC NGOÀI',
            subtitle: `Kỳ báo cáo: ${activeFilterLabel}`,
            columns: [
              { header: 'Mã KH', width: 75, type: 'number' },
              { header: 'Họ và tên', width: 180, type: 'string' },
              { header: 'Email', width: 200, type: 'string' },
              { header: 'Quốc tịch', width: 130, type: 'string' },
              { header: 'Phân khúc', width: 115, type: 'string' },
              { header: 'Số Booking', width: 95, type: 'number' },
              { header: 'Đơn Paid', width: 85, type: 'number' },
              { header: 'ContactRequest', width: 115, type: 'number' },
              { header: 'Tổng lượt dùng', width: 110, type: 'number' },
              { header: 'Chi tiêu Paid (VND)', width: 155, type: 'currency' },
            ],
            rows: allCustomers.map((c) => [
              c.user_id,
              c.full_name,
              c.email,
              c.nationality,
              c.segment,
              c.booking_count,
              c.paid_booking_count,
              c.contact_request_count,
              c.total_usage,
              c.total_spent,
            ]),
          },
        ],
      });
      notify.success('Đã xuất file Excel (.xls) báo cáo quản trị toàn hệ thống (5 trang tính).');
    } catch (err) {
      console.error('Export Excel error:', err);
      notify.error('Không thể xuất báo cáo Excel. Vui lòng thử lại.');
    }
  };

  const handleExportPDF = () => {
    exportPDFReport({
      documentTitle: `BaoCao_QuanTri_Vietual_${new Date().toISOString().slice(0, 10)}`,
      reportTitle: 'BÁO CÁO QUẢN TRỊ DOANH THU, QUỐC GIA SỬ DỤNG & KHÁCH HÀNG TOÀN HỆ THỐNG',
      subtitle: `Kỳ báo cáo: ${activeFilterLabel} • Tỷ lệ hoa hồng Sàn hiện hành: ${revSummary.current_commission_rate_percent ?? 10}%`,
      signerRole: 'Ban Quản trị Hệ thống Vietual',
      kpis: [
        {
          label: 'Tổng giá trị giao dịch (GMV)',
          value: formatVND(revSummary.total_gmv),
          subtext: `${revSummary.total_paid_bookings || 0} đơn Paid • Tăng trưởng ${revSummary.gmv_growth_pct || 0}%`,
        },
        {
          label: 'Doanh thu Hoa hồng Sàn',
          value: formatVND(revSummary.total_commission),
          subtext: `Đối tác thực nhận: ${formatVND(revSummary.total_provider_payout)}`,
        },
        {
          label: 'Khách Foreigner toàn hệ thống',
          value: `${custSummary.total_registered_foreigners || 0} khách`,
          subtext: `${custSummary.active_foreigners_in_period || 0} hoạt động (${custSummary.active_rate_pct || 0}%)`,
        },
        {
          label: 'Quốc gia & Đối tác doanh thu',
          value: `${custSummary.total_country_count || rawCountryStats.length} quốc gia`,
          subtext: `${provSummary.active_revenue_providers || 0}/${provSummary.total_providers_registered || 0} đối tác có đơn Paid`,
        },
      ],
      tables: [
        {
          title: '1. Thống kê Quốc gia có nhiều Khách hàng sử dụng nhất',
          headers: [
            { label: 'Hạng', align: 'center' },
            { label: 'Quốc gia / Quốc tịch', align: 'left' },
            { label: 'Khách ĐK', align: 'center' },
            { label: 'Khách hoạt động', align: 'center' },
            { label: 'Booking', align: 'center' },
            { label: 'ContactRequest', align: 'center' },
            { label: 'Tổng lượt dùng', align: 'center' },
            { label: 'Tỷ trọng', align: 'center' },
            { label: 'Chi tiêu (Paid)', align: 'right' },
          ],
          rows: rawCountryStats.map((c, idx) => [
            `#${idx + 1}`,
            c.nationality,
            c.registered_customers,
            c.active_customers,
            `${c.booking_count} (${c.paid_booking_count} Paid)`,
            c.contact_request_count,
            c.total_usage,
            `${c.usage_share_pct}%`,
            formatVND(c.total_spent),
          ]),
        },
        {
          title: '2. Đối soát Doanh thu & Số đơn theo Đối tác Provider (Chỉ tính Paid/Completed)',
          headers: [
            { label: 'Kỳ hạch toán', align: 'left' },
            { label: 'Tên Doanh nghiệp / Đối tác', align: 'left' },
            { label: 'Số đơn Paid', align: 'center' },
            { label: 'Tổng GMV', align: 'right' },
            { label: 'Hoa hồng Sàn', align: 'right' },
            { label: 'Thực nhận', align: 'right' },
          ],
          rows: (providerData?.period_breakdown || []).map((r) => [
            r.period,
            r.business_name,
            r.booking_count,
            formatVND(r.gmv),
            formatVND(r.commission),
            formatVND(r.provider_payout),
          ]),
        },
        {
          title: '3. Thống kê Lượt sử dụng theo từng Khách nước ngoài tiêu biểu',
          headers: [
            { label: 'Khách hàng', align: 'left' },
            { label: 'Email', align: 'left' },
            { label: 'Quốc tịch', align: 'left' },
            { label: 'Phân khúc', align: 'center' },
            { label: 'Booking', align: 'center' },
            { label: 'ContactRequest', align: 'center' },
            { label: 'Tổng lượt', align: 'center' },
            { label: 'Chi tiêu (Paid)', align: 'right' },
          ],
          rows: (customerUsageData?.results || []).map((c) => [
            c.full_name,
            c.email,
            c.nationality,
            c.segment,
            c.booking_count,
            c.contact_request_count,
            c.total_usage,
            formatVND(c.total_spent),
          ]),
        },
      ],
    });
  };

  const topProviderName = providerData?.provider_leaderboard?.[0]?.business_name || 'Chưa phát sinh';

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* ======================================================================= */}
      {/* 1. HERO TWO-COLUMN GRID (MATCHING MODERN LIGHT DASHBOARD LAYOUT)        */}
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
            {/* Underline Tabs (Last 24 hours | Last Weeks | Last months | Last Years style) */}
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

            {/* Action Buttons & Custom Date Range */}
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
                  onChange={(e) => {
                    setStartDate(e.target.value);
                    setCustomerPage(1);
                  }}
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
                  onChange={(e) => {
                    setEndDate(e.target.value);
                    setCustomerPage(1);
                  }}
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
                onClick={() => setIsCommissionModalOpen(true)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 12px',
                  borderRadius: '10px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  color: '#0f172a',
                  fontSize: '0.79rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Settings size={14} color="#2563eb" />
                Hoa hồng:
                <span style={{ color: '#16a34a', fontWeight: 800 }}>
                  {revSummary.current_commission_rate_percent ?? 10}%
                </span>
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
                <RefreshCw size={14} className={loadingExecutive ? 'animate-spin' : ''} />
              </button>
            </div>
          </div>

          {/* 4 CLEAN MINIMALIST KPI CARDS (PRESERVING ALL EXISTING FIELDS) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))',
              gap: '16px',
            }}
          >
            {/* Card 1: Hoa hồng Sàn (Net Income) */}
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
                  <DollarSign size={16} color="#0f172a" /> Hoa hồng Sàn (Net)
                </span>
                <button
                  type="button"
                  onClick={() => setIsCommissionModalOpen(true)}
                  title="Cấu hình tỷ lệ hoa hồng"
                  style={{ background: 'none', border: 'none', color: '#64748b', cursor: 'pointer', padding: 0 }}
                >
                  <MoreHorizontal size={17} />
                </button>
              </div>
              <div>
                <div style={{ fontSize: '1.52rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  {formatVND(revSummary.total_commission)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      backgroundColor: (revSummary.commission_growth_pct || 0) >= 0 ? '#dcfce7' : '#fee2e2',
                      color: (revSummary.commission_growth_pct || 0) >= 0 ? '#16a34a' : '#ef4444',
                    }}
                  >
                    {(revSummary.commission_growth_pct || 0) >= 0 ? '+' : ''}
                    {revSummary.commission_growth_pct || 0}%
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500 }}>So với kỳ trước</span>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#64748b', paddingTop: '6px', borderTop: '1px dashed #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
                <span>Đối tác thực nhận:</span>
                <strong style={{ color: '#0f172a' }}>{formatCompactVND(revSummary.total_provider_payout)} ₫</strong>
              </div>
            </div>

            {/* Card 2: Tổng giá trị giao dịch (GMV) */}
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
                  <TrendingUp size={16} color="#2563eb" /> Tổng GMV Sàn
                </span>
                <MoreHorizontal size={17} color="#94a3b8" />
              </div>
              <div>
                <div style={{ fontSize: '1.52rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  {formatVND(revSummary.total_gmv)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '10px', flexWrap: 'wrap' }}>
                  <span
                    style={{
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '0.73rem',
                      fontWeight: 800,
                      backgroundColor: (revSummary.gmv_growth_pct || 0) >= 0 ? '#dcfce7' : '#fee2e2',
                      color: (revSummary.gmv_growth_pct || 0) >= 0 ? '#16a34a' : '#ef4444',
                    }}
                  >
                    {(revSummary.gmv_growth_pct || 0) >= 0 ? '+' : ''}
                    {revSummary.gmv_growth_pct || 0}%
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500 }}>So với kỳ trước</span>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#64748b', paddingTop: '6px', borderTop: '1px dashed #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
                <span>Giá trị đơn TB (AOV):</span>
                <strong style={{ color: '#0f172a' }}>{formatVND(revSummary.avg_order_value)}</strong>
              </div>
            </div>

            {/* Card 3: Đơn Paid & Đối tác có doanh thu */}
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
                  <ShoppingBag size={16} color="#ea580c" /> Đơn Paid &amp; Đối tác
                </span>
                <MoreHorizontal size={17} color="#94a3b8" />
              </div>
              <div>
                <div style={{ fontSize: '1.52rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  {(revSummary.total_paid_bookings ?? 0).toLocaleString('vi-VN')} đơn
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
                    {provSummary.active_revenue_providers ?? 0}/{provSummary.total_providers_registered ?? 0} ĐT
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500 }}>Đối tác có doanh thu</span>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#64748b', paddingTop: '6px', borderTop: '1px dashed #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
                <span>Tổng tương tác khách:</span>
                <strong style={{ color: '#0284c7' }}>{usageSummary.total_interactions ?? 0} lượt</strong>
              </div>
            </div>

            {/* Card 4: Khách Foreigner & Hoạt động */}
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
                  <Activity size={16} color="#7c3aed" /> Khách Hoạt động
                </span>
                <MoreHorizontal size={17} color="#94a3b8" />
              </div>
              <div>
                <div style={{ fontSize: '1.52rem', fontWeight: 800, color: '#0f172a', letterSpacing: '-0.02em' }}>
                  {custSummary.active_foreigners_in_period ?? 0}{' '}
                  <span style={{ fontSize: '0.92rem', color: '#64748b', fontWeight: 700 }}>
                    / {custSummary.total_registered_foreigners ?? 0}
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
                    {custSummary.active_rate_pct ?? 0}%
                  </span>
                  <span style={{ fontSize: '0.74rem', color: '#94a3b8', fontWeight: 500 }}>
                    +{custSummary.new_registered_in_period ?? 0} đăng ký mới
                  </span>
                </div>
              </div>
              <div style={{ fontSize: '0.74rem', color: '#64748b', paddingTop: '6px', borderTop: '1px dashed #f1f5f9', display: 'flex', justifyContent: 'space-between' }}>
                <span>Số quốc gia sử dụng:</span>
                <strong style={{ color: '#7c3aed' }}>
                  {custSummary.total_country_count || rawCountryStats.length} nước
                </strong>
              </div>
            </div>
          </div>

          {/* SECTION SUB-HEADING ("Over View ⌄") */}
          <div style={{ fontSize: '0.86rem', fontWeight: 700, color: '#64748b', paddingLeft: '2px' }}>
            Tổng quan biểu đồ &amp; thị trường quốc tế ▾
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
                    Tăng trưởng GMV &amp; Hoa hồng Hệ thống
                  </h2>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '6px' }}>
                    <span
                      style={{
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '0.71rem',
                        fontWeight: 800,
                        backgroundColor: (revSummary.gmv_growth_pct || 0) >= 0 ? '#dcfce7' : '#fee2e2',
                        color: (revSummary.gmv_growth_pct || 0) >= 0 ? '#16a34a' : '#ef4444',
                      }}
                    >
                      {(revSummary.gmv_growth_pct || 0) >= 0 ? '+' : ''}
                      {revSummary.gmv_growth_pct || 0}%
                    </span>
                    <span style={{ fontSize: '0.74rem', color: '#94a3b8' }}>
                      Kỳ báo cáo: {activeFilterLabel}
                    </span>
                  </div>
                </div>

                {/* Granularity Pill Selector ("View Report ⌄" style) */}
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

              <RevenueCapsuleChart
                series={platformData?.series || []}
                hoveredIndex={hoveredChartIdx}
                onHoverIndex={setHoveredChartIdx}
              />

              <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.74rem', color: '#64748b', flexWrap: 'wrap' }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#2bb3ff' }} />
                  Doanh thu GMV
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#4f46e5' }} />
                  Kỳ cao điểm / Đang chọn
                </span>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 600 }}>
                  <span style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#10b981' }} />
                  Hoa hồng Sàn thu về
                </span>
              </div>
            </div>

            {/* RIGHT: CUSTOMER BY COUNTRY (WORLD MAP + CIRCULAR FLAGS + % SHARE) */}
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

              <WorldCustomerMapSVG countries={rawCountryStats} />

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
                            {item.total_usage} lượt dùng • {item.registered_customers} khách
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
          <MiniCalendarWidget
            activePaidDates={activePaidDates}
            selectedDayFilter={startDate && startDate === endDate ? startDate : null}
            onSelectDay={handleSelectCalendarDay}
          />

          {/* 2. COLORED OPERATIONAL CARDS (CORAL / SKY BLUE / EMERALD) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#64748b', paddingLeft: '4px' }}>
              Điểm nhấn &amp; Tác vụ Quản trị
            </div>

            {/* Coral Red Card */}
            <button
              type="button"
              onClick={() => onNavigateTab && onNavigateTab('moderation')}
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
                  Kiểm duyệt nội dung
                </div>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, marginTop: '1px' }}>
                  {operationalHighlights.pendingServices || 0} dịch vụ chờ duyệt • {operationalHighlights.totalProvidersQueue || 0} hồ sơ ĐT
                </div>
              </div>
              <ChevronRight size={16} />
            </button>

            {/* Sky Blue Card */}
            <button
              type="button"
              onClick={() => onNavigateTab && onNavigateTab('chatbot_reviews')}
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
                  Trợ lý AI &amp; Thị trường
                </div>
                <div style={{ fontSize: '0.86rem', fontWeight: 800, marginTop: '1px' }}>
                  {operationalHighlights.unresolvedBotCount || 0} câu hỏi cần rà soát • {custSummary.total_country_count || rawCountryStats.length} quốc gia
                </div>
              </div>
              <ChevronRight size={16} />
            </button>

            {/* Emerald Green Card */}
            <button
              type="button"
              onClick={() => (onNavigateTab ? onNavigateTab('bookings_escrow') : setIsCommissionModalOpen(true))}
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
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: '0.72rem', opacity: 0.9, fontWeight: 600 }}>
                  Đối tác dẫn đầu doanh thu
                </div>
                <div
                  style={{
                    fontSize: '0.86rem',
                    fontWeight: 800,
                    marginTop: '1px',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                  }}
                >
                  {topProviderName}
                </div>
              </div>
              <ChevronRight size={16} />
            </button>
          </div>

          {/* 3. MULTI-SEGMENT DONUT CHART CARD ("Total Users" style) */}
          <MultiSegmentDonutCard
            totalForeigners={custSummary.total_registered_foreigners || 0}
            mode={donutMode}
            onChangeMode={setDonutMode}
            activityChannels={custSummary.activity_channels || {}}
            serviceMix={platformData?.service_mix || []}
          />
        </div>
      </div>

      {/* ======================================================================= */}
      {/* 2. NEW SECTION: BẢNG THỐNG KÊ QUỐC GIA NHIỀU KHÁCH HÀNG SỬ DỤNG NHẤT    */}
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
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Globe size={20} color="#0284c7" />
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                Bảng Thống kê Quốc gia có nhiều Khách hàng Sử dụng nhất
              </h2>
              <span
                style={{
                  padding: '3px 10px',
                  borderRadius: '999px',
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '0.73rem',
                  fontWeight: 800,
                }}
              >
                {rawCountryStats.length} quốc gia / vùng lãnh thổ
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Xếp hạng thị trường khách quốc tế theo tổng lượt sử dụng thực tế (Booking + ContactRequest), lượt hỏi đáp AI và doanh thu đóng góp trong kỳ.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', width: '240px' }}>
              <Search size={15} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
              <input
                type="text"
                value={countrySearch}
                onChange={(e) => setCountrySearch(e.target.value)}
                placeholder="Tìm tên quốc gia / quốc tịch..."
                style={{
                  width: '100%',
                  padding: '8px 12px 8px 34px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  backgroundColor: '#f8fafc',
                  fontSize: '0.82rem',
                  color: '#0f172a',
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
                fontSize: '0.82rem',
                fontWeight: 700,
                color: '#0f172a',
              }}
            >
              <option value="total_usage">Sắp xếp: Nhiều lượt sử dụng nhất</option>
              <option value="total_spent">Sắp xếp: Tổng chi tiêu GMV cao nhất</option>
              <option value="active_customers">Sắp xếp: Khách hoạt động nhiều nhất</option>
              <option value="registered_customers">Sắp xếp: Khách đăng ký nhiều nhất</option>
            </select>
          </div>
        </div>

        <div style={{ borderRadius: '14px', border: '1px solid #eef2f6', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                <th style={{ padding: '12px 14px', fontWeight: 800, width: '64px', textAlign: 'center' }}>Hạng</th>
                <th style={{ padding: '12px 14px', fontWeight: 800 }}>Quốc gia / Quốc tịch</th>
                <th style={{ padding: '12px 12px', fontWeight: 800, textAlign: 'center' }}>Khách đăng ký</th>
                <th style={{ padding: '12px 12px', fontWeight: 800, textAlign: 'center' }}>Đang hoạt động</th>
                <th style={{ padding: '12px 12px', fontWeight: 800, textAlign: 'center' }}>Số Booking</th>
                <th style={{ padding: '12px 12px', fontWeight: 800, textAlign: 'center' }}>ContactRequest</th>
                <th style={{ padding: '12px 12px', fontWeight: 800, textAlign: 'center' }}>Chat AI</th>
                <th style={{ padding: '12px 14px', fontWeight: 800, textAlign: 'center' }}>Tổng lượt sử dụng</th>
                <th style={{ padding: '12px 14px', fontWeight: 800, minWidth: '140px' }}>Tỷ trọng sử dụng</th>
                <th style={{ padding: '12px 16px', fontWeight: 800, textAlign: 'right' }}>Tổng chi tiêu (Paid)</th>
              </tr>
            </thead>
            <tbody>
              {filteredCountryStats.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ padding: '32px', textAlign: 'center', color: '#94a3b8' }}>
                    Không tìm thấy quốc gia nào phù hợp với từ khóa tìm kiếm.
                  </td>
                </tr>
              ) : (
                filteredCountryStats.map((c, idx) => {
                  const rankColors = ['#f59e0b', '#64748b', '#b45309'];
                  return (
                    <tr key={c.nationality} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <span
                          style={{
                            display: 'inline-flex',
                            width: '26px',
                            height: '26px',
                            borderRadius: '8px',
                            alignItems: 'center',
                            justifyContent: 'center',
                            backgroundColor: idx < 3 ? rankColors[idx] : '#f1f5f9',
                            color: idx < 3 ? '#ffffff' : '#475569',
                            fontWeight: 800,
                            fontSize: '0.75rem',
                          }}
                        >
                          #{idx + 1}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <CountryFlagBadge nationality={c.nationality} size={32} />
                          <div>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>{c.nationality}</div>
                            <div style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
                              {c.registered_share_pct}% tổng tài khoản đăng ký
                            </div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center', fontWeight: 700, color: '#334155' }}>
                        {c.registered_customers}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <span
                          style={{
                            padding: '2px 9px',
                            borderRadius: '999px',
                            backgroundColor: c.active_customers > 0 ? '#dcfce7' : '#f1f5f9',
                            color: c.active_customers > 0 ? '#15803d' : '#64748b',
                            fontWeight: 800,
                            fontSize: '0.76rem',
                          }}
                        >
                          {c.active_customers} khách
                        </span>
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center' }}>
                        <strong style={{ color: '#2563eb', fontSize: '0.9rem' }}>{c.booking_count}</strong>
                        {c.paid_booking_count > 0 && (
                          <div style={{ fontSize: '0.69rem', color: '#059669', fontWeight: 700 }}>
                            ({c.paid_booking_count} Paid)
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center', fontWeight: 800, color: '#ea580c' }}>
                        {c.contact_request_count}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center', fontWeight: 700, color: '#7c3aed' }}>
                        {c.ai_chat_count}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <span
                          style={{
                            padding: '4px 12px',
                            borderRadius: '999px',
                            backgroundColor: c.total_usage > 0 ? '#4f46e5' : '#f1f5f9',
                            color: c.total_usage > 0 ? '#ffffff' : '#64748b',
                            fontWeight: 800,
                            fontSize: '0.8rem',
                          }}
                        >
                          {c.total_usage} lượt
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <div style={{ flex: 1, height: '7px', backgroundColor: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                            <div
                              style={{
                                width: `${Math.max(c.usage_share_pct > 0 ? 4 : 0, c.usage_share_pct)}%`,
                                height: '100%',
                                background: 'linear-gradient(90deg, #2bb3ff, #4f46e5)',
                                borderRadius: '999px',
                              }}
                            />
                          </div>
                          <strong style={{ fontSize: '0.8rem', color: '#0f172a', minWidth: '38px', textAlign: 'right' }}>
                            {c.usage_share_pct}%
                          </strong>
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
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
      {/* 3. DOANH THU & SỐ ĐƠN THEO ĐỐI TÁC PROVIDER & THÁNG/NĂM                 */}
      {/* ======================================================================= */}
      <div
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
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Building2 size={19} color="#2563eb" />
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                Doanh thu &amp; Số đơn theo Đối tác Provider
              </h2>
              <span
                style={{
                  padding: '3px 9px',
                  borderRadius: '999px',
                  backgroundColor: '#dcfce7',
                  color: '#15803d',
                  fontSize: '0.73rem',
                  fontWeight: 800,
                }}
              >
                Chỉ tính Booking Paid / Completed
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Đối soát sản lượng đơn hàng, tổng GMV, khấu trừ hoa hồng Sàn và số tiền thanh toán cho từng Provider theo từng tháng/năm.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'inline-flex',
                padding: '3px',
                borderRadius: '10px',
                backgroundColor: '#f1f5f9',
                border: '1px solid #e2e8f0',
              }}
            >
              {[
                { id: 'month', label: 'Group Tháng' },
                { id: 'year', label: 'Group Năm' },
              ].map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setProviderGroupBy(g.id)}
                  style={{
                    padding: '5px 11px',
                    borderRadius: '7px',
                    border: 'none',
                    backgroundColor: providerGroupBy === g.id ? '#4f46e5' : 'transparent',
                    color: providerGroupBy === g.id ? '#ffffff' : '#475569',
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>

            <select
              value={providerYear}
              onChange={(e) => setProviderYear(e.target.value)}
              style={{
                padding: '7px 10px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#0f172a',
                backgroundColor: '#ffffff',
              }}
            >
              <option value="">Tất cả năm</option>
              {yearOptions.map((y) => (
                <option key={y} value={y}>
                  Năm {y}
                </option>
              ))}
            </select>

            {providerGroupBy === 'month' && (
              <select
                value={providerMonth}
                onChange={(e) => setProviderMonth(e.target.value)}
                style={{
                  padding: '7px 10px',
                  borderRadius: '10px',
                  border: '1px solid #e2e8f0',
                  fontSize: '0.8rem',
                  fontWeight: 600,
                  color: '#0f172a',
                  backgroundColor: '#ffffff',
                }}
              >
                <option value="">Tất cả tháng</option>
                {Array.from({ length: 12 }, (_, idx) => idx + 1).map((m) => (
                  <option key={m} value={m}>
                    Tháng {m}
                  </option>
                ))}
              </select>
            )}

            <select
              value={selectedProviderFilter}
              onChange={(e) => setSelectedProviderFilter(e.target.value)}
              style={{
                padding: '7px 12px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                fontSize: '0.8rem',
                fontWeight: 600,
                color: '#0f172a',
                backgroundColor: '#ffffff',
                maxWidth: '210px',
              }}
            >
              <option value="">Tất cả Provider</option>
              {(providerData?.providers_options || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.business_name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(290px, 1fr) minmax(0, 1.45fr)',
            gap: '20px',
            alignItems: 'start',
          }}
        >
          {/* Provider Leaderboard */}
          <div
            style={{
              backgroundColor: '#f8fafc',
              borderRadius: '16px',
              padding: '16px',
              border: '1px solid #eef2f6',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0f172a', display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                <Award size={16} color="#f59e0b" /> Bảng xếp hạng Doanh thu Đối tác
              </span>
              <span style={{ fontSize: '0.75rem', color: '#64748b', fontWeight: 600 }}>Tỷ trọng GMV</span>
            </div>

            {loadingProviders ? (
              <div style={{ padding: '28px 0', textAlign: 'center', color: '#64748b', fontSize: '0.84rem' }}>
                Đang tổng hợp doanh thu đối tác...
              </div>
            ) : (providerData?.provider_leaderboard || []).length === 0 ? (
              <div style={{ padding: '28px 12px', textAlign: 'center', color: '#64748b', fontSize: '0.83rem' }}>
                Chưa có đơn hàng Paid/Completed nào khớp bộ lọc hiện tại.
              </div>
            ) : (
              (providerData?.provider_leaderboard || []).slice(0, 8).map((prov, index) => {
                const rankColors = ['#f59e0b', '#64748b', '#b45309'];
                return (
                  <div
                    key={prov.provider_id}
                    style={{
                      backgroundColor: '#ffffff',
                      padding: '12px',
                      borderRadius: '12px',
                      border: '1px solid #eef2f6',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '7px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0 }}>
                        <span
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '7px',
                            backgroundColor: index < 3 ? rankColors[index] : '#e2e8f0',
                            color: index < 3 ? '#ffffff' : '#475569',
                            fontSize: '0.75rem',
                            fontWeight: 800,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          #{index + 1}
                        </span>
                        <div style={{ minWidth: 0 }}>
                          <div
                            style={{
                              fontWeight: 800,
                              fontSize: '0.85rem',
                              color: '#0f172a',
                              whiteSpace: 'nowrap',
                              overflow: 'hidden',
                              textOverflow: 'ellipsis',
                            }}
                          >
                            {prov.business_name}
                          </div>
                          <div style={{ fontSize: '0.72rem', color: '#64748b' }}>
                            {prov.booking_count} đơn ({prov.tour_orders} Tour • {prov.listing_orders} Dịch vụ)
                          </div>
                        </div>
                      </div>
                      <div style={{ textAlign: 'right', flexShrink: 0 }}>
                        <div style={{ fontWeight: 800, fontSize: '0.86rem', color: '#4f46e5' }}>
                          {formatVND(prov.gmv)}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: '#059669', fontWeight: 700 }}>
                          HH: {formatCompactVND(prov.commission)} ({prov.share_pct}%)
                        </div>
                      </div>
                    </div>

                    <div style={{ width: '100%', height: '6px', backgroundColor: '#f1f5f9', borderRadius: '999px', overflow: 'hidden' }}>
                      <div
                        style={{
                          width: `${Math.max(4, prov.share_pct)}%`,
                          height: '100%',
                          background: 'linear-gradient(90deg, #2bb3ff, #4f46e5)',
                          borderRadius: '999px',
                        }}
                      />
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Period Breakdown Table */}
          <div
            style={{
              borderRadius: '16px',
              border: '1px solid #eef2f6',
              overflow: 'hidden',
              backgroundColor: '#ffffff',
            }}
          >
            <div
              style={{
                padding: '12px 16px',
                backgroundColor: '#f8fafc',
                borderBottom: '1px solid #e2e8f0',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span style={{ fontSize: '0.84rem', fontWeight: 800, color: '#0f172a' }}>
                Chi tiết hạch toán theo {providerGroupBy === 'month' ? 'Tháng' : 'Năm'} &times; Provider
              </span>
              <span style={{ fontSize: '0.76rem', color: '#64748b', fontWeight: 600 }}>
                {(providerData?.period_breakdown || []).length} bản ghi tổng hợp
              </span>
            </div>

            <div style={{ overflowX: 'auto', maxHeight: '420px', overflowY: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.83rem' }}>
                <thead>
                  <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                    <th style={{ padding: '11px 14px', fontWeight: 800, color: '#475569' }}>Kỳ</th>
                    <th style={{ padding: '11px 14px', fontWeight: 800, color: '#475569' }}>Nhà cung cấp (Provider)</th>
                    <th style={{ padding: '11px 14px', fontWeight: 800, color: '#475569', textAlign: 'center' }}>Số đơn</th>
                    <th style={{ padding: '11px 14px', fontWeight: 800, color: '#475569', textAlign: 'right' }}>Tổng GMV</th>
                    <th style={{ padding: '11px 14px', fontWeight: 800, color: '#475569', textAlign: 'right' }}>Hoa hồng Sàn</th>
                    <th style={{ padding: '11px 14px', fontWeight: 800, color: '#475569', textAlign: 'right' }}>Thực nhận</th>
                  </tr>
                </thead>
                <tbody>
                  {(providerData?.period_breakdown || []).length === 0 ? (
                    <tr>
                      <td colSpan={6} style={{ padding: '32px 16px', textAlign: 'center', color: '#94a3b8' }}>
                        Không có phát sinh giao dịch hoàn tất nào trong kỳ đã chọn.
                      </td>
                    </tr>
                  ) : (
                    (providerData?.period_breakdown || []).map((row, idx) => (
                      <tr key={`${row.period}-${row.provider_id}-${idx}`} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '11px 14px', fontWeight: 800, color: '#4f46e5', whiteSpace: 'nowrap' }}>
                          {row.period}
                        </td>
                        <td style={{ padding: '11px 14px', fontWeight: 700, color: '#0f172a' }}>
                          {row.business_name}
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'center' }}>
                          <span
                            style={{
                              display: 'inline-block',
                              padding: '2px 9px',
                              borderRadius: '999px',
                              backgroundColor: '#eff6ff',
                              color: '#2563eb',
                              fontWeight: 800,
                              fontSize: '0.76rem',
                            }}
                          >
                            {row.booking_count}
                          </span>
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
                          {formatVND(row.gmv)}
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700, color: '#059669', whiteSpace: 'nowrap' }}>
                          {formatVND(row.commission)}
                        </td>
                        <td style={{ padding: '11px 14px', textAlign: 'right', fontWeight: 700, color: '#334155', whiteSpace: 'nowrap' }}>
                          {formatVND(row.provider_payout)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>

      {/* ======================================================================= */}
      {/* 4. THỐNG KÊ LƯỢT SỬ DỤNG THEO TỪNG KHÁCH NƯỚC NGOÀI                     */}
      {/* ======================================================================= */}
      <div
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
        <div
          style={{
            display: 'flex',
            alignItems: 'flex-start',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '14px',
          }}
        >
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <Users size={19} color="#7c3aed" />
              <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                Thống kê Lượt sử dụng theo từng Khách nước ngoài
              </h2>
              <span
                style={{
                  padding: '3px 9px',
                  borderRadius: '999px',
                  backgroundColor: '#f3e8ff',
                  color: '#7c3aed',
                  fontSize: '0.73rem',
                  fontWeight: 800,
                }}
              >
                Booking + ContactRequest theo thời gian
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
              Theo dõi chi tiết tần suất đặt dịch vụ (Booking), gửi yêu cầu liên hệ (ContactRequest) và tổng chi tiêu của từng Foreigner trong kỳ báo cáo.
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '12px',
                padding: '7px 14px',
                borderRadius: '10px',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                fontSize: '0.79rem',
              }}
            >
              <span>
                Booking: <strong style={{ color: '#2563eb' }}>{usageSummary.total_bookings ?? 0}</strong>
              </span>
              <span style={{ color: '#cbd5e1' }}>|</span>
              <span>
                ContactRequest: <strong style={{ color: '#ea580c' }}>{usageSummary.total_contact_requests ?? 0}</strong>
              </span>
              <span style={{ color: '#cbd5e1' }}>|</span>
              <span>
                Tổng lượt: <strong style={{ color: '#0f172a' }}>{usageSummary.total_interactions ?? 0}</strong>
              </span>
            </div>

            <button
              type="button"
              onClick={handleExportExcel}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 13px',
                borderRadius: '10px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                color: '#0f172a',
                fontSize: '0.8rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              <Download size={14} /> Xuất Excel đầy đủ
            </button>
          </div>
        </div>

        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px',
          }}
        >
          <div style={{ position: 'relative', flex: '1 1 280px', maxWidth: '400px' }}>
            <Search size={16} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
            <input
              type="text"
              value={customerSearch}
              onChange={(e) => setCustomerSearch(e.target.value)}
              placeholder="Tìm tên khách, email, username hoặc quốc tịch..."
              style={{
                width: '100%',
                padding: '9px 12px 9px 36px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                fontSize: '0.83rem',
                color: '#0f172a',
              }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            <label
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '7px',
                fontSize: '0.82rem',
                fontWeight: 600,
                color: '#334155',
                cursor: 'pointer',
              }}
            >
              <input
                type="checkbox"
                checked={onlyActiveCustomers}
                onChange={(e) => {
                  setOnlyActiveCustomers(e.target.checked);
                  setCustomerPage(1);
                }}
                style={{ width: '15px', height: '15px', accentColor: '#4f46e5', cursor: 'pointer' }}
              />
              Chỉ hiện khách có phát sinh lượt dùng (&gt; 0)
            </label>

            <select
              value={customerSortBy}
              onChange={(e) => {
                setCustomerSortBy(e.target.value);
                setCustomerPage(1);
              }}
              style={{
                padding: '8px 12px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                fontSize: '0.82rem',
                fontWeight: 600,
                color: '#0f172a',
                backgroundColor: '#ffffff',
              }}
            >
              <option value="total_usage">Sắp xếp: Tổng lượt sử dụng giảm dần</option>
              <option value="total_spent">Sắp xếp: Tổng chi tiêu cao nhất</option>
              <option value="booking_count">Sắp xếp: Số Booking nhiều nhất</option>
              <option value="contact_request_count">Sắp xếp: Số ContactRequest nhiều nhất</option>
              <option value="newest">Sắp xếp: Tài khoản mới đăng ký</option>
            </select>
          </div>
        </div>

        <div style={{ borderRadius: '14px', border: '1px solid #eef2f6', overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left' }}>
                <th style={{ padding: '12px 16px', fontWeight: 800, color: '#475569' }}>Khách hàng Foreigner</th>
                <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569' }}>Quốc tịch</th>
                <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569' }}>Phân khúc</th>
                <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', textAlign: 'center' }}>Số Booking</th>
                <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', textAlign: 'center' }}>ContactRequest</th>
                <th style={{ padding: '12px 14px', fontWeight: 800, color: '#475569', textAlign: 'center' }}>Tổng lượt sử dụng</th>
                <th style={{ padding: '12px 16px', fontWeight: 800, color: '#475569', textAlign: 'right' }}>Chi tiêu (Paid)</th>
                <th style={{ padding: '12px 16px', fontWeight: 800, color: '#475569', textAlign: 'right' }}>Hoạt động gần nhất</th>
              </tr>
            </thead>
            <tbody>
              {loadingCustomerUsage ? (
                <tr>
                  <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>
                    Đang tải thống kê hành vi khách hàng...
                  </td>
                </tr>
              ) : (customerUsageData?.results || []).length === 0 ? (
                <tr>
                  <td colSpan={8} style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                    Không tìm thấy khách hàng Foreigner nào phù hợp bộ lọc.
                  </td>
                </tr>
              ) : (
                (customerUsageData?.results || []).map((cust) => {
                  const segStyle = SEGMENT_STYLES[cust.segment] || SEGMENT_STYLES['Mới đăng ký'];
                  const bookingRatio =
                    cust.total_usage > 0 ? Math.round((cust.booking_count / cust.total_usage) * 100) : 0;

                  return (
                    <tr key={cust.user_id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '12px 16px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div
                            style={{
                              width: '36px',
                              height: '36px',
                              borderRadius: '50%',
                              background: 'linear-gradient(135deg, #2bb3ff, #4f46e5)',
                              color: '#ffffff',
                              fontWeight: 800,
                              fontSize: '0.85rem',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0,
                            }}
                          >
                            {(cust.full_name || cust.email || 'U').charAt(0).toUpperCase()}
                          </div>
                          <div>
                            <div style={{ fontWeight: 800, color: '#0f172a' }}>{cust.full_name}</div>
                            <div style={{ fontSize: '0.75rem', color: '#64748b' }}>{cust.email}</div>
                          </div>
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px', fontWeight: 600, color: '#334155' }}>
                          <CountryFlagBadge nationality={cust.nationality} size={24} />
                          <span>{cust.nationality}</span>
                        </div>
                      </td>
                      <td style={{ padding: '12px 14px' }}>
                        <span
                          style={{
                            display: 'inline-block',
                            padding: '3px 9px',
                            borderRadius: '999px',
                            backgroundColor: segStyle.bg,
                            color: segStyle.color,
                            border: `1px solid ${segStyle.border}`,
                            fontSize: '0.73rem',
                            fontWeight: 800,
                          }}
                        >
                          {cust.segment}
                        </span>
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <span style={{ fontWeight: 800, color: '#2563eb', fontSize: '0.92rem' }}>
                          {cust.booking_count}
                        </span>
                        {cust.paid_booking_count > 0 && (
                          <div style={{ fontSize: '0.7rem', color: '#059669', fontWeight: 700 }}>
                            ({cust.paid_booking_count} Paid)
                          </div>
                        )}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center', fontWeight: 800, color: '#ea580c', fontSize: '0.92rem' }}>
                        {cust.contact_request_count}
                      </td>
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', flexDirection: 'column', alignItems: 'center', gap: '4px', minWidth: '82px' }}>
                          <span
                            style={{
                              padding: '3px 11px',
                              borderRadius: '999px',
                              backgroundColor: cust.total_usage > 0 ? '#0f172a' : '#f1f5f9',
                              color: cust.total_usage > 0 ? '#ffffff' : '#64748b',
                              fontWeight: 800,
                              fontSize: '0.82rem',
                            }}
                          >
                            {cust.total_usage} lượt
                          </span>
                          {cust.total_usage > 0 && (
                            <div
                              title={`${cust.booking_count} Booking / ${cust.contact_request_count} ContactRequest`}
                              style={{
                                width: '72px',
                                height: '5px',
                                backgroundColor: '#fed7aa',
                                borderRadius: '999px',
                                overflow: 'hidden',
                              }}
                            >
                              <div style={{ width: `${bookingRatio}%`, height: '100%', backgroundColor: '#2bb3ff' }} />
                            </div>
                          )}
                        </div>
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right', fontWeight: 800, color: '#0f172a', whiteSpace: 'nowrap' }}>
                        {formatVND(cust.total_spent)}
                      </td>
                      <td style={{ padding: '12px 16px', textAlign: 'right', color: '#64748b', fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                        {formatDateTimeVN(cust.last_activity_at)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {customerUsageData && customerUsageData.total_pages > 1 && (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: '4px' }}>
            <span style={{ fontSize: '0.8rem', color: '#64748b' }}>
              Hiển thị trang <strong>{customerUsageData.current_page}</strong> /{' '}
              <strong>{customerUsageData.total_pages}</strong> ({customerUsageData.count} khách hàng)
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <button
                type="button"
                disabled={customerPage <= 1}
                onClick={() => setCustomerPage((p) => Math.max(1, p - 1))}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: customerPage <= 1 ? '#f8fafc' : '#ffffff',
                  color: customerPage <= 1 ? '#94a3b8' : '#0f172a',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: customerPage <= 1 ? 'not-allowed' : 'pointer',
                }}
              >
                <ChevronLeft size={14} /> Trước
              </button>
              <button
                type="button"
                disabled={customerPage >= customerUsageData.total_pages}
                onClick={() => setCustomerPage((p) => Math.min(customerUsageData.total_pages, p + 1))}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: customerPage >= customerUsageData.total_pages ? '#f8fafc' : '#ffffff',
                  color: customerPage >= customerUsageData.total_pages ? '#94a3b8' : '#0f172a',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: customerPage >= customerUsageData.total_pages ? 'not-allowed' : 'pointer',
                }}
              >
                Sau <ChevronRight size={14} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ======================================================================= */}
      {/* 5. MODAL QUẢN LÝ CẤU HÌNH TỶ LỆ HOA HỒNG HỆ THỐNG (CommissionConfig)     */}
      {/* ======================================================================= */}
      {isCommissionModalOpen && (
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
              maxWidth: '520px',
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
                <Percent size={19} color="#34d399" />
                <div>
                  <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800 }}>
                    Cấu hình Tỷ lệ Hoa hồng Sàn (CommissionConfig)
                  </h3>
                  <span style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    Áp dụng tự động theo ngày hiệu lực cho luồng tạo đơn mới, biểu đồ doanh thu &amp; đối soát đối tác
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIsCommissionModalOpen(false)}
                style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCommission} style={{ padding: '20px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Tỷ lệ hoa hồng (%)
                  </label>
                  <input
                    type="number"
                    step="0.1"
                    min="0"
                    max="50"
                    required
                    value={newRatePercent}
                    onChange={(e) => setNewRatePercent(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.9rem',
                      fontWeight: 700,
                      color: '#0f172a',
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Ngày bắt đầu hiệu lực
                  </label>
                  <input
                    type="date"
                    required
                    value={newEffectiveFrom}
                    onChange={(e) => setNewEffectiveFrom(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '0.86rem',
                      color: '#0f172a',
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ fontSize: '0.78rem', fontWeight: 800, color: '#64748b', textTransform: 'uppercase', marginBottom: '8px' }}>
                  Lịch sử mốc hoa hồng đã cấu hình
                </div>
                <div
                  style={{
                    maxHeight: '160px',
                    overflowY: 'auto',
                    borderRadius: '10px',
                    border: '1px solid #e2e8f0',
                    backgroundColor: '#f8fafc',
                  }}
                >
                  {(platformData?.commission_configs || []).map((cfg, i) => (
                    <div
                      key={cfg.id}
                      style={{
                        padding: '9px 14px',
                        borderBottom: '1px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        fontSize: '0.82rem',
                      }}
                    >
                      <span style={{ color: '#334155', fontWeight: 600 }}>
                        Hiệu lực từ: <strong>{cfg.effective_from}</strong>
                      </span>
                      <span
                        style={{
                          padding: '2px 9px',
                          borderRadius: '999px',
                          backgroundColor: i === 0 ? '#dcfce7' : '#e2e8f0',
                          color: i === 0 ? '#15803d' : '#475569',
                          fontWeight: 800,
                          fontSize: '0.76rem',
                        }}
                      >
                        {cfg.rate_percent}% {i === 0 ? '(Hiện hành)' : ''}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', paddingTop: '6px' }}>
                <button
                  type="button"
                  onClick={() => setIsCommissionModalOpen(false)}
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
                  Đóng
                </button>
                <button
                  type="submit"
                  disabled={savingCommission}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '9px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    backgroundColor: '#4f46e5',
                    color: '#ffffff',
                    fontSize: '0.84rem',
                    fontWeight: 700,
                    cursor: savingCommission ? 'not-allowed' : 'pointer',
                  }}
                >
                  <CheckCircle2 size={15} />
                  {savingCommission ? 'Đang lưu...' : 'Lưu mốc Hoa hồng'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
