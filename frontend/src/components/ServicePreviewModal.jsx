import React, { useState } from 'react';
import { 
  X, Monitor, Smartphone, MapPin, Calendar, Users, DollarSign, 
  CheckCircle, ArrowLeft, Star, Share2, Heart, ShieldCheck, Clock, Layers
} from 'lucide-react';
import TourRouteMap from './TourRouteMap';

/**
 * ServicePreviewModal: Chế độ xem trước giao diện người dùng (Preview Mode)
 * Cho phép Provider xem bài đăng sẽ hiển thị như thế nào với du khách nước ngoài
 * trên cả 2 giao diện: Máy tính (Desktop) và Điện thoại (Mobile).
 */
export default function ServicePreviewModal({
  isOpen,
  onClose,
  formData = {},
  meta = { categories: [], regions: [], service_types: [] },
  providerProfile = null,
  onSubmit = () => {},
  submitting = false
}) {
  const [viewMode, setViewMode] = useState('desktop'); // 'desktop' | 'mobile'
  const [selectedImgIndex, setSelectedImgIndex] = useState(0);

  if (!isOpen) return null;

  // Thu thập thông tin hiển thị
  const categoryObj = meta.categories.find(c => String(c.id) === String(formData.category));
  const regionObj = meta.regions.find(r => String(r.id) === String(formData.region));
  const serviceTypeObj = meta.service_types.find(st => st.value === formData.service_type);

  const images = Array.isArray(formData.images) && formData.images.length > 0 
    ? formData.images.map(img => typeof img === 'string' ? img : img.file_url)
    : ['https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=800&auto=format&fit=crop&q=80'];

  const priceNum = parseFloat(formData.price) || 0;
  const priceUSD = (priceNum / 25400).toFixed(1); // Ước tính USD cho khách quốc tế

  const currentCover = images[selectedImgIndex] || images[0];

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.85)',
      backdropFilter: 'blur(8px)',
      display: 'flex',
      flexDirection: 'column',
      zIndex: 1200,
      overflow: 'hidden'
    }}>
      {/* PREVIEW TOP BAR: Controls & Device Switcher */}
      <div style={{
        backgroundColor: '#0f172a',
        padding: '12px 24px',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        borderBottom: '1px solid #334155',
        color: '#ffffff',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <span style={{ 
            backgroundColor: '#2563eb', 
            color: '#fff', 
            fontSize: '11px', 
            fontWeight: '700', 
            padding: '3px 8px', 
            borderRadius: '6px', 
            textTransform: 'uppercase' 
          }}>
            Preview Mode
          </span>
          <span style={{ fontSize: '14px', fontWeight: '600' }}>
            Xem trước trải nghiệm khách hàng (Customer View)
          </span>
        </div>

        {/* Device Switcher Toggle */}
        <div style={{ 
          display: 'flex', 
          backgroundColor: '#1e293b', 
          borderRadius: '10px', 
          padding: '3px', 
          border: '1px solid #475569' 
        }}>
          <button
            type="button"
            onClick={() => setViewMode('desktop')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: viewMode === 'desktop' ? '#2563eb' : 'transparent',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <Monitor size={15} /> 💻 Máy tính (Desktop)
          </button>

          <button
            type="button"
            onClick={() => setViewMode('mobile')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '6px 14px',
              borderRadius: '7px',
              border: 'none',
              backgroundColor: viewMode === 'mobile' ? '#2563eb' : 'transparent',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <Smartphone size={15} /> 📱 Điện thoại (Mobile)
          </button>
        </div>

        {/* Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <button
            type="button"
            onClick={onClose}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 14px',
              borderRadius: '8px',
              border: '1px solid #475569',
              backgroundColor: '#1e293b',
              color: '#cbd5e1',
              fontSize: '12px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            Quay lại chỉnh sửa
          </button>

          <button
            type="button"
            onClick={onSubmit}
            disabled={submitting}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 18px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: submitting ? '#93c5fd' : '#16a34a',
              color: '#ffffff',
              fontSize: '12px',
              fontWeight: '700',
              cursor: submitting ? 'not-allowed' : 'pointer',
              boxShadow: '0 2px 8px rgba(22, 163, 74, 0.3)'
            }}
          >
            {submitting ? 'Đang đăng tải...' : '✓ Xác nhận Đăng tải'}
          </button>

          <button
            type="button"
            onClick={onClose}
            style={{
              border: 'none',
              backgroundColor: 'transparent',
              color: '#94a3b8',
              cursor: 'pointer',
              padding: '4px'
            }}
            title="Đóng xem trước"
          >
            <X size={20} />
          </button>
        </div>
      </div>

      {/* PREVIEW CONTAINER BODY */}
      <div style={{
        flex: 1,
        overflowY: 'auto',
        padding: viewMode === 'mobile' ? '30px 16px' : '24px 20px',
        display: 'flex',
        justifyContent: 'center',
        alignItems: viewMode === 'mobile' ? 'flex-start' : 'stretch'
      }}>
        {/* FRAME CONTAINER */}
        <div style={{
          width: viewMode === 'mobile' ? '390px' : '100%',
          maxWidth: viewMode === 'mobile' ? '390px' : '1100px',
          minHeight: viewMode === 'mobile' ? '760px' : 'auto',
          backgroundColor: '#ffffff',
          borderRadius: viewMode === 'mobile' ? '40px' : '16px',
          border: viewMode === 'mobile' ? '10px solid #1e293b' : '1px solid #e2e8f0',
          boxShadow: viewMode === 'mobile' 
            ? '0 25px 50px -12px rgba(0, 0, 0, 0.5), 0 0 0 1px rgba(255, 255, 255, 0.1)' 
            : '0 10px 30px rgba(0, 0, 0, 0.1)',
          overflow: 'hidden',
          display: 'flex',
          flexDirection: 'column',
          position: 'relative'
        }}>
          {/* Mobile Notch simulation */}
          {viewMode === 'mobile' && (
            <div style={{
              width: '140px',
              height: '24px',
              backgroundColor: '#1e293b',
              margin: '0 auto',
              borderBottomLeftRadius: '16px',
              borderBottomRightRadius: '16px',
              display: 'flex',
              justifyContent: 'center',
              alignItems: 'center',
              zIndex: 10
            }}>
              <div style={{ width: '10px', height: '10px', borderRadius: '50%', backgroundColor: '#0f172a' }}></div>
            </div>
          )}

          {/* SIMULATED CLIENT NAVBAR */}
          <div style={{
            padding: '12px 20px',
            backgroundColor: '#ffffff',
            borderBottom: '1px solid #f1f5f9',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{ fontSize: '18px', fontWeight: '900', color: '#2563eb' }}>
                Vietual
              </span>
              <span style={{ fontSize: '10px', color: '#64748b', fontWeight: '600', textTransform: 'uppercase' }}>
                Explore
              </span>
            </div>

            <div style={{ display: 'flex', gap: '8px' }}>
              <span style={{ fontSize: '11px', color: '#64748b', padding: '4px 8px', borderRadius: '6px', backgroundColor: '#f8fafc' }}>
                VN / EN
              </span>
            </div>
          </div>

          {/* SERVICE DETAIL PAGE CONTENT */}
          <div style={{ padding: viewMode === 'mobile' ? '16px' : '28px', flex: 1, overflowY: 'auto' }}>
            
            {/* Header: Title, Category & Location */}
            <div style={{ marginBottom: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                <span style={{ 
                  backgroundColor: '#eff6ff', 
                  color: '#1d4ed8', 
                  fontSize: '11px', 
                  fontWeight: '700', 
                  padding: '3px 10px', 
                  borderRadius: '6px',
                  textTransform: 'uppercase'
                }}>
                  {categoryObj?.name || serviceTypeObj?.label || 'Dịch vụ'}
                </span>

                <span style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', color: '#64748b' }}>
                  <MapPin size={13} className="text-red-500" />
                  {regionObj ? `${regionObj.name} (${regionObj.province})` : 'Việt Nam'}
                </span>

                <span style={{ display: 'flex', alignItems: 'center', gap: '3px', fontSize: '12px', color: '#d97706', fontWeight: '600' }}>
                  <Star size={13} fill="#d97706" /> 5.0 (Mới đăng)
                </span>
              </div>

              <h1 style={{ 
                fontSize: viewMode === 'mobile' ? '20px' : '26px', 
                fontWeight: '800', 
                color: '#0f172a', 
                lineHeight: 1.3,
                margin: '0 0 10px 0'
              }}>
                {formData.title || 'Tiêu đề dịch vụ của bạn'}
              </h1>

              {/* Provider Info Ribbon */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', color: '#475569' }}>
                <span>Cung cấp bởi:</span>
                <strong style={{ color: '#0f172a' }}>{providerProfile?.business_name || 'Nhà cung cấp uy tín'}</strong>
                <span style={{ backgroundColor: '#dcfce7', color: '#15803d', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '3px' }}>
                  <CheckCircle size={11} /> Đã xác thực
                </span>
              </div>
            </div>

            {/* Photo Gallery Showcase */}
            <div style={{ marginBottom: '24px' }}>
              {/* Main Cover Photo */}
              <div style={{
                position: 'relative',
                height: viewMode === 'mobile' ? '220px' : '380px',
                borderRadius: '12px',
                overflow: 'hidden',
                backgroundColor: '#f1f5f9',
                marginBottom: '10px'
              }}>
                <img 
                  src={currentCover} 
                  alt="Service preview cover" 
                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                />
                <div style={{ 
                  position: 'absolute', 
                  bottom: '12px', 
                  right: '12px', 
                  backgroundColor: 'rgba(0,0,0,0.7)', 
                  color: '#fff', 
                  fontSize: '11px', 
                  fontWeight: '600', 
                  padding: '4px 10px', 
                  borderRadius: '20px' 
                }}>
                  {selectedImgIndex + 1} / {images.length} hình ảnh
                </div>
              </div>

              {/* Thumbnails row */}
              {images.length > 1 && (
                <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
                  {images.map((img, idx) => (
                    <img
                      key={idx}
                      src={img}
                      alt={`Thumbnail ${idx + 1}`}
                      onClick={() => setSelectedImgIndex(idx)}
                      style={{
                        width: '64px',
                        height: '52px',
                        borderRadius: '6px',
                        objectFit: 'cover',
                        cursor: 'pointer',
                        border: selectedImgIndex === idx ? '2px solid #2563eb' : '1px solid #cbd5e1',
                        opacity: selectedImgIndex === idx ? 1 : 0.75,
                        transition: 'all 0.15s'
                      }}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Main Content Layout: Two Columns on Desktop, Single on Mobile */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: viewMode === 'desktop' ? '1.8fr 1fr' : '1fr',
              gap: '24px'
            }}>
              
              {/* Left Column: Description, Map & Itinerary */}
              <div>
                {/* Description */}
                <div style={{ marginBottom: '24px' }}>
                  <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#0f172a', marginBottom: '8px' }}>
                    Giới thiệu tổng quan (Overview)
                  </h3>
                  <p style={{ 
                    fontSize: '13px', 
                    color: '#334155', 
                    lineHeight: 1.6, 
                    whiteSpace: 'pre-line',
                    margin: 0
                  }}>
                    {formData.description || 'Chưa có mô tả chi tiết cho dịch vụ này.'}
                  </p>
                </div>

                {/* Tour specifics: Interactive Route Map & Itinerary */}
                {formData.service_type === 'tour' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '20px', marginBottom: '24px' }}>
                    
                    {/* Visual Route Map */}
                    <div>
                      <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#0f172a', marginBottom: '8px' }}>
                        Bản đồ lộ trình di chuyển (Interactive Route Map)
                      </h3>
                      <TourRouteMap 
                        itinerary={formData.itinerary || []} 
                        height={viewMode === 'mobile' ? '220px' : '280px'}
                        title="Tuyến đường di chuyển của Tour"
                      />
                    </div>

                    {/* Day-by-Day Itinerary */}
                    <div>
                      <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#0f172a', marginBottom: '12px' }}>
                        Lịch trình chi tiết từng ngày (Day-by-Day Itinerary)
                      </h3>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {formData.itinerary?.map((item, idx) => (
                          <div 
                            key={idx}
                            style={{
                              padding: '12px 16px',
                              backgroundColor: '#f8fafc',
                              borderRadius: '10px',
                              border: '1px solid #e2e8f0',
                              borderLeft: '4px solid #2563eb'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                              <span style={{ fontSize: '12px', fontWeight: '700', color: '#2563eb' }}>
                                Ngày {item.day || idx + 1}: {item.title || 'Hoạt động trải nghiệm'}
                              </span>
                            </div>
                            {item.location_name && (
                              <div style={{ fontSize: '11px', color: '#15803d', fontWeight: '600', marginBottom: '4px' }}>
                                📍 Điểm đến: {item.location_name}
                              </div>
                            )}
                            <div style={{ fontSize: '12px', color: '#475569', lineHeight: 1.5 }}>
                              {item.description || 'Chưa có mô tả chi tiết hoạt động trong ngày.'}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  </div>
                )}

                {/* 1. THUÊ XE (VEHICLE): THÔNG SỐ XE CHI TIẾT */}
                {formData.service_type === 'vehicle' && (
                  <div style={{ padding: '18px', backgroundColor: '#fffbeb', borderRadius: '12px', border: '1px solid #fed7aa', marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#9a3412', marginBottom: '12px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      🚗 Thông số kỹ thuật & Tiện ích xe chi tiết
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                      {/* Dòng xe & phân khối */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Dòng xe / Model:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.vehicle_model || formData.vehicle_type || 'Tiêu chuẩn'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Động cơ / Phân khối:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.vehicle_engine || '125cc'}</strong>
                        </div>
                      </div>

                      {/* Hộp số & Số chỗ ngồi & Nhiên liệu */}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Hộp số:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.vehicle_transmission || 'Tự động'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Số chỗ ngồi:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.vehicle_seats || '2 chỗ'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Nhiên liệu:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.vehicle_fuel || 'Xăng'}</strong>
                        </div>
                      </div>

                      {/* Địa chỉ nhận xe & Thời gian thuê */}
                      <div style={{ paddingTop: '8px', borderTop: '1px dashed #fed7aa' }}>
                        <div style={{ marginBottom: '4px' }}>
                          <span style={{ color: '#64748b' }}>📍 Điểm nhận / trả xe:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.detailed_address || 'Theo thỏa thuận'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>⏱️ Thuê tối thiểu:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.min_rental_days || 1} ngày</strong>
                        </div>
                      </div>

                      {/* Tiện ích đi kèm */}
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '4px' }}>
                        {formData.included_helmets && (
                          <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '600' }}>
                            ✓ Kèm 02 mũ bảo hiểm
                          </span>
                        )}
                        {formData.included_phone_mount && (
                          <span style={{ backgroundColor: '#fef3c7', color: '#92400e', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '600' }}>
                            ✓ Có giá đỡ ĐT / Sạc
                          </span>
                        )}
                        {formData.delivery_available && (
                          <span style={{ backgroundColor: '#dcfce7', color: '#166534', padding: '3px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '600' }}>
                            ✓ Giao xe tận nơi
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                )}

                {/* 2. NHÀ Ở & CĂN HỘ (HOUSE) */}
                {formData.service_type === 'house' && (
                  <div style={{ padding: '18px', backgroundColor: '#f0fdf4', borderRadius: '12px', border: '1px solid #bbf7d0', marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#166534', marginBottom: '12px' }}>
                      🏡 Chi tiết Căn hộ / Bất động sản
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                      {formData.detailed_address && (
                        <div>
                          <span style={{ color: '#64748b' }}>📍 Địa chỉ căn hộ:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.detailed_address}</strong>
                        </div>
                      )}
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Loại hình:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.property_type || 'Căn hộ chung cư'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Diện tích:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.area_sqm ? `${formData.area_sqm} m²` : 'Không xác định'}</strong>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Số phòng ngủ:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.bedrooms || '1 phòng ngủ'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Tình trạng nội thất:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.furnishing || 'Đầy đủ nội thất'}</strong>
                        </div>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Hạn hợp đồng tối thiểu:</span>{' '}
                        <strong style={{ color: '#0f172a' }}>{formData.min_lease_months || 1} tháng</strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* 3. SIM & VIỄN THÔNG (SIM) */}
                {formData.service_type === 'sim' && (
                  <div style={{ padding: '18px', backgroundColor: '#f0fdfa', borderRadius: '12px', border: '1px solid #99f6e4', marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#0f766e', marginBottom: '12px' }}>
                      📶 Thông số gói cước SIM & eSIM Du lịch
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Loại SIM:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.sim_type || 'eSIM (Mã QR Online)'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Nhà mạng:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.carrier || 'Viettel'}</strong>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Dung lượng Data:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.data_allowance || '5GB / ngày'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Thời hạn sử dụng:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.validity_days || '15 ngày'}</strong>
                        </div>
                      </div>
                      <div>
                        <span style={{ color: '#64748b' }}>Phạm vi phủ sóng:</span>{' '}
                        <strong style={{ color: '#0f172a' }}>Toàn quốc (Toàn bộ 63 tỉnh thành Việt Nam)</strong>
                      </div>
                    </div>
                  </div>
                )}

                {/* 4. VIỆC LÀM & TUYỂN DỤNG (JOB) */}
                {formData.service_type === 'job' && (
                  <div style={{ padding: '18px', backgroundColor: '#faf5ff', borderRadius: '12px', border: '1px solid #e9d5ff', marginBottom: '24px' }}>
                    <h3 style={{ fontSize: '15px', fontWeight: '700', color: '#7e22ce', marginBottom: '12px' }}>
                      💼 Thông tin vị trí tuyển dụng
                    </h3>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', fontSize: '13px' }}>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Vị trí công việc:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.job_position || formData.title}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Hình thức làm việc:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.job_type || 'Toàn thời gian (Full-time)'}</strong>
                        </div>
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                        <div>
                          <span style={{ color: '#64748b' }}>Yêu cầu ngôn ngữ:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.language_required || 'Tiếng Anh trôi chảy'}</strong>
                        </div>
                        <div>
                          <span style={{ color: '#64748b' }}>Địa điểm làm việc:</span>{' '}
                          <strong style={{ color: '#0f172a' }}>{formData.detailed_address || regionObj?.name || 'Linh hoạt'}</strong>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </div>

              {/* Right Column: Pricing & Booking Card (Simulated Booking Box) */}
              <div>
                <div style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '14px',
                  border: '1px solid #e2e8f0',
                  boxShadow: '0 4px 20px rgba(0, 0, 0, 0.06)',
                  padding: '20px',
                  position: viewMode === 'desktop' ? 'sticky' : 'relative',
                  top: '20px'
                }}>
                  <div style={{ marginBottom: '14px' }}>
                    <span style={{ fontSize: '11px', color: '#64748b', textTransform: 'uppercase', fontWeight: '600' }}>
                      Giá niêm yết chính thức
                    </span>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: '6px', marginTop: '4px' }}>
                      <span style={{ fontSize: '24px', fontWeight: '900', color: '#0f172a' }}>
                        {priceNum.toLocaleString('vi-VN')} đ{formData.service_type === 'vehicle' ? ' / ngày' : (formData.service_type === 'house' ? ' / tháng' : (formData.service_type === 'job' ? ' / tháng' : ''))}
                      </span>
                      <span style={{ fontSize: '13px', color: '#64748b', fontWeight: '600' }}>
                        (~${priceUSD} USD)
                      </span>
                    </div>
                  </div>

                  {/* Tour Departures simulation */}
                  {formData.service_type === 'tour' && formData.departures?.length > 0 && (
                    <div style={{ marginBottom: '16px', paddingTop: '12px', borderTop: '1px solid #f1f5f9' }}>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                        Chọn ngày khởi hành (Departure Date):
                      </label>
                      <select style={{ width: '100%', padding: '8px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12px', backgroundColor: '#fff' }}>
                        {formData.departures.map((d, i) => (
                          <option key={i} value={d.departure_date}>
                            {d.departure_date ? `Khởi hành: ${d.departure_date} (${d.seats_available} chỗ)` : 'Chọn ngày khởi hành'}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  {/* Simulated Book Now Button */}
                  <button
                    type="button"
                    style={{
                      width: '100%',
                      padding: '12px',
                      backgroundColor: '#2563eb',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '10px',
                      fontSize: '14px',
                      fontWeight: '700',
                      cursor: 'not-allowed',
                      marginBottom: '10px',
                      boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)'
                    }}
                  >
                    Đặt chỗ ngay (Book Now)
                  </button>

                  <div style={{ textAlign: 'center', fontSize: '11px', color: '#94a3b8' }}>
                    🔒 Thanh toán an toàn qua Vietual Escrow
                  </div>

                  {/* Highlights list */}
                  <div style={{ marginTop: '16px', paddingTop: '14px', borderTop: '1px solid #f1f5f9', display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '11px', color: '#475569' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ShieldCheck size={14} className="text-green-600" />
                      <span>Xác thực bởi Vietual Guarantee</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <Clock size={14} className="text-blue-600" />
                      <span>Hỗ trợ khách du lịch quốc tế 24/7</span>
                    </div>
                  </div>
                </div>
              </div>

            </div>

          </div>
        </div>
      </div>
    </div>
  );
}
