import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Flame, Navigation, Search, Clock, DollarSign,
  ExternalLink, Crosshair, Layers, Utensils, Heart
} from 'lucide-react';
import { handbookAPI } from '../api/handbook';
import { getMediaUrl } from '../api/publicServices';
import { useAutoTranslate } from '../hooks/useAutoTranslate';
import { useWishlist } from '../context/WishlistContext';
import notify from '../utils/notify';

const GOOGLE_TILES = {
  roadmap: 'https://{s}.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}&scale=2',
  hybrid: 'https://{s}.google.com/vt/lyrs=y&hl=vi&gl=VN&x={x}&y={y}&z={z}&scale=2',
};

const CATEGORY_META = {
  all: { icon: '🔥', color: '#ea580c', key: 'food_map.cat_all', fallback: 'Tất cả' },
  street_food: { icon: '🍜', color: '#dc2626', key: 'food_map.cat_street_food', fallback: 'Ẩm thực đường phố' },
  local_specialty: { icon: '🥢', color: '#d97706', key: 'food_map.cat_local_specialty', fallback: 'Đặc sản bản địa' },
  hidden_cafe: { icon: '☕', color: '#7c3aed', key: 'food_map.cat_hidden_cafe', fallback: 'Hidden Cafe' },
  seafood: { icon: '🦞', color: '#0284c7', key: 'food_map.cat_seafood', fallback: 'Hải sản tươi sống' },
  night_market: { icon: '🌙', color: '#e11d48', key: 'food_map.cat_night_market', fallback: 'Chợ đêm & Ăn vặt' },
  vegan: { icon: '🌱', color: '#16a34a', key: 'food_map.cat_vegan', fallback: 'Chay & Healthy' },
};

