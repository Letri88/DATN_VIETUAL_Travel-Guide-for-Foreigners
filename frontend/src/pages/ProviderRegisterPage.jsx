import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building, Mail, Lock, FileText, CreditCard, Check, X, CheckCircle2 } from 'lucide-react';
import { toast } from 'sonner';
import { authAPI } from '../api/auth';

function getPasswordStrength(password, t) {
  const hasMinLength = password.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecial = /[^a-zA-Z0-9]/.test(password);
  const score = [hasMinLength, hasLetter, hasNumber, hasSpecial].filter(Boolean).length;

  const criteria = { minLength: hasMinLength, hasLetter, hasNumber, hasSpecial };
  if (score <= 1) return { label: t('auth.pwd_weak'), color: '#ef4444', percent: '25%', criteria };
  if (score === 2) return { label: t('auth.pwd_fair'), color: '#f97316', percent: '50%', criteria };
  if (score === 3) return { label: t('auth.pwd_good'), color: '#eab308', percent: '75%', criteria };
  return { label: t('auth.pwd_strong'), color: '#22c55e', percent: '100%', criteria };
}

export default function ProviderRegisterPage() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [loading, setLoading] = useState(false);
  const [registeredSuccess, setRegisteredSuccess] = useState(null);
  
  const [formData, setFormData] = useState({
    email: '',
    password: '',
    business_name: '',
    verification_document: '',
    bank_code: '',
    bank_account_no: '',
    bank_account_holder: '',
    categories: [],
  });

  const categoriesList = [
    { id: 'tour', label: 'Tour du lịch' },
    { id: 'house', label: 'Lưu trú (House/Hotel)' },
    { id: 'vehicle', label: 'Phương tiện (Vehicle)' },
    { id: 'sim', label: 'Viễn thông (SIM)' },
    { id: 'job', label: 'Việc làm (Job)' },
  ];

  const strengthResult = formData.password ? getPasswordStrength(formData.password, t) : null;
  const passwordStrength = strengthResult || { label: '', color: '', percent: '0%', criteria: {} };
  const passwordCriteria = passwordStrength.criteria || {};

  const handleChange = (e) => {
    setFormData((prev) => ({ ...prev, [e.target.name]: e.target.value }));
  };

  const handleCategoryToggle = (catId) => {
    setFormData((prev) => {
      const isSelected = prev.categories.includes(catId);
      if (isSelected) {
        return { ...prev, categories: prev.categories.filter((c) => c !== catId) };
      } else {
        return { ...prev, categories: [...prev.categories, catId] };
      }
    });
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.email || !formData.password || !formData.business_name || !formData.bank_account_no) {
      toast.error('Vui lòng điền đủ thông tin cơ bản.');
      return;
    }
    if (formData.categories.length === 0) {
      toast.error('Vui lòng chọn ít nhất 1 loại hình dịch vụ.');
      return;
    }
    
    setLoading(true);

    try {
      const response = await authAPI.registerProvider(formData);
      toast.success('Đăng ký Provider thành công! Vui lòng đăng nhập.');
      setRegisteredSuccess({ email: response.email });
    } catch (error) {
      let errorMsg = 'Đã có lỗi xảy ra. Vui lòng thử lại sau.';
      if (error.response?.data) {
        if (error.response.data.error) {
          errorMsg = error.response.data.error;
        } else if (typeof error.response.data === 'object') {
          const firstKey = Object.keys(error.response.data)[0];
          errorMsg = `${firstKey}: ${error.response.data[firstKey]}`;
        }
      }
      toast.error(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card" style={{ maxWidth: '800px', width: '95%' }}>
        <div className="auth-header">
          <div className="auth-icon-wrapper" style={{ backgroundColor: 'var(--primary-light)', color: 'var(--primary)' }}>
            <Building size={28} />
          </div>
          <h1>Đăng ký Nhà Cung Cấp</h1>
          <p className="auth-subtitle">Trở thành đối tác cung cấp dịch vụ trên Vietual</p>
        </div>

        {registeredSuccess ? (
          <div className="verification-notice-card" style={{ textAlign: 'center', padding: '2rem' }}>
            <div style={{
              display: 'inline-flex',
              padding: '12px',
              borderRadius: '50%',
              backgroundColor: 'var(--primary-light)',
              color: 'var(--primary)',
              marginBottom: '16px'
            }}>
              <CheckCircle2 size={36} />
            </div>
            <h3 style={{ color: 'var(--primary)', margin: '0 0 8px 0', fontSize: '1.2rem', fontWeight: 700 }}>
              Đăng ký thành công!
            </h3>
            <p style={{ color: 'var(--text-primary)', fontSize: '0.95rem', lineHeight: '1.6', margin: '0 0 16px 0' }}>
              Tài khoản Provider của bạn (<strong>{registeredSuccess.email}</strong>) đã được tạo.<br />
            </p>
            <p style={{ color: 'var(--text-secondary)', fontSize: '0.88rem', margin: '0 0 20px 0' }}>
              Vui lòng đăng nhập để theo dõi trạng thái xét duyệt của các danh mục dịch vụ.
            </p>

            <Link to="/login" className="btn btn-primary btn-block" style={{ textDecoration: 'none' }}>
              {t('auth.btn_login')}
            </Link>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="auth-form">
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '24px' }}>
              
              {/* Column 1: Account */}
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 600, borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', marginBottom: '16px', color: 'var(--text-primary)' }}>
                  Thông tin tài khoản
                </h3>
                
                <div className="form-group">
                  <label htmlFor="email">Email <span className="required">*</span></label>
                  <div className="input-with-icon">
                    <Mail className="input-icon" size={18} />
                    <input
                      type="email"
                      id="email"
                      name="email"
                      placeholder="business@example.com"
                      value={formData.email}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="password">{t('auth.password_label')} <span className="required">*</span></label>
                  <div className="input-with-icon">
                    <Lock className="input-icon" size={18} />
                    <input
                      type="password"
                      id="password"
                      name="password"
                      placeholder={t('auth.password_placeholder')}
                      value={formData.password}
                      onChange={handleChange}
                      required
                    />
                  </div>
                  {formData.password && (
                    <div style={{ marginTop: '8px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px', marginBottom: '4px' }}>
                        <span style={{ color: 'var(--text-muted)' }}>{t('auth.pwd_strength')}</span>
                        <span style={{ fontWeight: 600, color: passwordStrength.color }}>{passwordStrength.label}</span>
                      </div>
                      <div style={{ width: '100%', height: '6px', backgroundColor: 'var(--border-color)', borderRadius: '4px', overflow: 'hidden' }}>
                        <div style={{
                          width: passwordStrength.percent,
                          height: '100%',
                          backgroundColor: passwordStrength.color,
                          transition: 'width 0.3s ease, background-color 0.3s ease'
                        }} />
                      </div>
                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', marginTop: '8px', fontSize: '12px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: passwordCriteria.minLength ? 'var(--primary)' : 'var(--text-muted)' }}>
                          {passwordCriteria.minLength ? <Check size={14} /> : <X size={14} />} {t('auth.crit_len')}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: passwordCriteria.hasLetter ? 'var(--primary)' : 'var(--text-muted)' }}>
                          {passwordCriteria.hasLetter ? <Check size={14} /> : <X size={14} />} {t('auth.crit_let')}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: passwordCriteria.hasNumber ? 'var(--primary)' : 'var(--text-muted)' }}>
                          {passwordCriteria.hasNumber ? <Check size={14} /> : <X size={14} />} {t('auth.crit_num')}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', color: passwordCriteria.hasSpecial ? 'var(--primary)' : 'var(--text-muted)' }}>
                          {passwordCriteria.hasSpecial ? <Check size={14} /> : <X size={14} />} {t('auth.crit_spe')}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Column 2: Business & Verification */}
              <div>
                <h3 style={{ fontSize: '1rem', fontWeight: 600, borderBottom: '1px solid var(--border-color)', paddingBottom: '8px', marginBottom: '16px', color: 'var(--text-primary)' }}>
                  Thông tin doanh nghiệp
                </h3>

                <div className="form-group">
                  <label htmlFor="business_name">Tên Doanh nghiệp / Cửa hàng <span className="required">*</span></label>
                  <div className="input-with-icon">
                    <Building className="input-icon" size={18} />
                    <input
                      type="text"
                      id="business_name"
                      name="business_name"
                      placeholder="Vietual Tours Co."
                      value={formData.business_name}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label htmlFor="verification_document">Link Google Drive Giấy phép kinh doanh <span className="required">*</span></label>
                  <div className="input-with-icon">
                    <FileText className="input-icon" size={18} />
                    <input
                      type="text"
                      id="verification_document"
                      name="verification_document"
                      placeholder="https://drive.google.com/file/d/..."
                      value={formData.verification_document}
                      onChange={handleChange}
                      required
                    />
                  </div>
                </div>
              </div>
            </div>

            <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '16px', color: 'var(--text-primary)' }}>
                Thông tin Ngân hàng <span className="required">*</span>
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '16px' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <input
                    type="text"
                    name="bank_code"
                    placeholder="Mã NH (VD: VCB)"
                    value={formData.bank_code}
                    onChange={handleChange}
                    required
                    style={{ padding: '0.875rem', width: '100%', borderRadius: '12px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', outline: 'none' }}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <input
                    type="text"
                    name="bank_account_no"
                    placeholder="Số tài khoản (6-19 số)"
                    value={formData.bank_account_no}
                    onChange={handleChange}
                    required
                    style={{ padding: '0.875rem', width: '100%', borderRadius: '12px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', outline: 'none' }}
                  />
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <input
                    type="text"
                    name="bank_account_holder"
                    placeholder="Tên chủ tài khoản"
                    value={formData.bank_account_holder}
                    onChange={handleChange}
                    required
                    style={{ padding: '0.875rem', width: '100%', borderRadius: '12px', border: '1px solid var(--border-color)', backgroundColor: 'var(--bg-secondary)', color: 'var(--text-primary)', outline: 'none' }}
                  />
                </div>
              </div>
            </div>

            <div style={{ marginTop: '24px', paddingTop: '16px', borderTop: '1px solid var(--border-color)' }}>
              <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: '16px', color: 'var(--text-primary)' }}>
                Dịch vụ cung cấp (Chọn ít nhất 1) <span className="required">*</span>
              </h3>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '12px' }}>
                {categoriesList.map((cat) => (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleCategoryToggle(cat.id)}
                    style={{
                      padding: '12px',
                      borderRadius: '12px',
                      border: formData.categories.includes(cat.id) ? '2px solid var(--primary)' : '1px solid var(--border-color)',
                      backgroundColor: formData.categories.includes(cat.id) ? 'var(--primary-light)' : 'transparent',
                      color: formData.categories.includes(cat.id) ? 'var(--primary)' : 'var(--text-secondary)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '8px',
                      fontWeight: 500,
                      cursor: 'pointer',
                      transition: 'all 0.2s ease'
                    }}
                  >
                    {cat.label}
                    {formData.categories.includes(cat.id) && <Check size={16} />}
                  </button>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="btn btn-primary btn-block"
              disabled={loading}
              style={{ marginTop: '2rem' }}
            >
              {loading ? 'Đang xử lý...' : 'Đăng ký Provider'}
            </button>
          </form>
        )}

        <div className="auth-footer">
          <p>
            {t('auth.have_account')}{' '}
            <Link to="/login" className="auth-link">
              {t('auth.btn_login')}
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
