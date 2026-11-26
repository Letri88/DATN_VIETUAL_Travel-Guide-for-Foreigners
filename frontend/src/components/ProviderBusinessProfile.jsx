import React, { useState } from 'react';
import { 
  Building2, CreditCard, ShieldCheck, FileText, Phone, Mail, 
  ExternalLink, CheckCircle2, Clock, XCircle, Plus, Save, RefreshCw, 
  AlertCircle
} from 'lucide-react';
import { toast } from 'sonner';
import { updateProviderProfile, requestAddProviderCategories } from '../api/services';

const NAPAS_BANKS = [
  { code: 'MB', name: 'MBBank - Ngân hàng Quân Đội' },
  { code: 'VCB', name: 'Vietcombank - Ngoại Thương Việt Nam' },
  { code: 'TCB', name: 'Techcombank - Kỹ Thương Việt Nam' },
  { code: 'VPB', name: 'VPBank - Việt Nam Thịnh Vượng' },
  { code: 'ACB', name: 'ACB - Á Châu' },
  { code: 'BIDV', name: 'BIDV - Đầu tư & Phát triển Việt Nam' },
  { code: 'CTG', name: 'VietinBank - Công Thương Việt Nam' },
  { code: 'TPB', name: 'TPBank - Tiên Phong' },
  { code: 'STB', name: 'Sacombank - Sài Gòn Thương Tín' },
  { code: 'HDB', name: 'HDBank - Phát triển TP.HCM' },
  { code: 'OCB', name: 'OCB - Phương Đông' },
  { code: 'VIB', name: 'VIB - Quốc Tế' },
  { code: 'MSB', name: 'MSB - Hàng Hải' },
  { code: 'LPB', name: 'LPBank - Lộc Phát Việt Nam' },
  { code: 'SHB', name: 'SHB - Sài Gòn Hà Nội' }
];

const ALL_CATEGORY_OPTIONS = [
  { key: 'tour', label: '🧭 Tour du lịch (Tour Guide & Travel)' },
  { key: 'house', label: '🏠 Bất động sản & Cho thuê nhà (Real Estate)' },
  { key: 'vehicle', label: '🛵 Cho thuê phương tiện (Vehicle Rental)' },
  { key: 'sim', label: '📱 SIM & Dịch vụ Viễn thông (eSIM & Telecom)' },
  { key: 'job', label: '💼 Việc làm & Tuyển dụng (Jobs & Careers)' }
];

