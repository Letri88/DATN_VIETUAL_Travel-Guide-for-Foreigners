import React, { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Compass } from 'lucide-react';

const GOOGLE_ROUTE_LAYERS = {
  roadmap: 'https://{s}.google.com/vt/lyrs=m&hl=vi&gl=VN&x={x}&y={y}&z={z}&scale=2',
  hybrid: 'https://{s}.google.com/vt/lyrs=y&hl=vi&gl=VN&x={x}&y={y}&z={z}&scale=2',
  terrain: 'https://{s}.google.com/vt/lyrs=p&hl=vi&gl=VN&x={x}&y={y}&z={z}&scale=2',
};

/**
 * Component Bản đồ lộ trình tương tác cho Tour du lịch (Vietual) - Nền Google Maps HD Retina
 * Hiển thị các điểm dừng theo ngày (Day 1, Day 2...) và đường nối lộ trình di chuyển.
 */
export default function TourRouteMap({ 
  itinerary = [], 
  height = '340px', 
  interactive = true,
  title,
  tr = (s) => s,
}) {
  const { t } = useTranslation();
  const resolvedTitle = title || t('service_detail.route_map_title', 'Bản đồ lộ trình chuyến đi (Google Maps Route)');
  const mapContainerRef = useRef(null);
  const mapInstanceRef = useRef(null);
  const tileLayerRef = useRef(null);
  const markersRef = useRef([]);
  const polylineRef = useRef(null);
  const [activeStopIndex, setActiveStopIndex] = useState(null);
  const [layerMode, setLayerMode] = useState('roadmap');

  // Lọc các điểm dừng có tọa độ hợp lệ [lat, lng] (hỗ trợ cả lat/lng lẫn latitude/longitude)
  const validStops = itinerary
    .map((item, index) => ({
      ...item,
      dayNum: item.day || index + 1,
      latNum: parseFloat(item.lat ?? item.latitude),
      lngNum: parseFloat(item.lng ?? item.longitude)
    }))
    .filter(item => !isNaN(item.latNum) && !isNaN(item.lngNum) && item.latNum !== 0 && item.lngNum !== 0);

  // Khởi tạo bản đồ Leaflet
  useEffect(() => {
    if (!mapContainerRef.current) return;

    // Nếu đã có instance cũ, dọn dẹp trước
    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    // Tọa độ mặc định trung tâm Việt Nam
    const defaultCenter = validStops.length > 0 
      ? [validStops[0].latNum, validStops[0].lngNum]
      : [16.0544, 108.2022]; // Đà Nẵng

    const map = L.map(mapContainerRef.current, {
      center: defaultCenter,
      zoom: validStops.length > 0 ? 13 : 6,
      zoomControl: interactive,
      scrollWheelZoom: interactive,
      dragging: interactive,
      maxZoom: 21,
    });

    // Lớp nền Google Maps Tiếng Việt chi tiết chuẩn Retina 2x
    tileLayerRef.current = L.tileLayer(GOOGLE_ROUTE_LAYERS[layerMode], {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      tileSize: 256,
      maxZoom: 21,
      maxNativeZoom: 20,
      attribution: '&copy; Google Maps',
    }).addTo(map);

    mapInstanceRef.current = map;

    let resizeObs = null;
    if (typeof ResizeObserver !== 'undefined' && mapContainerRef.current) {
      resizeObs = new ResizeObserver(() => {
        map.invalidateSize();
      });
      resizeObs.observe(mapContainerRef.current);
    }
    setTimeout(() => map.invalidateSize(), 100);

    return () => {
      if (resizeObs) resizeObs.disconnect();
      if (mapInstanceRef.current) {
        mapInstanceRef.current.remove();
        mapInstanceRef.current = null;
        tileLayerRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      tileLayerRef.current.remove();
    }
    tileLayerRef.current = L.tileLayer(GOOGLE_ROUTE_LAYERS[layerMode] || GOOGLE_ROUTE_LAYERS.roadmap, {
      subdomains: ['mt0', 'mt1', 'mt2', 'mt3'],
      tileSize: 256,
      maxZoom: 21,
      maxNativeZoom: 20,
      attribution: '&copy; Google Maps',
    }).addTo(map);
  }, [layerMode]);

  // Vẽ các Marker và Đường nối Polyline khi validStops thay đổi
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    // Xóa markers & polyline cũ
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    if (polylineRef.current) {
      polylineRef.current.remove();
      polylineRef.current = null;
    }

    if (validStops.length === 0) {
      map.setView([16.0544, 108.2022], 6);
      return;
    }

    const latLngs = [];

    validStops.forEach((stop, idx) => {
      const isFirst = idx === 0;
      const isLast = idx === validStops.length - 1 && validStops.length > 1;
      const pos = [stop.latNum, stop.lngNum];
      latLngs.push(pos);

      // Màu sắc theo chặng: Điểm xuất phát (xanh lá), chặng trung gian (xanh dương), điểm kết thúc (đỏ)
      const bgColor = isFirst ? '#10b981' : isLast ? '#ef4444' : '#2563eb';
      const badgeText = isFirst ? 'Bắt đầu' : isLast ? 'Kết thúc' : `Ngày ${stop.dayNum}`;

      // Custom HTML Marker Icon
      const customIcon = L.divIcon({
        className: 'tour-stop-marker',
        html: `
          <div style="display: flex; flex-direction: column; align-items: center; transform: translate(-50%, -100%);">
            <div style="background-color: ${bgColor}; color: #ffffff; font-weight: 700; font-size: 11px; padding: 2px 7px; border-radius: 8px; box-shadow: 0 3px 8px rgba(0,0,0,0.25); white-space: nowrap; margin-bottom: 2px; border: 1.5px solid #ffffff; display: flex; align-items: center; gap: 3px;">
              <span>${idx + 1}.</span> <span>${stop.location_name || stop.title || badgeText}</span>
            </div>
            <div style="width: 14px; height: 14px; background-color: ${bgColor}; border: 2.5px solid #ffffff; border-radius: 50%; box-shadow: 0 2px 6px rgba(0,0,0,0.35);"></div>
          </div>
        `,
        iconSize: [0, 0]
      });

      const marker = L.marker(pos, { icon: customIcon }).addTo(map);

      // Popup thông tin chi tiết khi click marker
      const popupContent = `
        <div style="font-family: system-ui, sans-serif; padding: 6px 2px; min-width: 180px;">
          <div style="font-size: 11px; font-weight: 700; color: ${bgColor}; text-transform: uppercase; margin-bottom: 2px;">
            Ngày ${stop.dayNum} - Điểm dừng ${idx + 1}
          </div>
          <div style="font-size: 13px; font-weight: 700; color: #0f172a; margin-bottom: 4px;">
            ${stop.location_name || stop.title || 'Điểm trải nghiệm'}
          </div>
          ${stop.title ? `<div style="font-size: 12px; color: #334155; margin-bottom: 4px;"><strong>Chặng:</strong> ${stop.title}</div>` : ''}
          ${stop.description ? `<div style="font-size: 11px; color: #64748b; line-height: 1.4;">${stop.description}</div>` : ''}
        </div>
      `;

      marker.bindPopup(popupContent);
      marker.on('click', () => setActiveStopIndex(idx));
      markersRef.current.push(marker);
    });

    // Vẽ đường nối giữa các điểm lộ trình (Route line)
    if (latLngs.length > 1) {
      polylineRef.current = L.polyline(latLngs, {
        color: '#2563eb',
        weight: 4,
        opacity: 0.85,
        dashArray: '8, 8',
        lineCap: 'round',
        lineJoin: 'round'
      }).addTo(map);
    }

    // Tự động căn chỉnh bản đồ vừa vặn tất cả các điểm dừng
    if (latLngs.length === 1) {
      map.setView(latLngs[0], 15);
    } else if (latLngs.length > 1) {
      const bounds = L.latLngBounds(latLngs);
      map.fitBounds(bounds, { padding: [48, 48], maxZoom: 16 });
    }
  }, [validStops.length, JSON.stringify(validStops.map(s => [s.latNum, s.lngNum]))]);

  // Click vào thanh lộ trình để bay đến điểm đó trên bản đồ (zoom sâu mức 16 hiện rõ tên phố & khách sạn)
  const handleFocusStop = (index) => {
    setActiveStopIndex(index);
    const stop = validStops[index];
    if (stop && mapInstanceRef.current) {
      mapInstanceRef.current.flyTo([stop.latNum, stop.lngNum], 16, { duration: 1.1 });
      if (markersRef.current[index]) {
        markersRef.current[index].openPopup();
      }
    }
  };

  return (
    <div style={{
      border: '1px solid #dbeafe',
      borderRadius: '14px',
      overflow: 'hidden',
      backgroundColor: '#ffffff',
      boxShadow: '0 4px 16px -2px rgba(37, 99, 235, 0.08)'
    }}>
      {/* Map Header & Breadcrumb Ribbon */}
      <div style={{
        padding: '12px 16px',
        backgroundColor: '#f8fafc',
        borderBottom: '1px solid #e2e8f0',
        display: 'flex',
        flexDirection: 'column',
        gap: '8px'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Compass size={17} className="text-blue-600" />
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e293b' }}>
              {resolvedTitle}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <div style={{ display: 'inline-flex', gap: '4px' }}>
              {[
                { key: 'roadmap', label: '🗺️ Bản đồ' },
                { key: 'hybrid', label: '🛰️ Vệ tinh' },
                { key: 'terrain', label: '⛰️ Địa hình' },
              ].map((m) => {
                const active = layerMode === m.key;
                return (
                  <button
                    key={m.key}
                    type="button"
                    onClick={() => setLayerMode(m.key)}
                    style={{
                      padding: '3px 8px',
                      borderRadius: '6px',
                      border: active ? '1.5px solid #1d4ed8' : '1px solid #cbd5e1',
                      backgroundColor: active ? '#2563eb' : '#ffffff',
                      color: active ? '#ffffff' : '#475569',
                      fontSize: '10.8px',
                      fontWeight: 700,
                      cursor: 'pointer',
                    }}
                  >
                    {m.label}
                  </button>
                );
              })}
            </div>
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>
              {validStops.length > 0
                ? `${validStops.length} ${t('service_detail.route_stops', 'điểm ghim lộ trình')}`
                : t('service_detail.no_coordinates', 'Chưa ghim tọa độ')}
            </span>
          </div>
        </div>

        {/* Thanh lộ trình nối các điểm (Visual Route Trail) */}
        {validStops.length > 0 && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '6px',
            overflowX: 'auto',
            paddingBottom: '2px'
          }}>
            {validStops.map((stop, idx) => {
              const isActive = activeStopIndex === idx;
              const isFirst = idx === 0;
              const isLast = idx === validStops.length - 1 && validStops.length > 1;
              const badgeBg = isFirst ? '#10b981' : isLast ? '#ef4444' : '#2563eb';

              return (
                <React.Fragment key={idx}>
                  <button
                    type="button"
                    onClick={() => handleFocusStop(idx)}
                    title={`Xem ngày ${stop.dayNum}: ${stop.location_name || stop.title}`}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px',
                      padding: '4px 10px',
                      borderRadius: '8px',
                      border: isActive ? `2px solid ${badgeBg}` : '1px solid #cbd5e1',
                      backgroundColor: isActive ? '#eff6ff' : '#ffffff',
                      color: '#0f172a',
                      fontSize: '11px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      transition: 'all 0.15s'
                    }}
                  >
                    <span style={{
                      backgroundColor: badgeBg,
                      color: '#fff',
                      borderRadius: '50%',
                      width: '16px',
                      height: '16px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontSize: '10px'
                    }}>
                      {idx + 1}
                    </span>
                    <span>{tr(stop.location_name || stop.title) || `${t('service_detail.day_prefix', 'Ngày')} ${stop.dayNum}`}</span>
                  </button>

                  {idx < validStops.length - 1 && (
                    <span style={{ color: '#94a3b8', fontSize: '12px', fontWeight: 'bold' }}>➔</span>
                  )}
                </React.Fragment>
              );
            })}
          </div>
        )}
      </div>

      {/* Map Container */}
      <div 
        ref={mapContainerRef} 
        style={{ 
          height: height, 
          width: '100%', 
          position: 'relative',
          backgroundColor: '#f1f5f9'
        }} 
      />

      {/* Note footer */}
      {validStops.length === 0 && (
        <div style={{ padding: '10px 14px', fontSize: '11px', color: '#94a3b8', textAlign: 'center', backgroundColor: '#fafbfc' }}>
          💡 Hãy chọn địa danh hoặc ghim tọa độ cho các ngày lịch trình để bản đồ tự động nối tuyến đường đi.
        </div>
      )}
    </div>
  );
}
