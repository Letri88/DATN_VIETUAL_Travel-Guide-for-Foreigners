import React, { useState, useEffect, useRef } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  MapPin,
  Search,
  Check,
  X,
  Loader2,
  Sparkles,
  Map as MapIcon,
  Crosshair,
  Maximize2,
  Minimize2,
  ExternalLink,
} from 'lucide-react';

// Cấu hình 3 lớp bản đồ Google Maps Tiếng Việt độ nét cao (Retina 2x, zoom sâu mức 21)
const GOOGLE_MAP_LAYERS = {
  roadmap: {
    label: '🗺️ Bản đồ chi tiết',
    lyrs: 'm',
    url: 'https://{s}.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}&scale=2',
  },
  hybrid: {
    label: '🛰️ Vệ tinh + Đường',
    lyrs: 'y',
    url: 'https://{s}.google.com/vt/lyrs=y&hl=vi&gl=VN&x={x}&y={y}&z={z}&scale=2',
  },
  terrain: {
    label: '⛰️ Địa hình',
    lyrs: 'p',
    url: 'https://{s}.google.com/vt/lyrs=p&hl=vi&gl=VN&x={x}&y={y}&z={z}&scale=2',
  },
};

// Hàm chuẩn hóa chuỗi bỏ dấu tiếng Việt giúp tìm "da nang", "cu lao cham", "ha giang" đều khớp chính xác
function normalizeText(str = '') {
  return String(str)
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Bóc tách tọa độ từ chuỗi "16.0544, 108.2022" hoặc URL Google Maps ".../@16.0544,108.2022,17z..."
function extractCoordinatesFromInput(text = '') {
  if (!text) return null;
  // 1. Dạng URL Google Maps @lat,lng hoặc !3dlat!4dlng
  const bangMatch = text.match(/!3d(-?\d+\.\d+)!4d(-?\d+\.\d+)/);
  if (bangMatch) {
    const lat = parseFloat(bangMatch[1]);
    const lng = parseFloat(bangMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  }
  const atMatch = text.match(/@(-?\d+\.\d+),\s*(-?\d+\.\d+)/);
  if (atMatch) {
    const lat = parseFloat(atMatch[1]);
    const lng = parseFloat(atMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  }
  // 2. Dạng nhập trực tiếp "lat, lng"
  const rawMatch = text.trim().match(/^(-?\d{1,2}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)$/);
  if (rawMatch) {
    const lat = parseFloat(rawMatch[1]);
    const lng = parseFloat(rawMatch[2]);
    if (lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180) return { lat, lng };
  }
  return null;
}

// Kho dữ liệu > 85 điểm du lịch, di sản, đảo, đèo, sân bay & bến cảng khắp 3 miền Việt Nam
const POPULAR_VIETNAM_DESTINATIONS = [
  // Miền Bắc
  { name: 'Phố Cổ Hà Nội & Tạ Hiện', province: 'Hà Nội', category: 'Văn hóa', lat: 21.0338, lng: 105.8504 },
  { name: 'Hồ Hoàn Kiếm & Đền Ngọc Sơn', province: 'Hà Nội', category: 'Di tích', lat: 21.0285, lng: 105.8542 },
  { name: 'Lăng Chủ tịch Hồ Chí Minh & Quảng trường Ba Đình', province: 'Hà Nội', category: 'Di tích', lat: 21.0369, lng: 105.8347 },
  { name: 'Văn Miếu - Quốc Tử Giám', province: 'Hà Nội', category: 'Di tích', lat: 21.0276, lng: 105.8355 },
  { name: 'Hoàng thành Thăng Long', province: 'Hà Nội', category: 'Di sản', lat: 21.0352, lng: 105.8403 },
  { name: 'Làng gốm Bát Tràng', province: 'Hà Nội', category: 'Làng nghề', lat: 20.9772, lng: 105.9136 },
  { name: 'Làng cổ Đường Lâm', province: 'Hà Nội', category: 'Làng cổ', lat: 21.1511, lng: 105.4597 },
  { name: 'Chùa Hương (Hương Sơn)', province: 'Hà Nội', category: 'Tâm linh', lat: 20.6186, lng: 105.7469 },
  { name: 'Sân bay Quốc tế Nội Bài', province: 'Hà Nội', category: 'Sân bay', lat: 21.2212, lng: 105.8072 },
  { name: 'Vịnh Hạ Long', province: 'Quảng Ninh', category: 'Di sản', lat: 20.9101, lng: 107.1839 },
  { name: 'Cảng tàu khách quốc tế Tuần Châu', province: 'Quảng Ninh', category: 'Bến cảng', lat: 20.9317, lng: 107.0142 },
  { name: 'Cảng tàu khách quốc tế Hạ Long (Bãi Cháy)', province: 'Quảng Ninh', category: 'Bến cảng', lat: 20.9539, lng: 107.0497 },
  { name: 'Đảo Ti Tốp', province: 'Quảng Ninh', category: 'Biển đảo', lat: 20.8711, lng: 107.0817 },
  { name: 'Hang Sửng Sốt', province: 'Quảng Ninh', category: 'Hang động', lat: 20.8778, lng: 107.0911 },
  { name: 'Hang Luồn & Làng chài Cửa Vạn', province: 'Quảng Ninh', category: 'Sinh thái', lat: 20.8586, lng: 107.0933 },
  { name: 'Khu di tích Yên Tử', province: 'Quảng Ninh', category: 'Tâm linh', lat: 21.1583, lng: 106.7169 },
  { name: 'Đảo Cô Tô', province: 'Quảng Ninh', category: 'Biển đảo', lat: 20.9711, lng: 107.7636 },
  { name: 'Đảo Cát Bà & Vịnh Lan Hạ', province: 'Hải Phòng', category: 'Biển đảo', lat: 20.7278, lng: 107.0481 },
  { name: 'Quần thể danh thắng Tràng An', province: 'Ninh Bình', category: 'Di sản', lat: 20.2506, lng: 105.9142 },
  { name: 'Tam Cốc - Bích Động', province: 'Ninh Bình', category: 'Sinh thái', lat: 20.2161, lng: 105.9369 },
  { name: 'Chùa Bái Đính', province: 'Ninh Bình', category: 'Tâm linh', lat: 20.2678, lng: 105.8572 },
  { name: 'Hang Múa (Đỉnh Ngọa Long)', province: 'Ninh Bình', category: 'Khám phá', lat: 20.2319, lng: 105.9419 },
  { name: 'Cố đô Hoa Lư', province: 'Ninh Bình', category: 'Di tích', lat: 20.2856, lng: 105.9056 },
  { name: 'Vườn quốc gia Cúc Phương', province: 'Ninh Bình', category: 'Sinh thái', lat: 20.2503, lng: 105.7128 },
  { name: 'Thị xã Sa Pa & Nhà thờ Đá', province: 'Lào Cai', category: 'Núi cao', lat: 22.3364, lng: 103.8438 },
  { name: 'Đỉnh Fansipan', province: 'Lào Cai', category: 'Núi cao', lat: 22.3033, lng: 103.7750 },
  { name: 'Bản Cát Cát', province: 'Lào Cai', category: 'Bản làng', lat: 22.3278, lng: 103.8319 },
  { name: 'Cao nguyên đá Đồng Văn', province: 'Hà Giang', category: 'Khám phá', lat: 23.2783, lng: 105.3622 },
  { name: 'Đèo Mã Pí Lèng & Sông Nho Quế', province: 'Hà Giang', category: 'Khám phá', lat: 23.2464, lng: 105.4119 },
  { name: 'Cột cờ Lũng Cú', province: 'Hà Giang', category: 'Di tích', lat: 23.3636, lng: 105.3164 },
  { name: 'Ruộng bậc thang Mù Cang Chải', province: 'Yên Bái', category: 'Sinh thái', lat: 21.8506, lng: 104.0867 },
  { name: 'Đỉnh Tà Xùa (Sống lưng khủng long)', province: 'Sơn La', category: 'Săn mây', lat: 21.3189, lng: 104.4622 },
  { name: 'Cao nguyên Mộc Châu & Đồi chè Trái Tim', province: 'Sơn La', category: 'Sinh thái', lat: 20.8444, lng: 104.6406 },
  { name: 'Bản Lác - Mai Châu', province: 'Hòa Bình', category: 'Bản làng', lat: 20.6561, lng: 105.0764 },
  { name: 'Thác Bản Giốc', province: 'Cao Bằng', category: 'Thác nước', lat: 22.8536, lng: 106.7236 },
  { name: 'Hồ Ba Bể', province: 'Bắc Kạn', category: 'Sinh thái', lat: 22.4167, lng: 105.6167 },
  { name: 'Khu du lịch Tam Đảo', province: 'Vĩnh Phúc', category: 'Nghỉ dưỡng', lat: 21.4564, lng: 105.6450 },

  // Miền Trung
  { name: 'Cầu Rồng & Bờ sông Hàn', province: 'Đà Nẵng', category: 'Biểu tượng', lat: 16.0611, lng: 108.2275 },
  { name: 'Bãi biển Mỹ Khê', province: 'Đà Nẵng', category: 'Biển đảo', lat: 16.0638, lng: 108.2458 },
  { name: 'Bà Nà Hills & Cầu Vàng', province: 'Đà Nẵng', category: 'Giải trí', lat: 15.9988, lng: 107.9961 },
  { name: 'Bán đảo Sơn Trà & Chùa Linh Ứng', province: 'Đà Nẵng', category: 'Tâm linh', lat: 16.1003, lng: 108.2778 },
  { name: 'Danh thắng Ngũ Hành Sơn', province: 'Đà Nẵng', category: 'Di tích', lat: 16.0033, lng: 108.2633 },
  { name: 'Đèo Hải Vân', province: 'Đà Nẵng', category: 'Khám phá', lat: 16.1889, lng: 108.1319 },
  { name: 'Suối khoáng nóng Núi Thần Tài', province: 'Đà Nẵng', category: 'Nghỉ dưỡng', lat: 15.9694, lng: 108.0211 },
  { name: 'Sân bay Quốc tế Đà Nẵng', province: 'Đà Nẵng', category: 'Sân bay', lat: 16.0539, lng: 108.1994 },
  { name: 'Phố Cổ Hội An & Chùa Cầu', province: 'Quảng Nam', category: 'Di sản', lat: 15.8772, lng: 108.3261 },
  { name: 'Rừng dừa Bảy Mẫu (Cẩm Thanh)', province: 'Quảng Nam', category: 'Sinh thái', lat: 15.8706, lng: 108.3747 },
  { name: 'Đảo Cù Lao Chàm', province: 'Quảng Nam', category: 'Biển đảo', lat: 15.9575, lng: 108.5086 },
  { name: 'Cảng Cửa Đại (Bến tàu Cù Lao Chàm)', province: 'Quảng Nam', category: 'Bến cảng', lat: 15.8919, lng: 108.3842 },
  { name: 'Thánh địa Mỹ Sơn', province: 'Quảng Nam', category: 'Di sản', lat: 15.7642, lng: 108.1242 },
  { name: 'Làng gốm Thanh Hà & Làng rau Trà Quế', province: 'Quảng Nam', category: 'Làng nghề', lat: 15.9025, lng: 108.3389 },
  { name: 'Đại Nội Huế (Kinh thành Huế)', province: 'Thừa Thiên Huế', category: 'Di sản', lat: 16.4698, lng: 107.5796 },
  { name: 'Chùa Thiên Mụ', province: 'Thừa Thiên Huế', category: 'Tâm linh', lat: 16.4533, lng: 107.5450 },
  { name: 'Lăng Khải Định & Lăng Minh Mạng', province: 'Thừa Thiên Huế', category: 'Di tích', lat: 16.3989, lng: 107.5903 },
  { name: 'Vịnh Lăng Cô & Đầm Lập An', province: 'Thừa Thiên Huế', category: 'Biển đảo', lat: 16.2356, lng: 108.0819 },
  { name: 'Vườn quốc gia Phong Nha - Kẻ Bàng', province: 'Quảng Bình', category: 'Di sản', lat: 17.5872, lng: 106.2872 },
  { name: 'Động Thiên Đường & Suối Nước Moọc', province: 'Quảng Bình', category: 'Hang động', lat: 17.5214, lng: 106.2244 },
  { name: 'Đảo Lý Sơn', province: 'Quảng Ngãi', category: 'Biển đảo', lat: 15.3811, lng: 109.1156 },
  { name: 'Eo Gió & Kỳ Co (Quy Nhơn)', province: 'Bình Định', category: 'Biển đảo', lat: 13.8894, lng: 109.2981 },
  { name: 'Tháp Đôi & Ghềnh Ráng Tiên Sa', province: 'Bình Định', category: 'Di tích', lat: 13.7519, lng: 109.2225 },
  { name: 'Gành Đá Đĩa & Bãi Xép', province: 'Phú Yên', category: 'Danh thắng', lat: 13.3536, lng: 109.2939 },
  { name: 'Mũi Điện (Mũi Đại Lãnh)', province: 'Phú Yên', category: 'Khám phá', lat: 12.8825, lng: 109.4606 },
  { name: 'VinWonders Nha Trang (Đảo Hòn Tre)', province: 'Khánh Hòa', category: 'Giải trí', lat: 12.2211, lng: 109.2436 },
  { name: 'Tháp Bà Ponagar & Bãi biển Nha Trang', province: 'Khánh Hòa', category: 'Di tích', lat: 12.2653, lng: 109.1956 },
  { name: 'Đảo Điệp Sơn & Vịnh Ninh Vân', province: 'Khánh Hòa', category: 'Biển đảo', lat: 12.6967, lng: 109.3278 },
  { name: 'Vịnh Vĩnh Hy & Hang Rái', province: 'Ninh Thuận', category: 'Biển đảo', lat: 11.7208, lng: 109.1964 },
  { name: 'Đồi Cát Bay Mũi Né & Bàu Trắng', province: 'Bình Thuận', category: 'Khám phá', lat: 10.9508, lng: 108.2994 },
  { name: 'Đảo Phú Quý', province: 'Bình Thuận', category: 'Biển đảo', lat: 10.5189, lng: 108.9472 },

  // Tây Nguyên & Miền Nam
  { name: 'Hồ Xuân Hương & Quảng trường Lâm Viên', province: 'Lâm Đồng', category: 'Nghỉ dưỡng', lat: 11.9404, lng: 108.4422 },
  { name: 'Đỉnh Langbiang & Thung lũng Tình Yêu', province: 'Lâm Đồng', category: 'Núi cao', lat: 12.0469, lng: 108.4383 },
  { name: 'Thác Datanla & Thiền viện Trúc Lâm Đà Lạt', province: 'Lâm Đồng', category: 'Sinh thái', lat: 11.9019, lng: 108.4494 },
  { name: 'Măng Đen & Hồ Đắk Ke', province: 'Kon Tum', category: 'Nghỉ dưỡng', lat: 14.6061, lng: 108.2956 },
  { name: 'Biển Hồ T’Nưng & Núi lửa Chư Đăng Ya', province: 'Gia Lai', category: 'Sinh thái', lat: 14.0486, lng: 108.0006 },
  { name: 'Bảo tàng Thế giới Cà phê & Thác Dray Nur', province: 'Đắk Lắk', category: 'Văn hóa', lat: 12.6903, lng: 108.0558 },
  { name: 'Chợ Bến Thành & Phố đi bộ Nguyễn Huệ', province: 'TP. Hồ Chí Minh', category: 'Văn hóa', lat: 10.7725, lng: 106.6980 },
  { name: 'Dinh Độc Lập & Nhà thờ Đức Bà Sài Gòn', province: 'TP. Hồ Chí Minh', category: 'Di tích', lat: 10.7769, lng: 106.6953 },
  { name: 'Địa đạo Củ Chi', province: 'TP. Hồ Chí Minh', category: 'Di tích', lat: 11.1436, lng: 106.4633 },
  { name: 'Khu dự trữ sinh quyển Cần Giờ', province: 'TP. Hồ Chí Minh', category: 'Sinh thái', lat: 10.5094, lng: 106.8794 },
  { name: 'Sân bay Quốc tế Tân Sơn Nhất', province: 'TP. Hồ Chí Minh', category: 'Sân bay', lat: 10.8185, lng: 106.6588 },
  { name: 'Bãi Sau & Tượng Chúa Kitô Vua Vũng Tàu', province: 'Bà Rịa - Vũng Tàu', category: 'Biển đảo', lat: 10.3264, lng: 107.0839 },
  { name: 'Quần đảo Côn Đảo', province: 'Bà Rịa - Vũng Tàu', category: 'Biển đảo', lat: 8.6833, lng: 106.6083 },
  { name: 'Núi Bà Đen Tây Ninh', province: 'Tây Ninh', category: 'Tâm linh', lat: 11.3736, lng: 106.1742 },
  { name: 'Cù lao Thới Sơn (Mỹ Tho)', province: 'Tiền Giang', category: 'Miệt vườn', lat: 10.3414, lng: 106.3511 },
  { name: 'Chợ nổi Cái Răng & Bến Ninh Kiều', province: 'Cần Thơ', category: 'Miệt vườn', lat: 10.0044, lng: 105.7469 },
  { name: 'Rừng tràm Trà Sư (Châu Đốc)', province: 'An Giang', category: 'Sinh thái', lat: 10.5794, lng: 105.0489 },
  { name: 'Mũi Cà Mau (Cột mốc Tọa độ Quốc gia)', province: 'Cà Mau', category: 'Khám phá', lat: 8.6078, lng: 104.7206 },
  { name: 'Đảo Phú Quốc - Grand World & Hòn Thơm', province: 'Kiên Giang', category: 'Biển đảo', lat: 10.2169, lng: 103.9636 },
  { name: 'Quần đảo Nam Du', province: 'Kiên Giang', category: 'Biển đảo', lat: 9.6831, lng: 104.3519 },
];

function distanceMeters(lat1, lng1, lat2, lng2) {
  const R = 6371000;
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

async function reverseGeocode(lat, lng) {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=17&addressdetails=1`;
    const res = await fetch(url, { headers: { 'Accept-Language': 'vi,en' } });
    const data = await res.json();
    if (data && data.display_name) {
      const parts = data.display_name.split(',').map((s) => s.trim()).filter(Boolean);
      return parts.slice(0, 3).join(', ');
    }
  } catch {
    // ignore fallback
  }
  return `Vị trí ghim (${lat.toFixed(5)}, ${lng.toFixed(5)})`;
}

export default function LocationPickerInput({
  value = '',
  lat = null,
  lng = null,
  regionHint = '',
  onChange = () => {},
  placeholder = 'Tìm địa danh, khách sạn, bãi biển, dán tọa độ hoặc chọn trên bản đồ...'
}) {
  const [query, setQuery] = useState(value || '');
  const [isOpen, setIsOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const [parsedCoord, setParsedCoord] = useState(null);
  const [showMapPicker, setShowMapPicker] = useState(false);
  const [mapLayerMode, setMapLayerMode] = useState('roadmap'); // 'roadmap' | 'hybrid' | 'terrain'
  const [expandedMap, setExpandedMap] = useState(false);
  const [reversingMapClick, setReversingMapClick] = useState(false);

  const dropdownRef = useRef(null);
  const searchTimeoutRef = useRef(null);
  const abortControllerRef = useRef(null);
  const miniMapContainerRef = useRef(null);
  const miniMapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const miniMarkerRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Khởi tạo Bản đồ Google Maps HD tương tác khi bật "Chọn trên bản đồ"
  useEffect(() => {
    if (!showMapPicker || !miniMapContainerRef.current) {
      if (miniMapInstanceRef.current) {
        miniMapInstanceRef.current.remove();
        miniMapInstanceRef.current = null;
        tileLayerRef.current = null;
        miniMarkerRef.current = null;
      }
      return;
    }

    const hasValidPin = lat !== null && lng !== null && !isNaN(parseFloat(lat)) && !isNaN(parseFloat(lng)) && parseFloat(lat) !== 0;
    let initialCenter = [16.0544, 108.2022]; // Mặc định trung tâm Đà Nẵng
    let initialZoom = 13;

    if (hasValidPin) {
      initialCenter = [parseFloat(lat), parseFloat(lng)];
      initialZoom = 17; // Zoom sâu mức chi tiết số nhà & tên quán trên Google Maps
    } else if (regionHint) {
      const normHint = normalizeText(regionHint);
      const hintMatch = POPULAR_VIETNAM_DESTINATIONS.find(
        (d) => normalizeText(d.province).includes(normHint) || normalizeText(d.name).includes(normHint)
      );
      if (hintMatch) {
        initialCenter = [hintMatch.lat, hintMatch.lng];
        initialZoom = 14;
      }
    }

    const map = L.map(miniMapContainerRef.current, {
      center: initialCenter,
      zoom: initialZoom,
      zoomControl: true,
      scrollWheelZoom: true,
      maxZoom: 21,
    });

    const layerConf = GOOGLE_MAP_LAYERS[mapLayerMode] || GOOGLE_MAP_LAYERS.roadmap;
    tileLayerRef.current = L.tileLayer(layerConf.url, {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      tileSize: 256,
      maxZoom: 21,
      maxNativeZoom: 20,
      attribution: '&copy; Google Maps',
    }).addTo(map);

    // Ghim đỏ phong cách Google Maps hỗ trợ nắm kéo thả (draggable)
    const googlePinIcon = L.divIcon({
      className: 'google-style-pin',
      html: `
        <div style="transform: translate(-50%, -100%); cursor: grab;">
          <svg width="34" height="44" viewBox="0 0 34 44" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter: drop-shadow(0 4px 6px rgba(0,0,0,0.35));">
            <path d="M17 0C7.611 0 0 7.611 0 17C0 29.75 17 44 17 44C17 44 34 29.75 34 17C34 7.611 26.389 0 17 0Z" fill="#EA4335"/>
            <path d="M17 1.5C25.56 1.5 32.5 8.44 32.5 17C32.5 28.42 18.92 40.31 17 42.02C15.08 40.31 1.5 28.42 1.5 17C1.5 8.44 8.44 1.5 17 1.5Z" stroke="#B31412" stroke-width="1.2"/>
            <circle cx="17" cy="16.5" r="6" fill="#800E0B"/>
            <circle cx="17" cy="16.5" r="4.5" fill="#FFFFFF"/>
          </svg>
        </div>
      `,
      iconSize: [0, 0],
    });

    const updatePinnedCoordinate = async (pickedLat, pickedLng) => {
      setReversingMapClick(true);
      const placeName = await reverseGeocode(pickedLat, pickedLng);
      setReversingMapClick(false);

      setQuery(placeName);
      onChange({
        location_name: placeName,
        lat: pickedLat,
        lng: pickedLng,
      });
    };

    const ensureMarkerAt = (posLat, posLng) => {
      if (miniMarkerRef.current) {
        miniMarkerRef.current.setLatLng([posLat, posLng]);
      } else {
        const marker = L.marker([posLat, posLng], { icon: googlePinIcon, draggable: true }).addTo(map);
        marker.on('dragend', (ev) => {
          const newPos = ev.target.getLatLng();
          updatePinnedCoordinate(newPos.lat, newPos.lng);
        });
        miniMarkerRef.current = marker;
      }
    };

    if (hasValidPin) {
      ensureMarkerAt(initialCenter[0], initialCenter[1]);
    }

    map.on('click', (e) => {
      const clickedLat = e.latlng.lat;
      const clickedLng = e.latlng.lng;
      ensureMarkerAt(clickedLat, clickedLng);
      updatePinnedCoordinate(clickedLat, clickedLng);
    });

    miniMapInstanceRef.current = map;

    // ResizeObserver tự động căn chuẩn 100% khung hình trong Modal
    let resizeObs = null;
    if (typeof ResizeObserver !== 'undefined' && miniMapContainerRef.current) {
      resizeObs = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObs.observe(miniMapContainerRef.current);
    }
    setTimeout(() => map.invalidateSize(), 100);

    return () => {
      if (resizeObs) resizeObs.disconnect();
      if (miniMapInstanceRef.current) {
        miniMapInstanceRef.current.remove();
        miniMapInstanceRef.current = null;
        tileLayerRef.current = null;
        miniMarkerRef.current = null;
      }
    };
  }, [showMapPicker]);

  // Đổi lớp bản đồ Google (Giao thông / Vệ tinh / Địa hình) mượt mà không mất ghim
  useEffect(() => {
    const map = miniMapInstanceRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    const layerConf = GOOGLE_MAP_LAYERS[mapLayerMode] || GOOGLE_MAP_LAYERS.roadmap;
    tileLayerRef.current = L.tileLayer(layerConf.url, {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      tileSize: 256,
      maxZoom: 21,
      maxNativeZoom: 20,
      attribution: '&copy; Google Maps',
    }).addTo(map);
  }, [mapLayerMode]);

  // Đồng bộ bay tới vị trí mới khi người dùng chọn kết quả từ thanh tìm kiếm trong lúc đang mở bản đồ
  useEffect(() => {
    const map = miniMapInstanceRef.current;
    if (!map || lat === null || lng === null || isNaN(parseFloat(lat)) || isNaN(parseFloat(lng)) || parseFloat(lat) === 0) {
      return;
    }
    const nextPos = [parseFloat(lat), parseFloat(lng)];
    map.flyTo(nextPos, Math.max(map.getZoom(), 16), { duration: 0.9 });
    if (miniMarkerRef.current) {
      miniMarkerRef.current.setLatLng(nextPos);
    }
  }, [lat, lng]);

  // Lọc thông minh không phân biệt dấu + ưu tiên khu vực regionHint lên đầu
  const normQuery = normalizeText(query);
  const normRegionHint = normalizeText(regionHint);

  const filteredPopular = POPULAR_VIETNAM_DESTINATIONS
    .filter((item) => {
      if (!normQuery) return true;
      const haystack = normalizeText(`${item.name} ${item.province} ${item.category}`);
      const tokens = normQuery.split(' ').filter(Boolean);
      return tokens.every((tk) => haystack.includes(tk));
    })
    .sort((a, b) => {
      if (!normRegionHint) return 0;
      const aMatch = normalizeText(a.province).includes(normRegionHint) || normalizeText(a.name).includes(normRegionHint) ? 1 : 0;
      const bMatch = normalizeText(b.province).includes(normRegionHint) || normalizeText(b.name).includes(normRegionHint) ? 1 : 0;
      return bMatch - aMatch;
    })
    .slice(0, normQuery ? 10 : 8);

  // Tìm kiếm Kép Đa Nguồn: OpenStreetMap Nominatim + Photon Komoot Fuzzy Search
  const searchSmartPlaces = async (rawText) => {
    const cleanText = (rawText || '').trim();
    if (cleanText.length < 2) {
      setSearchResults([]);
      return;
    }

    // Nếu người dùng dán tọa độ hoặc link Google Maps
    const extracted = extractCoordinatesFromInput(cleanText);
    if (extracted) {
      setParsedCoord(extracted);
    } else {
      setParsedCoord(null);
    }

    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
    }
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setSearching(true);
    try {
      const contextualQuery =
        regionHint && !normalizeText(cleanText).includes(normRegionHint)
          ? `${cleanText}, ${regionHint}`
          : cleanText;

      const nominatimMainUrl = `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(cleanText)}&countrycodes=vn&limit=8`;
      const nominatimCtxUrl =
        contextualQuery !== cleanText
          ? `https://nominatim.openstreetmap.org/search?format=json&addressdetails=1&q=${encodeURIComponent(contextualQuery)}&countrycodes=vn&limit=5`
          : null;
      // Photon hỗ trợ tìm mờ (fuzzy), gõ không dấu, tên khách sạn/nhà hàng/bãi tắm nhỏ cực nhạy trong lãnh thổ VN
      const photonUrl = `https://photon.komoot.io/api/?q=${encodeURIComponent(contextualQuery)}&limit=10&bbox=102.1,8.1,109.6,23.5`;

      const requests = [
        fetch(nominatimMainUrl, { headers: { 'Accept-Language': 'vi,en' }, signal: controller.signal }).then((r) => r.json()),
        fetch(photonUrl, { signal: controller.signal }).then((r) => r.json()),
      ];
      if (nominatimCtxUrl) {
        requests.push(
          fetch(nominatimCtxUrl, { headers: { 'Accept-Language': 'vi,en' }, signal: controller.signal }).then((r) => r.json())
        );
      }

      const settled = await Promise.allSettled(requests);
      const merged = [];

      const pushUnique = (candidate) => {
        if (!candidate || isNaN(candidate.lat) || isNaN(candidate.lng)) return;
        const isDup = merged.some(
          (m) => distanceMeters(m.lat, m.lng, candidate.lat, candidate.lng) < 85 && normalizeText(m.name) === normalizeText(candidate.name)
        );
        if (!isDup) merged.push(candidate);
      };

      // 1. Kết quả Nominatim có ngữ cảnh tỉnh/thành (ưu tiên đầu nếu có)
      if (settled[2] && settled[2].status === 'fulfilled' && Array.isArray(settled[2].value)) {
        settled[2].value.forEach((item) => {
          pushUnique({
            name: item.name || item.display_name.split(',')[0],
            fullName: item.display_name,
            typeBadge: item.type || 'Địa điểm',
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon),
          });
        });
      }

      // 2. Kết quả Nominatim toàn quốc
      if (settled[0] && settled[0].status === 'fulfilled' && Array.isArray(settled[0].value)) {
        settled[0].value.forEach((item) => {
          pushUnique({
            name: item.name || item.display_name.split(',')[0],
            fullName: item.display_name,
            typeBadge: item.type || 'Địa điểm',
            lat: parseFloat(item.lat),
            lng: parseFloat(item.lon),
          });
        });
      }

      // 3. Kết quả Photon Fuzzy Search (bắt thêm khách sạn, quán ăn, hẻm, bãi biển nhỏ)
      if (settled[1] && settled[1].status === 'fulfilled' && Array.isArray(settled[1].value?.features)) {
        settled[1].value.features.forEach((feat) => {
          const props = feat.properties || {};
          const coords = feat.geometry?.coordinates || [];
          if (coords.length < 2) return;
          const title = props.name || props.street || props.district || props.city;
          if (!title) return;
          const detailParts = [
            props.name,
            props.housenumber && props.street ? `${props.housenumber} ${props.street}` : props.street,
            props.district || props.locality,
            props.city || props.state,
            'Việt Nam',
          ].filter(Boolean);
          pushUnique({
            name: title,
            fullName: [...new Set(detailParts)].join(', '),
            typeBadge: props.osm_value || props.osm_key || 'POI',
            lat: parseFloat(coords[1]),
            lng: parseFloat(coords[0]),
          });
        });
      }

      setSearchResults(merged.slice(0, 14));
    } catch (err) {
      if (err?.name !== 'AbortError') {
        console.warn('Lỗi tìm kiếm địa điểm thông minh:', err);
      }
    } finally {
      setSearching(false);
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    setIsOpen(true);

    const instantCoord = extractCoordinatesFromInput(val);
    setParsedCoord(instantCoord);

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = setTimeout(() => {
      searchSmartPlaces(val);
    }, 320);
  };

  const handleSelectLocation = (loc) => {
    const selectedName = loc.fullName
      ? loc.fullName.split(',').slice(0, 2).map((s) => s.trim()).join(', ')
      : (loc.province ? `${loc.name}, ${loc.province}` : loc.name);
    setQuery(selectedName);
    setIsOpen(false);
    onChange({
      location_name: selectedName,
      lat: loc.lat,
      lng: loc.lng,
    });
  };

  const handleSelectDirectCoordinates = async (coord) => {
    setSearching(true);
    const resolvedName = await reverseGeocode(coord.lat, coord.lng);
    setSearching(false);
    setQuery(resolvedName);
    setIsOpen(false);
    onChange({
      location_name: resolvedName,
      lat: coord.lat,
      lng: coord.lng,
    });
  };

  const handleClear = () => {
    setQuery('');
    setParsedCoord(null);
    setSearchResults([]);
    onChange({ location_name: '', lat: null, lng: null });
  };

  const isPinned = lat !== null && lng !== null && lat !== undefined && lng !== undefined && !isNaN(parseFloat(lat)) && parseFloat(lat) !== 0;

  return (
    <div ref={dropdownRef} style={{ position: 'relative', width: '100%' }}>
      <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
        <div style={{ position: 'relative', flex: 1, display: 'flex', alignItems: 'center' }}>
          <MapPin
            size={15}
            style={{
              position: 'absolute',
              left: '10px',
              color: isPinned ? '#16a34a' : '#64748b',
            }}
          />

          <input
            type="text"
            value={query}
            onFocus={() => setIsOpen(true)}
            onChange={handleInputChange}
            placeholder={placeholder}
            style={{
              width: '100%',
              boxSizing: 'border-box',
              padding: '7px 32px 7px 32px',
              borderRadius: '6px',
              border: isPinned ? '1px solid #86efac' : '1px solid #cbd5e1',
              backgroundColor: isPinned ? '#f0fdf4' : '#ffffff',
              fontSize: '12.5px',
              color: '#1e293b',
            }}
          />

          {searching ? (
            <Loader2
              size={14}
              className="animate-spin"
              style={{ position: 'absolute', right: '9px', color: '#2563eb' }}
            />
          ) : query ? (
            <button
              type="button"
              onClick={handleClear}
              title="Xóa điểm ghim"
              style={{
                position: 'absolute',
                right: '7px',
                border: 'none',
                background: 'transparent',
                cursor: 'pointer',
                color: '#94a3b8',
                padding: '2px',
                display: 'flex',
              }}
            >
              <X size={14} />
            </button>
          ) : null}
        </div>

        {/* Nút bật/tắt chọn vị trí trực tiếp trên Bản đồ */}
        <button
          type="button"
          onClick={() => {
            setShowMapPicker((prev) => !prev);
            setIsOpen(false);
          }}
          title="Click trực tiếp lên bản đồ để ghim bất kỳ vị trí nào"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '4px',
            padding: '7px 10px',
            borderRadius: '6px',
            border: showMapPicker ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
            backgroundColor: showMapPicker ? '#eff6ff' : '#ffffff',
            color: showMapPicker ? '#1d4ed8' : '#334155',
            fontSize: '11.5px',
            fontWeight: 700,
            cursor: 'pointer',
            whiteSpace: 'nowrap',
          }}
        >
          <MapIcon size={13} />
          <span>{showMapPicker ? 'Đóng bản đồ' : 'Chọn trên bản đồ'}</span>
        </button>
      </div>

      {/* Trạng thái tọa độ đã ghim + Nút mở xem trên Google Maps gốc */}
      {isPinned && (
        <div style={{ fontSize: '10.8px', color: '#15803d', marginTop: '4px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '6px', fontWeight: 600 }}>
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
            <Check size={12} /> Đã ghim tọa độ chuẩn: [{parseFloat(lat).toFixed(5)}, {parseFloat(lng).toFixed(5)}]
          </span>
          <a
            href={`https://www.google.com/maps/search/?api=1&query=${parseFloat(lat)},${parseFloat(lng)}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ display: 'inline-flex', alignItems: 'center', gap: '3px', color: '#2563eb', fontWeight: 700, textDecoration: 'none' }}
          >
            <ExternalLink size={11} /> Xem trên Google Maps
          </a>
        </div>
      )}

      {/* Khung chọn trực tiếp trên Bản đồ Google Maps HD tương tác */}
      {showMapPicker && (
        <div
          style={{
            marginTop: '8px',
            borderRadius: '10px',
            border: '1.5px solid #93c5fd',
            overflow: 'hidden',
            backgroundColor: '#ffffff',
            boxShadow: '0 10px 25px -4px rgba(37, 99, 235, 0.16)',
          }}
        >
          <div
            style={{
              padding: '8px 12px',
              backgroundColor: '#eff6ff',
              borderBottom: '1px solid #dbeafe',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              fontSize: '11.5px',
              color: '#1e40af',
              fontWeight: 700,
            }}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
              <Crosshair size={13} />
              {reversingMapClick
                ? 'Đang lấy tên địa chỉ chi tiết...'
                : 'Nhấp chuột hoặc kéo thả ghim đỏ để chọn đúng cổng đón / điểm tham quan'}
            </span>

            <div style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
              {Object.entries(GOOGLE_MAP_LAYERS).map(([key, cfg]) => {
                const active = mapLayerMode === key;
                return (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setMapLayerMode(key)}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '6px',
                      border: active ? '1.5px solid #1d4ed8' : '1px solid #cbd5e1',
                      backgroundColor: active ? '#2563eb' : '#ffffff',
                      color: active ? '#ffffff' : '#334155',
                      fontSize: '10.8px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {cfg.label}
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => setExpandedMap((prev) => !prev)}
                title={expandedMap ? 'Thu gọn khung bản đồ' : 'Mở rộng khung bản đồ'}
                style={{
                  padding: '4px 7px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                }}
              >
                {expandedMap ? <Minimize2 size={12} /> : <Maximize2 size={12} />}
              </button>
            </div>
          </div>

          <div
            ref={miniMapContainerRef}
            style={{
              height: expandedMap ? '420px' : '290px',
              width: '100%',
              transition: 'height 0.2s ease',
            }}
          />
        </div>
      )}

      {/* Dropdown Kết quả tìm kiếm thông minh & Gợi ý */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: '100%',
            left: 0,
            right: 0,
            zIndex: 1200,
            marginTop: '4px',
            backgroundColor: '#ffffff',
            borderRadius: '10px',
            boxShadow: '0 14px 32px -6px rgba(15, 23, 42, 0.2)',
            border: '1px solid #cbd5e1',
            maxHeight: '310px',
            overflowY: 'auto',
          }}
        >
          {/* Nếu phát hiện người dùng dán tọa độ hoặc link Google Maps */}
          {parsedCoord && (
            <div
              onClick={() => handleSelectDirectCoordinates(parsedCoord)}
              style={{
                padding: '9px 12px',
                backgroundColor: '#ecfdf5',
                borderBottom: '1px solid #a7f3d0',
                cursor: 'pointer',
                fontSize: '12px',
                color: '#065f46',
                fontWeight: 700,
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <Crosshair size={14} color="#059669" />
              <span>
                Ghim trực tiếp tọa độ đã dán: [{parsedCoord.lat.toFixed(5)}, {parsedCoord.lng.toFixed(5)}]
              </span>
            </div>
          )}

          {/* Kết quả tìm kiếm đa nguồn (Nominatim + Photon Fuzzy) */}
          {searchResults.length > 0 && (
            <div style={{ padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
              <div
                style={{
                  padding: '4px 12px',
                  fontSize: '11px',
                  fontWeight: 800,
                  color: '#2563eb',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                  <Search size={12} /> Địa điểm tìm thấy ({searchResults.length}):
                </span>
                <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 600 }}>OSM + Photon</span>
              </div>

              {searchResults.map((item, idx) => (
                <div
                  key={`${item.lat}-${item.lng}-${idx}`}
                  onClick={() => handleSelectLocation(item)}
                  style={{
                    padding: '7px 12px',
                    fontSize: '12.2px',
                    cursor: 'pointer',
                    color: '#1e293b',
                    borderBottom: '1px solid #f8fafc',
                    backgroundColor: '#ffffff',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#eff6ff';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#ffffff';
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                    <span style={{ fontWeight: 700, color: '#0f172a' }}>{item.name}</span>
                    {item.typeBadge && (
                      <span
                        style={{
                          fontSize: '10px',
                          color: '#0369a1',
                          backgroundColor: '#e0f2fe',
                          padding: '1px 6px',
                          borderRadius: '4px',
                          fontWeight: 700,
                          flexShrink: 0,
                        }}
                      >
                        {item.typeBadge}
                      </span>
                    )}
                  </div>
                  <div
                    style={{
                      fontSize: '10.8px',
                      color: '#64748b',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      marginTop: '1px',
                    }}
                  >
                    {item.fullName}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Kho > 85 điểm du lịch Việt Nam (hỗ trợ gõ không dấu & ưu tiên theo khu vực Tour) */}
          {filteredPopular.length > 0 && (
            <div style={{ padding: '6px 0' }}>
              <div
                style={{
                  padding: '4px 12px',
                  fontSize: '11px',
                  fontWeight: 800,
                  color: '#475569',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Sparkles size={12} color="#f59e0b" />
                <span>
                  {regionHint ? `Địa danh nổi bật (ưu tiên ${regionHint} & toàn quốc):` : 'Địa danh du lịch nổi tiếng gợi ý:'}
                </span>
              </div>

              {filteredPopular.map((item, idx) => (
                <div
                  key={`pop-${idx}`}
                  onClick={() => handleSelectLocation(item)}
                  style={{
                    padding: '7px 12px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: '8px',
                    backgroundColor: '#ffffff',
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.backgroundColor = '#f0fdf4';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.backgroundColor = '#ffffff';
                  }}
                >
                  <div>
                    <span style={{ fontWeight: 700, color: '#0f172a' }}>{item.name}</span>
                    <span style={{ marginLeft: '6px', fontSize: '10.5px', color: '#059669', fontWeight: 600 }}>
                      • {item.category}
                    </span>
                  </div>
                  <span
                    style={{
                      fontSize: '10.8px',
                      color: '#475569',
                      backgroundColor: '#f1f5f9',
                      padding: '2px 7px',
                      borderRadius: '4px',
                      fontWeight: 600,
                      flexShrink: 0,
                    }}
                  >
                    {item.province}
                  </span>
                </div>
              ))}
            </div>
          )}

          {!searching && searchResults.length === 0 && filteredPopular.length === 0 && (
            <div style={{ padding: '14px 12px', fontSize: '12px', color: '#64748b', textAlign: 'center' }}>
              Không tìm thấy tên trùng khớp. Bạn có thể bấm <strong>"Chọn trên bản đồ"</strong> bên cạnh để nhấp ghim vị trí bất kỳ!
            </div>
          )}
        </div>
      )}
    </div>
  );
}
