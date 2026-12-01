import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  Search, MapPin, Filter, ArrowRight, Compass, Home, 
  Car, Smartphone, Briefcase, Calendar, Users, Layers,
  ChevronLeft, ChevronRight, X, Sparkles, RefreshCw, Eye,
  CheckCircle2, Tag
} from 'lucide-react';
import { getPublicServices, getPublicServicesMeta, getMediaUrl } from '../api/publicServices';

// Cau hinh danh muc & bieu tuong
const CATEGORY_CONFIG = {
  all: { name: 'Tất cả dịch vụ', icon: Layers, color: '#0284c7', bg: '#e0f2fe' },
  tour: { name: 'Tour du lịch', icon: Compass, color: '#0284c7', bg: '#e0f2fe' },
  house: { name: 'Căn hộ & Nhà ở', icon: Home, color: '#7c3aed', bg: '#f3e8ff' },
  vehicle: { name: 'Phương tiện di chuyển', icon: Car, color: '#ea580c', bg: '#ffedd5' },
  sim: { name: 'SIM & Viễn thông', icon: Smartphone, color: '#059669', bg: '#d1fae5' },
  job: { name: 'Việc làm & Tuyển dụng', icon: Briefcase, color: '#d97706', bg: '#fef3c7' }
};

const CATEGORY_FALLBACKS = {
  tour: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
  house: 'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?auto=format&fit=crop&w=800&q=80',
  vehicle: 'https://images.unsplash.com/photo-1449965408869-eaa3f722e40d?auto=format&fit=crop&w=800&q=80',
  sim: 'https://images.unsplash.com/photo-1563770660941-20978e870e26?auto=format&fit=crop&w=800&q=80',
  job: 'https://images.unsplash.com/photo-1486406146926-c627a92ad1ab?auto=format&fit=crop&w=800&q=80',
  default: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=800&q=80'
};

// Dinh dang tien te VND
const formatPrice = (price, serviceType) => {
  if (price === undefined || price === null) return 'Liên hệ';
  const num = Number(price);
  if (isNaN(num)) return 'Liên hệ';
  const formatted = num.toLocaleString('vi-VN') + ' đ';
  
  if (serviceType === 'tour') return `${formatted} / khách`;
  if (serviceType === 'house') return `${formatted} / tháng`;
  if (serviceType === 'vehicle') return `${formatted} / ngày`;
  return formatted;
};

