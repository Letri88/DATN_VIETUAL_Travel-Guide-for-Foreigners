import React, { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Clock, Play, RefreshCw, CheckCircle2, Cpu, AlertCircle } from 'lucide-react';
import { toast } from 'sonner';
import { getAdminAutomationStatus, runAdminAutomationNow } from '../api/vouchers';

/**
 * Bảng giám sát & kích hoạt thủ công các tác vụ nền Celery Beat trên AdminDashboard.
 */
export default function AdminAutomationMonitor() {
  const { t } = useTranslation();
  const [statusData, setStatusData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [runningJob, setRunningJob] = useState(null);
  const [lastResult, setLastResult] = useState(null);

  const fetchStatus = async () => {
    setLoading(true);
    try {
      const res = await getAdminAutomationStatus();
      setStatusData(res?.data || null);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Không thể tải trạng thái tác vụ nền.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStatus();
  }, []);

  const handleRunNow = async (job = 'all') => {
    setRunningJob(job);
    try {
      const res = await runAdminAutomationNow(job);
      setLastResult(res);
      toast.success(t('automation.run_success', 'Đã chạy đồng bộ tác vụ nền thành công!'));
      fetchStatus();
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Chạy tác vụ nền thất bại.');
    } finally {
      setRunningJob(null);
    }
  };

  const metrics = statusData?.metrics || {};
  const jobs = statusData?.jobs || [];

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        borderRadius: '14px',
        border: '1px solid #e2e8f0',
        padding: '20px 22px',
        boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
      }}
    >
      {/* Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px',
        }}
      >
        <div>
          <h3
            style={{
              margin: 0,
              fontSize: '1.1rem',
              fontWeight: 800,
              color: '#0f172a',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <Cpu size={20} color="#0284c7" />
            {t('automation.title', 'Tự động hóa Tác vụ nền (Celery Beat)')}
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            {t(
              'automation.subtitle',
              'Lịch chạy định kỳ tự hủy đơn giữ chỗ quá hạn 15 phút, tự hoàn tất sau 2 ngày không khiếu nại và gửi nhắc nhở lịch trình/Visa.'
            )}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchStatus}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              backgroundColor: '#f8fafc',
              color: '#334155',
              fontSize: '0.82rem',
              fontWeight: 600,
              cursor: 'pointer',
            }}
          >
            <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Làm mới
          </button>
          <button
            type="button"
            disabled={Boolean(runningJob)}
            onClick={() => handleRunNow('all')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 15px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: runningJob ? '#94a3b8' : '#0284c7',
              color: '#ffffff',
              fontSize: '0.83rem',
              fontWeight: 700,
              cursor: runningJob ? 'not-allowed' : 'pointer',
            }}
          >
            <Play size={14} />
            {runningJob === 'all' ? 'Đang chạy...' : t('automation.run_all_btn', 'Chạy đồng bộ ngay')}
          </button>
        </div>
      </div>

      {/* Live Queue Metrics */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: '12px',
          marginBottom: '18px',
        }}
      >
        {[
          {
            label: 'Đơn đang giữ chỗ (15 phút)',
            value: metrics.pending_unpaid_total ?? 0,
            sub: `${metrics.overdue_15m_count ?? 0} đơn quá hạn chờ hủy`,
            color: '#ea580c',
            bg: '#fff7ed',
          },
          {
            label: 'Đơn chờ tự hoàn tất (2 ngày)',
            value: metrics.awaiting_2d_total ?? 0,
            sub: `${metrics.ready_auto_complete_count ?? 0} đơn đủ 48h sẵn sàng chốt`,
            color: '#059669',
            bg: '#ecfdf5',
          },
          {
            label: 'Tác vụ Celery Beat đăng ký',
            value: jobs.length,
            sub: `Múi giờ: ${statusData?.timezone || 'Asia/Ho_Chi_Minh'}`,
            color: '#0284c7',
            bg: '#f0f9ff',
          },
        ].map((card, idx) => (
          <div
            key={idx}
            style={{
              padding: '12px 14px',
              borderRadius: '10px',
              backgroundColor: card.bg,
              border: '1px solid #e2e8f0',
            }}
          >
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569' }}>{card.label}</div>
            <div style={{ fontSize: '1.5rem', fontWeight: 800, color: card.color, marginTop: '4px' }}>
              {card.value}
            </div>
            <div style={{ fontSize: '0.74rem', color: '#64748b', marginTop: '2px' }}>{card.sub}</div>
          </div>
        ))}
      </div>

      {/* Last Run Feedback */}
      {lastResult && (
        <div
          style={{
            marginBottom: '16px',
            padding: '10px 14px',
            borderRadius: '10px',
            backgroundColor: '#ecfdf5',
            border: '1px solid #a7f3d0',
            color: '#065f46',
            fontSize: '0.82rem',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
          }}
        >
          <CheckCircle2 size={16} color="#059669" />
          <span>
            <strong>Kết quả chạy gần nhất ({lastResult.job}):</strong>{' '}
            {JSON.stringify(lastResult.result)}
          </span>
        </div>
      )}

      {/* Scheduled Jobs List */}
      <div style={{ display: 'grid', gap: '8px' }}>
        {jobs.map((j) => (
          <div
            key={j.key}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '11px 14px',
              borderRadius: '10px',
              backgroundColor: '#f8fafc',
              border: '1px solid #e2e8f0',
            }}
          >
            <div>
              <div style={{ fontWeight: 700, color: '#0f172a', fontSize: '0.86rem' }}>{j.label}</div>
              <div style={{ fontSize: '0.75rem', color: '#64748b', fontFamily: 'monospace', marginTop: '2px' }}>
                {j.task}
              </div>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '4px 10px',
                  borderRadius: '999px',
                  backgroundColor: '#e0f2fe',
                  color: '#0369a1',
                  fontSize: '0.75rem',
                  fontWeight: 700,
                }}
              >
                <Clock size={12} /> {j.cadence}
              </span>
            </div>
          </div>
        ))}
        {!loading && jobs.length === 0 && (
          <div style={{ color: '#64748b', fontSize: '0.84rem', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <AlertCircle size={16} /> Chưa cấu hình tác vụ Celery Beat.
          </div>
        )}
      </div>
    </div>
  );
}
