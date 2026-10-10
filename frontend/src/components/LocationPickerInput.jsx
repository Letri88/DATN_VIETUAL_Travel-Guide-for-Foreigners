import React, { useState, useEffect, useRef } from 'react';
import { MapPin, Search, Check, X, Loader2, Sparkles } from 'lucide-react';

// Danh mục các điểm du lịch & kỳ quan nổi tiếng tại Việt Nam với tọa độ chuẩn xác
const POPULAR_VIETNAM_DESTINATIONS = [
  // Hà Nội & Miền Bắc
  { name: 'Phố Cổ Hà Nội', province: 'Hà Nội', lat: 21.0338, lng: 105.8504 },
  { name: 'Hồ Hoàn Kiếm (Hồ Gươm)', province: 'Hà Nội', lat: 21.0285, lng: 105.8542 },
  { name: 'Sân bay Quốc tế Nội Bài', province: 'Hà Nội', lat: 21.2212, lng: 105.8072 },
  { name: 'Vịnh Hạ Long', province: 'Quảng Ninh', lat: 20.9101, lng: 107.1839 },
  { name: 'Cảng tàu khách quốc tế Tuần Châu', province: 'Quảng Ninh', lat: 20.9317, lng: 107.0142 },
  { name: 'Đảo Ti Tốp', province: 'Quảng Ninh', lat: 20.8711, lng: 107.0817 },
  { name: 'Hang Sửng Sốt', province: 'Quảng Ninh', lat: 20.8778, lng: 107.0911 },
  { name: 'Quần thể danh thắng Tràng An', province: 'Ninh Bình', lat: 20.2506, lng: 105.9142 },
  { name: 'Chùa Bái Đính', province: 'Ninh Bình', lat: 20.2678, lng: 105.8572 },
  { name: 'Hang Múa', province: 'Ninh Bình', lat: 20.2319, lng: 105.9419 },
  { name: 'Thị xã Sa Pa & Fansipan', province: 'Lào Cai', lat: 22.3364, lng: 103.8438 },
  { name: 'Thác Bản Giốc', province: 'Cao Bằng', lat: 22.8536, lng: 106.7236 },
  
  // Miền Trung
  { name: 'Bà Nà Hills & Cầu Vàng', province: 'Đà Nẵng', lat: 15.9988, lng: 107.9961 },
  { name: 'Bán đảo Sơn Trà', province: 'Đà Nẵng', lat: 16.1102, lng: 108.2694 },
  { name: 'Phố Cổ Hội An', province: 'Quảng Nam', lat: 15.8801, lng: 108.3380 },
  { name: 'Đại Nội Huế', province: 'Thừa Thiên Huế', lat: 16.4698, lng: 107.5796 },
  { name: 'Phong Nha - Kẻ Bàng', province: 'Quảng Bình', lat: 17.5872, lng: 106.2872 },
  
  // Tây Nguyên & Miền Nam
  { name: 'Hồ Xuân Hương & Trung tâm Đà Lạt', province: 'Lâm Đồng', lat: 11.9404, lng: 108.4583 },
  { name: 'VinWonders & Bãi biển Nha Trang', province: 'Khánh Hòa', lat: 12.2388, lng: 109.1967 },
  { name: 'Chợ Bến Thành & Quận 1', province: 'TP. Hồ Chí Minh', lat: 10.7725, lng: 106.6980 },
  { name: 'Địa đạo Củ Chi', province: 'TP. Hồ Chí Minh', lat: 11.1436, lng: 106.4633 },
  { name: 'Chợ nổi Cái Răng', province: 'Cần Thơ', lat: 9.9984, lng: 105.7468 },
  { name: 'Đảo Phú Quốc & Grand World', province: 'Kiên Giang', lat: 10.3308, lng: 103.8578 }
];