function buildThermalPalette() {
  const palCanvas = document.createElement('canvas');
  palCanvas.width = 256;
  palCanvas.height = 1;
  const ctx = palCanvas.getContext('2d');
  const grad = ctx.createLinearGradient(0, 0, 256, 0);
  grad.addColorStop(0.12, 'rgba(6, 182, 212, 0.25)');
  grad.addColorStop(0.35, 'rgba(34, 197, 94, 0.52)');
  grad.addColorStop(0.6, 'rgba(250, 204, 21, 0.72)');
  grad.addColorStop(0.82, 'rgba(249, 115, 22, 0.86)');
  grad.addColorStop(1.0, 'rgba(220, 38, 38, 0.95)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 1);
  return ctx.getImageData(0, 0, 256, 1).data;
}

function calcDistanceKm(lat1, lon1, lat2, lon2) {
  const R = 6371;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export default function FoodMapPage() {
  const { t } = useTranslation();
  const { isFoodSpotSaved, toggleWishlist } = useWishlist();
  const [searchParams, setSearchParams] = useSearchParams();
  const activeCat = searchParams.get('cat') || 'all';

  const [spots, setSpots] = useState([]);
  const [cities, setCities] = useState([]);
  const [selectedCity, setSelectedCity] = useState('all');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(true);

  const [selectedSpotId, setSelectedSpotId] = useState(null);
  const [displayMode, setDisplayMode] = useState('both'); // 'both' | 'heat' | 'pins'
  const [tileMode, setTileMode] = useState('roadmap');
  const [userPos, setUserPos] = useState(null);

  const mapContainerRef = useRef(null);
  const mapRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersLayerRef = useRef(null);
  const heatCanvasRef = useRef(null);
  const paletteRef = useRef(null);

  const fetchSpots = async () => {
    try {
      setLoading(true);
      const res = await handbookAPI.getFoodSpots({
        cat: activeCat,
        city: selectedCity,
        search: searchInput.trim() || undefined,
      });
      const list = res?.results || [];
      setSpots(list);
      if (res?.cities?.length) setCities(res.cities);
    } catch {
      notify.error(t('food_map.load_error', 'Không thể tải dữ liệu Bản đồ nhiệt Ẩm thực.'));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSpots();
  }, [activeCat, selectedCity]);

  const sortedSpots = useMemo(() => {
    if (!userPos) return spots;
    return [...spots]
      .map((s) => ({
        ...s,
        distanceKm: calcDistanceKm(userPos.lat, userPos.lng, s.latitude, s.longitude),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [spots, userPos]);

  const translatableTexts = useMemo(() => {
    const arr = [];
    sortedSpots.forEach((s) => {
      if (s.specialty_dish) arr.push(s.specialty_dish);
      if (s.description) arr.push(s.description);
    });
    return arr;
  }, [sortedSpots]);

  const preserveNames = useMemo(
    () => sortedSpots.flatMap((s) => [s.name, s.city]).filter(Boolean),
    [sortedSpots]
  );

  const { tr } = useAutoTranslate(translatableTexts, preserveNames);

  // Initialize Leaflet Map + Canvas Heatmap overlay
  useEffect(() => {
    if (!mapContainerRef.current) return;
    if (mapRef.current) {
      mapRef.current.remove();
      mapRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      center: [16.0612, 108.2275],
      zoom: 13,
      maxZoom: 20,
    });

    tileLayerRef.current = L.tileLayer(GOOGLE_TILES[tileMode], {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      maxZoom: 20,
      attribution: '&copy; Google Maps',
    }).addTo(map);

    markersLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (!paletteRef.current) {
      paletteRef.current = buildThermalPalette();
    }

    return () => {
      if (mapRef.current) {
        mapRef.current.remove();
        mapRef.current = null;
      }
    };
  }, []);

  // Switch Roadmap / Hybrid
  useEffect(() => {
    if (!mapRef.current || !tileLayerRef.current) return;
    tileLayerRef.current.setUrl(GOOGLE_TILES[tileMode]);
  }, [tileMode]);

  // Draw Canvas Heatmap synced with Leaflet viewport
  const drawHeatmap = () => {
    const map = mapRef.current;
    const canvas = heatCanvasRef.current;
    if (!map || !canvas) return;

    const size = map.getSize();
    if (size.x <= 0 || size.y <= 0) return;
    canvas.width = size.x;
    canvas.height = size.y;

    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, size.x, size.y);

    if (displayMode === 'pins' || sortedSpots.length === 0) return;

    const zoom = map.getZoom();
    const radius = Math.max(42, Math.min(96, zoom * 5.4));

    // Offscreen alpha accumulation
    const alphaCanvas = document.createElement('canvas');
    alphaCanvas.width = size.x;
    alphaCanvas.height = size.y;
    const aCtx = alphaCanvas.getContext('2d');

    sortedSpots.forEach((spot) => {
      const pt = map.latLngToContainerPoint([spot.latitude, spot.longitude]);
      if (pt.x < -radius || pt.y < -radius || pt.x > size.x + radius || pt.y > size.y + radius) return;

      const intensity = Math.max(0.35, Math.min(1, (spot.heat_score || 80) / 100));
      const grad = aCtx.createRadialGradient(pt.x, pt.y, radius * 0.12, pt.x, pt.y, radius);
      grad.addColorStop(0, `rgba(0, 0, 0, ${0.78 * intensity})`);
      grad.addColorStop(0.55, `rgba(0, 0, 0, ${0.38 * intensity})`);
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      aCtx.fillStyle = grad;
      aCtx.beginPath();
      aCtx.arc(pt.x, pt.y, radius, 0, Math.PI * 2);
      aCtx.fill();
    });

    const imgData = aCtx.getImageData(0, 0, size.x, size.y);
    const pixels = imgData.data;
    const pal = paletteRef.current;

    for (let i = 0; i < pixels.length; i += 4) {
      const alpha = pixels[i + 3];
      if (alpha > 8 && pal) {
        const offset = alpha * 4;
        pixels[i] = pal[offset];
        pixels[i + 1] = pal[offset + 1];
        pixels[i + 2] = pal[offset + 2];
        pixels[i + 3] = pal[offset + 3];
      } else {
        pixels[i + 3] = 0;
      }
    }
    ctx.putImageData(imgData, 0, 0);
  };

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    drawHeatmap();
    const handler = () => drawHeatmap();
    map.on('move zoom resize moveend zoomend', handler);
    return () => {
      map.off('move zoom resize moveend zoomend', handler);
    };
  }, [sortedSpots, displayMode]);

  // Render Markers & Fit Bounds
  useEffect(() => {
    const map = mapRef.current;
    const group = markersLayerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (displayMode !== 'heat') {
      sortedSpots.forEach((spot) => {
        const meta = CATEGORY_META[spot.food_category] || CATEGORY_META.street_food;
        const isSelected = selectedSpotId === spot.id;

        const icon = L.divIcon({
          className: '',
          html: `
            <div style="
              display:inline-flex;align-items:center;gap:4px;
              padding:4px 9px;border-radius:999px;
              background:${isSelected ? '#0f172a' : '#ffffff'};
              color:${isSelected ? '#ffffff' : '#0f172a'};
              border:2px solid ${meta.color};
              box-shadow:0 4px 12px rgba(15,23,42,0.22);
              font-weight:800;font-size:12px;white-space:nowrap;
              transform:${isSelected ? 'scale(1.12)' : 'scale(1)'};
            ">
              <span>${meta.icon}</span>
              <span>${spot.heat_score}°</span>
            </div>
          `,
          iconSize: [68, 30],
          iconAnchor: [34, 15],
        });

        const marker = L.marker([spot.latitude, spot.longitude], { icon });
        marker.on('click', () => {
          setSelectedSpotId(spot.id);
        });
        marker.bindPopup(`
          <div style="min-width:220px;font-family:inherit;">
            <div style="font-weight:800;font-size:14px;color:#0f172a;margin-bottom:4px;">${spot.name}</div>
            <div style="font-size:12px;color:#ea580c;font-weight:700;margin-bottom:4px;">🔥 ${spot.heat_score}° • ${spot.price_range || ''}</div>
            <div style="font-size:12px;color:#475569;margin-bottom:8px;">${spot.address}</div>
            <a href="${spot.google_directions_url}" target="_blank" rel="noopener noreferrer"
              style="display:inline-block;padding:6px 12px;border-radius:7px;background:#0284c7;color:#fff;text-decoration:none;font-weight:700;font-size:12px;">
              🧭 Google Maps Directions
            </a>
          </div>
        `);
        marker.addTo(group);
      });
    }

    if (sortedSpots.length > 0 && !selectedSpotId) {
      const bounds = L.latLngBounds(sortedSpots.map((s) => [s.latitude, s.longitude]));
      map.fitBounds(bounds, { padding: [45, 45], maxZoom: 14 });
    }
  }, [sortedSpots, displayMode, selectedSpotId]);

  const handleFocusSpot = (spot) => {
    setSelectedSpotId(spot.id);
    if (mapRef.current) {
      mapRef.current.flyTo([spot.latitude, spot.longitude], 16, { duration: 0.8 });
    }
  };

  const handleOpenDirections = (spot) => {
    window.open(spot.google_directions_url, '_blank', 'noopener,noreferrer');
    handbookAPI.trackFoodSpotDirection(spot.id).catch(() => {});
  };

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      notify.error('Trình duyệt của bạn không hỗ trợ định vị GPS.');
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setUserPos(coords);
        if (mapRef.current) {
          mapRef.current.flyTo([coords.lat, coords.lng], 14, { duration: 0.9 });
        }
        notify.success(t('food_map.located_ok', 'Đã sắp xếp quán ăn gần vị trí của bạn nhất!'));
      },
      () => {
        notify.error(t('food_map.located_denied', 'Không thể lấy vị trí hiện tại. Vui lòng cấp quyền định vị.'));
      }
    );
  };

  return (
    <div style={{ minHeight: 'calc(100vh - 76px)', backgroundColor: 'var(--bg-body, #f8fafc)', paddingBottom: '32px' }}>
      {/* Top Filter Bar (TripC ?cat=all style) */}
      <div style={{
        backgroundColor: 'var(--bg-surface, #ffffff)',
        borderBottom: '1px solid var(--border-color, #e2e8f0)',
        padding: '18px 0',
      }}>
        <div className="container">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
            <div>
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '999px', backgroundColor: '#ffedd5', color: '#ea580c', fontSize: '0.76rem', fontWeight: 800, marginBottom: '6px' }}>
                <Flame size={14} /> {t('food_map.badge', 'VIETUAL FOOD HEATMAP')}
              </div>
              <h1 style={{ margin: 0, fontSize: 'clamp(1.35rem, 2.5vw, 1.85rem)', fontWeight: 800, color: 'var(--text-primary, #0f172a)' }}>
                {t('food_map.title', 'Bản đồ Nhiệt Địa điểm Ăn uống Bản địa')}
              </h1>
            </div>

            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  fetchSpots();
                }}
                style={{ position: 'relative', display: 'flex', alignItems: 'center' }}
              >
                <Search size={15} color="#64748b" style={{ position: 'absolute', left: '11px' }} />
                <input
                  type="text"
                  value={searchInput}
                  onChange={(e) => setSearchInput(e.target.value)}
                  placeholder={t('food_map.search_placeholder', 'Tìm Phở, Mì Quảng, Bánh mì...')}
                  style={{
                    padding: '9px 12px 9px 34px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.86rem',
                    minWidth: '220px',
                    backgroundColor: '#ffffff',
                  }}
                />
              </form>

              <select
                value={selectedCity}
                onChange={(e) => {
                  setSelectedSpotId(null);
                  setSelectedCity(e.target.value);
                }}
                style={{
                  padding: '9px 12px',
                  borderRadius: '10px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.86rem',
                  fontWeight: 600,
                  backgroundColor: '#ffffff',
                }}
              >
                <option value="all">{t('food_map.all_cities', 'Tất cả thành phố')}</option>
                {cities.map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>

              <button
                type="button"
                onClick={handleLocateMe}
                style={{
                  padding: '9px 14px',
                  borderRadius: '10px',
                  border: '1px solid #bae6fd',
                  backgroundColor: '#f0f9ff',
                  color: '#0284c7',
                  fontWeight: 700,
                  fontSize: '0.84rem',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                }}
              >
                <Crosshair size={15} /> {t('food_map.near_me', 'Gần tôi')}
              </button>
            </div>
          </div>

          {/* Category Pills (?cat=all) */}
          <div style={{ display: 'flex', gap: '8px', overflowX: 'auto', paddingBottom: '4px' }}>
            {Object.entries(CATEGORY_META).map(([catKey, meta]) => {
              const active = activeCat === catKey;
              return (
                <button
                  key={catKey}
                  type="button"
                  onClick={() => {
                    setSelectedSpotId(null);
                    setSearchParams({ cat: catKey });
                  }}
                  style={{
                    padding: '8px 15px',
                    borderRadius: '999px',
                    border: active ? `1.5px solid ${meta.color}` : '1px solid #e2e8f0',
                    backgroundColor: active ? meta.color : '#ffffff',
                    color: active ? '#ffffff' : '#334155',
                    fontWeight: 700,
                    fontSize: '0.84rem',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    whiteSpace: 'nowrap',
                    transition: 'all 0.18s ease',
                  }}
                >
                  <span>{meta.icon}</span>
                  <span>{t(meta.key, meta.fallback)}</span>
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Main Split View: List + Interactive Google Maps Heatmap */}
      <div className="container" style={{ marginTop: '20px' }}>
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))',
          gap: '20px',
          alignItems: 'start',
        }}>
          {/* Left Column: Curated Food Cards */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '14px',
            maxHeight: '720px',
            overflowY: 'auto',
            paddingRight: '4px',
          }}>
            {loading ? (
              <div style={{ padding: '40px', textAlign: 'center', backgroundColor: '#fff', borderRadius: '14px', color: '#64748b' }}>
                {t('common.loading', 'Đang tải...')}
              </div>
            ) : sortedSpots.length === 0 ? (
              <div style={{ padding: '40px', textAlign: 'center', backgroundColor: '#fff', borderRadius: '14px', color: '#64748b' }}>
                <Utensils size={28} style={{ marginBottom: '8px', opacity: 0.6 }} />
                <div>{t('food_map.empty', 'Chưa tìm thấy địa điểm ăn uống phù hợp.')}</div>
              </div>
            ) : (
              sortedSpots.map((spot) => {
                const isSelected = selectedSpotId === spot.id;
                const catMeta = CATEGORY_META[spot.food_category] || CATEGORY_META.street_food;
                const thumbSrc = spot.thumbnail ? getMediaUrl(spot.thumbnail) : 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?auto=format&fit=crop&w=600&q=80';

                return (
                  <div
                    key={spot.id}
                    onClick={() => handleFocusSpot(spot)}
                    style={{
                      backgroundColor: '#ffffff',
                      borderRadius: '16px',
                      border: isSelected ? '2px solid #0284c7' : '1px solid #e2e8f0',
                      padding: '14px',
                      display: 'flex',
                      gap: '14px',
                      cursor: 'pointer',
                      boxShadow: isSelected ? '0 10px 25px rgba(2, 132, 199, 0.14)' : '0 2px 8px rgba(15, 23, 42, 0.04)',
                      transition: 'all 0.2s ease',
                    }}
                  >
                    <div style={{ width: 112, height: 112, borderRadius: '12px', overflow: 'hidden', flexShrink: 0, position: 'relative' }}>
                      <img src={thumbSrc} alt={spot.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} loading="lazy" />
                      <span style={{
                        position: 'absolute', top: 6, left: 6,
                        padding: '2px 7px', borderRadius: '999px',
                        backgroundColor: 'rgba(15, 23, 42, 0.82)', color: '#fb923c',
                        fontSize: '0.72rem', fontWeight: 800,
                      }}>
                        🔥 {spot.heat_score}°
                      </span>
                    </div>

                    <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
                      <div>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '6px', marginBottom: '4px' }}>
                          <span style={{ fontSize: '0.73rem', fontWeight: 700, color: catMeta.color }}>
                            {catMeta.icon} {t(catMeta.key, catMeta.fallback)} • {spot.city}
                          </span>
                          {spot.distanceKm !== undefined && (
                            <span style={{ fontSize: '0.72rem', fontWeight: 700, color: '#0284c7' }}>
                              {spot.distanceKm.toFixed(1)} km
                            </span>
                          )}
                        </div>

                        <h3 style={{ margin: '0 0 4px', fontSize: '1rem', fontWeight: 800, color: '#0f172a' }}>
                          {spot.name}
                        </h3>

                        {spot.specialty_dish && (
                          <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#ea580c', marginBottom: '4px' }}>
                            ★ {tr(spot.specialty_dish)}
                          </div>
                        )}

                        <div style={{ fontSize: '0.78rem', color: '#64748b', display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '8px' }}>
                          {spot.price_range && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <DollarSign size={12} /> {spot.price_range}
                            </span>
                          )}
                          {spot.opening_hours && (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '3px' }}>
                              <Clock size={12} /> {spot.opening_hours}
                            </span>
                          )}
                        </div>
                      </div>

                      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            handleOpenDirections(spot);
                          }}
                          style={{
                            padding: '6px 12px',
                            borderRadius: '8px',
                            border: 'none',
                            backgroundColor: '#0284c7',
                            color: '#ffffff',
                            fontWeight: 700,
                            fontSize: '0.78rem',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                          }}
                        >
                          <Navigation size={13} /> {t('food_map.directions', 'Chỉ đường Google Maps')}
                        </button>

                        <a
                          href={spot.google_place_url}
                          target="_blank"
                          rel="noopener noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '8px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#f8fafc',
                            color: '#334155',
                            fontWeight: 600,
                            fontSize: '0.76rem',
                            textDecoration: 'none',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <ExternalLink size={12} /> Google Maps
                        </a>

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleWishlist('food_spot', spot.id);
                          }}
                          style={{
                            padding: '6px 10px',
                            borderRadius: '8px',
                            border: isFoodSpotSaved(spot.id) ? '1px solid #fecdd3' : '1px solid #cbd5e1',
                            backgroundColor: isFoodSpotSaved(spot.id) ? '#fff1f2' : '#ffffff',
                            color: isFoodSpotSaved(spot.id) ? '#e11d48' : '#475569',
                            fontWeight: 700,
                            fontSize: '0.76rem',
                            cursor: 'pointer',
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          <Heart size={13} color="#e11d48" fill={isFoodSpotSaved(spot.id) ? '#e11d48' : 'none'} />
                          {isFoodSpotSaved(spot.id) ? t('wishlist.saved_btn', 'Đã lưu') : t('wishlist.save_btn', 'Lưu')}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Right Column: Interactive Google Maps + Canvas Thermal Heatmap */}
          <div style={{
            position: 'sticky',
            top: '92px',
            backgroundColor: '#ffffff',
            borderRadius: '18px',
            border: '1px solid #e2e8f0',
            overflow: 'hidden',
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.08)',
          }}>
            {/* Map Controls Header */}
            <div style={{
              padding: '10px 14px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              backgroundColor: '#f8fafc',
            }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                {[
                  { id: 'both', label: `🔥+📍 ${t('food_map.mode_both', 'Kết hợp')}` },
                  { id: 'heat', label: `🔥 ${t('food_map.mode_heat', 'Bản đồ nhiệt')}` },
                  { id: 'pins', label: `📍 ${t('food_map.mode_pins', 'Ghim quán')}` },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setDisplayMode(m.id)}
                    style={{
                      padding: '5px 10px',
                      borderRadius: '7px',
                      border: displayMode === m.id ? '1px solid #0284c7' : '1px solid #cbd5e1',
                      backgroundColor: displayMode === m.id ? '#e0f2fe' : '#ffffff',
                      color: displayMode === m.id ? '#0369a1' : '#475569',
                      fontSize: '0.76rem',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {m.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={() => setTileMode((prev) => (prev === 'roadmap' ? 'hybrid' : 'roadmap'))}
                style={{
                  padding: '5px 10px',
                  borderRadius: '7px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                }}
              >
                <Layers size={13} /> {tileMode === 'roadmap' ? t('food_map.satellite', 'Vệ tinh') : t('food_map.roadmap', 'Bản đồ')}
              </button>
            </div>

            {/* Map + Canvas Overlay */}
            <div style={{ position: 'relative', width: '100%', height: '620px' }}>
              <div ref={mapContainerRef} style={{ width: '100%', height: '100%', zIndex: 1 }} />
              <canvas
                ref={heatCanvasRef}
                style={{
                  position: 'absolute',
                  top: 0,
                  left: 0,
                  width: '100%',
                  height: '100%',
                  pointerEvents: 'none',
                  zIndex: 400,
                }}
              />

              {/* Thermal Legend */}
              <div style={{
                position: 'absolute',
                bottom: 16,
                left: 14,
                zIndex: 500,
                backgroundColor: 'rgba(255, 255, 255, 0.94)',
                padding: '7px 12px',
                borderRadius: '10px',
                border: '1px solid #e2e8f0',
                boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                fontSize: '0.72rem',
                fontWeight: 700,
                color: '#334155',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
              }}>
                <span>{t('food_map.heat_low', 'Ấm')}</span>
                <div style={{
                  width: '90px',
                  height: '8px',
                  borderRadius: '999px',
                  background: 'linear-gradient(90deg, #06b6d4 0%, #22c55e 35%, #facc15 65%, #f97316 82%, #dc2626 100%)',
                }} />
                <span style={{ color: '#dc2626' }}>{t('food_map.heat_high', 'Rất Hot 🔥')}</span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
