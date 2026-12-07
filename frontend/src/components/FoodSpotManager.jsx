import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Flame, Plus, Edit3, Trash2, CheckCircle2, XCircle, Clock,
  Navigation, X, RefreshCw, AlertTriangle
} from 'lucide-react';
import { handbookAPI } from '../api/handbook';
import { getMediaUrl } from '../api/publicServices';
import LocationPickerInput from './LocationPickerInput';
import { useDialog } from '../context/DialogContext';
import notify from '../utils/notify';

const FOOD_CATS = [
  { value: 'street_food', label: '🍜 Ẩm thực đường phố' },
  { value: 'local_specialty', label: '🥢 Đặc sản bản địa' },
  { value: 'hidden_cafe', label: '☕ Cà phê ẩn mình' },
  { value: 'seafood', label: '🦞 Hải sản tươi sống' },
  { value: 'night_market', label: '🌙 Chợ đêm & Ăn vặt' },
  { value: 'vegan', label: '🌱 Chay & Healthy' },
];

export default function FoodSpotManager({ mode = 'provider' }) {
  const isAdmin = mode === 'admin';
  const dialog = useDialog();

  const [spots, setSpots] = useState([]);
  const [counts, setCounts] = useState({ all: 0, pending_review: 0, approved: 0, rejected: 0 });
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSpot, setEditingSpot] = useState(null);
  const [name, setName] = useState('');
  const [city, setCity] = useState('Đà Nẵng');
  const [foodCategory, setFoodCategory] = useState('street_food');
  const [specialtyDish, setSpecialtyDish] = useState('');
  const [description, setDescription] = useState('');
  const [address, setAddress] = useState('');
  const [latitude, setLatitude] = useState('16.0612');
  const [longitude, setLongitude] = useState('108.2275');
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [priceRange, setPriceRange] = useState('35.000đ - 85.000đ');
  const [openingHours, setOpeningHours] = useState('07:00 - 22:00');
  const [baseHeatScore, setBaseHeatScore] = useState('85');
  const [thumbFile, setThumbFile] = useState(null);
  const [saving, setSaving] = useState(false);

  const [moderateTarget, setModerateTarget] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const fetchSpots = async () => {
    try {
      setLoading(true);
      const params = statusFilter !== 'all' ? { approval_status: statusFilter } : {};
      const res = isAdmin
        ? await handbookAPI.getAdminFoodSpots(params)
        : await handbookAPI.getProviderFoodSpots(params);
      setSpots(res?.results || []);
      if (res?.counts) setCounts(res.counts);
    } catch (err) {
      notify.error(err?.response?.data?.message || 'Không thể tải danh sách địa điểm ăn uống.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSpots();
  }, [mode, statusFilter]);

  const openCreate = () => {
    setEditingSpot(null);
    setName('');
    setCity('Đà Nẵng');
    setFoodCategory('street_food');
    setSpecialtyDish('');
    setDescription('');
    setAddress('');
    setLatitude('16.0612');
    setLongitude('108.2275');
    setGoogleMapsUrl('');
    setPriceRange('35.000đ - 85.000đ');
    setOpeningHours('07:00 - 22:00');
    setBaseHeatScore('85');
    setThumbFile(null);
    setIsModalOpen(true);
  };

  const openEdit = (sp) => {
    setEditingSpot(sp);
    setName(sp.name || '');
    setCity(sp.city || 'Đà Nẵng');
    setFoodCategory(sp.food_category || 'street_food');
    setSpecialtyDish(sp.specialty_dish || '');
    setDescription(sp.description || '');
    setAddress(sp.address || '');
    setLatitude(String(sp.latitude ?? 16.0612));
    setLongitude(String(sp.longitude ?? 108.2275));
    setGoogleMapsUrl(sp.google_maps_url || '');
    setPriceRange(sp.price_range || '');
    setOpeningHours(sp.opening_hours || '');
    setBaseHeatScore(String(sp.base_heat_score ?? 85));
    setThumbFile(null);
    setIsModalOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    if (!address.trim() || isNaN(parseFloat(latitude)) || isNaN(parseFloat(longitude))) {
      notify.error('Vui lòng chọn vị trí tọa độ và địa chỉ hợp lệ trên Google Maps.');
      return;
    }
    try {
      setSaving(true);
      const fd = new FormData();
      fd.append('name', name.trim());
      fd.append('city', city.trim());
      fd.append('food_category', foodCategory);
      fd.append('specialty_dish', specialtyDish.trim());
      fd.append('description', description.trim());
      fd.append('address', address.trim());
      fd.append('latitude', String(parseFloat(latitude)));
      fd.append('longitude', String(parseFloat(longitude)));
      fd.append('google_maps_url', googleMapsUrl.trim());
      fd.append('price_range', priceRange.trim());
      fd.append('opening_hours', openingHours.trim());
      if (isAdmin) {
        fd.append('base_heat_score', String(parseInt(baseHeatScore, 10) || 85));
        fd.append('is_published', 'true');
      }
      if (thumbFile) fd.append('thumbnail', thumbFile);

      if (editingSpot) {
        const res = isAdmin
          ? await handbookAPI.updateAdminFoodSpot(editingSpot.id, fd)
          : await handbookAPI.updateProviderFoodSpot(editingSpot.id, fd);
        notify.success(res?.message || 'Đã cập nhật địa điểm ăn uống.');
      } else {
        const res = isAdmin
          ? await handbookAPI.createAdminFoodSpot(fd)
          : await handbookAPI.createProviderFoodSpot(fd);
        notify.success(res?.message || 'Đã lưu địa điểm ăn uống.');
      }
      setIsModalOpen(false);
      fetchSpots();
    } catch (err) {
      notify.error(err?.response?.data?.message || 'Không thể lưu địa điểm ăn uống.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (sp) => {
    const ok = await dialog.confirm({
      title: 'Xóa địa điểm ăn uống',
      message: `Xác nhận xóa "${sp.name}" khỏi Bản đồ nhiệt Ẩm thực?`,
      confirmText: 'Xóa',
      cancelText: 'Hủy',
      variant: 'danger',
    });
    if (!ok) return;
    try {
      if (isAdmin) await handbookAPI.deleteAdminFoodSpot(sp.id);
      else await handbookAPI.deleteProviderFoodSpot(sp.id);
      notify.success('Đã xóa địa điểm.');
      fetchSpots();
    } catch (_) {
      notify.error('Không thể xóa địa điểm.');
    }
  };

  const handleModerate = async (action) => {
    if (!moderateTarget) return;
    if (action === 'reject' && !rejectReason.trim()) {
      notify.error('Vui lòng nhập lý do từ chối.');
      return;
    }
    try {
      const res = await handbookAPI.moderateAdminFoodSpot(moderateTarget.id, {
        action,
        rejection_reason: rejectReason.trim(),
      });
      notify.success(res?.message || 'Đã kiểm duyệt địa điểm.');
      setModerateTarget(null);
      setRejectReason('');
      fetchSpots();
    } catch (err) {
      notify.error(err?.response?.data?.message || 'Không thể kiểm duyệt.');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{
        backgroundColor: '#ffffff', borderRadius: '14px', padding: '16px 20px',
        border: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px'
      }}>
        <div>
          <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Flame size={19} color="#ea580c" />
            {isAdmin ? 'Quản lý Địa điểm Bản đồ Nhiệt Ăn uống' : 'Đề xuất Quán ăn lên Bản đồ Nhiệt'}
          </h3>
          <p style={{ margin: '4px 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            Ghim tọa độ chính xác để khách quốc tế xem mật độ nhiệt và mở chỉ đường Google Maps trực tiếp.
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px' }}>
          <button type="button" onClick={fetchSpots} style={{ padding: '8px 13px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontWeight: 600, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <RefreshCw size={14} /> Làm mới
          </button>
          <button type="button" onClick={openCreate} style={{ padding: '8px 15px', borderRadius: '8px', border: 'none', background: '#ea580c', color: '#fff', cursor: 'pointer', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Plus size={15} /> Thêm địa điểm ăn uống
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
        {[
          { id: 'all', label: `Tất cả (${counts.all})` },
          { id: 'pending_review', label: `Chờ duyệt (${counts.pending_review})` },
          { id: 'approved', label: `Đã duyệt (${counts.approved})` },
          { id: 'rejected', label: `Từ chối (${counts.rejected})` },
        ].map((tItem) => (
          <button
            key={tItem.id}
            type="button"
            onClick={() => setStatusFilter(tItem.id)}
            style={{
              padding: '6px 12px', borderRadius: '8px', cursor: 'pointer', fontWeight: 700, fontSize: '0.8rem',
              border: statusFilter === tItem.id ? '1px solid #ea580c' : '1px solid #e2e8f0',
              backgroundColor: statusFilter === tItem.id ? '#ffedd5' : '#ffffff',
              color: statusFilter === tItem.id ? '#c2410c' : '#475569',
            }}
          >
            {tItem.label}
          </button>
        ))}
      </div>

      <div style={{ backgroundColor: '#fff', borderRadius: '14px', border: '1px solid #e2e8f0', overflowX: 'auto' }}>
        {loading ? (
          <div style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>Đang tải địa điểm...</div>
        ) : spots.length === 0 ? (
          <div style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>Chưa có địa điểm ăn uống nào.</div>
        ) : (
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.84rem' }}>
            <thead>
              <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                <th style={{ padding: '12px 14px' }}>Quán ăn / Đặc sản</th>
                <th style={{ padding: '12px 14px' }}>Thành phố</th>
                <th style={{ padding: '12px 14px' }}>Độ nhiệt</th>
                <th style={{ padding: '12px 14px' }}>Trạng thái</th>
                <th style={{ padding: '12px 14px', textAlign: 'right' }}>Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {spots.map((sp) => (
                <tr key={sp.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                  <td style={{ padding: '12px 14px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      {sp.thumbnail && (
                        <img src={getMediaUrl(sp.thumbnail)} alt={sp.name} style={{ width: 46, height: 46, borderRadius: '8px', objectFit: 'cover' }} />
                      )}
                      <div>
                        <div style={{ fontWeight: 700, color: '#0f172a' }}>{sp.name}</div>
                        <div style={{ fontSize: '0.76rem', color: '#ea580c', fontWeight: 600 }}>{sp.specialty_dish}</div>
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>{sp.address}</div>
                        {sp.approval_status === 'rejected' && sp.rejection_reason && (
                          <div style={{ color: '#dc2626', fontSize: '0.73rem' }}>
                            <AlertTriangle size={11} /> {sp.rejection_reason}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td style={{ padding: '12px 14px', fontWeight: 600 }}>{sp.city}</td>
                  <td style={{ padding: '12px 14px', fontWeight: 800, color: '#ea580c' }}>
                    🔥 {sp.heat_score}° ({sp.directions_clicks || 0} lượt chỉ đường)
                  </td>
                  <td style={{ padding: '12px 14px' }}>
                    <span style={{
                      padding: '3px 9px', borderRadius: '999px', fontSize: '0.74rem', fontWeight: 700,
                      backgroundColor: sp.approval_status === 'approved' ? '#dcfce7' : (sp.approval_status === 'rejected' ? '#fee2e2' : '#fef3c7'),
                      color: sp.approval_status === 'approved' ? '#15803d' : (sp.approval_status === 'rejected' ? '#dc2626' : '#b45309'),
                    }}>
                      {sp.approval_status_display}
                    </span>
                  </td>
                  <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                    <div style={{ display: 'inline-flex', gap: '6px' }}>
                      <a href={sp.google_directions_url} target="_blank" rel="noopener noreferrer" title="Chỉ đường Google Maps" style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #bae6fd', background: '#f0f9ff', color: '#0284c7', display: 'inline-flex' }}>
                        <Navigation size={14} />
                      </a>
                      {isAdmin && sp.approval_status === 'pending_review' && (
                        <button type="button" onClick={() => { setModerateTarget(sp); setRejectReason(''); }} style={{ padding: '5px 9px', borderRadius: '6px', border: '1px solid #bbf7d0', background: '#dcfce7', color: '#15803d', fontWeight: 700, fontSize: '0.75rem', cursor: 'pointer' }}>
                          Kiểm duyệt
                        </button>
                      )}
                      <button type="button" onClick={() => openEdit(sp)} style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>
                        <Edit3 size={14} />
                      </button>
                      <button type="button" onClick={() => handleDelete(sp)} style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', cursor: 'pointer' }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {/* Modal Add / Edit FoodSpot */}
      {isModalOpen && createPortal(
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 9999, padding: '16px' }}>
          <div style={{ backgroundColor: '#fff', borderRadius: '16px', width: '100%', maxWidth: '700px', maxHeight: '92vh', display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ padding: '16px 22px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 800 }}>
                {editingSpot ? 'Chỉnh sửa Địa điểm Ăn uống' : 'Thêm Địa điểm lên Bản đồ Nhiệt'}
              </h3>
              <button type="button" onClick={() => setIsModalOpen(false)} style={{ border: 'none', background: 'transparent', cursor: 'pointer' }}>
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSave} style={{ padding: '18px 22px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: '1.3fr 0.7fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Tên quán ăn / Địa điểm *</label>
                  <input type="text" required value={name} onChange={(e) => setName(e.target.value)} placeholder="VD: Mì Quảng Bà Mua" style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Thành phố *</label>
                  <input type="text" required value={city} onChange={(e) => setCity(e.target.value)} placeholder="Đà Nẵng, Hà Nội..." style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Phân loại *</label>
                  <select value={foodCategory} onChange={(e) => setFoodCategory(e.target.value)} style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1' }}>
                    {FOOD_CATS.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Món đặc trưng</label>
                  <input type="text" value={specialtyDish} onChange={(e) => setSpecialtyDish(e.target.value)} placeholder="VD: Mì Quảng ếch, Bánh tráng thịt heo" style={{ width: '100%', padding: '8px 11px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.8rem', fontWeight: 700, marginBottom: '4px' }}>Tìm vị trí / Ghim trên Google Maps *</label>
                <LocationPickerInput
                  value={address}
                  lat={parseFloat(latitude) || null}
                  lng={parseFloat(longitude) || null}
                  regionHint={city}
                  onChange={({ location_name, lat, lng }) => {
                    if (location_name !== undefined) setAddress(location_name);
                    if (lat !== null && lat !== undefined) setLatitude(String(lat));
                    if (lng !== null && lng !== undefined) setLongitude(String(lng));
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Vĩ độ (Lat) *</label>
                  <input type="number" step="any" required value={latitude} onChange={(e) => setLatitude(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Kinh độ (Lng) *</label>
                  <input type="number" step="any" required value={longitude} onChange={(e) => setLongitude(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                {isAdmin && (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Điểm nhiệt (30-100)</label>
                    <input type="number" min="30" max="100" value={baseHeatScore} onChange={(e) => setBaseHeatScore(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                  </div>
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Khoảng giá</label>
                  <input type="text" value={priceRange} onChange={(e) => setPriceRange(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Giờ mở cửa</label>
                  <input type="text" value={openingHours} onChange={(e) => setOpeningHours(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Ảnh món ăn</label>
                  <input type="file" accept="image/*" onChange={(e) => setThumbFile(e.target.files?.[0] || null)} style={{ fontSize: '0.78rem', width: '100%' }} />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Link Google Maps gốc (tùy chọn)</label>
                <input type="url" value={googleMapsUrl} onChange={(e) => setGoogleMapsUrl(e.target.value)} placeholder="https://maps.app.goo.gl/..." style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '0.78rem', fontWeight: 700, marginBottom: '4px' }}>Mô tả ngắn</label>
                <textarea rows={2} value={description} onChange={(e) => setDescription(e.target.value)} style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box' }} />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '6px' }}>
                <button type="button" onClick={() => setIsModalOpen(false)} style={{ padding: '8px 16px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer', fontWeight: 600 }}>Hủy</button>
                <button type="submit" disabled={saving} style={{ padding: '8px 20px', borderRadius: '8px', border: 'none', background: '#ea580c', color: '#fff', cursor: 'pointer', fontWeight: 700 }}>
                  {saving ? 'Đang lưu...' : 'Lưu địa điểm'}
                </button>
              </div>
            </form>
          </div>
        </div>,
        document.body
      )}

      {/* Modal Moderate FoodSpot */}
      {moderateTarget && createPortal(
        <div style={{ position: 'fixed', inset: 0, backgroundColor: 'rgba(15,23,42,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10000, padding: '16px' }}>
          <div style={{ backgroundColor: '#fff', borderRadius: '16px', width: '100%', maxWidth: '500px', padding: '20px' }}>
            <h3 style={{ margin: '0 0 8px', fontSize: '1rem', fontWeight: 800 }}>Kiểm duyệt địa điểm: {moderateTarget.name}</h3>
            <p style={{ margin: '0 0 12px', fontSize: '0.84rem', color: '#475569' }}>{moderateTarget.address} ({moderateTarget.city})</p>
            <textarea rows={2} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="Nhập lý do nếu từ chối..." style={{ width: '100%', padding: '8px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', boxSizing: 'border-box', marginBottom: '12px' }} />
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px' }}>
              <button type="button" onClick={() => setModerateTarget(null)} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#fff', cursor: 'pointer' }}>Đóng</button>
              <button type="button" onClick={() => handleModerate('reject')} style={{ padding: '7px 14px', borderRadius: '8px', border: '1px solid #fecaca', background: '#fef2f2', color: '#dc2626', fontWeight: 700, cursor: 'pointer' }}>Từ chối</button>
              <button type="button" onClick={() => handleModerate('approve')} style={{ padding: '7px 16px', borderRadius: '8px', border: 'none', background: '#16a34a', color: '#fff', fontWeight: 700, cursor: 'pointer' }}>Phê duyệt</button>
            </div>
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
