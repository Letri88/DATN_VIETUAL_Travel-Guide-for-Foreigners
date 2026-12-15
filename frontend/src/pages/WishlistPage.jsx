import React, { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import {
  Heart,
  MapPin,
  Trash2,
  ExternalLink,
  Compass,
  Utensils,
  ArrowRight,
  Clock,
} from 'lucide-react';
import { wishlistAPI } from '../api/wishlist';
import { useWishlist } from '../context/WishlistContext';
import { useAutoTranslate } from '../hooks/useAutoTranslate';
import { getMediaUrl } from '../api/publicServices';
import notify from '../utils/notify';

const FALLBACK_IMG = 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80';

export default function WishlistPage() {
  const { t } = useTranslation();
  const { refreshWishlistIds } = useWishlist();
  const [activeTab, setActiveTab] = useState('all');
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [removingId, setRemovingId] = useState(null);

  const loadWishlist = async (tab = activeTab) => {
    setLoading(true);
    try {
      const res = await wishlistAPI.getWishlist(tab);
      setItems(Array.isArray(res?.results) ? res.results : []);
    } catch {
      notify.error(t('wishlist.load_error', 'Không thể tải danh sách yêu thích.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadWishlist(activeTab);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab]);

  const translatableTexts = useMemo(
    () => items.flatMap((it) => [it.title, it.subtitle, it.address]).filter(Boolean),
    [items]
  );
  const preserveTerms = useMemo(
    () => items.map((it) => it.region_name).filter(Boolean),
    [items]
  );
  const { tr } = useAutoTranslate(translatableTexts, preserveTerms);

  const handleRemove = async (wishlistId) => {
    setRemovingId(wishlistId);
    try {
      await wishlistAPI.removeWishlistItem(wishlistId);
      setItems((prev) => prev.filter((it) => it.id !== wishlistId));
      await refreshWishlistIds();
      notify.info(t('wishlist.removed_toast', 'Đã bỏ khỏi Danh sách Yêu thích.'));
    } catch {
      notify.error(t('wishlist.toggle_error', 'Không thể cập nhật danh sách yêu thích.'));
    } finally {
      setRemovingId(null);
    }
  };

  const tabs = [
    { id: 'all', label: t('wishlist.tab_all', 'Tất cả') },
    { id: 'tour', label: t('hero.chip_tour', 'Tour du lịch') },
    { id: 'house', label: t('nav.services_house', 'Căn hộ & Nhà ở') },
    { id: 'vehicle', label: t('nav.services_vehicle', 'Thuê xe') },
    { id: 'sim', label: t('nav.services_sim', 'SIM / eSIM') },
    { id: 'food_spot', label: t('wishlist.tab_food', 'Ẩm thực (FoodMap)') },
  ];

  const getTypeBadge = (serviceType) => {
    const map = {
      tour: { label: t('hero.chip_tour', 'Tour du lịch'), bg: '#e0f2fe', color: '#0284c7' },
      house: { label: t('nav.services_house', 'Căn hộ & Nhà ở'), bg: '#f3e8ff', color: '#7c3aed' },
      vehicle: { label: t('nav.services_vehicle', 'Thuê xe'), bg: '#ffedd5', color: '#ea580c' },
      sim: { label: t('nav.services_sim', 'SIM / eSIM'), bg: '#d1fae5', color: '#059669' },
      job: { label: t('nav.services_job', 'Việc làm'), bg: '#fef3c7', color: '#d97706' },
      food_spot: { label: t('wishlist.tab_food', 'Ẩm thực'), bg: '#ffe4e6', color: '#e11d48' },
    };
    return map[serviceType] || { label: serviceType, bg: '#f1f5f9', color: '#475569' };
  };

  return (
    <div style={{ backgroundColor: 'var(--bg-main, #f8fafc)', minHeight: '82vh', padding: '36px 16px 72px' }}>
      <div style={{ maxWidth: '1120px', margin: '0 auto' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '14px', marginBottom: '22px' }}>
          <div>
            <div
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '4px 12px',
                borderRadius: '999px',
                backgroundColor: '#ffe4e6',
                color: '#e11d48',
                fontSize: '0.78rem',
                fontWeight: 800,
                marginBottom: '6px',
              }}
            >
              <Heart size={13} fill="#e11d48" /> {t('wishlist.badge', 'WISHLIST • ĐÃ LƯU')}
            </div>
            <h1 style={{ margin: 0, fontSize: '1.75rem', fontWeight: 800, color: 'var(--heading-color, #0f172a)' }}>
              {t('wishlist.page_title', 'Danh sách Yêu thích của tôi')}
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.9rem', color: 'var(--text-secondary, #64748b)' }}>
              {t('wishlist.page_subtitle', 'Xem lại nhanh các Tour, Căn hộ, Xe và Địa điểm ẩm thực bạn đã lưu.')}
            </p>
          </div>

          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <Link
              to="/services"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '10px',
                backgroundColor: '#0284c7',
                color: '#ffffff',
                textDecoration: 'none',
                fontSize: '0.85rem',
                fontWeight: 700,
              }}
            >
              <Compass size={15} /> {t('nav.services', 'Khám phá Dịch vụ')}
            </Link>
            <Link
              to="/food-map"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '9px 16px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                textDecoration: 'none',
                fontSize: '0.85rem',
                fontWeight: 700,
              }}
            >
              <Utensils size={15} color="#ea580c" /> {t('nav.food_map', 'Bản đồ Ẩm thực')}
            </Link>
          </div>
        </div>

        {/* Category Filter Tabs */}
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '24px' }}>
          {tabs.map((tab) => {
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveTab(tab.id)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '999px',
                  border: active ? '1.5px solid #e11d48' : '1px solid #cbd5e1',
                  backgroundColor: active ? '#fff1f2' : '#ffffff',
                  color: active ? '#be123c' : '#475569',
                  fontSize: '0.84rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {loading ? (
          <div style={{ textAlign: 'center', padding: '60px 20px', color: '#64748b' }}>
            {t('wishlist.loading', 'Đang tải danh sách yêu thích...')}
          </div>
        ) : items.length === 0 ? (
          <div
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '18px',
              border: '1px solid #e2e8f0',
              padding: '56px 24px',
              textAlign: 'center',
            }}
          >
            <Heart size={42} color="#fda4af" style={{ margin: '0 auto 12px' }} />
            <h3 style={{ margin: '0 0 6px', fontSize: '1.15rem', fontWeight: 800, color: '#0f172a' }}>
              {t('wishlist.empty_title', 'Chưa có mục yêu thích nào')}
            </h3>
            <p style={{ margin: '0 0 20px', fontSize: '0.9rem', color: '#64748b' }}>
              {t('wishlist.empty_desc', 'Hãy bấm biểu tượng trái tim trên Tour, Căn hộ, Xe hoặc quán ăn trên FoodMap để lưu lại xem sau.')}
            </p>
            <Link
              to="/services"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '10px 20px',
                borderRadius: '10px',
                backgroundColor: '#e11d48',
                color: '#ffffff',
                textDecoration: 'none',
                fontWeight: 700,
                fontSize: '0.88rem',
              }}
            >
              {t('wishlist.explore_now', 'Khám phá ngay')} <ArrowRight size={15} />
            </Link>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(290px, 1fr))', gap: '20px' }}>
            {items.map((item) => {
              const badge = getTypeBadge(item.service_type);
              const isFood = item.item_type === 'food_spot';
              const thumbUrl = getMediaUrl(item.thumbnail, FALLBACK_IMG);

              return (
                <div
                  key={item.id}
                  style={{
                    backgroundColor: '#ffffff',
                    borderRadius: '16px',
                    border: '1px solid #e2e8f0',
                    overflow: 'hidden',
                    display: 'flex',
                    flexDirection: 'column',
                    boxShadow: '0 4px 16px rgba(15, 23, 42, 0.04)',
                  }}
                >
                  <div style={{ position: 'relative', height: '175px', backgroundColor: '#f1f5f9' }}>
                    <img
                      src={thumbUrl}
                      alt={tr(item.title)}
                      onError={(e) => {
                        if (e.target.src !== FALLBACK_IMG) e.target.src = FALLBACK_IMG;
                      }}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                    <span
                      style={{
                        position: 'absolute',
                        top: '10px',
                        left: '10px',
                        padding: '3px 10px',
                        borderRadius: '999px',
                        backgroundColor: badge.bg,
                        color: badge.color,
                        fontSize: '0.72rem',
                        fontWeight: 800,
                      }}
                    >
                      {badge.label}
                    </span>

                    <button
                      type="button"
                      disabled={removingId === item.id}
                      onClick={() => handleRemove(item.id)}
                      title={t('wishlist.remove_btn', 'Bỏ lưu')}
                      style={{
                        position: 'absolute',
                        top: '10px',
                        right: '10px',
                        width: '34px',
                        height: '34px',
                        borderRadius: '50%',
                        border: 'none',
                        backgroundColor: 'rgba(255, 255, 255, 0.92)',
                        color: '#e11d48',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        boxShadow: '0 2px 8px rgba(15, 23, 42, 0.15)',
                      }}
                    >
                      <Trash2 size={15} />
                    </button>
                  </div>

                  <div style={{ padding: '16px', display: 'flex', flexDirection: 'column', gap: '8px', flex: 1 }}>
                    <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 800, color: '#0f172a', lineHeight: 1.35 }}>
                      {tr(item.title)}
                    </h3>

                    {item.subtitle && (
                      <div style={{ fontSize: '0.82rem', color: '#475569', fontWeight: 600 }}>
                        {isFood ? `🍜 ${tr(item.subtitle)}` : item.subtitle}
                      </div>
                    )}

                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', fontSize: '0.78rem', color: '#64748b' }}>
                      {item.region_name && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <MapPin size={13} color="#e11d48" /> {item.region_name}
                        </span>
                      )}
                      {isFood && item.opening_hours && (
                        <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <Clock size={13} color="#0284c7" /> {item.opening_hours}
                        </span>
                      )}
                    </div>

                    <div
                      style={{
                        marginTop: 'auto',
                        paddingTop: '12px',
                        borderTop: '1px solid #f1f5f9',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                      }}
                    >
                      <div style={{ fontSize: '0.96rem', fontWeight: 800, color: '#0284c7' }}>
                        {isFood
                          ? item.price_range || t('wishlist.food_spot_label', 'Quán địa phương')
                          : `${Number(item.price || 0).toLocaleString('vi-VN')} ₫`}
                      </div>

                      {isFood && item.google_maps_url ? (
                        <a
                          href={item.google_maps_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            backgroundColor: '#eff6ff',
                            color: '#1d4ed8',
                            textDecoration: 'none',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                          }}
                        >
                          Google Maps <ExternalLink size={13} />
                        </a>
                      ) : (
                        <Link
                          to={item.detail_url || '/services'}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '6px 12px',
                            borderRadius: '8px',
                            backgroundColor: '#0284c7',
                            color: '#ffffff',
                            textDecoration: 'none',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                          }}
                        >
                          {t('common.view', 'Xem')} <ArrowRight size={13} />
                        </Link>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
