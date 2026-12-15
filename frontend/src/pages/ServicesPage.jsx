import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Search, MapPin, Filter, ArrowRight, Compass, Home,
  Car, Smartphone, Briefcase, Calendar, Users, Layers,
  ChevronLeft, ChevronRight, X, Sparkles, RefreshCw, CheckCircle2, Tag, Heart
} from 'lucide-react';
import { getPublicServices, getPublicServicesMeta, getMediaUrl } from '../api/publicServices';
import { useAutoTranslate } from '../hooks/useAutoTranslate';
import { useWishlist } from '../context/WishlistContext';

// Cau hinh danh muc & bieu tuong
const CATEGORY_CONFIG = {
  all: { nameKey: 'nav.services_all', name: 'Tất cả dịch vụ', icon: Layers, color: '#01b3a7', bg: '#e6f7f6' },
  tour: { nameKey: 'hero.chip_tour', name: 'Tour du lịch', icon: Compass, color: '#0284c7', bg: '#e0f2fe' },
  house: { nameKey: 'nav.services_house', name: 'Căn hộ & Nhà ở', icon: Home, color: '#01b3a7', bg: '#e6f7f6' },
  vehicle: { nameKey: 'nav.services_vehicle', name: 'Phương tiện di chuyển', icon: Car, color: '#ea580c', bg: '#ffedd5' },
  sim: { nameKey: 'nav.services_sim', name: 'SIM & Viễn thông', icon: Smartphone, color: '#059669', bg: '#d1fae5' },
  job: { nameKey: 'nav.services_job', name: 'Việc làm & Tuyển dụng', icon: Briefcase, color: '#d97706', bg: '#fef3c7' }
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
const formatPrice = (price, serviceType, t) => {
  if (price === undefined || price === null) return t ? t('common.contact_price') : 'Liên hệ';
  const num = Number(price);
  if (isNaN(num)) return t ? t('common.contact_price') : 'Liên hệ';
  const formatted = num.toLocaleString('vi-VN') + ' đ';

  if (serviceType === 'tour') return `${formatted} ${t ? t('common.per_guest') : '/ khách'}`;
  if (serviceType === 'house') return `${formatted} ${t ? t('common.per_month') : '/ tháng'}`;
  if (serviceType === 'vehicle') return `${formatted} ${t ? t('common.per_day') : '/ ngày'}`;
  return formatted;
};

export default function ServicesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const { isServiceSaved, toggleWishlist } = useWishlist();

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

  const { tr } = useAutoTranslate(
    [
      ...services.map((s) => s.title),
      ...services.map((s) => s.tour_category),
      ...services.map((s) => s.duration_display),
      ...services.map((s) => s.extra_attributes?.data_plan),
      ...services.map((s) => s.extra_attributes?.property_type),
      ...services.map((s) => s.extra_attributes?.vehicle_model),
      ...services.map((s) => s.extra_attributes?.vehicle_transmission?.split('(')[0]?.trim()),
      ...services.map((s) => s.extra_attributes?.vehicle_seats?.split('(')[0]?.trim()),
      ...services.map((s) => s.extra_attributes?.vehicle_fuel?.split('(')[0]?.trim()),
      ...services.map((s) => s.extra_attributes?.language_required?.split('/')[0]?.trim()),
      ...services.map((s) => s.extra_attributes?.job_position),
    ],
    services.flatMap((s) => [s.region_name, s.provider_business_name])
  );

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
    <div className="wt-services-page" style={{ backgroundColor: 'var(--bg-main)', minHeight: '100vh', paddingBottom: '80px' }}>
      {/* HERO SECTION / BANNER HEADER - AIRY WHITE & SOFT SKY BLUE */}
      <section style={{
        background: 'var(--gradient-soft-blue)',
        borderBottom: '1px solid var(--border-color)',
        color: 'var(--heading-color)',
        padding: '54px 20px 46px',
        textAlign: 'center',
        position: 'relative',
        overflow: 'hidden'
      }}>
        <div style={{ maxWidth: '900px', margin: '0 auto', position: 'relative', zIndex: 2 }}>
          <div style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            backgroundColor: 'var(--primary-light)',
            color: 'var(--primary)',
            padding: '5px 14px',
            borderRadius: '999px',
            fontSize: '12px',
            fontWeight: '700',
            textTransform: 'uppercase',
            letterSpacing: '0.08em',
            marginBottom: '14px',
            border: '1px solid var(--border-color)'
          }}>
            <Sparkles size={15} color="var(--primary)" />
            <span>{t('services.hero_badge')}</span>
          </div>

          <h1 style={{ fontSize: 'clamp(1.9rem, 4vw, 2.65rem)', fontWeight: 800, color: 'var(--heading-color)', margin: '0 0 14px', letterSpacing: '-0.5px' }}>
            {t('services.hero_title')}
          </h1>
          <p style={{ fontSize: '1.04rem', color: 'var(--text-secondary)', maxWidth: '680px', margin: '0 auto 28px', lineHeight: 1.6 }}>
            {t('services.hero_desc')}
          </p>

          {/* O TIM KIEM CHINH */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            backgroundColor: 'var(--bg-surface)',
            border: '1.5px solid var(--border-color)',
            borderRadius: '12px',
            padding: '6px 12px',
            boxShadow: '0 12px 30px rgba(2, 132, 199, 0.1)',
            maxWidth: '680px',
            margin: '0 auto'
          }}>
            <Search size={22} color="var(--primary)" style={{ marginLeft: '8px' }} />
            <input
              type="text"
              placeholder={t('services.search_placeholder')}
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                backgroundColor: 'transparent',
                padding: '12px 14px',
                fontSize: '15px',
                color: 'var(--text-primary)'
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
        backgroundColor: 'var(--bg-surface)',
        borderBottom: '1px solid var(--border-color)',
        position: 'sticky',
        top: '56px',
        zIndex: 20,
        boxShadow: '0 4px 12px rgba(22, 46, 68, 0.05)'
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
                <span>{t(item.nameKey, item.name)}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* NOI DUNG CHINH & THANH BO LOC */}
      <div style={{ maxWidth: '1240px', margin: '30px auto 0', padding: '0 20px' }}>

        {/* THANH BO LOC CHI TIET (FILTER BAR) */}
        <div className="wt-filter-bar" style={{
          backgroundColor: 'var(--bg-surface)',
          borderRadius: '12px',
          padding: '16px 20px',
          border: '1px solid var(--border-color)',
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
                <option value="">{t('services.all_regions')}</option>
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
                <option value="">{t('services.all_prices')}</option>
                <option value="under_1m">{t('services.price_under_1m')}</option>
                <option value="1m_5m">{t('services.price_1m_5m')}</option>
                <option value="5m_15m">{t('services.price_5m_15m')}</option>
                <option value="above_15m">{t('services.price_above_15m')}</option>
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
                    <option value="">{t('services.all_tour_types')}</option>
                    <option value="eco_garden">{t('tour_exp.eco_short')}</option>
                    <option value="cultural">{t('tour_exp.cult_short')}</option>
                    <option value="beach_resort">{t('tour_exp.beach_short')}</option>
                    <option value="food_street">{t('tour_exp.food_short')}</option>
                    <option value="adventure">{t('tour_exp.adv_short')}</option>
                    <option value="city_experience">{t('tour_exp.city_short')}</option>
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
                  <option value="">{t('services.all_areas')}</option>
                  <option value="under_30">{t('services.area_under_30')}</option>
                  <option value="30_60">{t('services.area_30_60')}</option>
                  <option value="60_100">{t('services.area_60_100')}</option>
                  <option value="above_100">{t('services.area_above_100')}</option>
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
                    <option value="">{t('services.all_bedrooms')}</option>
                    <option value="0">{t('services.studio_0br')}</option>
                    <option value="1">{t('services.br_1')}</option>
                    <option value="2">{t('services.br_2')}</option>
                    <option value="3+">{t('services.br_3_plus')}</option>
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
                    <option value="">{t('services.all_furnishing')}</option>
                    <option value="full">{t('services.furnishing_full')}</option>
                    <option value="basic">{t('services.furnishing_basic')}</option>
                    <option value="none">{t('services.furnishing_none')}</option>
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
                    <option value="">{t('services.all_lease')}</option>
                    <option value="1">{t('services.lease_1m')}</option>
                    <option value="3">{t('services.lease_3m')}</option>
                    <option value="6">{t('services.lease_6m')}</option>
                    <option value="12">{t('services.lease_12m')}</option>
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
                    <option value="">{t('services.all_transmissions')}</option>
                    <option value="auto">{t('services.trans_auto')}</option>
                    <option value="manual">{t('services.trans_manual')}</option>
                    <option value="semi_auto">{t('services.trans_semi')}</option>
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
                    <option value="">{t('services.all_seats')}</option>
                    <option value="2">{t('services.seats_2')}</option>
                    <option value="4">{t('services.seats_4')}</option>
                    <option value="7">{t('services.seats_7')}</option>
                    <option value="16">{t('services.seats_16')}</option>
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
                    <option value="">{t('services.all_fuels')}</option>
                    <option value="gasoline">{t('services.fuel_gasoline')}</option>
                    <option value="electric">{t('services.fuel_electric')}</option>
                    <option value="diesel">{t('services.fuel_diesel')}</option>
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
                    <option value="">{t('services.all_sim_types')}</option>
                    <option value="esim">{t('services.sim_esim')}</option>
                    <option value="physical">{t('services.sim_physical')}</option>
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
                    <option value="">{t('services.all_telcos')}</option>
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
                    <option value="">{t('services.all_job_types')}</option>
                    <option value="full_time">{t('services.job_full_time')}</option>
                    <option value="part_time">{t('services.job_part_time')}</option>
                    <option value="remote">{t('services.job_remote')}</option>
                    <option value="contract">{t('services.job_contract')}</option>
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
                    <option value="">{t('services.all_experience')}</option>
                    <option value="1">{t('services.exp_1_2')}</option>
                    <option value="3">{t('services.exp_3_5')}</option>
                    <option value="senior">{t('services.exp_senior')}</option>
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
                    <option value="">{t('services.all_languages')}</option>
                    <option value="native">{t('services.lang_native')}</option>
                    <option value="fluent">{t('services.lang_fluent')}</option>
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
                <option value="-created_at">{t('services.sort_newest')}</option>
                <option value="price_asc">{t('services.sort_price_asc')}</option>
                <option value="price_desc">{t('services.sort_price_desc')}</option>
                <option value="area_asc">{t('services.sort_area_asc')}</option>
                <option value="area_desc">{t('services.sort_area_desc')}</option>
                <option value="oldest">{t('services.sort_oldest')}</option>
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
                  <RefreshCw size={14} /> {t('services.reset_filters')}
                </button>
              )}
          </div>

          {/* Thong so tong so luong */}
          <div style={{ fontSize: '13.5px', color: 'var(--text-secondary)', fontWeight: '500' }}>
            {t('services.found_count', { count: totalItems })}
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
            backgroundColor: 'var(--bg-surface)',
            borderRadius: '16px',
            padding: '60px 20px',
            textAlign: 'center',
            border: '1px solid var(--border-color)'
          }}>
            <div style={{
              width: '64px',
              height: '64px',
              borderRadius: '50%',
              backgroundColor: 'var(--bg-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}>
              <Search size={28} color="var(--text-muted)" />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '18px', color: 'var(--text-primary)' }}>{t('services.empty_title')}</h3>
            <p style={{ margin: '0 0 20px', fontSize: '14px', color: 'var(--text-secondary)', maxWidth: '450px', marginLeft: 'auto', marginRight: 'auto' }}>
              {t('services.empty_desc')}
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
              {t('home.view_all_services')}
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
                  className="service-card"
                  style={{ cursor: 'pointer' }}
                >
                  {/* ANH DICH VU */}
                  <div style={{ position: 'relative', height: '195px', backgroundColor: 'var(--border-color)', overflow: 'hidden' }}>
                    <img
                      src={displayImg}
                      alt={tr(svc.title)}
                      className="service-card-img"
                      onError={(e) => {
                        if (e.target.src !== fallbackImg) {
                          e.target.src = fallbackImg;
                        }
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
                      borderRadius: '4px',
                      backgroundColor: typeItem.bg,
                      color: typeItem.color,
                      fontSize: '11.5px',
                      fontWeight: '700',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.12)'
                    }}>
                      <typeItem.icon size={13} />
                      <span>{t(typeItem.nameKey, typeItem.name)}</span>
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
                      borderRadius: '4px',
                      backgroundColor: 'rgba(22, 46, 68, 0.82)',
                      color: '#ffffff',
                      fontSize: '11.5px',
                      fontWeight: '600',
                      backdropFilter: 'blur(4px)'
                    }}>
                      <MapPin size={12} color="#5eead4" />
                      <span>{svc.region_name || t('common.all_locations')}</span>
                    </div>

                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        toggleWishlist('service', svc.id);
                      }}
                      title={isServiceSaved(svc.id) ? t('wishlist.remove_btn', 'Bỏ lưu') : t('wishlist.save_btn', 'Lưu yêu thích')}
                      style={{
                        position: 'absolute',
                        top: '10px',
                        right: '10px',
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        border: 'none',
                        backgroundColor: 'rgba(255, 255, 255, 0.92)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.16)',
                      }}
                    >
                      <Heart
                        size={16}
                        color="#e11d48"
                        fill={isServiceSaved(svc.id) ? '#e11d48' : 'none'}
                      />
                    </button>
                  </div>

                  {/* THONG TIN NOI DUNG */}
                  <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    {/* Nha cung cap */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: 'var(--text-secondary)', marginBottom: '6px' }}>
                      <CheckCircle2 size={13} color="#01b3a7" />
                      <span style={{ fontWeight: '600' }}>{svc.provider_business_name}</span>
                    </div>

                    {/* Tieu de */}
                    <h3 className="service-card-title" style={{ fontSize: '15.5px', marginBottom: '8px' }}>
                      {tr(svc.title)}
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
                                🧭 {tr(svc.tour_category)}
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
                                {t('services.child_free_under', { age: svc.child_free_under_age ?? 5 })}
                              </span>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                            {svc.next_departure ? (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Calendar size={13} color="#0284c7" />
                                {t('services.departure_label')}: {new Date(svc.next_departure).toLocaleDateString('vi-VN')}
                                {svc.default_departure_time ? ` • ${svc.default_departure_time}` : ''}
                              </span>
                            ) : (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px', color: '#b45309', fontWeight: 600 }}>
                                {t('services.closed_booking')}
                              </span>
                            )}
                            {svc.seats_available !== null && svc.seats_available > 0 && (
                              <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                                <Users size={13} color="#059669" />
                                {t('services.seats_left', { count: svc.seats_available })}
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
                                {t('services.short_stay', { price: `${Number(svc.daily_price).toLocaleString('vi-VN')}đ` })}
                              </span>
                            ) : (
                              svc.min_lease_months && <span>{t('services.min_lease', { count: svc.min_lease_months })}</span>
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
                              {t('services.tag_escrow_deposit')}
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
                                {t('services.tag_pet')}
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
                                  {t('services.tag_trc')}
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
                                  {t('services.tag_utility')}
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
                                ⚙️ {tr(svc.extra_attributes.vehicle_transmission.split('(')[0].trim())}
                              </span>
                            )}
                            {svc.extra_attributes?.vehicle_seats && (
                              <span>
                                💺 {tr(svc.extra_attributes.vehicle_seats.split('(')[0].trim())}
                              </span>
                            )}
                            {svc.extra_attributes?.vehicle_fuel && (
                              <span>
                                ⛽ {tr(svc.extra_attributes.vehicle_fuel.split('(')[0].trim())}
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
                              {t('services.tag_escrow_vehicle')}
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
                                {t('services.tag_delivery')}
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
                                {t('services.tag_helmet')}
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
                                {t('services.min_rental', { count: svc.extra_attributes.min_rental_days })}
                              </span>
                            )}
                          </div>
                        </div>
                      )}

                      {svc.service_type === 'sim' && (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                            <span style={{ fontWeight: '700', color: '#0f172a' }}>
                              📶 {svc.extra_attributes?.telco?.toUpperCase() || '4G'}
                            </span>
                            {svc.extra_attributes?.data_plan && (
                              <span style={{ fontWeight: '600', color: '#0369a1' }}>
                                ⚡ {tr(svc.extra_attributes.data_plan)}
                              </span>
                            )}
                            {svc.extra_attributes?.validity_days && (
                              <span style={{ color: '#475569' }}>
                                🗓 {t('services.days_unit', { count: svc.extra_attributes.validity_days })}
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
                              {t('services.tag_escrow_sim')}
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
                                {t('services.tag_qr_instant')}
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
                                {t('services.tag_airport_pickup')}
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
                                {t('services.tag_voice_call')}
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
                              💼 {tr(svc.extra_attributes?.job_position || svc.title)}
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
                                {t('services.tag_work_permit')}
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
                                {svc.extra_attributes.job_type === 'remote' ? t('services.job_remote') : (svc.extra_attributes.job_type === 'part_time' ? t('services.job_part_time') : t('services.job_full_time'))}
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
                                🗣 {tr(svc.extra_attributes.language_required.split('/')[0].trim())}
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
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', textTransform: 'uppercase', fontWeight: '700' }}>{t('services.listed_price')}</div>
                        <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--primary)' }}>
                          {formatPrice(svc.price, svc.service_type, t)}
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
                        {t('common.view_now')} <ArrowRight size={14} />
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
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                color: currentPage <= 1 ? 'var(--text-muted)' : 'var(--text-primary)',
                cursor: currentPage <= 1 ? 'not-allowed' : 'pointer'
              }}
            >
              <ChevronLeft size={16} /> {t('common.prev_page')}
            </button>

            <span style={{ fontSize: '13.5px', color: 'var(--text-secondary)', fontWeight: '600', padding: '0 8px' }}>
              {t('common.page_of', { current: currentPage, total: totalPages })}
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
                backgroundColor: 'var(--bg-surface)',
                border: '1px solid var(--border-color)',
                borderRadius: '8px',
                fontSize: '13px',
                fontWeight: '600',
                color: currentPage >= totalPages ? 'var(--text-muted)' : 'var(--text-primary)',
                cursor: currentPage >= totalPages ? 'not-allowed' : 'pointer'
              }}
            >
              {t('common.next_page')} <ChevronRight size={16} />
            </button>
          </div>
        )}

      </div>
    </div>
  );
}
