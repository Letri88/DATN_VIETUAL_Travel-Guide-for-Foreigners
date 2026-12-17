import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Tag, CheckCircle2, X, Loader2, Sparkles } from 'lucide-react';
import { getAvailableVouchers, validateVoucher } from '../api/vouchers';

const formatVND = (val) =>
  new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(Number(val) || 0);

/**
 * Ô nhập & chọn nhanh mã giảm giá (Voucher) dùng chung cho Bước 1 đặt dịch vụ
 * (Tour, Căn hộ, Xe tự lái, SIM/eSIM).
 */
export default function VoucherApplyBox({
  serviceId,
  bookingType = 'tour',
  originalAmount = 0,
  appliedVoucher,
  onVoucherChange,
}) {
  const { t } = useTranslation();
  const [codeInput, setCodeInput] = useState(appliedVoucher?.code || '');
  const [available, setAvailable] = useState([]);
  const [checking, setChecking] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  useEffect(() => {
    let active = true;
    if (!serviceId) return;
    getAvailableVouchers({
      service_id: serviceId,
      booking_type: bookingType,
      amount: originalAmount,
    })
      .then((res) => {
        if (active) setAvailable(res?.data || []);
      })
      .catch(() => {
        if (active) setAvailable([]);
      });
    return () => {
      active = false;
    };
  }, [serviceId, bookingType, originalAmount]);

  // Nếu tổng tiền gốc thay đổi và đang áp mã, tự động re-validate
  useEffect(() => {
    if (!appliedVoucher?.code || originalAmount <= 0) return;
    let active = true;
    validateVoucher({
      code: appliedVoucher.code,
      service_id: serviceId,
      booking_type: bookingType,
      amount: originalAmount,
    })
      .then((res) => {
        if (!active) return;
        const d = res?.data;
        if (d) {
          onVoucherChange({
            code: d.voucher.code,
            title: d.voucher.title,
            discount_amount: d.discount_amount,
            final_amount: d.final_amount,
          });
          setErrorMsg('');
        }
      })
      .catch((err) => {
        if (!active) return;
        onVoucherChange(null);
        setErrorMsg(err?.response?.data?.message || '');
      });
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [originalAmount]);

  const handleApply = async (targetCode) => {
    const code = (targetCode ?? codeInput).trim().toUpperCase();
    if (!code) return;
    setCodeInput(code);
    setChecking(true);
    setErrorMsg('');
    try {
      const res = await validateVoucher({
        code,
        service_id: serviceId,
        booking_type: bookingType,
        amount: originalAmount,
      });
      const d = res?.data;
      if (d) {
        onVoucherChange({
          code: d.voucher.code,
          title: d.voucher.title,
          discount_amount: d.discount_amount,
          final_amount: d.final_amount,
        });
      }
    } catch (err) {
      onVoucherChange(null);
      setErrorMsg(
        err?.response?.data?.message ||
          t('vouchers.invalid_code', 'Mã giảm giá không hợp lệ hoặc không đủ điều kiện áp dụng.')
      );
    } finally {
      setChecking(false);
    }
  };

  const handleRemove = () => {
    setCodeInput('');
    setErrorMsg('');
    onVoucherChange(null);
  };

  return (
    <div
      style={{
        padding: '12px 14px',
        borderRadius: '10px',
        backgroundColor: '#f8fafc',
        border: '1px solid #e2e8f0',
        marginTop: '10px',
        marginBottom: '10px',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          marginBottom: '8px',
        }}
      >
        <span
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px',
            fontSize: '0.82rem',
            fontWeight: 700,
            color: '#0f172a',
          }}
        >
          <Tag size={14} color="#e11d48" />
          {t('vouchers.apply_label', 'Mã giảm giá / Voucher')}
        </span>
        {appliedVoucher && (
          <button
            type="button"
            onClick={handleRemove}
            style={{
              background: 'none',
              border: 'none',
              color: '#dc2626',
              fontSize: '0.76rem',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '3px',
            }}
          >
            <X size={13} /> {t('vouchers.remove', 'Bỏ mã')}
          </button>
        )}
      </div>

      {/* Input row */}
      <div style={{ display: 'flex', gap: '8px' }}>
        <input
          type="text"
          value={codeInput}
          onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
          placeholder={t('vouchers.input_placeholder', 'Nhập mã giảm giá (VD: WELCOME20)')}
          style={{
            flex: 1,
            padding: '8px 11px',
            borderRadius: '8px',
            border: '1px solid #cbd5e1',
            fontSize: '0.84rem',
            fontFamily: 'monospace',
            fontWeight: 700,
            textTransform: 'uppercase',
            backgroundColor: '#ffffff',
            outline: 'none',
          }}
        />
        <button
          type="button"
          disabled={checking || !codeInput.trim()}
          onClick={() => handleApply(codeInput)}
          style={{
            padding: '8px 14px',
            borderRadius: '8px',
            border: 'none',
            backgroundColor: checking || !codeInput.trim() ? '#94a3b8' : '#0f172a',
            color: '#ffffff',
            fontSize: '0.82rem',
            fontWeight: 700,
            cursor: checking || !codeInput.trim() ? 'not-allowed' : 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '5px',
            whiteSpace: 'nowrap',
          }}
        >
          {checking && <Loader2 size={14} className="animate-spin" />}
          {t('vouchers.apply_btn', 'Áp dụng')}
        </button>
      </div>

      {/* Quick available chips */}
      {available.length > 0 && !appliedVoucher && (
        <div style={{ marginTop: '8px', display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
          {available.slice(0, 4).map((v) => (
            <button
              key={v.id}
              type="button"
              onClick={() => handleApply(v.code)}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px',
                padding: '4px 9px',
                borderRadius: '999px',
                border: '1px dashed #fb7185',
                backgroundColor: '#fff1f2',
                color: '#be123c',
                fontSize: '0.73rem',
                fontWeight: 700,
                cursor: 'pointer',
              }}
              title={v.title}
            >
              <Sparkles size={11} />
              <span>{v.code}</span>
              <span style={{ color: '#64748b', fontWeight: 600 }}>
                ({v.discount_type === 'percent' ? `-${Number(v.discount_value)}%` : `-${formatVND(v.discount_value)}`})
              </span>
            </button>
          ))}
        </div>
      )}

      {/* Applied success banner */}
      {appliedVoucher && (
        <div
          style={{
            marginTop: '8px',
            padding: '8px 10px',
            borderRadius: '8px',
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            fontSize: '0.8rem',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '8px',
          }}
        >
          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: 700 }}>
            <CheckCircle2 size={15} color="#059669" />
            {appliedVoucher.code}
          </span>
          <strong style={{ color: '#059669' }}>-{formatVND(appliedVoucher.discount_amount)}</strong>
        </div>
      )}

      {errorMsg && (
        <div style={{ marginTop: '6px', fontSize: '0.77rem', color: '#dc2626', fontWeight: 600 }}>
          {errorMsg}
        </div>
      )}
    </div>
  );
}
