import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import {
  X, Briefcase, FileText, Send,
  MapPin, ShieldCheck, Info, RefreshCw,
  UploadCloud, Trash2, FileCheck
} from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { createContactRequest, uploadCandidateCV } from '../api/bookings';
import { useAuth } from '../context/AuthContext';
import { useAutoTranslate } from '../hooks/useAutoTranslate';

export default function JobApplicationModal({
  isOpen,
  onClose,
  service,
  onSuccess
}) {
  const { t } = useTranslation();
  const { user, isAuthenticated } = useAuth();
  const fileInputRef = useRef(null);

  const extra = service?.extra_attributes || {};
  const { tr } = useAutoTranslate(
    isOpen && service ? [service.title, extra.job_position, extra.salary_display] : [],
    [service?.provider_business_name]
  );
  const jobPosition = tr(extra.job_position || service?.title) || t('booking_modals.job_position_default', 'Vị trí tuyển dụng');
  const salaryDisplay = extra.salary_display ? tr(extra.salary_display) : (service?.price ? `${Number(service.price).toLocaleString('vi-VN')} ₫` : t('common.contact', 'Liên hệ'));
  const jobType = extra.job_type === 'remote' ? 'Remote' : (extra.job_type === 'part_time' ? 'Part-time' : 'Full-time');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [visaStatus, setVisaStatus] = useState('e_visa');
  const [cvUrl, setCvUrl] = useState('');
  const [uploadedFile, setUploadedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [expectedSalary, setExpectedSalary] = useState('');
  const [availableDate, setAvailableDate] = useState('');
  const [coverLetter, setCoverLetter] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (isOpen) {
      const profile = user?.foreigner_profile;
      setFullName(profile?.full_name || user?.username || '');
      setEmail(user?.email || '');
      setPhone(profile?.phone_number || '');
      setVisaStatus('e_visa');
      setCvUrl('');
      setUploadedFile(null);
      setUploading(false);
      setExpectedSalary('');
      setAvailableDate(new Date().toISOString().split('T')[0]);
      setCoverLetter('');
    }
  }, [isOpen, user]);

  if (!isOpen || !service) return null;

  const VISA_OPTIONS = [
    { value: 'e_visa', label: 'E-visa / Du lịch (Cần tài trợ Work Permit & TRC)' },
    { value: 'trc_valid', label: 'Đã có Thẻ tạm trú (TRC) còn hạn' },
    { value: 'work_permit_valid', label: 'Đã có Giấy phép lao động (Work Permit)' },
    { value: 'business_visa', label: 'Visa Doanh nghiệp / Công tác (DN1/DN2)' },
    { value: 'exempt', label: 'Miễn thị thực / Kết hôn với người Việt' },
    { value: 'vietnamese', label: 'Công dân Việt Nam' }
  ];

  const handleFileProcess = async (file) => {
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      toast.error('Dung lượng tệp vượt quá 10MB. Vui lòng chọn tệp nhỏ hơn.');
      return;
    }
    const ext = file.name.split('.').pop().toLowerCase();
    if (!['pdf', 'docx', 'doc'].includes(ext)) {
      toast.error('Chỉ chấp nhận tệp định dạng PDF (.pdf) hoặc Word (.docx, .doc).');
      return;
    }
    setUploading(true);
    try {
      const res = await uploadCandidateCV(file);
      if (res?.data) {
        setUploadedFile(res.data);
        setCvUrl(res.data.file_url);
        toast.success(`Đã tải lên tệp CV thành công: ${file.name}`);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể tải lên tệp CV.');
    } finally {
      setUploading(false);
    }
  };

  const handleDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(e.type === 'dragenter' || e.type === 'dragover');
  };

  const handleDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      handleFileProcess(e.dataTransfer.files[0]);
    }
  };

  const handleRemoveFile = () => {
    setUploadedFile(null);
    setCvUrl('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const formatFileSize = (bytes) => {
    if (!bytes) return '0 KB';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(2) + ' MB';
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để nộp hồ sơ ứng tuyển.');
      return;
    }
    if (!uploadedFile && !cvUrl.trim()) {
      toast.error('Vui lòng tải lên tệp CV (PDF/Word) hoặc dán liên kết hồ sơ của bạn.');
      return;
    }
    if (!availableDate) {
      toast.error('Vui lòng chọn ngày sớm nhất bạn có thể bắt đầu làm việc.');
      return;
    }

    setSubmitting(true);
    try {
      const matchedVisa = VISA_OPTIONS.find((v) => v.value === visaStatus);
      const visaLabel = matchedVisa ? matchedVisa.label : visaStatus;
      const fullCvPath = uploadedFile?.file_url
        ? (uploadedFile.file_url.startsWith('http') ? uploadedFile.file_url : `${window.location.origin}${uploadedFile.file_url}`)
        : cvUrl.trim();

      const structuredMessage = [
        `[HỒ SƠ ỨNG TUYỂN VIỆC LÀM / JOB APPLICATION]`,
        `• Vị trí ứng tuyển: ${jobPosition}`,
        `• Ứng viên: ${fullName.trim()} (${email.trim()})`,
        `• SĐT: ${phone.trim() || 'Chưa cung cấp'}`,
        `• Tình trạng Visa / Giấy phép: ${visaLabel}`,
        `• Mức lương kỳ vọng: ${expectedSalary.trim() || 'Theo thỏa thuận'}`,
        `• Ngày có thể nhận việc: ${availableDate}`,
        uploadedFile ? `• Tệp CV ứng viên: ${uploadedFile.file_name} (${formatFileSize(uploadedFile.file_size)})` : null,
        `• Đường dẫn CV / Hồ sơ: ${fullCvPath}`,
        `\n[THƯ TỰ GIỚI THIỆU / COVER LETTER]:`,
        coverLetter.trim() || 'Ứng viên chưa đính kèm thư giới thiệu.'
      ].filter(Boolean).join('\n');

      const res = await createContactRequest({
        service_id: service.id,
        request_type: 'job_application',
        phone: phone.trim(),
        email: email.trim(),
        move_in_date: availableDate,
        message: structuredMessage
      });
      toast.success(res?.message || 'Nộp hồ sơ ứng tuyển thành công! Nhà tuyển dụng sẽ sớm liên hệ.');
      onClose();
      if (onSuccess) onSuccess(res?.data || res);
    } catch (err) {
      toast.error(err?.response?.data?.message || err?.message || 'Không thể gửi hồ sơ ứng tuyển.');
    } finally {
      setSubmitting(false);
    }
  };

  return createPortal(
    <div style={{
      position: 'fixed', inset: 0, zIndex: 9999,
      backgroundColor: 'rgba(15, 23, 42, 0.7)', backdropFilter: 'blur(5px)',
      display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px'
    }} onClick={onClose}>
      <div style={{
        backgroundColor: '#fff', borderRadius: '20px', width: '100%', maxWidth: '620px',
        maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)'
      }} onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div style={{
          padding: '16px 24px', borderBottom: '1px solid #f1f5f9',
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          background: 'linear-gradient(135deg, #fffbeb 0%, #fff7ed 100%)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px', height: '40px', borderRadius: '10px',
              background: '#d97706', color: '#fff',
              display: 'flex', alignItems: 'center', justifyContent: 'center'
            }}>
              <Briefcase size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: '#0f172a' }}>
                Nộp Hồ Sơ Ứng Tuyển Expat
              </h3>
              <p style={{ margin: 0, fontSize: '0.78rem', color: '#64748b' }}>
                {jobPosition} • {jobType}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '50%', width: '34px', height: '34px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#64748b' }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} style={{ overflowY: 'auto', padding: '20px 24px', display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {/* Tóm tắt công việc */}
          <div style={{
            padding: '12px 14px', borderRadius: '12px', background: '#fffbeb',
            border: '1px solid #fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center'
          }}>
            <div>
              <div style={{ fontSize: '0.74rem', color: '#92400e', fontWeight: 700 }}>{service.provider_business_name}</div>
              <div style={{ fontSize: '0.82rem', color: '#334155', display: 'flex', alignItems: 'center', gap: '6px', marginTop: '2px' }}>
                <MapPin size={14} color="#d97706" /> {extra.working_location || service.region_name || 'Việt Nam'}
                {extra.work_permit_sponsorship && (
                  <span style={{ color: '#059669', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '3px', marginLeft: '6px' }}>
                    <ShieldCheck size={14} /> Hỗ trợ Work Permit
                  </span>
                )}
              </div>
            </div>
            <strong style={{ fontSize: '1rem', color: '#d97706', fontWeight: 800 }}>{salaryDisplay}</strong>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Họ và tên ứng viên *
              </label>
              <input type="text" required value={fullName} onChange={(e) => setFullName(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Email liên hệ *
              </label>
              <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Số điện thoại
              </label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="+84..." style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }} />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Ngày có thể nhận việc *
              </label>
              <input type="date" required value={availableDate} onChange={(e) => setAvailableDate(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }} />
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.7fr', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Tình trạng Visa / Giấy phép lao động
              </label>
              <select value={visaStatus} onChange={(e) => setVisaStatus(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem', background: '#fff' }}>
                {VISA_OPTIONS.map((v) => <option key={v.value} value={v.value}>{v.label}</option>)}
              </select>
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
                Mức lương kỳ vọng
              </label>
              <input type="text" value={expectedSalary} onChange={(e) => setExpectedSalary(e.target.value)} placeholder="VD: 25tr / $1000" style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.88rem' }} />
            </div>
          </div>

          {/* Upload CV */}
          <div>
            <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
              Tải lên Tệp CV (.PDF, .DOCX, .DOC — Tối đa 10MB) *
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.doc,.docx"
              onChange={(e) => e.target.files?.[0] && handleFileProcess(e.target.files[0])}
              style={{ display: 'none' }}
            />
            {uploadedFile ? (
              <div style={{
                display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                padding: '10px 14px', borderRadius: '10px', background: '#ecfdf5', border: '1px solid #a7f3d0'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#065f46', fontSize: '0.85rem', fontWeight: 700 }}>
                  <FileCheck size={18} /> {uploadedFile.file_name} ({formatFileSize(uploadedFile.file_size)})
                </div>
                <button type="button" onClick={handleRemoveFile} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#dc2626' }}>
                  <Trash2 size={16} />
                </button>
              </div>
            ) : (
              <div
                onClick={() => fileInputRef.current?.click()}
                onDragEnter={handleDrag}
                onDragOver={handleDrag}
                onDragLeave={handleDrag}
                onDrop={handleDrop}
                style={{
                  padding: '16px', borderRadius: '12px', textAlign: 'center', cursor: 'pointer',
                  border: dragActive ? '2px dashed #d97706' : '2px dashed #cbd5e1',
                  background: dragActive ? '#fffbeb' : '#f8fafc'
                }}
              >
                {uploading ? (
                  <div style={{ fontSize: '0.85rem', color: '#d97706', fontWeight: 700 }}>
                    Đang tải tệp CV lên máy chủ...
                  </div>
                ) : (
                  <div>
                    <UploadCloud size={26} color="#d97706" style={{ margin: '0 auto 6px', display: 'block' }} />
                    <div style={{ fontSize: '0.84rem', fontWeight: 700, color: '#1e293b' }}>Nhấp chọn tệp CV hoặc kéo thả vào đây</div>
                    <div style={{ fontSize: '0.74rem', color: '#64748b' }}>Hỗ trợ .PDF, .DOCX, .DOC</div>
                  </div>
                )}
              </div>
            )}
            <input
              type="url"
              value={cvUrl}
              onChange={(e) => setCvUrl(e.target.value)}
              placeholder="Hoặc dán link CV / LinkedIn / Google Drive..."
              style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.8rem', marginTop: '8px' }}
            />
          </div>

          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.76rem', fontWeight: 700, color: '#334155', marginBottom: '4px' }}>
              <FileText size={14} color="#d97706" /> Thư tự giới thiệu (Cover Letter)
            </label>
            <textarea
              rows={3}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              placeholder="Tóm tắt kinh nghiệm, chứng chỉ..."
              style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '0.85rem' }}
            />
          </div>

          <div style={{ padding: '10px 12px', borderRadius: '10px', background: '#fffbeb', border: '1px solid #fde68a', fontSize: '0.76rem', color: '#92400e', display: 'flex', gap: '8px' }}>
            <Info size={16} style={{ flexShrink: 0, marginTop: '1px' }} />
            <span>Hồ sơ ứng tuyển sẽ được gửi trực tiếp tới nhà tuyển dụng <strong>{service.provider_business_name}</strong>.</span>
          </div>

          <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
            <button type="button" onClick={onClose} disabled={submitting} style={{ padding: '10px 18px', borderRadius: '10px', border: '1px solid #cbd5e1', background: '#f8fafc', fontWeight: 700, cursor: 'pointer', color: '#475569' }}>
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              style={{
                flex: 1, padding: '11px 20px', borderRadius: '10px', border: 'none',
                background: submitting ? '#94a3b8' : 'linear-gradient(135deg, #d97706, #b45309)',
                color: '#fff', fontWeight: 800, fontSize: '0.92rem', cursor: submitting ? 'not-allowed' : 'pointer',
                display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px'
              }}
            >
              {submitting ? <RefreshCw size={16} className="animate-spin" /> : <Send size={16} />}
              {submitting ? 'Đang nộp hồ sơ...' : 'Nộp hồ sơ ứng tuyển ngay'}
            </button>
          </div>
        </form>
      </div>
    </div>,
    document.body
  );
}