export default function LocationPickerInput({
  value = '',
  lat = null,
  lng = null,
  onChange = () => {},
  placeholder = 'Tìm hoặc chọn địa danh (VD: Vịnh Hạ Long, Cảng Tuần Châu...)'
}) {
  const [query, setQuery] = useState(value || '');
  const [isOpen, setIsOpen] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState([]);
  const dropdownRef = useRef(null);
  const searchTimeoutRef = useRef(null);

  useEffect(() => {
    setQuery(value || '');
  }, [value]);

  // Đóng dropdown khi click bên ngoài
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  // Lọc gợi ý từ danh mục điểm đến phổ biến
  const filteredPopular = POPULAR_VIETNAM_DESTINATIONS.filter(item => {
    if (!query || query.trim() === '') return true;
    const q = query.toLowerCase();
    return item.name.toLowerCase().includes(q) || item.province.toLowerCase().includes(q);
  }).slice(0, 6);

  // Tìm kiếm trực tuyến qua OpenStreetMap Nominatim khi người dùng nhập địa điểm riêng
  const searchNominatim = async (text) => {
    if (!text || text.trim().length < 2) {
      setSearchResults([]);
      return;
    }

    try {
      setSearching(true);
      const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(text)}&countrycodes=vn&limit=5`;
      const res = await fetch(url, { headers: { 'Accept-Language': 'vi,en' } });
      const data = await res.json();

      if (Array.isArray(data)) {
        const formatted = data.map(item => ({
          name: item.display_name.split(',')[0],
          fullName: item.display_name,
          lat: parseFloat(item.lat),
          lng: parseFloat(item.lon)
        }));
        setSearchResults(formatted);
      }
    } catch (err) {
      console.warn('Lỗi tìm kiếm Nominatim:', err);
    } finally {
      setSearching(false);
    }
  };

  const handleInputChange = (e) => {
    const val = e.target.value;
    setQuery(val);
    setIsOpen(true);

    if (searchTimeoutRef.current) {
      clearTimeout(searchTimeoutRef.current);
    }

    searchTimeoutRef.current = setTimeout(() => {
      searchNominatim(val);
    }, 450);
  };

  const handleSelectLocation = (loc) => {
    const selectedName = loc.fullName ? loc.fullName.split(',').slice(0, 2).join(',') : loc.name;
    setQuery(selectedName);
    setIsOpen(false);
    onChange({
      location_name: selectedName,
      lat: loc.lat,
      lng: loc.lng
    });
  };

  const handleClear = () => {
    setQuery('');
    onChange({ location_name: '', lat: null, lng: null });
  };

  const isPinned = lat !== null && lng !== null && lat !== undefined && lng !== undefined && lat !== 0;

  return (
    <div ref={dropdownRef} style={{ position: 'relative', width: '100%' }}>
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <MapPin 
          size={16} 
          style={{ 
            position: 'absolute', 
            left: '10px', 
            color: isPinned ? '#16a34a' : '#64748b' 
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
            padding: '7px 32px 7px 32px',
            borderRadius: '6px',
            border: isPinned ? '1px solid #86efac' : '1px solid #cbd5e1',
            backgroundColor: isPinned ? '#f0fdf4' : '#ffffff',
            fontSize: '12px',
            color: '#1e293b'
          }}
        />

        {query ? (
          <button
            type="button"
            onClick={handleClear}
            style={{
              position: 'absolute',
              right: '8px',
              border: 'none',
              background: 'transparent',
              cursor: 'pointer',
              color: '#94a3b8',
              padding: '2px'
            }}
          >
            <X size={14} />
          </button>
        ) : (
          searching && (
            <Loader2 
              size={14} 
              className="animate-spin" 
              style={{ position: 'absolute', right: '10px', color: '#2563eb' }} 
            />
          )
        )}
      </div>

      {/* Hiển thị tọa độ nếu đã ghim thành công */}
      {isPinned && (
        <div style={{ fontSize: '10px', color: '#15803d', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '4px' }}>
          <Check size={11} /> Đã ghim tọa độ: [{parseFloat(lat).toFixed(4)}, {parseFloat(lng).toFixed(4)}]
        </div>
      )}

      {/* Dropdown Gợi ý & Kết quả tìm kiếm */}
      {isOpen && (
        <div style={{
          position: 'absolute',
          top: '100%',
          left: 0,
          right: 0,
          zIndex: 1100,
          marginTop: '4px',
          backgroundColor: '#ffffff',
          borderRadius: '8px',
          boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15)',
          border: '1px solid #cbd5e1',
          maxHeight: '260px',
          overflowY: 'auto'
        }}>
          {/* Kết quả tìm kiếm trực tuyến */}
          {searchResults.length > 0 && (
            <div style={{ padding: '6px 0', borderBottom: '1px solid #f1f5f9' }}>
              <div style={{ padding: '4px 12px', fontSize: '11px', fontWeight: '700', color: '#2563eb', display: 'flex', alignItems: 'center', gap: '4px' }}>
                <Search size={12} /> Kết quả tìm kiếm địa điểm:
              </div>
              {searchResults.map((item, idx) => (
                <div
                  key={idx}
                  onClick={() => handleSelectLocation(item)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '12px',
                    cursor: 'pointer',
                    color: '#1e293b',
                    borderBottom: '1px solid #f8fafc',
                    backgroundColor: '#fff'
                  }}
                  onMouseEnter={(e) => e.target.style.backgroundColor = '#eff6ff'}
                  onMouseLeave={(e) => e.target.style.backgroundColor = '#fff'}
                >
                  <div style={{ fontWeight: '600' }}>{item.name}</div>
                  <div style={{ fontSize: '10px', color: '#64748b', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                    {item.fullName}
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Gợi ý các danh thắng nổi tiếng Việt Nam */}
          <div style={{ padding: '6px 0' }}>
            <div style={{ padding: '4px 12px', fontSize: '11px', fontWeight: '700', color: '#475569', display: 'flex', alignItems: 'center', gap: '4px' }}>
              <Sparkles size={12} className="text-amber-500" /> Điểm du lịch nổi tiếng gợi ý:
            </div>
            {filteredPopular.map((item, idx) => (
              <div
                key={idx}
                onClick={() => handleSelectLocation(item)}
                style={{
                  padding: '7px 12px',
                  fontSize: '12px',
                  cursor: 'pointer',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#fff'
                }}
                onMouseEnter={(e) => e.target.style.backgroundColor = '#f0fdf4'}
                onMouseLeave={(e) => e.target.style.backgroundColor = '#fff'}
              >
                <div style={{ fontWeight: '600', color: '#0f172a' }}>{item.name}</div>
                <div style={{ fontSize: '11px', color: '#64748b', backgroundColor: '#f1f5f9', padding: '2px 6px', borderRadius: '4px' }}>
                  {item.province}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