export default function ProviderBusinessProfile({ profile, onProfileUpdated }) {
  const [formData, setFormData] = useState({
    business_name: profile?.business_name || '',
    verification_document: profile?.verification_document || '',
    bank_code: profile?.bank_code || 'MB',
    bank_account_no: profile?.bank_account_no || '',
    bank_account_holder: profile?.bank_account_holder || '',
    phone_number: profile?.phone_number || ''
  });

  const [saving, setSaving] = useState(false);
  const [isCategoryModalOpen, setIsCategoryModalOpen] = useState(false);
  const [selectedNewCategories, setSelectedNewCategories] = useState([]);
  const [submittingCategory, setSubmittingCategory] = useState(false);

  // Danh sách các danh mục hiện tại của Provider
  const existingCategories = profile?.categories || [];
  const existingCategoryKeys = existingCategories.map(c => c.category);

  // Các danh mục còn lại có thể đăng ký bổ sung
  const availableCategoriesToRequest = ALL_CATEGORY_OPTIONS.filter(
    opt => !existingCategoryKeys.includes(opt.key)
  );

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    if (!formData.business_name.trim()) {
      toast.warning('Tên đơn vị / Doanh nghiệp không được để trống.');
      return;
    }
    if (formData.bank_account_no && !/^\d{6,19}$/.test(formData.bank_account_no.trim())) {
      toast.warning('Số tài khoản ngân hàng phải gồm từ 6 đến 19 chữ số.');
      return;
    }

    setSaving(true);
    try {
      const payload = {
        business_name: formData.business_name.trim(),
        verification_document: (formData.verification_document || '').trim(),
        bank_code: formData.bank_code,
        bank_account_no: (formData.bank_account_no || '').trim(),
        bank_account_holder: (formData.bank_account_holder || '').trim().toUpperCase(),
        phone_number: (formData.phone_number || '').trim()
      };

      const updated = await updateProviderProfile(payload);
      toast.success('Đã cập nhật hồ sơ đại lý thành công!');
      if (onProfileUpdated) {
        onProfileUpdated(updated);
      }
    } catch (err) {
      console.error('Lỗi khi cập nhật hồ sơ:', err);
      const errMsg = err.response?.data?.business_name?.[0] || 
                     err.response?.data?.bank_account_no?.[0] || 
                     err.response?.data?.detail || 
                     'Không thể cập nhật hồ sơ đại lý.';
      toast.error(errMsg);
    } finally {
      setSaving(false);
    }
  };

  const handleRequestCategory = async () => {
    if (selectedNewCategories.length === 0) {
      toast.warning('Vui lòng chọn ít nhất 1 loại hình dịch vụ muốn đăng ký thêm.');
      return;
    }

    setSubmittingCategory(true);
    try {
      await requestAddProviderCategories(selectedNewCategories);
      toast.success('Đã gửi yêu cầu đăng ký danh mục mới tới Quản trị viên!');
      setIsCategoryModalOpen(false);
      setSelectedNewCategories([]);
      if (onProfileUpdated) {
        onProfileUpdated();
      }
    } catch (err) {
      console.error('Lỗi khi gửi yêu cầu danh mục:', err);
      const errMsg = err.response?.data?.error || err.response?.data?.detail || 'Không thể gửi yêu cầu đăng ký danh mục.';
      toast.error(errMsg);
    } finally {
      setSubmittingCategory(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      
      {/* HEADER SECTION */}
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        padding: '24px 28px',
        border: '1px solid #e2e8f0',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <h2 style={{ fontSize: '20px', fontWeight: '800', color: '#0f172a', margin: 0 }}>
              Hồ sơ Đại lý & Doanh nghiệp Đối tác
            </h2>
            <span style={{
              backgroundColor: '#eff6ff',
              color: '#1d4ed8',
              fontSize: '12px',
              fontWeight: '700',
              padding: '3px 10px',
              borderRadius: '20px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              border: '1px solid #bfdbfe'
            }}>
              <ShieldCheck size={14} /> Tư cách pháp nhân đối tác
            </span>
          </div>
          <p style={{ margin: '6px 0 0', fontSize: '13.5px', color: '#64748b' }}>
            Quản lý giấy phép kinh doanh, tài khoản ngân hàng nhận tiền quyết toán và danh mục dịch vụ được cấp phép trên sàn Vietual.
          </p>
        </div>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 380px', gap: '24px', alignItems: 'start' }}>
        
        {/* CỘT TRÁI: FORM CHỈNH SỬA THÔNG TIN ĐẠI LÝ */}
        <div style={{ backgroundColor: '#ffffff', borderRadius: '16px', border: '1px solid #e2e8f0', padding: '28px' }}>
          <form onSubmit={handleSaveProfile} style={{ display: 'flex', flexDirection: 'column', gap: '22px' }}>
            
            {/* PHẦN 1: THÔNG TIN PHÁP NHÂN */}
            <div>
              <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#1e3a8a', margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Building2 size={18} /> 1. Thông tin Doanh nghiệp / Hộ kinh doanh
              </h3>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Tên đơn vị / Tên công ty kinh doanh <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.business_name}
                    onChange={(e) => setFormData({ ...formData, business_name: e.target.value })}
                    placeholder="Ví dụ: Công ty TNHH Du lịch & Khám phá Việt Nam"
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Tài liệu xác thực / Giấy phép kinh doanh (Link Google Drive hoặc URL tài liệu)
                  </label>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input
                      type="text"
                      value={formData.verification_document}
                      onChange={(e) => setFormData({ ...formData, verification_document: e.target.value })}
                      placeholder="https://drive.google.com/... hoặc link ảnh GPKD"
                      style={{ flex: 1, padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px' }}
                    />
                    {formData.verification_document && (
                      <a
                        href={formData.verification_document}
                        target="_blank"
                        rel="noopener noreferrer"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '0 14px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#f8fafc',
                          color: '#0284c7',
                          fontSize: '13px',
                          fontWeight: '600',
                          textDecoration: 'none'
                        }}
                      >
                        <ExternalLink size={15} /> Xem file
                      </a>
                    )}
                  </div>
                  <span style={{ fontSize: '11.5px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                    Admin sẽ căn cứ vào giấy phép này để thẩm định và phê duyệt các danh mục dịch vụ của bạn.
                  </span>
                </div>
              </div>
            </div>

            {/* PHẦN 2: TÀI KHOẢN NGÂN HÀNG NHẬN QUYẾT TOÁN (NAPAS) */}
            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '20px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#1e3a8a', margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CreditCard size={18} /> 2. Tài khoản Ngân hàng nhận tiền quyết toán (Napas 24/7)
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Ngân hàng nhận tiền <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <select
                    value={formData.bank_code}
                    onChange={(e) => setFormData({ ...formData, bank_code: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13.5px', backgroundColor: '#fff' }}
                  >
                    {NAPAS_BANKS.map(b => (
                      <option key={b.code} value={b.code}>{b.name}</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Số tài khoản ngân hàng <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={formData.bank_account_no}
                    onChange={(e) => setFormData({ ...formData, bank_account_no: e.target.value })}
                    placeholder="Ví dụ: 0358967246"
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: '700', letterSpacing: '0.5px' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                  Tên chủ tài khoản (Viết hoa không dấu) <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formData.bank_account_holder}
                  onChange={(e) => setFormData({ ...formData, bank_account_holder: e.target.value.toUpperCase() })}
                  placeholder="Ví dụ: CONG TY TNHH DU LICH VIETUAL"
                  style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontWeight: '700', textTransform: 'uppercase' }}
                />
              </div>
            </div>

            {/* PHẦN 3: THÔNG TIN LIÊN HỆ ĐẠI LÝ */}
            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: '20px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: '800', color: '#1e3a8a', margin: '0 0 14px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Phone size={18} /> 3. Thông tin Liên hệ Đại lý
              </h3>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Số điện thoại Hotline đại lý:
                  </label>
                  <input
                    type="text"
                    value={formData.phone_number}
                    onChange={(e) => setFormData({ ...formData, phone_number: e.target.value })}
                    placeholder="Ví dụ: 0912345678"
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#334155', marginBottom: '6px' }}>
                    Email đăng nhập & Nhận thông báo:
                  </label>
                  <input
                    type="text"
                    disabled
                    value={profile?.user_email || 'Chưa cập nhật'}
                    style={{ width: '100%', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#f1f5f9', color: '#64748b', fontSize: '14px' }}
                  />
                </div>
              </div>
            </div>

            {/* NÚT LƯU THAY ĐỔI */}
            <div style={{ paddingTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="submit"
                disabled={saving}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '12px 28px',
                  borderRadius: '10px',
                  border: 'none',
                  backgroundColor: saving ? '#93c5fd' : '#2563eb',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: '700',
                  cursor: saving ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 12px rgba(37, 99, 235, 0.25)'
                }}
              >
                {saving ? (
                  <>
                    <RefreshCw className="animate-spin" size={16} /> Đang lưu...
                  </>
                ) : (
                  <>
                    <Save size={16} /> Lưu cập nhật Hồ sơ Đại lý
                  </>
                )}
              </button>
            </div>

          </form>
        </div>

        {/* CỘT PHẢI: DANH MỤC DỊCH VỤ ĐƯỢC DUYỆT & ĐĂNG KÝ BỔ SUNG */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                Danh mục dịch vụ được cấp quyền
              </h3>
              {availableCategoriesToRequest.length > 0 && (
                <button
                  type="button"
                  onClick={() => setIsCategoryModalOpen(true)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px',
                    padding: '4px 8px',
                    borderRadius: '6px',
                    border: '1px solid #bfdbfe',
                    backgroundColor: '#eff6ff',
                    color: '#2563eb',
                    fontSize: '11.5px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  <Plus size={13} /> Đăng ký thêm
                </button>
              )}
            </div>

            <p style={{ margin: '0 0 16px', fontSize: '12.5px', color: '#64748b', lineHeight: 1.5 }}>
              Hệ thống chỉ cho phép đại lý đăng tải bài viết và quản lý các loại hình dịch vụ đã được Ban quản trị Vietual xét duyệt.
            </p>

            {existingCategories.length === 0 ? (
              <div style={{ padding: '16px', backgroundColor: '#fef2f2', borderRadius: '10px', border: '1px solid #fecaca', fontSize: '13px', color: '#b91c1c' }}>
                Chưa có danh mục nào được phê duyệt.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {existingCategories.map(cat => {
                  const opt = ALL_CATEGORY_OPTIONS.find(o => o.key === cat.category);
                  const isApproved = cat.status === 'approved';
                  const isPending = cat.status === 'pending';
                  const isRejected = cat.status === 'rejected';

                  return (
                    <div
                      key={cat.id || cat.category}
                      style={{
                        padding: '12px 14px',
                        borderRadius: '10px',
                        border: isApproved ? '1px solid #bbf7d0' : (isPending ? '1px solid #fef08a' : '1px solid #fecaca'),
                        backgroundColor: isApproved ? '#f0fdf4' : (isPending ? '#fefce8' : '#fef2f2'),
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center'
                      }}
                    >
                      <div>
                        <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#1e293b' }}>
                          {opt ? opt.label : cat.category.toUpperCase()}
                        </div>
                        {cat.rejection_reason && (
                          <div style={{ fontSize: '11px', color: '#b91c1c', marginTop: '2px' }}>
                            Lý do: {cat.rejection_reason}
                          </div>
                        )}
                      </div>

                      <div>
                        {isApproved ? (
                          <span style={{ backgroundColor: '#dcfce7', color: '#15803d', padding: '3px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <CheckCircle2 size={12} /> Đã duyệt
                          </span>
                        ) : isPending ? (
                          <span style={{ backgroundColor: '#fef3c7', color: '#b45309', padding: '3px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <Clock size={12} /> Chờ duyệt
                          </span>
                        ) : (
                          <span style={{ backgroundColor: '#fee2e2', color: '#b91c1c', padding: '3px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                            <XCircle size={12} /> Từ chối
                          </span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* QUY TRÌNH HỖ TRỢ ĐỐI TÁC */}
          <div style={{
            backgroundColor: '#f8fafc',
            borderRadius: '16px',
            border: '1px solid #e2e8f0',
            padding: '20px'
          }}>
            <h4 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
              Quy định đối soát & Chuyển khoản
            </h4>
            <ul style={{ margin: 0, paddingLeft: '18px', fontSize: '12.5px', color: '#64748b', lineHeight: 1.6 }}>
              <li>Tiền thanh toán của khách được Sàn Vietual bảo lãnh an toàn qua tài khoản Escrow.</li>
              <li>Hệ thống chuyển khoản quyết toán 90% vào tài khoản Napas sau khi khách hàng hoàn tất chuyến đi / nhận bàn giao.</li>
              <li>Mọi thắc mắc về đối soát doanh thu vui lòng liên hệ Hotline Đối tác Vietual: <strong>1900 1595</strong>.</li>
            </ul>
          </div>

        </div>

      </div>

      {/* MODAL ĐĂNG KÝ BỔ SUNG DANH MỤC */}
      {isCategoryModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 50,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            padding: '24px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
                Đăng ký bổ sung Danh mục dịch vụ
              </h3>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8', fontSize: '18px' }}
              >
                ✕
              </button>
            </div>

            <p style={{ margin: '0 0 16px', fontSize: '13px', color: '#64748b' }}>
              Chọn các loại hình dịch vụ bạn có đủ năng lực và giấy phép kinh doanh để cung cấp trên Vietual:
            </p>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginBottom: '20px' }}>
              {availableCategoriesToRequest.map(opt => {
                const isSelected = selectedNewCategories.includes(opt.key);
                return (
                  <div
                    key={opt.key}
                    onClick={() => {
                      if (isSelected) {
                        setSelectedNewCategories(prev => prev.filter(k => k !== opt.key));
                      } else {
                        setSelectedNewCategories(prev => [...prev, opt.key]);
                      }
                    }}
                    style={{
                      padding: '12px 14px',
                      borderRadius: '8px',
                      border: isSelected ? '2px solid #2563eb' : '1px solid #cbd5e1',
                      backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      fontSize: '13.5px',
                      fontWeight: isSelected ? '700' : '500',
                      color: isSelected ? '#1d4ed8' : '#334155'
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={isSelected}
                      readOnly
                      style={{ cursor: 'pointer' }}
                    />
                    <span>{opt.label}</span>
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                onClick={() => setIsCategoryModalOpen(false)}
                style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', backgroundColor: '#fff', fontSize: '13px', cursor: 'pointer' }}
              >
                Hủy
              </button>
              <button
                type="button"
                onClick={handleRequestCategory}
                disabled={submittingCategory || selectedNewCategories.length === 0}
                style={{
                  padding: '8px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: (submittingCategory || selectedNewCategories.length === 0) ? '#93c5fd' : '#2563eb',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: (submittingCategory || selectedNewCategories.length === 0) ? 'not-allowed' : 'pointer'
                }}
              >
                {submittingCategory ? 'Đang gửi...' : 'Gửi yêu cầu xét duyệt'}
              </button>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}
