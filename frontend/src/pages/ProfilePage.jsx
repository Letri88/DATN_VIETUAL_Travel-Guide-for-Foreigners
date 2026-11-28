import React, { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  User,
  Mail,
  Globe,
  Calendar,
  ShieldCheck,
  Save,
  RotateCcw,
  Loader2,
  LogOut,
  AlertTriangle
} from 'lucide-react';
import { toast } from 'sonner';
import { authAPI } from '../api/auth';
import { checkMyReminders } from '../api/bookings';
import { useAuth } from '../context/AuthContext';
import notify from '../utils/notify';

// Popular nationalities for convenience
const POPULAR_NATIONALITIES = [
  'United States',
  'United Kingdom',
  'Australia',
  'Canada',
  'France',
  'Germany',
  'Japan',
  'South Korea',
  'China',
  'Singapore',
  'Malaysia',
  'India',
  'Russia',
  'New Zealand',
  'Vietnam',
];

export default function ProfilePage() {
  const { t } = useTranslation();
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  // Loading & submission states
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Profile Form state (strictly minimized data)
  const [formData, setFormData] = useState({
    full_name: '',
    nationality: '',
    visa_expiry_date: '',
    preferred_language: 'vi',
  });

  // Track original server state for dirty check and reset
  const [originalData, setOriginalData] = useState(null);

  // Field validation errors
  const [errors, setErrors] = useState({});

  // Today string for date input min constraint (YYYY-MM-DD)
  const todayStr = new Date().toISOString().split('T')[0];

  // Fetch Foreigner Profile on mount
  useEffect(() => {
    let isMounted = true;
    const fetchProfile = async () => {
      try {
        setLoading(true);
        const data = await authAPI.getProfile();
        if (isMounted && data) {
          const profileState = {
            full_name: data.full_name || '',
            nationality: data.nationality || '',
            visa_expiry_date: data.visa_expiry_date || '',
            preferred_language: data.preferred_language || user?.preferred_language || 'vi',
          };
          setFormData(profileState);
          setOriginalData(profileState);
        }
      } catch (err) {
        console.error('Failed to load foreigner profile:', err);
        if (isMounted) {
          toast.error(t('profile.load_error', 'Không thể tải thông tin hồ sơ. Vui lòng thử lại.'));
        }
      } finally {
        if (isMounted) setLoading(false);
      }
    };

    fetchProfile();
    return () => {
      isMounted = false;
    };
  }, [user, t]);

  // Handle generic input changes
  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({
      ...prev,
      [name]: value,
    }));
    // Clear error for field upon edit
    if (errors[name]) {
      setErrors((prev) => {
        const next = { ...prev };
        delete next[name];
        return next;
      });
    }
  };

  // Client-side validation before submission
  const validateForm = () => {
    const newErrors = {};

    if (!formData.full_name || !formData.full_name.trim()) {
      newErrors.full_name = t('auth.crit_len', 'Họ và tên không được để trống.');
    }

    if (!formData.nationality || !formData.nationality.trim()) {
      newErrors.nationality = 'Vui lòng chọn hoặc nhập quốc tịch.';
    }

    // Visa expiry date must not be in the past
    if (formData.visa_expiry_date) {
      const selectedDate = new Date(formData.visa_expiry_date);
      const today = new Date(todayStr);
      if (selectedDate < today) {
        newErrors.visa_expiry_date = 'Ngày hết hạn thị thực không được là ngày trong quá khứ.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  // Form submission (PATCH /api/auth/profile/)
  const handleSubmit = async (e) => {
    e.preventDefault();

    if (!validateForm()) {
      toast.error('Vui lòng kiểm tra lại các trường thông tin có lỗi.');
      return;
    }

    setSaving(true);
    setErrors({});

    try {
      const payload = {
        full_name: formData.full_name.trim(),
        nationality: formData.nationality.trim(),
        visa_expiry_date: formData.visa_expiry_date || null,
      };

      const res = await authAPI.updateProfile(payload);
      const updatedData = res.data || res;

      const newProfileState = {
        full_name: updatedData.full_name || '',
        nationality: updatedData.nationality || '',
        visa_expiry_date: updatedData.visa_expiry_date || '',
        preferred_language: updatedData.preferred_language || formData.preferred_language,
      };

      setFormData(newProfileState);
      setOriginalData(newProfileState);
      notify.success(
        t('profile.success_msg', 'Cập nhật hồ sơ thành công!'),
        newProfileState.visa_expiry_date
          ? `Đã lưu thông tin cá nhân và theo dõi lịch nhắc hạn Visa (${newProfileState.visa_expiry_date}).`
          : 'Thông tin hồ sơ cá nhân của bạn đã được lưu an toàn.'
      );

      // Nếu người dùng có khai báo hạn Visa, kiểm tra nhắc nhở Chức năng #14 ngay lập tức
      if (newProfileState.visa_expiry_date) {
        try {
          const remRes = await checkMyReminders();
          const visaRem = (remRes?.unread_reminders || []).find((r) => r.type === 'visa_reminder');
          if (visaRem) {
            notify.reminder(visaRem);
          }
        } catch {
          // ignore
        }
      }
    } catch (err) {
      console.error('Update profile error:', err);
      const backendErrors = err.response?.data?.errors;
      if (backendErrors && typeof backendErrors === 'object') {
        const mappedErrors = {};
        Object.keys(backendErrors).forEach((key) => {
          const val = backendErrors[key];
          mappedErrors[key] = Array.isArray(val) ? val.join(' ') : String(val);
        });
        setErrors(mappedErrors);
        toast.error('Có lỗi xảy ra khi xác thực dữ liệu.');
      } else {
        const errorMsg = err.response?.data?.message || t('profile.error_msg', 'Cập nhật hồ sơ thất bại.');
        toast.error(errorMsg);
      }
    } finally {
      setSaving(false);
    }
  };

  // Reset form to last saved state
  const handleReset = () => {
    if (originalData) {
      setFormData(originalData);
      setErrors({});
      toast.info('Đã khôi phục dữ liệu ban đầu.');
    }
  };

  // Logout handler
  const handleLogout = () => {
    logout();
    navigate('/');
    toast.success('Đã đăng xuất khỏi tài khoản.');
  };

  // Check if form has unsaved changes
  const isDirty = originalData && (
    formData.full_name !== originalData.full_name ||
    formData.nationality !== originalData.nationality ||
    formData.visa_expiry_date !== originalData.visa_expiry_date
  );

  return (
    <div className="profile-page animate-fade-in">
      <div className="profile-container" style={{ maxWidth: '720px' }}>
        {/* Main Profile Card */}
        <div className="profile-card">
          {/* Header Summary */}
          <div className="profile-header-wrap">
            <div className="profile-user-info">
              <div className="profile-avatar-circle">
                {(formData.full_name || user?.username || user?.email || 'U').charAt(0).toUpperCase()}
              </div>
              <div className="profile-title-group">
                <h1>{formData.full_name || user?.username || 'Thành viên'}</h1>
                <div className="profile-badges">
                  <span className="badge-role">
                    <ShieldCheck size={14} />
                    {t('profile.role_foreigner', 'Thành viên Quốc tế (Foreigner)')}
                  </span>
                  <span className="badge-email">
                    <Mail size={14} />
                    {user?.email || 'Chưa liên kết email'}
                  </span>
                </div>
              </div>
            </div>

            <button
              onClick={handleLogout}
              type="button"
              className="btn btn-outline"
              style={{
                color: 'var(--accent-red)',
                borderColor: 'rgba(239, 68, 68, 0.3)',
                padding: '0.5rem 1rem',
                fontSize: '0.88rem',
              }}
              title="Đăng xuất"
            >
              <LogOut size={16} />
              <span>{t('nav.logout', 'Đăng xuất')}</span>
            </button>
          </div>

          {/* Loading Skeleton */}
          {loading ? (
            <div style={{ textAlign: 'center', padding: '4rem 1rem' }}>
              <Loader2 size={36} className="spinner" style={{ color: 'var(--primary)', margin: '0 auto 1rem' }} />
              <p style={{ color: 'var(--text-secondary)' }}>Đang tải thông tin hồ sơ...</p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} style={{ marginTop: '2rem' }}>
              {/* SINGLE BLOCK: Personal & Stay Information */}
              <div>
                <div className="profile-section-title">
                  <User size={20} className="section-icon" />
                  <span>{t('profile.section_personal', 'Thông tin cá nhân & Thị thực')}</span>
                </div>

                <div className="profile-grid-2">
                  {/* Full Name */}
                  <div className="form-group">
                    <label htmlFor="full_name">
                      {t('profile.full_name_label', 'Họ và tên đầy đủ')} <span className="required">*</span>
                    </label>
                    <div className="input-with-icon">
                      <User size={18} className="input-icon" />
                      <input
                        type="text"
                        id="full_name"
                        name="full_name"
                        value={formData.full_name}
                        onChange={handleChange}
                        placeholder={t('profile.full_name_placeholder', 'Ví dụ: Johnathan Smith')}
                        required
                      />
                    </div>
                    {errors.full_name && (
                      <div className="field-error-text">
                        <AlertTriangle size={14} />
                        <span>{errors.full_name}</span>
                      </div>
                    )}
                  </div>

                  {/* Nationality */}
                  <div className="form-group">
                    <label htmlFor="nationality">
                      {t('profile.nationality_label', 'Quốc tịch')} <span className="required">*</span>
                    </label>
                    <div className="input-with-icon">
                      <Globe size={18} className="input-icon" />
                      <input
                        type="text"
                        id="nationality"
                        name="nationality"
                        list="nationality-suggestions"
                        value={formData.nationality}
                        onChange={handleChange}
                        placeholder={t('profile.nationality_placeholder', 'Chọn hoặc nhập quốc tịch')}
                        required
                      />
                      <datalist id="nationality-suggestions">
                        {POPULAR_NATIONALITIES.map((nation) => (
                          <option key={nation} value={nation} />
                        ))}
                      </datalist>
                    </div>
                    {errors.nationality && (
                      <div className="field-error-text">
                        <AlertTriangle size={14} />
                        <span>{errors.nationality}</span>
                      </div>
                    )}
                  </div>
                </div>

                {/* Visa Expiry Date */}
                <div style={{ marginTop: '1.25rem' }}>
                  <div className="form-group" style={{ maxWidth: '400px' }}>
                    <label htmlFor="visa_expiry_date">
                      {t('profile.visa_expiry_label', 'Ngày hết hạn Thị thực / Visa')} <em>(Tùy chọn)</em>
                    </label>
                    <div className="input-with-icon">
                      <Calendar size={18} className="input-icon" />
                      <input
                        type="date"
                        id="visa_expiry_date"
                        name="visa_expiry_date"
                        min={todayStr}
                        value={formData.visa_expiry_date || ''}
                        onChange={handleChange}
                      />
                    </div>
                    <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                      {t('profile.visa_expiry_hint', 'Hệ thống sẽ nhắc nhở bạn trước khi thị thực hết hiệu lực.')}
                    </span>
                    {errors.visa_expiry_date && (
                      <div className="field-error-text">
                        <AlertTriangle size={14} />
                        <span>{errors.visa_expiry_date}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Form Action Buttons */}
              <div className="profile-actions" style={{ marginTop: '2.5rem' }}>
                <button
                  type="button"
                  onClick={handleReset}
                  disabled={!isDirty || saving}
                  className="btn btn-outline"
                  style={{
                    padding: '0.7rem 1.4rem',
                    fontSize: '0.92rem',
                    opacity: !isDirty ? 0.5 : 1,
                  }}
                >
                  <RotateCcw size={16} />
                  <span>{t('profile.btn_reset', 'Khôi phục')}</span>
                </button>

                <button
                  type="submit"
                  disabled={saving}
                  className="btn btn-primary"
                  style={{
                    padding: '0.7rem 2rem',
                    fontSize: '0.95rem',
                    fontWeight: 700,
                  }}
                >
                  {saving ? (
                    <>
                      <Loader2 size={18} className="spinner" />
                      <span>{t('profile.btn_saving', 'Đang lưu...')}</span>
                    </>
                  ) : (
                    <>
                      <Save size={18} />
                      <span>{t('profile.btn_save', 'Lưu thay đổi')}</span>
                    </>
                  )}
                </button>
              </div>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
