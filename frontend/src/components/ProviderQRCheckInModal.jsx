import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslation } from 'react-i18next';
import {
  QrCode,
  Camera,
  Upload,
  Keyboard,
  X,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Loader2,
  User,
  Calendar,
  Users,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { toast } from 'sonner';
import { providerQRCheckIn } from '../api/bookings';

const CAMERA_REGION_ID = 'vietual-provider-qr-camera-region';
const FILE_REGION_ID = 'vietual-provider-qr-file-region';

export default function ProviderQRCheckInModal({ isOpen, onClose, onCheckedIn }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState('camera'); // 'camera' | 'upload' | 'manual'
  const [manualText, setManualText] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraError, setCameraError] = useState('');
  const [result, setResult] = useState(null); // { kind: 'success'|'duplicate'|'error', message, booking? }

  const scannerRef = useRef(null);
  const processingRef = useRef(false);
  const fileInputRef = useRef(null);

  const stopCameraSafely = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    setCameraActive(false);
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
    } catch {
      // ignore stop errors when camera was not fully initialized
    }
    try {
      inst.clear();
    } catch {
      // ignore clear errors
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopCameraSafely();
      setResult(null);
      setCameraError('');
      setManualText('');
      processingRef.current = false;
      return;
    }
    return () => {
      stopCameraSafely();
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen || mode !== 'camera') {
      stopCameraSafely();
      return;
    }
    let cancelled = false;
    const startCamera = async () => {
      setCameraError('');
      try {
        await stopCameraSafely();
        if (cancelled) return;
        const { Html5Qrcode } = await import('html5-qrcode');
        if (cancelled) return;
        const scanner = new Html5Qrcode(CAMERA_REGION_ID);
        scannerRef.current = scanner;
        await scanner.start(
          { facingMode: 'environment' },
          { fps: 10, qrbox: { width: 220, height: 220 } },
          async (decodedText) => {
            if (processingRef.current) return;
            processingRef.current = true;
            await stopCameraSafely();
            await handleVerifyPayload(decodedText);
          },
          () => {
            // ignore per-frame decode misses
          }
        );
        if (!cancelled) {
          setCameraActive(true);
        }
      } catch (err) {
        if (!cancelled) {
          setCameraActive(false);
          setCameraError(
            err?.message ||
              t(
                'provider_qr.camera_unavailable',
                'Không thể mở camera trên thiết bị này. Bạn có thể chuyển sang tab "Tải ảnh QR" hoặc "Nhập mã QR".'
              )
          );
        }
      }
    };

    const timer = setTimeout(startCamera, 120);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopCameraSafely();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen, mode]);

  const handleVerifyPayload = async (qrPayload) => {
    const cleaned = (qrPayload || '').trim();
    if (!cleaned) {
      toast.error(t('provider_qr.empty_payload', 'Vui lòng nhập hoặc quét mã QR trước khi xác nhận.'));
      processingRef.current = false;
      return;
    }
    setSubmitting(true);
    setResult(null);
    try {
      const res = await providerQRCheckIn(cleaned);
      const data = res?.data || {};
      const already = Boolean(data.already_checked_in);
      setResult({
        kind: already ? 'duplicate' : 'success',
        message: data.message,
        booking: data.booking,
      });
      if (already) {
        toast.warning(data.message || t('provider_qr.already_checked_in', 'Vé này đã được Check-in trước đó.'));
      } else {
        toast.success(data.message || t('provider_qr.checkin_success', 'Check-in vé thành công!'));
        if (typeof onCheckedIn === 'function') {
          onCheckedIn(data.booking);
        }
      }
    } catch (err) {
      const msg =
        err?.response?.data?.message ||
        err?.message ||
        t('provider_qr.invalid_qr', 'Mã QR không hợp lệ hoặc không thể xác thực.');
      setResult({
        kind: 'error',
        message: msg,
        code: err?.response?.data?.code || 'ERROR',
      });
      toast.error(msg);
    } finally {
      setSubmitting(false);
      processingRef.current = false;
    }
  };

  const handleFileUpload = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setSubmitting(true);
    setResult(null);
    let fileScanner = null;
    try {
      const { Html5Qrcode } = await import('html5-qrcode');
      fileScanner = new Html5Qrcode(FILE_REGION_ID);
      const decodedText = await fileScanner.scanFile(file, false);
      try {
        fileScanner.clear();
      } catch {
        // ignore
      }
      await handleVerifyPayload(decodedText);
    } catch {
      setSubmitting(false);
      const msg = t(
        'provider_qr.image_decode_failed',
        'Không tìm thấy mã QR rõ nét trong ảnh này. Hãy cắt sát khung QR trên vé PDF hoặc dùng tab "Nhập mã QR".'
      );
      setResult({ kind: 'error', message: msg });
      toast.error(msg);
    } finally {
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    await handleVerifyPayload(manualText);
  };

  const handleScanAgain = () => {
    setResult(null);
    setManualText('');
    processingRef.current = false;
    if (mode === 'camera') {
      // trigger re-mount effect by briefly toggling
      setMode('manual');
      setTimeout(() => setMode('camera'), 40);
    }
  };

  if (!isOpen) return null;

  const formatVND = (val) =>
    new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(val) || 0);

  return createPortal(
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 9999,
        backgroundColor: 'rgba(15, 23, 42, 0.72)',
        backdropFilter: 'blur(4px)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '16px',
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: '540px',
          maxHeight: '92vh',
          overflowY: 'auto',
          backgroundColor: '#ffffff',
          borderRadius: '16px',
          boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
          border: '1px solid #e2e8f0',
        }}
      >
        {/* Header */}
        <div
          style={{
            padding: '18px 22px',
            backgroundColor: '#0f172a',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderTopLeftRadius: '16px',
            borderTopRightRadius: '16px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div
              style={{
                width: '38px',
                height: '38px',
                borderRadius: '10px',
                backgroundColor: 'rgba(56, 189, 248, 0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#38bdf8',
              }}
            >
              <QrCode size={22} />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                {t('provider_qr.modal_title', 'Quét mã QR Check-in Vé điện tử')}
              </h3>
              <p style={{ margin: '2px 0 0', fontSize: '0.78rem', color: '#94a3b8' }}>
                {t('provider_qr.modal_subtitle', 'Xác thực chữ ký HMAC-SHA256 chống giả mạo và đánh dấu khách đã đến')}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'rgba(255,255,255,0.1)',
              border: 'none',
              borderRadius: '8px',
              width: '32px',
              height: '32px',
              color: '#e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Mode Switch Tabs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(3, 1fr)',
            gap: '8px',
            padding: '14px 22px 0',
          }}
        >
          {[
            { id: 'camera', icon: Camera, label: t('provider_qr.tab_camera', 'Quét Camera') },
            { id: 'upload', icon: Upload, label: t('provider_qr.tab_upload', 'Tải ảnh QR') },
            { id: 'manual', icon: Keyboard, label: t('provider_qr.tab_manual', 'Nhập mã QR') },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = mode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setResult(null);
                  setMode(tab.id);
                }}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '6px',
                  padding: '9px 10px',
                  borderRadius: '10px',
                  border: active ? '1.5px solid #0284c7' : '1px solid #e2e8f0',
                  backgroundColor: active ? '#f0f9ff' : '#f8fafc',
                  color: active ? '#0369a1' : '#475569',
                  fontSize: '0.82rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                <Icon size={15} />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        {/* Body */}
        <div style={{ padding: '18px 22px 22px' }}>
          {/* Hidden region used by Html5Qrcode.scanFile */}
          <div id={FILE_REGION_ID} style={{ display: 'none' }} />

          {/* Mode 1: Camera */}
          {mode === 'camera' && !result && (
            <div>
              <div
                id={CAMERA_REGION_ID}
                style={{
                  width: '100%',
                  minHeight: '260px',
                  borderRadius: '12px',
                  overflow: 'hidden',
                  backgroundColor: '#0f172a',
                  border: '1px solid #cbd5e1',
                }}
              />
              {cameraError ? (
                <div
                  style={{
                    marginTop: '12px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    color: '#92400e',
                    fontSize: '0.82rem',
                    lineHeight: 1.5,
                  }}
                >
                  <strong>{t('provider_qr.camera_notice', 'Lưu ý camera')}:</strong> {cameraError}
                </div>
              ) : (
                <p
                  style={{
                    margin: '10px 0 0',
                    textAlign: 'center',
                    fontSize: '0.8rem',
                    color: '#64748b',
                  }}
                >
                  {cameraActive
                    ? t('provider_qr.camera_hint', 'Đưa mã QR trên vé PDF của khách vào chính giữa khung hình.')
                    : t('provider_qr.camera_starting', 'Đang khởi động camera...')}
                </p>
              )}
            </div>
          )}

          {/* Mode 2: Upload QR Image */}
          {mode === 'upload' && !result && (
            <div
              style={{
                border: '2px dashed #cbd5e1',
                borderRadius: '12px',
                padding: '28px 20px',
                textAlign: 'center',
                backgroundColor: '#f8fafc',
              }}
            >
              <Upload size={34} style={{ color: '#0284c7', margin: '0 auto 10px', display: 'block' }} />
              <div style={{ fontSize: '0.92rem', fontWeight: 700, color: '#0f172a', marginBottom: '6px' }}>
                {t('provider_qr.upload_title', 'Chọn ảnh chụp mã QR từ vé PDF')}
              </div>
              <p style={{ margin: '0 0 16px', fontSize: '0.8rem', color: '#64748b' }}>
                {t('provider_qr.upload_desc', 'Hỗ trợ PNG, JPG, WEBP. Phù hợp khi demo trên máy tính không có webcam.')}
              </p>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handleFileUpload}
                style={{ display: 'none' }}
              />
              <button
                type="button"
                disabled={submitting}
                onClick={() => fileInputRef.current?.click()}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  backgroundColor: '#0284c7',
                  color: '#ffffff',
                  fontSize: '0.86rem',
                  fontWeight: 700,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                }}
              >
                {submitting ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                {submitting
                  ? t('provider_qr.verifying', 'Đang xác thực...')
                  : t('provider_qr.choose_image', 'Chọn ảnh mã QR')}
              </button>
            </div>
          )}

          {/* Mode 3: Manual Input */}
          {mode === 'manual' && !result && (
            <form onSubmit={handleManualSubmit}>
              <label
                style={{
                  display: 'block',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  color: '#334155',
                  marginBottom: '6px',
                }}
              >
                {t('provider_qr.manual_label', 'Dán chuỗi mã QR đọc được từ vé PDF')}:
              </label>
              <textarea
                rows={3}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder="VIETUAL-ETICKET|ID:123|TYPE:tour|REF:VIETUAL BOOKING 123|SIG:A1B2C3D4E5F6"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.84rem',
                  fontFamily: 'monospace',
                  boxSizing: 'border-box',
                  outline: 'none',
                  resize: 'vertical',
                }}
              />
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '12px' }}>
                <button
                  type="submit"
                  disabled={submitting || !manualText.trim()}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 18px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: submitting || !manualText.trim() ? '#94a3b8' : '#059669',
                    color: '#ffffff',
                    fontSize: '0.86rem',
                    fontWeight: 700,
                    cursor: submitting || !manualText.trim() ? 'not-allowed' : 'pointer',
                  }}
                >
                  {submitting ? <Loader2 size={16} className="animate-spin" /> : <ShieldCheck size={16} />}
                  {submitting
                    ? t('provider_qr.verifying', 'Đang xác thực...')
                    : t('provider_qr.verify_and_checkin', 'Xác thực & Check-in')}
                </button>
              </div>
            </form>
          )}

          {/* Verification Result Card */}
          {result && (
            <div
              style={{
                borderRadius: '12px',
                padding: '18px',
                backgroundColor:
                  result.kind === 'success'
                    ? '#ecfdf5'
                    : result.kind === 'duplicate'
                    ? '#fffbeb'
                    : '#fef2f2',
                border:
                  result.kind === 'success'
                    ? '1.5px solid #34d399'
                    : result.kind === 'duplicate'
                    ? '1.5px solid #fbbf24'
                    : '1.5px solid #f87171',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                {result.kind === 'success' ? (
                  <CheckCircle2 size={28} color="#059669" style={{ flexShrink: 0 }} />
                ) : result.kind === 'duplicate' ? (
                  <AlertTriangle size={28} color="#d97706" style={{ flexShrink: 0 }} />
                ) : (
                  <XCircle size={28} color="#dc2626" style={{ flexShrink: 0 }} />
                )}
                <div style={{ flex: 1 }}>
                  <h4
                    style={{
                      margin: 0,
                      fontSize: '1rem',
                      fontWeight: 800,
                      color:
                        result.kind === 'success'
                          ? '#065f46'
                          : result.kind === 'duplicate'
                          ? '#92400e'
                          : '#991b1b',
                    }}
                  >
                    {result.kind === 'success'
                      ? t('provider_qr.result_valid_title', 'VÉ HỢP LỆ — CHECK-IN THÀNH CÔNG')
                      : result.kind === 'duplicate'
                      ? t('provider_qr.result_dup_title', 'VÉ ĐÃ ĐƯỢC CHECK-IN TRƯỚC ĐÓ')
                      : t('provider_qr.result_error_title', 'XÁC THỰC VÉ THẤT BẠI')}
                  </h4>
                  <p
                    style={{
                      margin: '4px 0 0',
                      fontSize: '0.84rem',
                      color:
                        result.kind === 'success'
                          ? '#047857'
                          : result.kind === 'duplicate'
                          ? '#b45309'
                          : '#b91c1c',
                    }}
                  >
                    {result.message}
                  </p>
                </div>
              </div>

              {result.booking && (
                <div
                  style={{
                    marginTop: '14px',
                    padding: '12px 14px',
                    borderRadius: '10px',
                    backgroundColor: '#ffffff',
                    border: '1px solid #e2e8f0',
                    display: 'grid',
                    gap: '7px',
                    fontSize: '0.83rem',
                    color: '#334155',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ color: '#64748b' }}>{t('provider_qr.order_code', 'Mã đơn')}:</span>
                    <strong style={{ color: '#0f172a' }}>#{result.booking.id}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ color: '#64748b' }}>{t('provider_qr.service', 'Dịch vụ')}:</span>
                    <strong style={{ color: '#0f172a', textAlign: 'right' }}>{result.booking.service_title}</strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <User size={13} /> {t('provider_qr.customer', 'Khách hàng')}:
                    </span>
                    <strong style={{ color: '#0f172a' }}>
                      {result.booking.customer_name} ({result.booking.customer_nationality})
                    </strong>
                  </div>
                  {result.booking.departure_display && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                      <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                        <Calendar size={13} /> {t('provider_qr.schedule', 'Lịch trình')}:
                      </span>
                      <strong>{result.booking.departure_display}</strong>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                      <Users size={13} /> {t('provider_qr.quantity', 'Số lượng')}:
                    </span>
                    <strong>
                      {result.booking.booking_type === 'tour'
                        ? `${result.booking.adult_quantity} NL, ${result.booking.child_quantity} TE`
                        : result.booking.quantity}
                    </strong>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
                    <span style={{ color: '#64748b' }}>{t('provider_qr.amount_paid', 'Đã thanh toán')}:</span>
                    <strong style={{ color: '#e11d48' }}>{formatVND(result.booking.total_amount)}</strong>
                  </div>
                  {result.booking.checked_in_at && (
                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: '8px',
                        paddingTop: '6px',
                        borderTop: '1px dashed #cbd5e1',
                      }}
                    >
                      <span style={{ color: '#64748b' }}>{t('provider_qr.checked_in_time', 'Giờ Check-in')}:</span>
                      <strong style={{ color: '#059669' }}>
                        {new Date(result.booking.checked_in_at).toLocaleString('vi-VN')}
                      </strong>
                    </div>
                  )}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '14px' }}>
                <button
                  type="button"
                  onClick={handleScanAgain}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#0f172a',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  <RefreshCw size={14} /> {t('provider_qr.scan_next', 'Quét vé tiếp theo')}
                </button>
                <button
                  type="button"
                  onClick={onClose}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#0f172a',
                    color: '#ffffff',
                    fontSize: '0.82rem',
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                >
                  {t('common.close', 'Đóng')}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body
  );
}