export default function ServicesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // URL Query Params la Single Source of Truth cho 2-way sync
  const activeType = searchParams.get('type') || 'all';
  const paramSearch = searchParams.get('q') || '';
  const selectedRegion = searchParams.get('region') || '';
  const priceRange = searchParams.get('price_range') || '';
  const departureDate = searchParams.get('departure_date') || '';
  const tourCategoryFilter = searchParams.get('tour_category') || '';
  const allowsShortTermFilter = searchParams.get('allows_short_term') === 'true';
  const areaRange = searchParams.get('area_range') || '';
  const bedroomsFilter = searchParams.get('bedrooms') || '';
  const furnishingFilter = searchParams.get('furnishing') || '';
  const minLeaseFilter = searchParams.get('min_lease_months') || '';
  const petFriendlyFilter = searchParams.get('pet_friendly') === 'true';
  const trcSupportFilter = searchParams.get('trc_support') === 'true';
  const stateUtilityFilter = searchParams.get('state_utility') === 'true';

  // Bo loc Chuyen sau cho Phuong tien di chuyen (Vehicle - Chuc nang #12)
  const vehicleTransmission = searchParams.get('vehicle_transmission') || '';
  const vehicleSeats = searchParams.get('vehicle_seats') || '';
  const vehicleFuel = searchParams.get('vehicle_fuel') || '';
  const deliveryAvailable = searchParams.get('delivery_available') === 'true';
  const includedHelmets = searchParams.get('included_helmets') === 'true';

  // Bo loc Chuyen sau cho SIM & eSIM Du lich (SIM - Chuc nang #12)
  const simType = searchParams.get('sim_type') || '';
  const telco = searchParams.get('telco') || '';
  const simDuration = searchParams.get('sim_duration') || '';
  const voiceCallFilter = searchParams.get('voice_call') === 'true';
  const hotspotSharingFilter = searchParams.get('hotspot_sharing') === 'true';

  // Bo loc Chuyen sau cho Viec lam Expat (Job - Chuc nang #12)
  const jobType = searchParams.get('job_type') || '';
  const workPermitFilter = searchParams.get('work_permit') === 'true';
  const jobLanguage = searchParams.get('job_language') || '';
  const experienceLevel = searchParams.get('experience_level') || '';

  const ordering = searchParams.get('sort') || '-created_at';
  const rawPage = parseInt(searchParams.get('page') || '1', 10);
  const currentPage = isNaN(rawPage) || rawPage < 1 ? 1 : rawPage;

  // Local state danh cho o tim kiem de nhap lieu muot ma (debounced)
  const [searchInput, setSearchInput] = useState(paramSearch);

  // Dong bo o nhap tim kiem khi URL thay doi ben ngoai (vi du nut Back / Forward)
  useEffect(() => {
    setSearchInput(paramSearch);
  }, [paramSearch]);

  // Metadata bo loc tu backend
  const [meta, setMeta] = useState({ categories: [], regions: [], service_types: [] });

  // Du lieu danh sach dich vu
  const [services, setServices] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // 1. Tai metadata khi mount
  useEffect(() => {
    async function loadMeta() {
      try {
        const res = await getPublicServicesMeta();
        setMeta(res);
      } catch (err) {
        console.error('Loi tai metadata dich vu:', err);
      }
    }
    loadMeta();
  }, []);

  // Helper cap nhat SearchParams (2-way sync URL)
  const updateParams = (updates) => {
    const next = new URLSearchParams(searchParams);
    Object.entries(updates).forEach(([key, val]) => {
      const isDefaultPage = key === 'page' && (val === 1 || val === '1');
      if (
        val !== undefined &&
        val !== null &&
        val !== '' &&
        val !== false &&
        val !== 'false' &&
        val !== 'all' &&
        val !== '-created_at' &&
        !isDefaultPage
      ) {
        next.set(key, String(val));
      } else {
        next.delete(key);
      }
    });
    setSearchParams(next, { replace: true });
  };

  // Debounced sync tu o searchInput sang URL q param
  useEffect(() => {
    const timer = setTimeout(() => {
      if (searchInput.trim() !== paramSearch.trim()) {
        updateParams({ q: searchInput.trim(), page: 1 });
      }
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // 2. Fetch danh sach dich vu khi cac tham so URL thay doi
  useEffect(() => {
    let isMounted = true;
    const fetchServices = async () => {
      setLoading(true);
      try {
        const params = {
          page: currentPage,
          page_size: 12,
          ordering: ordering
        };

        if (activeType && activeType !== 'all') {
          params.service_type = activeType;
        }
        if (selectedRegion) {
          params.region_id = selectedRegion;
        }
        if (paramSearch.trim()) {
          params.search = paramSearch.trim();
        }

        // Khoang gia
        if (priceRange === 'under_1m') {
          params.max_price = 1000000;
        } else if (priceRange === '1m_5m') {
          params.min_price = 1000000;
          params.max_price = 5000000;
        } else if (priceRange === '5m_15m') {
          params.min_price = 5000000;
          params.max_price = 15000000;
        } else if (priceRange === 'above_15m') {
          params.min_price = 15000000;
        }

        // Lọc theo ngày khởi hành & loại hình Tour du lịch (Miệt vườn, Văn hóa, Biển đảo...)
        if (departureDate && (activeType === 'tour' || activeType === 'all')) {
          params.departure_date = departureDate;
        }
        if (tourCategoryFilter && (activeType === 'tour' || activeType === 'all')) {
          params.tour_category = tourCategoryFilter;
        }
        if (allowsShortTermFilter && (activeType === 'house' || activeType === 'all')) {
          params.allows_short_term = 'true';
        }

        // Lọc chuyên biệt cho Căn hộ & Nhà ở (Chức năng #10)
        if (activeType === 'house' || activeType === 'all') {
          if (areaRange === 'under_30') {
            params.max_area = 30;
          } else if (areaRange === '30_60') {
            params.min_area = 30;
            params.max_area = 60;
          } else if (areaRange === '60_100') {
            params.min_area = 60;
            params.max_area = 100;
          } else if (areaRange === 'above_100') {
            params.min_area = 100;
          }

          if (bedroomsFilter !== '') {
            params.bedrooms = bedroomsFilter;
          }
          if (furnishingFilter) {
            params.furnishing = furnishingFilter;
          }
          if (minLeaseFilter) {
            params.min_lease_months = minLeaseFilter;
          }
          if (petFriendlyFilter) {
            params.pet_friendly = 'true';
          }
          if (trcSupportFilter) {
            params.trc_support = 'true';
          }
          if (stateUtilityFilter) {
            params.state_utility = 'true';
          }
        }

        // Lọc chuyên biệt cho Phương tiện di chuyển (Chức năng #12)
        if (activeType === 'vehicle' || activeType === 'all') {
          if (vehicleTransmission) {
            params.vehicle_transmission = vehicleTransmission;
          }
          if (vehicleSeats) {
            params.vehicle_seats = vehicleSeats;
          }
          if (vehicleFuel) {
            params.vehicle_fuel = vehicleFuel;
          }
          if (deliveryAvailable) {
            params.delivery_available = 'true';
          }
          if (includedHelmets) {
            params.included_helmets = 'true';
          }
        }

        // Lọc chuyên biệt cho SIM & eSIM Du lịch (Chức năng #12)
        if (activeType === 'sim' || activeType === 'all') {
          if (simType) {
            params.sim_type = simType;
          }
          if (telco) {
            params.telco = telco;
          }
          if (simDuration) {
            params.sim_duration = simDuration;
          }
          if (voiceCallFilter) {
            params.voice_call = 'true';
          }
          if (hotspotSharingFilter) {
            params.hotspot_sharing = 'true';
          }
        }

        // Lọc chuyên biệt cho Việc làm Expat (Chức năng #12)
        if (activeType === 'job' || activeType === 'all') {
          if (jobType) {
            params.job_type = jobType;
          }
          if (workPermitFilter) {
            params.work_permit = 'true';
          }
          if (jobLanguage) {
            params.job_language = jobLanguage;
          }
          if (experienceLevel) {
            params.experience_level = experienceLevel;
          }
        }

        const res = await getPublicServices(params);
        if (isMounted) {
          setServices(res.results || []);
          setTotalItems(res.count || 0);
          setTotalPages(res.total_pages || 1);
        }
      } catch (err) {
        console.error('Loi tai danh sach dich vu:', err);
        if (isMounted) {
          setServices([]);
          setTotalItems(0);
          setTotalPages(1);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchServices();
    return () => { isMounted = false; };
  }, [
    activeType,
    paramSearch,
    selectedRegion,
    priceRange,
    departureDate,
    tourCategoryFilter,
    allowsShortTermFilter,
    areaRange,
    bedroomsFilter,
    furnishingFilter,
    minLeaseFilter,
    petFriendlyFilter,
    trcSupportFilter,
    stateUtilityFilter,
    vehicleTransmission,
    vehicleSeats,
    vehicleFuel,
    deliveryAvailable,
    includedHelmets,
    simType,
    telco,
    simDuration,
    voiceCallFilter,
    hotspotSharingFilter,
    jobType,
    workPermitFilter,
    jobLanguage,
    experienceLevel,
    ordering,
    currentPage
  ]);

  // Xu ly chuyen tab loai hinh
  const handleTypeChange = (typeKey) => {
    updateParams({ type: typeKey, page: 1 });
  };

  // Reset toan bo bo loc
  const handleResetFilters = () => {
    setSearchInput('');
    setSearchParams({}, { replace: true });
  };

  return (
    <div style={{ backgroundColor: '#f8fafc', minHeight: '100vh', paddingBottom: '80px' }}>
      {/* HERO SECTION / BANNER HEADER */}
      <section style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 50%, #0369a1 100%)',
        color: '#ffffff',
        padding: '50px 20px 40px',
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{ maxWidth: '900px', margin: '0 auto', position: 'relative', zIndex: 2 }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: 'rgba(255, 255, 255, 0.12)',
            padding: '6px 16px',
            borderRadius: '20px',
            fontSize: '13px',
            fontWeight: '600',
            marginBottom: '16px',
            backdropFilter: 'blur(8px)',
            border: '1px solid rgba(255, 255, 255, 0.2)'
          }}>
            <Sparkles size={16} color="#38bdf8" />
            <span>Nền tảng Dịch vụ & Trải nghiệm Du lịch Xác thực</span>
          </div>

          <h1 style={{ fontSize: '2.5rem', fontWeight: 800, margin: '0 0 14px', letterSpacing: '-0.5px' }}>
            Khám phá Dịch vụ Đã Kiểm Duyệt tại Việt Nam
          </h1>
          <p style={{ fontSize: '1.05rem', color: '#cbd5e1', maxWidth: '680px', margin: '0 auto 30px', lineHeight: 1.5 }}>
            Tour du lịch đặc sắc, căn hộ nghỉ dưỡng, phương tiện tự lái, SIM du lịch và cơ hội việc làm — toàn bộ đều được xác minh danh tính và kiểm duyệt nội dung an toàn.
          </p>

          {/* O TIM KIEM CHINH */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            padding: '6px 12px',
            boxShadow: '0 12px 30px rgba(0, 0, 0, 0.25)',
            maxWidth: '680px',
            margin: '0 auto'
          }}>
            <Search size={22} color="#0284c7" style={{ marginLeft: '8px' }} />
            <input
              type="text"
              placeholder="Tìm kiếm theo tên tour, chỗ ở, địa điểm, từ khóa..."
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                padding: '12px 14px',
                fontSize: '15px',
                color: '#0f172a'
              }}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  updateParams({ q: '', page: 1 });
                }}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '4px',
                  color: '#94a3b8'
                }}
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* DANH MUC TABS (SERVICE TYPE SWITCHER) */}
      <div style={{
        backgroundColor: '#ffffff',
        borderBottom: '1px solid #e2e8f0',
        position: 'sticky',
        top: 0,
        zIndex: 20,
        boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
      }}>
        <div style={{
          maxWidth: '1240px',
          margin: '0 auto',
          padding: '0 20px',
          display: 'flex',
          gap: '8px',
          overflowX: 'auto',
          scrollbarWidth: 'none'
        }}>
          {Object.entries(CATEGORY_CONFIG).map(([key, item]) => {
            const Icon = item.icon;
            const isActive = activeType === key;
            return (
              <button
                key={key}
                type="button"
                onClick={() => handleTypeChange(key)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '16px 20px',
                  background: 'none',
                  border: 'none',
                  borderBottom: isActive ? '3px solid #0284c7' : '3px solid transparent',
                  color: isActive ? '#0284c7' : '#64748b',
                  fontWeight: isActive ? '700' : '500',
                  fontSize: '14.5px',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s ease'
                }}
              >
                <Icon size={18} color={isActive ? '#0284c7' : '#94a3b8'} />
                <span>{item.name}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* NOI DUNG CHINH & THANH BO LOC */}
      <div style={{ maxWidth: '1240px', margin: '30px auto 0', padding: '0 20px' }}>
        
        {/* THANH BO LOC CHI TIET (FILTER BAR) */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '14px',
          marginBottom: '26px'
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
            {/* Loc theo Khu vuc (Region) */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MapPin size={16} color="#64748b" />
              <select
                value={selectedRegion}
                onChange={(e) => updateParams({ region: e.target.value, page: 1 })}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  fontSize: '13.5px',
                  color: '#334155',
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                <option value="">Toàn bộ Địa điểm</option>
                {meta.regions.map((reg) => (
                  <option key={reg.id} value={reg.id}>{reg.name}</option>
                ))}
              </select>
            </div>

            {/* Loc theo Khoang gia */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Tag size={16} color="#64748b" />
              <select
                value={priceRange}
                onChange={(e) => updateParams({ price_range: e.target.value, page: 1 })}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  fontSize: '13.5px',
                  color: '#334155',
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                <option value="">Mọi mức giá</option>
                <option value="under_1m">Dưới 1 triệu đ</option>
                <option value="1m_5m">Từ 1 - 5 triệu đ</option>
                <option value="5m_15m">Từ 5 - 15 triệu đ</option>
                <option value="above_15m">Trên 15 triệu đ</option>
              </select>
            </div>

            {/* Lọc theo Ngày khởi hành & Loại hình Tour du lịch */}
            {(activeType === 'tour' || activeType === 'all') && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={tourCategoryFilter}
                    onChange={(e) => updateParams({ tour_category: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: tourCategoryFilter ? '#eff6ff' : '#f8fafc',
                      fontSize: '13px',
                      color: tourCategoryFilter ? '#1d4ed8' : '#334155',
                      fontWeight: tourCategoryFilter ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Tất cả loại hình Tour</option>
                    <option value="eco_garden">🌿 Du lịch miệt vườn & Sinh thái</option>
                    <option value="cultural">🏛 Du lịch văn hóa & Lịch sử</option>
                    <option value="beach_resort">🏖 Du lịch biển đảo & Nghỉ dưỡng</option>
                    <option value="food_street">🍜 Du lịch ẩm thực & Phố cổ</option>
                    <option value="adventure">⛰ Du lịch mạo hiểm & Khám phá</option>
                    <option value="city_experience">🏙 City Tour & Trải nghiệm địa phương</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <Calendar size={16} color="#64748b" />
                  <input
                    type="date"
                    value={departureDate}
                    onChange={(e) => updateParams({ departure_date: e.target.value, page: 1 })}
                    title="Lọc theo ngày khởi hành"
                    style={{
                      padding: '7px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: departureDate ? '#e0f2fe' : '#f8fafc',
                      fontSize: '13px',
                      color: departureDate ? '#0369a1' : '#334155',
                      fontWeight: departureDate ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  />
                  {departureDate && (
                    <button
                      type="button"
                      onClick={() => updateParams({ departure_date: '', page: 1 })}
                      title="Xóa lọc ngày"
                      style={{
                        background: 'none',
                        border: 'none',
                        color: '#94a3b8',
                        cursor: 'pointer',
                        padding: '2px',
                        display: 'flex',
                        alignItems: 'center'
                      }}
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>
              </>
            )}

            {/* Lọc theo Diện tích (Căn hộ & Nhà ở - Chức năng #10) */}
            {(activeType === 'house' || activeType === 'all') && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <select
                  value={areaRange}
                  onChange={(e) => updateParams({ area_range: e.target.value, page: 1 })}
                  style={{
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: areaRange ? '#f3e8ff' : '#f8fafc',
                    color: areaRange ? '#7c3aed' : '#334155',
                    fontSize: '13.5px',
                    fontWeight: areaRange ? '700' : '500',
                    cursor: 'pointer',
                    outline: 'none'
                  }}
                >
                  <option value="">Mọi diện tích</option>
                  <option value="under_30">Dưới 30 m²</option>
                  <option value="30_60">Từ 30 - 60 m²</option>
                  <option value="60_100">Từ 60 - 100 m²</option>
                  <option value="above_100">Trên 100 m²</option>
                </select>
              </div>
            )}

            {/* Lọc theo Số phòng ngủ, Nội thất & Kỳ hạn thuê (House) */}
            {activeType === 'house' && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={bedroomsFilter}
                    onChange={(e) => updateParams({ bedrooms: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: bedroomsFilter !== '' ? '#f3e8ff' : '#f8fafc',
                      color: bedroomsFilter !== '' ? '#7c3aed' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: bedroomsFilter !== '' ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Số phòng ngủ</option>
                    <option value="0">Studio (0 phòng ngủ)</option>
                    <option value="1">1 Phòng ngủ</option>
                    <option value="2">2 Phòng ngủ</option>
                    <option value="3+">3+ Phòng ngủ</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={furnishingFilter}
                    onChange={(e) => updateParams({ furnishing: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: furnishingFilter ? '#f3e8ff' : '#f8fafc',
                      color: furnishingFilter ? '#7c3aed' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: furnishingFilter ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi nội thất</option>
                    <option value="full">Full nội thất</option>
                    <option value="basic">Nội thất cơ bản</option>
                    <option value="none">Nhà trống</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={minLeaseFilter}
                    onChange={(e) => updateParams({ min_lease_months: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: minLeaseFilter ? '#f3e8ff' : '#f8fafc',
                      color: minLeaseFilter ? '#7c3aed' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: minLeaseFilter ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Kỳ hạn thuê tối đa</option>
                    <option value="1">Cho thuê từ 1 tháng</option>
                    <option value="3">Cho thuê từ ≤ 3 tháng</option>
                    <option value="6">Cho thuê từ ≤ 6 tháng</option>
                    <option value="12">Cho thuê từ ≤ 12 tháng</option>
                  </select>
                </div>
              </>
            )}

            {/* Lọc chuyên biệt cho Phương tiện di chuyển (Vehicle) */}
            {activeType === 'vehicle' && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={vehicleTransmission}
                    onChange={(e) => updateParams({ vehicle_transmission: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: vehicleTransmission ? '#ffedd5' : '#f8fafc',
                      color: vehicleTransmission ? '#c2410c' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: vehicleTransmission ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi loại hộp số</option>
                    <option value="auto">Tự động / Tay ga</option>
                    <option value="manual">Số sàn (Manual)</option>
                    <option value="semi_auto">Số côn tay (Clutch)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={vehicleSeats}
                    onChange={(e) => updateParams({ vehicle_seats: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: vehicleSeats ? '#ffedd5' : '#f8fafc',
                      color: vehicleSeats ? '#c2410c' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: vehicleSeats ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi số chỗ ngồi</option>
                    <option value="2">2 chỗ (Xe máy)</option>
                    <option value="4">4 - 5 chỗ (Sedan/Hatchback)</option>
                    <option value="7">7 chỗ (SUV/MPV)</option>
                    <option value="16">16 chỗ (Xe du lịch)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={vehicleFuel}
                    onChange={(e) => updateParams({ vehicle_fuel: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: vehicleFuel ? '#ffedd5' : '#f8fafc',
                      color: vehicleFuel ? '#c2410c' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: vehicleFuel ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi nhiên liệu</option>
                    <option value="gasoline">Xăng (Gasoline)</option>
                    <option value="electric">Xe điện (Electric)</option>
                    <option value="diesel">Dầu Diesel</option>
                  </select>
                </div>
              </>
            )}

            {/* Lọc chuyên biệt cho SIM & eSIM Du lịch */}
            {activeType === 'sim' && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={simType}
                    onChange={(e) => updateParams({ sim_type: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: simType ? '#d1fae5' : '#f8fafc',
                      color: simType ? '#065f46' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: simType ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi loại SIM</option>
                    <option value="esim">eSIM Kỹ thuật số (QR)</option>
                    <option value="physical">SIM Thẻ vật lý truyền thống</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={telco}
                    onChange={(e) => updateParams({ telco: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: telco ? '#d1fae5' : '#f8fafc',
                      color: telco ? '#065f46' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: telco ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi nhà mạng</option>
                    <option value="viettel">Viettel 4G</option>
                    <option value="vinaphone">Vinaphone 4G</option>
                    <option value="mobifone">Mobifone 4G</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={simDuration}
                    onChange={(e) => updateParams({ sim_duration: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: simDuration ? '#d1fae5' : '#f8fafc',
                      color: simDuration ? '#065f46' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: simDuration ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi thời hạn sử dụng</option>
                    <option value="7">Gói 7 ngày</option>
                    <option value="15">Gói 15 ngày</option>
                    <option value="30">Gói 30 ngày (1 tháng)</option>
                  </select>
                </div>
              </>
            )}

            {/* Lọc chuyên biệt cho Việc làm & Tuyển dụng Expat */}
            {activeType === 'job' && (
              <>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={jobType}
                    onChange={(e) => updateParams({ job_type: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: jobType ? '#fef3c7' : '#f8fafc',
                      color: jobType ? '#92400e' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: jobType ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi hình thức làm việc</option>
                    <option value="full_time">Toàn thời gian (Full-time)</option>
                    <option value="part_time">Bán thời gian (Part-time)</option>
                    <option value="remote">Làm từ xa (Remote / Hybrid)</option>
                    <option value="contract">Hợp đồng (Contract / Project)</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={experienceLevel}
                    onChange={(e) => updateParams({ experience_level: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: experienceLevel ? '#fef3c7' : '#f8fafc',
                      color: experienceLevel ? '#92400e' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: experienceLevel ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi cấp bậc kinh nghiệm</option>
                    <option value="1">1 - 2 năm kinh nghiệm</option>
                    <option value="3">3 - 5 năm kinh nghiệm</option>
                    <option value="senior">Senior / Trưởng nhóm</option>
                  </select>
                </div>

                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <select
                    value={jobLanguage}
                    onChange={(e) => updateParams({ job_language: e.target.value, page: 1 })}
                    style={{
                      padding: '8px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: jobLanguage ? '#fef3c7' : '#f8fafc',
                      color: jobLanguage ? '#92400e' : '#334155',
                      fontSize: '13.5px',
                      fontWeight: jobLanguage ? '700' : '500',
                      cursor: 'pointer',
                      outline: 'none'
                    }}
                  >
                    <option value="">Mọi yêu cầu ngôn ngữ</option>
                    <option value="native">Tiếng Anh bản xứ (Native English)</option>
                    <option value="fluent">Tiếng Anh lưu loát (Fluent English)</option>
                  </select>
                </div>
              </>
            )}

            {/* Sap xep */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={16} color="#64748b" />
              <select
                value={ordering}
                onChange={(e) => updateParams({ sort: e.target.value })}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  fontSize: '13.5px',
                  color: '#334155',
                  cursor: 'pointer',
                  outline: 'none'
                }}
              >
                <option value="-created_at">Mới đăng nhất</option>
                <option value="price_asc">Giá tăng dần</option>
                <option value="price_desc">Giá giảm dần</option>
                <option value="area_asc">Diện tích tăng dần</option>
                <option value="area_desc">Diện tích giảm dần</option>
                <option value="oldest">Cũ nhất</option>
              </select>
            </div>

            {/* Nut xoa nhanh bo loc */}
            {(activeType !== 'all' ||
              selectedRegion ||
              priceRange ||
              paramSearch ||
              areaRange ||
              bedroomsFilter !== '' ||
              furnishingFilter ||
              minLeaseFilter ||
              petFriendlyFilter ||
              trcSupportFilter ||
              stateUtilityFilter ||
              vehicleTransmission ||
              vehicleSeats ||
              vehicleFuel ||
              deliveryAvailable ||
              includedHelmets ||
              simType ||
              telco ||
              simDuration ||
              voiceCallFilter ||
              hotspotSharingFilter ||
              jobType ||
              workPermitFilter ||
              jobLanguage ||
              experienceLevel ||
              ordering !== '-created_at') && (
              <button
                type="button"
                onClick={handleResetFilters}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px dashed #ef4444',
                  backgroundColor: '#fef2f2',
                  color: '#ef4444',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={14} /> Đặt lại bộ lọc
              </button>
            )}
          </div>

          {/* Thong so tong so luong */}
          <div style={{ fontSize: '13.5px', color: '#64748b', fontWeight: '500' }}>
            Tìm thấy <strong style={{ color: '#0f172a' }}>{totalItems}</strong> dịch vụ phù hợp
          </div>

          {/* THANH BỘ LỌC TIỆN ÍCH EXPAT DÀNH RIÊNG CHO NHÀ Ở (🐾 Thú cưng, 🛂 Tạm trú, ⚡ Điện nước giá nhà nước) */}
          {activeType === 'house' && (
            <div style={{
              width: '100%',
              paddingTop: '12px',
              borderTop: '1px dashed #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#475569', marginRight: '4px' }}>
                Tiện ích ưu tiên cho Expat:
              </span>

              {[
                { key: 'pet_friendly', active: petFriendlyFilter, label: '🐾 Cho nuôi thú cưng' },
                { key: 'trc_support', active: trcSupportFilter, label: '🛂 Hỗ trợ khai báo tạm trú' },
                { key: 'state_utility', active: stateUtilityFilter, label: '⚡ Điện nước giá nhà nước' }
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => updateParams({ [chip.key]: chip.active ? '' : 'true', page: 1 })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    borderRadius: '999px',
                    border: chip.active ? '1.5px solid #7c3aed' : '1px solid #cbd5e1',
                    backgroundColor: chip.active ? '#f3e8ff' : '#f8fafc',
                    color: chip.active ? '#6d28d9' : '#475569',
                    fontSize: '13px',
                    fontWeight: chip.active ? '700' : '600',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={chip.active}
                    readOnly
                    style={{ accentColor: '#7c3aed', cursor: 'pointer', margin: 0 }}
                  />
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* THANH BỘ LỌC TIỆN ÍCH EXPAT DÀNH RIÊNG CHO PHƯƠNG TIỆN (🚚 Giao xe tận nơi, ⛑️ Kèm mũ bảo hiểm) */}
          {activeType === 'vehicle' && (
            <div style={{
              width: '100%',
              paddingTop: '12px',
              borderTop: '1px dashed #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#475569', marginRight: '4px' }}>
                Tiện ích ưu tiên cho Expat:
              </span>

              {[
                { key: 'delivery_available', active: deliveryAvailable, label: '🚚 Giao xe tận nơi KS / Sân bay' },
                { key: 'included_helmets', active: includedHelmets, label: '⛑️ Kèm mũ bảo hiểm & Giá đỡ' }
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => updateParams({ [chip.key]: chip.active ? '' : 'true', page: 1 })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    borderRadius: '999px',
                    border: chip.active ? '1.5px solid #ea580c' : '1px solid #cbd5e1',
                    backgroundColor: chip.active ? '#ffedd5' : '#f8fafc',
                    color: chip.active ? '#c2410c' : '#475569',
                    fontSize: '13px',
                    fontWeight: chip.active ? '700' : '600',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={chip.active}
                    readOnly
                    style={{ accentColor: '#ea580c', cursor: 'pointer', margin: 0 }}
                  />
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* THANH BỘ LỌC TIỆN ÍCH DÀNH RIÊNG CHO SIM & ESIM (📞 Kèm số nghe gọi, 📶 Hỗ trợ chia sẻ Hotspot) */}
          {activeType === 'sim' && (
            <div style={{
              width: '100%',
              paddingTop: '12px',
              borderTop: '1px dashed #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#475569', marginRight: '4px' }}>
                Đặc quyền viễn thông:
              </span>

              {[
                { key: 'voice_call', active: voiceCallFilter, label: '📞 Kèm số nghe gọi & SMS' },
                { key: 'hotspot_sharing', active: hotspotSharingFilter, label: '📶 Hỗ trợ phát WiFi Hotspot' }
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => updateParams({ [chip.key]: chip.active ? '' : 'true', page: 1 })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    borderRadius: '999px',
                    border: chip.active ? '1.5px solid #059669' : '1px solid #cbd5e1',
                    backgroundColor: chip.active ? '#d1fae5' : '#f8fafc',
                    color: chip.active ? '#065f46' : '#475569',
                    fontSize: '13px',
                    fontWeight: chip.active ? '700' : '600',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={chip.active}
                    readOnly
                    style={{ accentColor: '#059669', cursor: 'pointer', margin: 0 }}
                  />
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          )}

          {/* THANH BỘ LỌC TIỆN ÍCH DÀNH RIÊNG CHO VIỆC LÀM (🛂 Bảo lãnh Work Permit & TRC) */}
          {activeType === 'job' && (
            <div style={{
              width: '100%',
              paddingTop: '12px',
              borderTop: '1px dashed #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#475569', marginRight: '4px' }}>
                Đặc quyền Expat:
              </span>

              {[
                { key: 'work_permit', active: workPermitFilter, label: '🛂 Có bảo lãnh Work Permit & TRC' }
              ].map((chip) => (
                <button
                  key={chip.key}
                  type="button"
                  onClick={() => updateParams({ [chip.key]: chip.active ? '' : 'true', page: 1 })}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 14px',
                    borderRadius: '999px',
                    border: chip.active ? '1.5px solid #d97706' : '1px solid #cbd5e1',
                    backgroundColor: chip.active ? '#fef3c7' : '#f8fafc',
                    color: chip.active ? '#92400e' : '#475569',
                    fontSize: '13px',
                    fontWeight: chip.active ? '700' : '600',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={chip.active}
                    readOnly
                    style={{ accentColor: '#d97706', cursor: 'pointer', margin: 0 }}
                  />
                  <span>{chip.label}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* LOADING STATE */}
        {loading && (
          <div style={{ padding: '80px 20px', textAlign: 'center' }}>
            <RefreshCw size={36} color="#0284c7" style={{ animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
            <p style={{ fontSize: '15px', color: '#64748b', margin: 0 }}>Đang tải danh sách dịch vụ...</p>
          </div>
        )}

        {/* EMPTY STATE */}
        {!loading && services.length === 0 && (
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '60px 20px',
            textAlign: 'center',
            border: '1px solid #e2e8f0'
          }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: '#f1f5f9',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}>
              <Search size={28} color="#94a3b8" />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '18px', color: '#1e293b' }}>Không tìm thấy dịch vụ nào phù hợp</h3>
            <p style={{ margin: '0 0 20px', fontSize: '14px', color: '#64748b', maxWidth: '450px', marginLeft: 'auto', marginRight: 'auto' }}>
              Hãy thử thay đổi từ khóa tìm kiếm, mở rộng khoảng giá hoặc chọn lại địa điểm khác.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 18px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '13.5px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Xem tất cả dịch vụ
            </button>
          </div>
        )}

        {/* DANH SACH DICH VU (CARDS GRID) */}
        {!loading && services.length > 0 && (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(285px, 1fr))',
            gap: '24px'
          }}>
            {services.map((svc) => {
              const typeItem = CATEGORY_CONFIG[svc.service_type] || CATEGORY_CONFIG.tour;
              const fallbackImg = CATEGORY_FALLBACKS[svc.service_type] || CATEGORY_FALLBACKS.default;
              const displayImg = getMediaUrl(svc.primary_image, fallbackImg);

              return (
                <div
                  key={svc.id}
                  onClick={() => navigate(`/services/${svc.id}`)}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '14px',
                    overflow: 'hidden',
                    border: '1px solid #e2e8f0',
                    display: 'flex',
                    flexDirection: 'column',
                    cursor: 'pointer',
                    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                    boxShadow: '0 2px 8px rgba(0,0,0,0.04)'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 12px 24px rgba(0,0,0,0.08)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 2px 8px rgba(0,0,0,0.04)';
                  }}
                >
                  {/* ANH DICH VU */}
                  <div style={{ position: 'relative', height: '190px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                    <img
                      src={displayImg}
                      alt={svc.title}
                      onError={(e) => {
                        if (e.target.src !== fallbackImg) {
                          e.target.src = fallbackImg;
                        }
                      }}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover'
                      }}
                    />

                    {/* Badge Loai hinh */}
                    <div style={{
                      position: 'absolute',
                      top: '12px',
                      left: '12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '4px 10px',
                      borderRadius: '20px',
                      backgroundColor: typeItem.bg,
                      color: typeItem.color,
                      fontSize: '12px',
                      fontWeight: '700',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.1)'
                    }}>
                      <typeItem.icon size={13} />
                      <span>{typeItem.name}</span>
                    </div>

                    {/* Badge Dia diem */}
                    <div style={{
                      position: 'absolute',
                      bottom: '10px',
                      left: '12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      padding: '3px 8px',
                      borderRadius: '6px',
                      backgroundColor: 'rgba(15, 23, 42, 0.75)',
                      color: '#ffffff',
                      fontSize: '11.5px',
                      fontWeight: '600',
                      backdropFilter: 'blur(4px)'
                    }}>
                      <MapPin size={12} color="#38bdf8" />
                      <span>{svc.region_name || 'Toàn quốc'}</span>
                    </div>
                  </div>

                  {/* THONG TIN NOI DUNG */}
                  <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    {/* Nha cung cap */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#64748b', marginBottom: '6px' }}>
                      <CheckCircle2 size={13} color="#0284c7" />
                      <span style={{ fontWeight: '600', color: '#475569' }}>{svc.provider_business_name}</span>
                    </div>

                    {/* Tieu de */}
                    <h3 style={{
                      margin: '0 0 8px',
                      fontSize: '15.5px',
                      fontWeight: '700',
                      color: '#0f172a',
                      lineHeight: 1.35,
                      display: '-webkit-box',
                      WebkitLineClamp: 2,
                      WebkitBoxOrient: 'vertical',
                      overflow: 'hidden'
                    }}>
                      {svc.title}
                    </h3>

                    {/* Thuoc tinh dac thu theo loai */}
                    <div style={{ fontSize: '12.5px', color: '#64748b', marginBottom: '14px', flex: 1 }}>
                      {svc.service_type === 'tour' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                            {svc.tour_category && (
                              <span style={{
                                padding: '2px 8px', borderRadius: '6px',
                                backgroundColor: '#eff6ff', color: '#1d4ed8',
                                fontSize: '11px', fontWeight: 700
                              }}>
                                🧭 {svc.tour_category}
                              </span>
                            )}
                            {svc.has_child_pricing ? (
                              <span style={{
                                padding: '2px 8px', borderRadius: '6px',
                                backgroundColor: '#fef3c7', color: '#92400e',
                                fontSize: '11px', fontWeight: 700
                              }}>
                                👶 Trẻ {svc.child_min_age}–{svc.child_max_age}t: {Number(svc.child_price).toLocaleString('vi-VN')}đ (&lt;{svc.child_free_under_age}t miễn phí)
                              </span>
                            ) : (
                              <span style={{
                                padding: '2px 8px', borderRadius: '6px',
                                backgroundColor: '#f0fdf4', color: '#166534',
                                fontSize: '11px', fontWeight: 600
                              }}>
                                👶 Trẻ &lt;{svc.child_free_under_age ?? 5}t miễn phí
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                            {svc.next_departure ? (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Calendar size={13} color="#0284c7" />
                                Khởi hành: {new Date(svc.next_departure).toLocaleDateString('vi-VN')}
                                {svc.default_departure_time ? ` • ${svc.default_departure_time}` : ''}
                              </span>
                            ) : (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#b45309', fontWeight: 600 }}>
                                🔒 Đã đóng nhận đặt / Chờ lịch mới
                              </span>
                            )}
                            {svc.seats_available !== null && svc.seats_available > 0 && (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Users size={13} color="#059669" />
                                Còn {svc.seats_available} chỗ
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {svc.service_type === 'house' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                            {svc.area_sqm && <span style={{ fontWeight: '600' }}>📐 {svc.area_sqm} m²</span>}
                            {svc.extra_attributes?.bedrooms !== undefined && svc.extra_attributes?.bedrooms !== '' && (
                              <span>
                                🛏{' '}
                                {String(svc.extra_attributes.bedrooms).toLowerCase().includes('phòng') ||
                                String(svc.extra_attributes.bedrooms).toLowerCase().includes('studio')
                                  ? svc.extra_attributes.bedrooms
                                  : `${svc.extra_attributes.bedrooms} phòng ngủ`}
                              </span>
                            )}
                            {svc.allows_short_term && Number(svc.daily_price) > 0 ? (
                              <span style={{ color: '#059669', fontWeight: 700 }}>
                                ⚡ Ngắn ngày: {Number(svc.daily_price).toLocaleString('vi-VN')}đ/ngày
                              </span>
                            ) : (
                              svc.min_lease_months && <span>🗓 Tối thiểu: {svc.min_lease_months} tháng</span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px', marginTop: '2px' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#ecfdf5',
                              color: '#059669',
                              fontSize: '11px',
                              fontWeight: '700'
                            }}>
                              🛡 Hỗ trợ cọc Escrow
                            </span>

                            {(svc.extra_attributes?.pet_friendly || svc.extra_attributes?.house_rules?.pet_friendly) && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#f3e8ff',
                                color: '#6d28d9',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                🐾 Thú cưng
                              </span>
                            )}

                            {(svc.extra_attributes?.trc_support ||
                              svc.extra_attributes?.TRC_registration ||
                              svc.extra_attributes?.house_rules?.TRC_registration) && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#e0f2fe',
                                color: '#0369a1',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                🛂 Hỗ trợ TRC
                              </span>
                            )}

                            {(svc.extra_attributes?.state_utility ||
                              svc.extra_attributes?.state_utility_price ||
                              svc.extra_attributes?.house_rules?.state_utility_price) && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#fef3c7',
                                color: '#b45309',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                ⚡ Giá nhà nước
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {svc.service_type === 'vehicle' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            {svc.extra_attributes?.vehicle_model && (
                              <span style={{ fontWeight: '700', color: '#0f172a' }}>
                                🏍 {svc.extra_attributes.vehicle_model}
                              </span>
                            )}
                            {svc.extra_attributes?.vehicle_transmission && (
                              <span>
                                ⚙️ {svc.extra_attributes.vehicle_transmission.split('(')[0].trim()}
                              </span>
                            )}
                            {svc.extra_attributes?.vehicle_seats && (
                              <span>
                                💺 {svc.extra_attributes.vehicle_seats.split('(')[0].trim()}
                              </span>
                            )}
                            {svc.extra_attributes?.vehicle_fuel && (
                              <span>
                                ⛽ {svc.extra_attributes.vehicle_fuel.split('(')[0].trim()}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px', marginTop: '2px' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#fff7ed',
                              color: '#c2410c',
                              fontSize: '11px',
                              fontWeight: '700'
                            }}>
                              🛡 Thuê xe Escrow
                            </span>

                            {svc.extra_attributes?.delivery_available && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#f0fdf4',
                                color: '#15803d',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                🚚 Giao tận nơi
                              </span>
                            )}

                            {svc.extra_attributes?.included_helmets && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#eff6ff',
                                color: '#1d4ed8',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                ⛑️ Kèm mũ BH
                              </span>
                            )}

                            {svc.extra_attributes?.min_rental_days && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#f8fafc',
                                color: '#64748b',
                                fontSize: '11px',
                                fontWeight: '600'
                              }}>
                                🗓 Tối thiểu {svc.extra_attributes.min_rental_days} ngày
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {svc.service_type === 'sim' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            <span style={{ fontWeight: '700', color: '#0f172a' }}>
                              📶 {svc.extra_attributes?.telco?.toUpperCase() || 'VIỄN THÔNG 4G'}
                            </span>
                            {svc.extra_attributes?.data_plan && (
                              <span style={{ fontWeight: '600', color: '#0369a1' }}>
                                ⚡ {svc.extra_attributes.data_plan}
                              </span>
                            )}
                            {svc.extra_attributes?.validity_days && (
                              <span style={{ color: '#475569' }}>
                                🗓 {svc.extra_attributes.validity_days} ngày
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px', marginTop: '2px' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '6px',
                              backgroundColor: '#ecfdf5',
                              color: '#059669',
                              fontSize: '11px',
                              fontWeight: '700'
                            }}>
                              🛡 Mua SIM Escrow
                            </span>

                            {(svc.extra_attributes?.sim_type === 'esim' || svc.title?.toLowerCase()?.includes('esim')) ? (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#f0fdf4',
                                color: '#166534',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                ⚡ Nhận QR tức thì
                              </span>
                            ) : (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#eff6ff',
                                color: '#1e40af',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                ✈️ Nhận tại Sân bay
                              </span>
                            )}

                            {svc.extra_attributes?.voice_call_included && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#fdf4ff',
                                color: '#86198f',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                📞 Kèm nghe gọi
                              </span>
                            )}

                            {svc.extra_attributes?.hotspot_sharing && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#f8fafc',
                                color: '#64748b',
                                fontSize: '11px',
                                fontWeight: '600'
                              }}>
                                📶 Hotspot OK
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {svc.service_type === 'job' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            <span style={{ fontWeight: '700', color: '#0f172a' }}>
                              💼 {svc.extra_attributes?.job_position || svc.title}
                            </span>
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '5px', marginTop: '2px' }}>
                            {svc.extra_attributes?.work_permit_sponsorship && (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '2px 8px',
                                borderRadius: '6px',
                                backgroundColor: '#ecfdf5',
                                color: '#059669',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                🛂 Bảo lãnh Work Permit & TRC
                              </span>
                            )}

                            {svc.extra_attributes?.job_type && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#fef3c7',
                                color: '#92400e',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}>
                                {svc.extra_attributes.job_type === 'remote' ? '🏠 Làm từ xa (Remote)' : (svc.extra_attributes.job_type === 'part_time' ? '⏱ Bán thời gian' : '🏢 Toàn thời gian')}
                              </span>
                            )}

                            {svc.extra_attributes?.language_required && (
                              <span style={{
                                padding: '2px 7px',
                                borderRadius: '6px',
                                backgroundColor: '#eff6ff',
                                color: '#1e40af',
                                fontSize: '11px',
                                fontWeight: '600'
                              }}>
                                🗣 {svc.extra_attributes.language_required.split('/')[0].trim()}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>

                    {/* FOOTER: GIA TIEN & NUT CHI TIET */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      paddingTop: '12px',
                      borderTop: '1px solid #f1f5f9'
                    }}>
                      <div>
                        <div style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', fontWeight: '700' }}>Giá niêm yết</div>
                        <div style={{ fontSize: '16px', fontWeight: '800', color: '#0284c7' }}>
                          {formatPrice(svc.price, svc.service_type)}
                        </div>
                      </div>

                      <button
                        type="button"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '7px 14px',
                          backgroundColor: '#f0f9ff',
                          color: '#0284c7',
                          border: '1px solid #bae6fd',
                          borderRadius: '8px',
                          fontSize: '13px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        Chi tiết <ArrowRight size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* PHAN TRANG (PAGINATION) */}
        {!loading && totalPages > 1 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            marginTop: '40px'
          }}>
            <button
              type="button"
              disabled={currentPage <= 1}
              onClick={() => {
                updateParams({ page: Math.max(1, currentPage - 1) });
                window.scrollTo({ top: 380, behavior: 'smooth' });
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '8px 14px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                color: currentPage <= 1 ? '#94a3b8' : '#334155',
                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer'
              }}
            >
              <ChevronLeft size={16} /> Trang trước
            </button>

            <span style={{ fontSize: '13.5px', color: '#64748b', fontWeight: '600', padding: '0 8px' }}>
              Trang {currentPage} / {totalPages}
            </span>

            <button
              type="button"
              disabled={currentPage >= totalPages}
              onClick={() => {
                updateParams({ page: Math.min(totalPages, currentPage + 1) });
                window.scrollTo({ top: 380, behavior: 'smooth' });
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '8px 14px',
                backgroundColor: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                color: currentPage >= totalPages ? '#94a3b8' : '#334155',
                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer'
              }}
            >
              Trang sau <ChevronRight size={16} />
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
