import React, { useState, useEffect, useRef } from 'react';
import { Wallet, Plus, ChevronDown, ArrowUpRight, ArrowDownLeft, RefreshCw, DollarSign } from 'lucide-react';
import { getMyWalletBalance } from '../api/wallet';
import WalletDepositModal from './WalletDepositModal';

export default function WalletWidget({ user }) {
  const [walletData, setWalletData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [isOpen, setIsOpen] = useState(false);
  const [isDepositModalOpen, setIsDepositModalOpen] = useState(false);
  const dropdownRef = useRef(null);

  const fetchBalance = async () => {
    try {
      setLoading(true);
      const res = await getMyWalletBalance();
      if (res?.data) {
        setWalletData(res.data);
      }
    } catch (err) {
      console.warn('Không thể tải số dư ví:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchBalance();
  }, []);

  // Close dropdown when clicking outside
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const balanceVND = walletData ? Number(walletData.wallet_balance) : 0;
  const balanceUSD = walletData ? Number(walletData.wallet_balance_usd) : 0;
  const liveRate = walletData ? Number(walletData.live_usd_vnd_rate) : 25450;

  return (
    <div style={{ position: 'relative' }} ref={dropdownRef}>
      {/* Wallet Badge Trigger Button */}
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.45rem',
          padding: '0.45rem 0.8rem',
          background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.1) 0%, rgba(20, 184, 166, 0.1) 100%)',
          border: '1px solid rgba(37, 99, 235, 0.25)',
          borderRadius: '10px',
          cursor: 'pointer',
          color: 'var(--text-primary, #1e293b)',
          fontSize: '0.85rem',
          fontWeight: 700,
          transition: 'all 0.2s ease',
        }}
        title="Ví điện tử Vietual"
      >
        <div
          style={{
            width: '24px',
            height: '24px',
            borderRadius: '6px',
            background: 'var(--primary, #2563eb)',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Wallet size={14} />
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', lineHeight: 1.15 }}>
          <span style={{ color: 'var(--primary, #2563eb)', fontWeight: 800 }}>
            {balanceVND.toLocaleString('vi-VN')} ₫
          </span>
          <span style={{ fontSize: '0.68rem', color: 'var(--text-secondary, #64748b)' }}>
            ~${balanceUSD.toFixed(2)} USD
          </span>
        </div>
        <ChevronDown size={14} style={{ color: '#64748b', transform: isOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s' }} />
      </button>

      {/* Dropdown Menu */}
      {isOpen && (
        <div
          style={{
            position: 'absolute',
            top: 'calc(100% + 8px)',
            right: 0,
            width: '320px',
            background: 'var(--bg-surface, #ffffff)',
            borderRadius: '14px',
            boxShadow: '0 20px 35px -8px rgba(0, 0, 0, 0.2), 0 0 1px 1px rgba(0, 0, 0, 0.05)',
            border: '1px solid var(--border-color, #e2e8f0)',
            zIndex: 1000,
            overflow: 'hidden',
          }}
        >
          {/* Dropdown Header */}
          <div
            style={{
              padding: '1rem',
              background: 'linear-gradient(135deg, rgba(37, 99, 235, 0.08) 0%, rgba(20, 184, 166, 0.08) 100%)',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.35rem' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                Số dư Ví Vietual
              </span>
              <button
                type="button"
                onClick={fetchBalance}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '0.2rem' }}
                title="Làm mới số dư"
              >
                <RefreshCw size={13} className={loading ? 'spin' : ''} />
              </button>
            </div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--primary, #2563eb)' }}>
              {balanceVND.toLocaleString('vi-VN')} ₫
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.3rem', fontSize: '0.78rem', color: '#64748b', marginTop: '0.2rem' }}>
              <span>Tương đương:</span>
              <strong style={{ color: '#0f172a' }}>${balanceUSD.toFixed(2)} USD</strong>
              <span style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                (1 USD ≈ {liveRate.toLocaleString('vi-VN')} ₫)
              </span>
            </div>

            {/* Quick Top-up Button */}
            <button
              type="button"
              onClick={() => {
                setIsOpen(false);
                setIsDepositModalOpen(true);
              }}
              style={{
                marginTop: '0.75rem',
                width: '100%',
                padding: '0.55rem',
                background: 'var(--primary, #2563eb)',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: 700,
                fontSize: '0.85rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '0.4rem',
                boxShadow: '0 2px 4px rgba(37, 99, 235, 0.25)',
              }}
            >
              <Plus size={16} />
              <span>Nạp tiền vào Ví</span>
            </button>
          </div>

          {/* Recent Transactions List */}
          <div style={{ padding: '0.75rem 1rem' }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#64748b', marginBottom: '0.5rem', textTransform: 'uppercase' }}>
              Biến động gần đây
            </div>
            {walletData?.recent_transactions && walletData.recent_transactions.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {walletData.recent_transactions.map((tx) => {
                  const isPositive = Number(tx.amount) > 0;
                  return (
                    <div
                      key={tx.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.4rem 0',
                        borderBottom: '1px solid #f1f5f9',
                        fontSize: '0.8rem',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.4rem', overflow: 'hidden' }}>
                        <div
                          style={{
                            width: '24px',
                            height: '24px',
                            borderRadius: '50%',
                            background: isPositive ? '#dcfce7' : '#fee2e2',
                            color: isPositive ? '#16a34a' : '#dc2626',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0,
                          }}
                        >
                          {isPositive ? <ArrowDownLeft size={13} /> : <ArrowUpRight size={13} />}
                        </div>
                        <div style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: 600, color: '#1e293b' }}>{tx.tx_type_display}</div>
                          <div style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                            {new Date(tx.created_at).toLocaleDateString('vi-VN')}
                          </div>
                        </div>
                      </div>
                      <div
                        style={{
                          fontWeight: 700,
                          color: isPositive ? '#16a34a' : '#dc2626',
                          whiteSpace: 'nowrap',
                          marginLeft: '0.5rem',
                        }}
                      >
                        {isPositive ? '+' : ''}{Number(tx.amount).toLocaleString('vi-VN')} ₫
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div style={{ textAlign: 'center', padding: '0.75rem 0', color: '#94a3b8', fontSize: '0.78rem' }}>
                Chưa có giao dịch ví nào
              </div>
            )}
          </div>
        </div>
      )}

      {/* Deposit Modal */}
      <WalletDepositModal
        isOpen={isDepositModalOpen}
        onClose={() => setIsDepositModalOpen(false)}
        liveRate={liveRate}
        onSuccess={() => {
          fetchBalance();
        }}
      />
    </div>
  );
}
