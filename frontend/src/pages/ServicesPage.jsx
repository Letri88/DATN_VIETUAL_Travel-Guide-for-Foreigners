import React, { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { 
  Search, MapPin, Filter, ArrowRight, Compass, Home, 
  Car, Smartphone, Briefcase, Calendar, Users, Layers,
  ChevronLeft, ChevronRight, X, Sparkles, RefreshCw, Eye,
  CheckCircle2, Tag
} from 'lucide-react';
import { getPublicServices, getPublicServicesMeta } from '../api/publicServices';

// Cấu hình nhãn & biểu tượng theo loại hình dịch vụ
const CATEGORY_CONFIG = {
  all: { name: 'Tất cả dịch vụ', icon: Layers, color: '#0284c7', bg: '#e0f2fe' },
  tour: { name: 'Tour du lịch', icon: Compass, color: '#0284c7', bg: '#e0f2fe' },
  house: { name: 'Căn hộ & Nhà ở', icon: Home, color: '#7c3aed', bg: '#f3e8ff' },
  vehicle: { name: 'Phương tiện di chuyển', icon: Car, color: '#ea580c', bg: '#ffedd5' },
  sim: { name: 'SIM & Viễn thông', icon: Smartphone, color: '#059669', bg: '#d1fae5' },
  job: { name: 'Việc làm & Tuyển dụng', icon: Briefcase, color: '#d97706', bg: '#fef3c7' }
};

// Hàm định dạng tiền tệ Việt Nam Đồng
const formatPrice = (price, serviceType) => {
  if (price === undefined || price === null) return 'Liên hệ';
  const num = Number(price);
  if (isNaN(num)) return 'Liên hệ';
  const formatted = num.toLocaleString('vi-VN') + ' ₫';
  
  if (serviceType === 'tour') return `${formatted} / khách`;
  if (serviceType === 'house') return `${formatted} / tháng`;
  if (serviceType === 'vehicle') return `${formatted} / ngày`;
  return formatted;
};

export default function ServicesPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  // State bộ lọc
  const [activeType, setActiveType] = useState(searchParams.get('type') || 'all');
  const [searchQuery, setSearchQuery] = useState(searchParams.get('q') || '');
  const [selectedRegion, setSelectedRegion] = useState(searchParams.get('region') || '');
  const [priceRange, setPriceRange] = useState(searchParams.get('price_range') || '');
  const [ordering, setOrdering] = useState(searchParams.get('sort') || '-created_at');
  const [currentPage, setCurrentPage] = useState(parseInt(searchParams.get('page') || '1', 10));

  // Metadata
  const [meta, setMeta] = useState({ categories: [], regions: [], service_types: [] });

  // Dữ liệu danh sách dịch vụ
  const [services, setServices] = useState([]);
  const [totalItems, setTotalItems] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);

  // 1. Tải metadata khi mount
  useEffect(() => {
    async function loadMeta() {
      try {
        const res = await getPublicServicesMeta();
        setMeta(res);
      } catch (err) {
        console.error('Lỗi tải metadata dịch vụ:', err);
      }
    }
    loadMeta();
  }, []);

  // 2. Fetch danh sách dịch vụ có debounce khi tìm kiếm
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
        if (searchQuery.trim()) {
          params.search = searchQuery.trim();
        }

        // Parse price range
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

        const res = await getPublicServices(params);
        if (isMounted) {
          setServices(res.results || []);
          setTotalItems(res.count || 0);
          setTotalPages(res.total_pages || 1);
        }
      } catch (err) {
        console.error('Lỗi tải danh sách dịch vụ:', err);
        if (isMounted) {
          setServices([]);
          setTotalItems(0);
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    const timer = setTimeout(() => {
      fetchServices();
    }, 250);

    return () => {
      isMounted = false;
      clearTimeout(timer);
    };
  }, [activeType, searchQuery, selectedRegion, priceRange, ordering, currentPage]);

  // Xử lý chuyển tab loại hình
  const handleTypeChange = (typeKey) => {
    setActiveType(typeKey);
    setCurrentPage(1);
  };

  // Reset toàn bộ bộ lọc
  const handleResetFilters = () => {
    setActiveType('all');
    setSearchQuery('');
    setSelectedRegion('');
    setPriceRange('');
    setOrdering('-created_at');
    setCurrentPage(1);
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
            Tour du lịch đặc sắc, căn hộ nghỉ dưỡng, phương tiện tự lái, SIM du lịch và cơ hội việc làm – toàn bộ đều được xác minh danh tính và kiểm duyệt nội dung an toàn.
          </p>

          {/* Ô TÌM KIẾM CHÍNH */}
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
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setCurrentPage(1);
              }}
              style={{
                flex: 1,
                border: 'none',
                outline: 'none',
                padding: '12px 14px',
                fontSize: '15px',
                color: '#0f172a'
              }}
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                style={{
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  padding: '6px',
                  color: '#94a3b8'
                }}
              >
                <X size={18} />
              </button>
            )}
          </div>
        </div>
      </section>

      {/* BODY CONTENT: FILTERS & GRID */}
      <div className="container" style={{ maxWidth: '1240px', margin: '-24px auto 0', padding: '0 20px', position: 'relative', zIndex: 10 }}>
        
        {/* THANH TAB LOẠI HÌNH DỊCH VỤ (HORIZONTAL CATEGORY TABS) */}
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          padding: '12px 16px',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.06)',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          overflowX: 'auto',
          border: '1px solid #e2e8f0',
          marginBottom: '24px'
        }}>
          {Object.entries(CATEGORY_CONFIG).map(([key, conf]) => {
            const Icon = conf.icon;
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
                  padding: '10px 18px',
                  borderRadius: '10px',
                  border: isActive ? `2px solid ${conf.color}` : '1px solid #e2e8f0',
                  backgroundColor: isActive ? conf.bg : '#ffffff',
                  color: isActive ? conf.color : '#475569',
                  fontSize: '14px',
                  fontWeight: isActive ? '700' : '500',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.2s ease'
                }}
              >
                <Icon size={18} color={isActive ? conf.color : '#64748b'} />
                <span>{conf.name}</span>
              </button>
            );
          })}
        </div>

        {/* BỘ LỌC CHI TIẾT (DROPDOWNS BAR) */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px',
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          padding: '14px 20px',
          border: '1px solid #e2e8f0',
          marginBottom: '28px'
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '12px' }}>
            {/* Lọc theo Khu vực */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <MapPin size={17} color="#0284c7" />
              <select
                value={selectedRegion}
                onChange={(e) => {
                  setSelectedRegion(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '13.5px',
                  color: '#334155',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="">Tất cả khu vực (Toàn quốc)</option>
                {meta.regions.map(r => (
                  <option key={r.id} value={r.id}>{r.name}</option>
                ))}
              </select>
            </div>

            {/* Lọc theo Khoảng giá */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Tag size={17} color="#0284c7" />
              <select
                value={priceRange}
                onChange={(e) => {
                  setPriceRange(e.target.value);
                  setCurrentPage(1);
                }}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '13.5px',
                  color: '#334155',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="">Tất cả mức giá</option>
                <option value="under_1m">Dưới 1.000.000 ₫</option>
                <option value="1m_5m">1.000.000 ₫ - 5.000.000 ₫</option>
                <option value="5m_15m">5.000.000 ₫ - 15.000.000 ₫</option>
                <option value="above_15m">Trên 15.000.000 ₫</option>
              </select>
            </div>

            {/* Sắp xếp */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={17} color="#0284c7" />
              <select
                value={ordering}
                onChange={(e) => setOrdering(e.target.value)}
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  fontSize: '13.5px',
                  color: '#334155',
                  outline: 'none',
                  cursor: 'pointer'
                }}
              >
                <option value="-created_at">Mới nhất</option>
                <option value="price_asc">Giá: Thấp đến Cao</option>
                <option value="price_desc">Giá: Cao đến Thấp</option>
              </select>
            </div>

            {/* Nút đặt lại */}
            {(selectedRegion || priceRange || searchQuery || activeType !== 'all') && (
              <button
                type="button"
                onClick={handleResetFilters}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '8px 14px',
                  backgroundColor: '#f1f5f9',
                  border: '1px solid #cbd5e1',
                  borderRadius: '8px',
                  color: '#475569',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                <RefreshCw size={14} /> Đặt lại
              </button>
            )}
          </div>

          <div style={{ fontSize: '13.5px', color: '#64748b', fontWeight: '600' }}>
            Tìm thấy <strong style={{ color: '#0284c7' }}>{totalItems}</strong> dịch vụ phù hợp
          </div>
        </div>

        {/* DANH SÁCH THẺ DỊCH VỤ (SERVICE CARDS GRID) */}
        {loading ? (
          <div style={{ padding: '80px 20px', textAlign: 'center', color: '#64748b' }}>
            <RefreshCw size={36} color="#0284c7" style={{ animation: 'spin 1s linear infinite', margin: '0 auto 16px' }} />
            <p style={{ margin: 0, fontSize: '16px', fontWeight: '600' }}>Đang tải danh sách dịch vụ...</p>
          </div>
        ) : services.length === 0 ? (
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            padding: '70px 20px',
            textAlign: 'center',
            border: '1px solid #e2e8f0',
            boxShadow: '0 4px 20px rgba(0,0,0,0.03)'
          }}>
            <Compass size={48} color="#cbd5e1" style={{ margin: '0 auto 16px' }} />
            <h3 style={{ margin: '0 0 8px', fontSize: '18px', color: '#1e293b' }}>Không tìm thấy dịch vụ nào phù hợp</h3>
            <p style={{ margin: '0 0 20px', fontSize: '14px', color: '#64748b' }}>
              Hãy thử tìm kiếm từ khóa khác, mở rộng khoảng giá hoặc chọn khu vực địa lý khác.
            </p>
            <button
              type="button"
              onClick={handleResetFilters}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                border: 'none',
                borderRadius: '8px',
                fontSize: '14px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              <RefreshCw size={15} /> Xóa bộ lọc & Tải lại
            </button>
          </div>
        ) : (
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
            gap: '24px'
          }}>
            {services.map((svc) => {
              const typeConf = CATEGORY_CONFIG[svc.service_type] || CATEGORY_CONFIG.all;
              const TypeIcon = typeConf.icon;

              return (
                <div
                  key={svc.id}
                  onClick={() => navigate(`/services/${svc.id}`)}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '14px',
                    overflow: 'hidden',
                    border: '1px solid #e2e8f0',
                    boxShadow: '0 4px 15px rgba(0, 0, 0, 0.04)',
                    cursor: 'pointer',
                    transition: 'transform 0.2s ease, box-shadow 0.2s ease',
                    display: 'flex',
                    flexDirection: 'column'
                  }}
                  onMouseEnter={(e) => {
                    e.currentTarget.style.transform = 'translateY(-4px)';
                    e.currentTarget.style.boxShadow = '0 12px 28px rgba(0, 0, 0, 0.09)';
                  }}
                  onMouseLeave={(e) => {
                    e.currentTarget.style.transform = 'translateY(0)';
                    e.currentTarget.style.boxShadow = '0 4px 15px rgba(0, 0, 0, 0.04)';
                  }}
                >
                  {/* HÌNH ẢNH THUMBNAIL */}
                  <div style={{ position: 'relative', height: '185px', backgroundColor: '#e2e8f0', overflow: 'hidden' }}>
                    <img
                      src={svc.primary_image}
                      alt={svc.title}
                      style={{
                        width: '100%',
                        height: '100%',
                        objectFit: 'cover',
                        transition: 'transform 0.3s ease'
                      }}
                      loading="lazy"
                    />

                    {/* BADGE LOẠI HÌNH */}
                    <div style={{
                      position: 'absolute',
                      top: '12px',
                      left: '12px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '20px',
                      backgroundColor: 'rgba(255, 255, 255, 0.95)',
                      color: typeConf.color,
                      fontSize: '12px',
                      fontWeight: '700',
                      boxShadow: '0 2px 8px rgba(0, 0, 0, 0.15)'
                    }}>
                      <TypeIcon size={14} color={typeConf.color} />
                      <span>{typeConf.name}</span>
                    </div>

                    {/* VỊ TRÍ KHU VỰC */}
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

                  {/* THÔNG TIN NỘI DUNG */}
                  <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', flex: 1 }}>
                    {/* Nhà cung cấp */}
                    <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '12px', color: '#64748b', marginBottom: '6px' }}>
                      <CheckCircle2 size={13} color="#0284c7" />
                      <span style={{ fontWeight: '600', color: '#475569' }}>{svc.provider_business_name}</span>
                    </div>

                    {/* Tiêu đề */}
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

                    {/* Thuộc tính đặc thù theo loại */}
                    <div style={{ fontSize: '12.5px', color: '#64748b', marginBottom: '14px', flex: 1 }}>
                      {svc.service_type === 'tour' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          {svc.next_departure && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Calendar size={13} color="#0284c7" />
                              Khởi hành: {new Date(svc.next_departure).toLocaleDateString('vi-VN')}
                            </span>
                          )}
                          {svc.seats_available !== null && (
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Users size={13} color="#059669" />
                              Còn {svc.seats_available} chỗ
                            </span>
                          )}
                        </div>
                      )}

                      {svc.service_type === 'house' && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                          {svc.area_sqm && <span>📐 {svc.area_sqm} m²</span>}
                          {svc.min_lease_months && <span>⏳ Thuê tối thiểu: {svc.min_lease_months} tháng</span>}
                        </div>
                      )}

                      {['vehicle', 'sim', 'job'].includes(svc.service_type) && (
                        <p style={{
                          margin: 0,
                          fontSize: '12px',
                          color: '#64748b',
                          display: '-webkit-box',
                          WebkitLineClamp: 1,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden'
                        }}>
                          {svc.description || 'Dịch vụ uy tín chất lượng cao'}
                        </p>
                      )}
                    </div>

                    {/* FOOTER: GIÁ TIỀN & NÚT CHI TIẾT */}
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

        {/* PHÂN TRANG (PAGINATION) */}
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
                setCurrentPage(p => Math.max(1, p - 1));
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
                setCurrentPage(p => Math.min(totalPages, p + 1));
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
