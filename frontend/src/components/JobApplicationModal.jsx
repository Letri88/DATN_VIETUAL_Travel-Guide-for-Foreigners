import React, { useState, useEffect } from 'react';
import { 
  X, Briefcase, FileText, Send, CheckCircle2, 
  MapPin, DollarSign, Calendar, ShieldCheck, Info, RefreshCw, User, Phone, Mail, Link as LinkIcon
} from 'lucide-react';
import { toast } from 'sonner';
import { createContactRequest } from '../api/bookings';
import { useAuth } from '../context/AuthContext';

export default function JobApplicationModal({
  isOpen,
  onClose,
  service,
  onSuccess
}) {
  const { user, isAuthenticated } = useAuth();

  const extra = service?.extra_attributes || {};
  const jobPosition = extra.job_position || service?.title || 'Vị trí tuyển dụng';
  const salaryDisplay = extra.salary_display || (service?.price ? `${Number(service.price).toLocaleString('vi-VN')} ₫/tháng` : 'Thỏa thuận');
  const jobType = extra.job_type === 'remote' ? 'Làm từ xa (Remote)' : (extra.job_type === 'part_time' ? 'Bán thời gian (Part-time)' : 'Toàn thời gian (Full-time)');

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [visaStatus, setVisaStatus] = useState('e_visa');
  const [cvUrl, setCvUrl] = useState('');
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
      setExpectedSalary('');
      const today = new Date().toISOString().split('T')[0];
      setAvailableDate(today);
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

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!isAuthenticated) {
      toast.error('Vui lòng đăng nhập để nộp hồ sơ ứng tuyển.');
      return;
    }

    if (!cvUrl.trim()) {
      toast.error('Vui lòng dán liên kết CV (Google Drive, Dropbox, LinkedIn hoặc Portfolio).');
      return;
    }

    if (!availableDate) {
      toast.error('Vui lòng chọn ngày sớm nhất bạn có thể bắt đầu làm việc.');
      return;
    }

    setSubmitting(true);
    try {
      const matchedVisa = VISA_OPTIONS.find(v => v.value === visaStatus);
      const visaLabel = matchedVisa ? matchedVisa.label : visaStatus;

      const structuredMessage = [
        `[HỒ SƠ ỨNG TUYỂN VIỆC LÀM / JOB APPLICATION]`,
        `• Vị trí ứng tuyển: ${jobPosition}`,
        `• Ứng viên: ${fullName.trim()} (${email.trim()})`,
        `• SĐT / WhatsApp: ${phone.trim() || 'Chưa cung cấp'}`,
        `• Tình trạng Visa / Giấy phép: ${visaLabel}`,
        `• Mức lương kỳ vọng: ${expectedSalary.trim() || 'Theo thỏa thuận'}`,
        `• Ngày có thể nhận việc: ${availableDate}`,
        `• Liên kết CV / LinkedIn: ${cvUrl.trim()}`,
        `\n[THƯ TỰ GIỚI THIỆU / COVER LETTER]:`,
        coverLetter.trim() || 'Ứng viên chưa đính kèm thư giới thiệu.'
      ].join('\n');

      const payload = {
        service_id: service.id,
        request_type: 'job_application',
        phone: phone.trim(),
        email: email.trim(),
        move_in_date: availableDate,
        message: structuredMessage
      };

      const res = await createContactRequest(payload);
      toast.success(res?.message || 'Nộp hồ sơ ứng tuyển thành công! Nhà tuyển dụng sẽ sớm liên hệ phỏng vấn.');
      onClose();
      if (onSuccess) onSuccess(res?.data || res);
    } catch (err) {
      const msg = err?.response?.data?.message || err?.message || 'Không thể gửi hồ sơ ứng tuyển. Vui lòng thử lại.';
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 overflow-y-auto bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="relative bg-white rounded-2xl shadow-2xl max-w-xl w-full max-h-[92vh] flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200">
        {/* Header Modal */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 bg-gradient-to-r from-amber-50 via-orange-50 to-yellow-50">
          <div className="flex items-center gap-3">
            <div className="p-2.5 bg-amber-600 text-white rounded-xl shadow-md">
              <Briefcase className="w-6 h-6" />
            </div>
            <div>
              <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                Nộp Hồ Sơ Ứng Tuyển Expat
                <span className="px-2 py-0.5 text-xs font-semibold rounded-full bg-amber-100 text-amber-800 border border-amber-200">
                  {jobType}
                </span>
              </h3>
              <p className="text-xs text-gray-500 line-clamp-1">Vị trí: {jobPosition}</p>
            </div>
          </div>
          <button 
            onClick={onClose}
            className="p-2 text-gray-400 hover:text-gray-600 hover:bg-gray-100 rounded-full transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-4 flex-1">
          {/* Tóm tắt vị trí tuyển dụng */}
          <div className="p-4 bg-gradient-to-br from-gray-50 to-amber-50/40 rounded-xl border border-gray-200/80">
            <div className="flex items-start justify-between">
              <div>
                <span className="text-xs uppercase tracking-wider text-gray-400 font-semibold">Nhà tuyển dụng</span>
                <h4 className="font-bold text-gray-900 text-base mt-0.5">{service.provider_business_name}</h4>
                <div className="flex flex-wrap gap-2 mt-2">
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-white border border-gray-200 text-xs font-medium text-gray-700 rounded-lg shadow-sm">
                    <MapPin className="w-3.5 h-3.5 text-amber-600" /> {extra.working_location || service.region_name || 'Việt Nam'}
                  </span>
                  {extra.work_permit_sponsorship && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 bg-emerald-50 border border-emerald-200 text-xs font-bold text-emerald-800 rounded-lg shadow-sm">
                      <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" /> Hỗ trợ Work Permit & TRC
                    </span>
                  )}
                </div>
              </div>
              <div className="text-right">
                <span className="text-xs text-gray-400 block">Mức thu nhập</span>
                <span className="text-base font-extrabold text-amber-600 block">{salaryDisplay}</span>
              </div>
            </div>
          </div>

          {/* Thông tin ứng viên */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <User className="w-3.5 h-3.5 text-amber-600" /> Họ và tên ứng viên *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="vd: David Smith"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Mail className="w-3.5 h-3.5 text-amber-600" /> Email liên hệ *
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="expat.dev@gmail.com"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Phone className="w-3.5 h-3.5 text-amber-600" /> SĐT / WhatsApp *
              </label>
              <input
                type="text"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="+84 901 234 567"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <Calendar className="w-3.5 h-3.5 text-amber-600" /> Ngày sớm nhất có thể đi làm *
              </label>
              <input
                type="date"
                required
                value={availableDate}
                onChange={(e) => setAvailableDate(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              />
            </div>
          </div>

          {/* Tình trạng Visa & Mức lương mong muốn */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <ShieldCheck className="w-3.5 h-3.5 text-blue-600" /> Tình trạng Visa tại VN *
              </label>
              <select
                value={visaStatus}
                onChange={(e) => setVisaStatus(e.target.value)}
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm bg-white focus:ring-2 focus:ring-amber-500"
              >
                {VISA_OPTIONS.map(opt => (
                  <option key={opt.value} value={opt.value}>{opt.label}</option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1 flex items-center gap-1">
                <DollarSign className="w-3.5 h-3.5 text-emerald-600" /> Mức lương mong muốn
              </label>
              <input
                type="text"
                value={expectedSalary}
                onChange={(e) => setExpectedSalary(e.target.value)}
                placeholder="vd: 45.000.000 ₫ hoặc $2,000/tháng"
                className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
              />
            </div>
          </div>

          {/* Liên kết CV / Portfolio */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1 flex items-center gap-1">
              <LinkIcon className="w-3.5 h-3.5 text-amber-600" /> Liên kết CV / LinkedIn / Portfolio *
            </label>
            <input
              type="url"
              required
              value={cvUrl}
              onChange={(e) => setCvUrl(e.target.value)}
              placeholder="https://drive.google.com/... hoặc https://linkedin.com/in/..."
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
            />
            <p className="text-[11px] text-gray-500 mt-1">
              Khuyên dùng: Tải CV lên Google Drive (mở quyền xem công khai) hoặc dán link hồ sơ LinkedIn.
            </p>
          </div>

          {/* Thư giới thiệu / Cover letter */}
          <div>
            <label className="block text-xs font-semibold text-gray-700 uppercase tracking-wider mb-1 flex items-center gap-1">
              <FileText className="w-3.5 h-3.5 text-amber-600" /> Thư tự giới thiệu (Cover Letter)
            </label>
            <textarea
              rows={3}
              value={coverLetter}
              onChange={(e) => setCoverLetter(e.target.value)}
              placeholder="Tóm tắt ngắn gọn số năm kinh nghiệm, bằng cấp giảng dạy hoặc kỹ năng nổi bật..."
              className="w-full px-3.5 py-2.5 border border-gray-300 rounded-xl text-sm focus:ring-2 focus:ring-amber-500 focus:border-amber-500"
            />
          </div>

          {/* Cam kết bảo mật hồ sơ */}
          <div className="p-3 bg-amber-50/70 border border-amber-200 rounded-xl flex items-start gap-2.5">
            <Info className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <p className="text-xs text-amber-900 leading-relaxed">
              Hồ sơ ứng tuyển của bạn sẽ được gửi trực tiếp đến phòng nhân sự (HR) của <strong>{service.provider_business_name}</strong>. Nhà tuyển dụng sẽ nhận thông báo tức thì và liên hệ lại với bạn qua Email hoặc WhatsApp.
            </p>
          </div>

          {/* Submit Action Buttons */}
          <div className="pt-2 flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="px-5 py-2.5 text-sm font-semibold text-gray-600 hover:text-gray-800 hover:bg-gray-100 rounded-xl transition-colors"
            >
              Hủy bỏ
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-6 py-2.5 bg-amber-600 text-white rounded-xl text-sm font-bold shadow-lg shadow-amber-600/30 hover:bg-amber-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2 transition-all"
            >
              {submitting ? (
                <>
                  <RefreshCw className="w-4 h-4 animate-spin" />
                  Đang nộp hồ sơ...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Nộp hồ sơ ứng tuyển ngay
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

