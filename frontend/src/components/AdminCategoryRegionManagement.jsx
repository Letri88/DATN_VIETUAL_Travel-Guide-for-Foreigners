import React, { useState, useEffect } from 'react';
import { 
  FolderTree, MapPin, Plus, Search, RefreshCw, Edit3, Trash2, 
  X, Check, AlertCircle, Layers, Building2, Map, ShieldAlert,
  ChevronRight, ChevronLeft, CheckCircle2, Tag, ExternalLink,
  Eye, FileText, AlertTriangle, Info, Clock, DollarSign,
  Power, PowerOff, ShieldCheck, Flame
} from 'lucide-react';
import { toast } from 'sonner';
import { 
  getCategories, getCategoryStats, createCategory, updateCategory, deleteCategory, getCategoryServices,
  deactivateCategory, forceDeleteCategory,
  getRegions, getRegionStats, createRegion, updateRegion, deleteRegion, getRegionServices,
  deactivateRegion, forceDeleteRegion
} from '../api/adminCommon';

const STATUS_BADGE = {
  published: { label: 'Đã xuất bản', bg: '#f0fdf4', color: '#16a34a', border: '#bbf7d0' },
  pending_review: { label: 'Chờ duyệt', bg: '#eff6ff', color: '#2563eb', border: '#bfdbfe' },
  draft: { label: 'Bản nháp', bg: '#f8fafc', color: '#64748b', border: '#e2e8f0' },
  rejected: { label: 'Từ chối', bg: '#fef2f2', color: '#dc2626', border: '#fecaca' },
  hidden: { label: 'Tạm ẩn', bg: '#fefce8', color: '#ca8a04', border: '#fef08a' }
};

export default function AdminCategoryRegionManagement() {
  const [subTab, setSubTab] = useState('categories'); // 'categories' | 'regions'

  // ==================== CATEGORIES STATE ====================
  const [categories, setCategories] = useState([]);
  const [catLoading, setCatLoading] = useState(true);
  const [catSearch, setCatSearch] = useState('');
  const [catTypeFilter, setCatTypeFilter] = useState('');
  const [catActiveFilter, setCatActiveFilter] = useState('');
  const [catPage, setCatPage] = useState(1);
  const [catTotal, setCatTotal] = useState(0);
  const [catTotalPages, setCatTotalPages] = useState(1);
  const [catStats, setCatStats] = useState({ total: 0, active: 0, inactive: 0 });

  // ==================== REGIONS STATE ====================
  const [regions, setRegions] = useState([]);
  const [regLoading, setRegLoading] = useState(true);
  const [regSearch, setRegSearch] = useState('');
  const [regProvinceFilter, setRegProvinceFilter] = useState('');
  const [regActiveFilter, setRegActiveFilter] = useState('');
  const [regPage, setRegPage] = useState(1);
  const [regTotal, setRegTotal] = useState(0);
  const [regTotalPages, setRegTotalPages] = useState(1);
  const [regStats, setRegStats] = useState({ total: 0, active: 0, inactive: 0 });

  // ==================== MODAL STATES ====================
  // Category Modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCategory, setEditingCategory] = useState(null);
  const [catFormData, setCatFormData] = useState({ name: '', service_type: 'bookable', is_active: true });
  const [catSubmitting, setCatSubmitting] = useState(false);

  // Region Modal
  const [regModalOpen, setRegModalOpen] = useState(false);
  const [editingRegion, setEditingRegion] = useState(null);
  const [regFormData, setRegFormData] = useState({ name: '', province: '', is_active: true });
  const [regSubmitting, setRegSubmitting] = useState(false);

  // Smart Delete & Deactivate Modal
  const [actionModalOpen, setActionModalOpen] = useState(false);
  const [itemTarget, setItemTarget] = useState(null); // { type: 'category' | 'region', item: obj }
  const [actionSubmitting, setActionSubmitting] = useState(false);
  const [servicesPreview, setServicesPreview] = useState([]);
  const [loadingPreview, setLoadingPreview] = useState(false);

  // Associated Services Detail Modal
  const [servicesModalOpen, setServicesModalOpen] = useState(false);
  const [activeServicesTarget, setActiveServicesTarget] = useState(null);
  const [associatedServices, setAssociatedServices] = useState([]);
  const [loadingServices, setLoadingServices] = useState(false);

  // ==================== FETCH CATEGORIES & STATS ====================
  const fetchCatStats = async () => {
    try {
      const res = await getCategoryStats();
      setCatStats(res);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchCategories = async (page = 1) => {
    try {
      setCatLoading(true);
      const params = { page, page_size: 15 };
      if (catSearch.trim()) params.search = catSearch.trim();
      if (catTypeFilter) params.service_type = catTypeFilter;
      if (catActiveFilter !== '') params.is_active = catActiveFilter;

      const res = await getCategories(params);
      if (res.results) {
        setCategories(res.results);
        setCatTotal(res.count || 0);
        setCatTotalPages(Math.ceil((res.count || 0) / 15) || 1);
        setCatPage(page);
      } else if (Array.isArray(res)) {
        setCategories(res);
        setCatTotal(res.length);
        setCatTotalPages(1);
      }
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải danh sách danh mục.');
    } finally {
      setCatLoading(false);
    }
  };

  // ==================== FETCH REGIONS & STATS ====================
  const fetchRegStats = async () => {
    try {
      const res = await getRegionStats();
      setRegStats(res);
    } catch (err) {
      console.error(err);
    }
  };

  const fetchRegions = async (page = 1) => {
    try {
      setRegLoading(true);
      const params = { page, page_size: 15 };
      if (regSearch.trim()) params.search = regSearch.trim();
      if (regProvinceFilter.trim()) params.province = regProvinceFilter.trim();
      if (regActiveFilter !== '') params.is_active = regActiveFilter;

      const res = await getRegions(params);
      if (res.results) {
        setRegions(res.results);
        setRegTotal(res.count || 0);
        setRegTotalPages(Math.ceil((res.count || 0) / 15) || 1);
        setRegPage(page);
      } else if (Array.isArray(res)) {
        setRegions(res);
        setRegTotal(res.length);
        setRegTotalPages(1);
      }
    } catch (err) {
      console.error(err);
      toast.error('Không thể tải danh sách khu vực.');
    } finally {
      setRegLoading(false);
    }
  };

  useEffect(() => {
    if (subTab === 'categories') {
      fetchCatStats();
      const timer = setTimeout(() => fetchCategories(1), 300);
      return () => clearTimeout(timer);
    }
  }, [subTab, catSearch, catTypeFilter, catActiveFilter]);

  useEffect(() => {
    if (subTab === 'regions') {
      fetchRegStats();
      const timer = setTimeout(() => fetchRegions(1), 300);
      return () => clearTimeout(timer);
    }
  }, [subTab, regSearch, regProvinceFilter, regActiveFilter]);

  // ==================== VIEW ASSOCIATED SERVICES ====================
  const handleViewServices = async (type, item) => {
    setActiveServicesTarget({ type, item });
    setServicesModalOpen(true);
    setLoadingServices(true);
    try {
      const res = type === 'category' 
        ? await getCategoryServices(item.id)
        : await getRegionServices(item.id);
      setAssociatedServices(res.services || []);
    } catch (err) {
      console.error(err);
      toast.error('Không thể nạp danh sách dịch vụ trực thuộc.');
      setAssociatedServices([]);
    } finally {
      setLoadingServices(false);
    }
  };

  // ==================== CATEGORY ACTIONS ====================
  const handleOpenCatModal = (cat = null) => {
    if (cat) {
      setEditingCategory(cat);
      setCatFormData({ name: cat.name, service_type: cat.service_type, is_active: cat.is_active });
    } else {
      setEditingCategory(null);
      setCatFormData({ name: '', service_type: 'bookable', is_active: true });
    }
    setCatModalOpen(true);
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    if (!catFormData.name.trim()) {
      toast.error('Vui lòng nhập tên danh mục.');
      return;
    }

    try {
      setCatSubmitting(true);
      if (editingCategory) {
        await updateCategory(editingCategory.id, catFormData);
        toast.success(`Cập nhật danh mục "${catFormData.name}" thành công!`);
      } else {
        await createCategory(catFormData);
        toast.success(`Thêm mới danh mục "${catFormData.name}" thành công!`);
      }
      setCatModalOpen(false);
      fetchCategories(editingCategory ? catPage : 1); fetchCatStats();
    } catch (err) {
      console.error(err);
      const errMsg = err.response?.data?.name || err.response?.data?.message || 'Có lỗi xảy ra khi lưu danh mục.';
      toast.error(Array.isArray(errMsg) ? errMsg[0] : errMsg);
    } finally {
      setCatSubmitting(false);
    }
  };

  // ==================== REGION ACTIONS ====================
  const handleOpenRegModal = (reg = null) => {
    if (reg) {
      setEditingRegion(reg);
      setRegFormData({ name: reg.name, province: reg.province, is_active: reg.is_active });
    } else {
      setEditingRegion(null);
      setRegFormData({ name: '', province: '', is_active: true });
    }
    setRegModalOpen(true);
  };

  const handleSaveRegion = async (e) => {
    e.preventDefault();
    if (!regFormData.name.trim() || !regFormData.province.trim()) {
      toast.error('Vui lòng nhập đầy đủ Tên quận/huyện và Tỉnh/thành.');
      return;
    }

    try {
      setRegSubmitting(true);
      if (editingRegion) {
        await updateRegion(editingRegion.id, regFormData);
        toast.success(`Cập nhật khu vực "${regFormData.name}, ${regFormData.province}" thành công!`);
      } else {
        await createRegion(regFormData);
        toast.success(`Thêm mới khu vực "${regFormData.name}, ${regFormData.province}" thành công!`);
      }
      setRegModalOpen(false);
      fetchRegions(editingRegion ? regPage : 1); fetchRegStats();
    } catch (err) {
      console.error(err);
      const errMsg = err.response?.data?.name || err.response?.data?.message || 'Có lỗi xảy ra khi lưu khu vực.';
      toast.error(Array.isArray(errMsg) ? errMsg[0] : errMsg);
    } finally {
      setRegSubmitting(false);
    }
  };

  // ==================== SMART DEACTIVATE & DELETE ACTIONS ====================
  const handleOpenActionModal = async (type, item) => {
    setItemTarget({ type, item });
    setActionModalOpen(true);
    setServicesPreview([]);

    if (item.services_count > 0) {
      setLoadingPreview(true);
      try {
        const res = type === 'category'
          ? await getCategoryServices(item.id)
          : await getRegionServices(item.id);
        setServicesPreview(res.services || []);
      } catch (err) {
        console.error(err);
      } finally {
        setLoadingPreview(false);
      }
    }
  };

  // Toggle active/inactive nhanh
  const handleToggleActive = async (type, item) => {
    const newAction = item.is_active ? 'deactivate' : 'activate';
    try {
      if (type === 'category') {
        const res = await deactivateCategory(item.id, newAction);
        toast.success(res.message);
        fetchCategories(catPage); fetchCatStats();
      } else {
        const res = await deactivateRegion(item.id, newAction);
        toast.success(res.message);
        fetchRegions(regPage); fetchRegStats();
      }
    } catch (err) {
      console.error(err);
      toast.error('Không thể thay đổi trạng thái hoạt động.');
    }
  };

  // Xử lý Ngừng hoạt động & Tạm ẩn bài đăng
  const handleExecuteDeactivate = async () => {
    if (!itemTarget) return;
    const { type, item } = itemTarget;

    try {
      setActionSubmitting(true);
      if (type === 'category') {
        const res = await deactivateCategory(item.id, 'deactivate');
        toast.success(res.message);
        fetchCategories(catPage); fetchCatStats();
      } else {
        const res = await deactivateRegion(item.id, 'deactivate');
        toast.success(res.message);
        fetchRegions(regPage); fetchRegStats();
      }
      setActionModalOpen(false);
      setItemTarget(null);
    } catch (err) {
      console.error(err);
      toast.error('Có lỗi xảy ra khi ngừng hoạt động.');
    } finally {
      setActionSubmitting(false);
    }
  };

  // Xử lý Xóa vĩnh viễn (Force Delete hoặc Normal Delete)
  const handleExecuteDelete = async (isForce = false) => {
    if (!itemTarget) return;
    const { type, item } = itemTarget;

    try {
      setActionSubmitting(true);
      if (type === 'category') {
        if (isForce) {
          const res = await forceDeleteCategory(item.id);
          toast.success(res.message);
        } else {
          await deleteCategory(item.id);
          toast.success(`Đã xóa danh mục "${item.name}"`);
        }
        fetchCategories(catPage); fetchCatStats();
      } else {
        if (isForce) {
          const res = await forceDeleteRegion(item.id);
          toast.success(res.message);
        } else {
          await deleteRegion(item.id);
          toast.success(`Đã xóa khu vực "${item.name}, ${item.province}"`);
        }
        fetchRegions(regPage); fetchRegStats();
      }
      setActionModalOpen(false);
      setItemTarget(null);
    } catch (err) {
      console.error(err);
      const errMsg = err.response?.data?.message || 'Không thể xóa mục này do ràng buộc bảo vệ toàn vẹn dữ liệu.';
      toast.error(errMsg);
    } finally {
      setActionSubmitting(false);
    }
  };

  const formatCurrency = (val) => {
    return new Intl.NumberFormat('vi-VN', { style: 'currency', currency: 'VND' }).format(val || 0);
  };

  const activeCategoryCount = categories.filter(c => c.is_active).length;
  const activeRegionCount = regions.filter(r => r.is_active).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
      {/* HEADER SECTION */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        borderBottom: '1px solid #e2e8f0',
        paddingBottom: '20px'
      }}>
        <div>
          <h2 style={{ fontSize: '1.5rem', fontWeight: '800', color: '#0f172a', margin: '0 0 6px 0', display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FolderTree size={26} color="#2563eb" />
            Quản lý Danh mục & Khu vực Dùng chung
          </h2>
          <p style={{ color: '#64748b', fontSize: '0.9rem', margin: 0 }}>
            Quản trị bảng dữ liệu chủ (Master Data) với cơ chế Ngừng hoạt động & Tạm ẩn dịch vụ an toàn dữ liệu.
          </p>
        </div>

        {/* SUB-TABS SWITCHER */}
        <div style={{
          display: 'flex',
          backgroundColor: '#f1f5f9',
          borderRadius: '10px',
          padding: '4px',
          gap: '4px'
        }}>
          <button
            onClick={() => setSubTab('categories')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 18px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: subTab === 'categories' ? '#ffffff' : 'transparent',
              color: subTab === 'categories' ? '#2563eb' : '#64748b',
              fontWeight: '700',
              fontSize: '0.9rem',
              boxShadow: subTab === 'categories' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <Layers size={16} />
            Danh mục dịch vụ ({catStats.total || catTotal})
          </button>
          <button
            onClick={() => setSubTab('regions')}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '8px 18px',
              borderRadius: '8px',
              border: 'none',
              backgroundColor: subTab === 'regions' ? '#ffffff' : 'transparent',
              color: subTab === 'regions' ? '#2563eb' : '#64748b',
              fontWeight: '700',
              fontSize: '0.9rem',
              boxShadow: subTab === 'regions' ? '0 2px 8px rgba(0,0,0,0.06)' : 'none',
              cursor: 'pointer',
              transition: 'all 0.2s'
            }}
          >
            <MapPin size={16} />
            Khu vực địa lý ({regStats.total || regTotal})
          </button>
        </div>
      </div>

      {/* ========================================================================= */}
      {/* SUB-TAB 1: CATEGORIES */}
      {/* ========================================================================= */}
      {subTab === 'categories' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px' }}>
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#eff6ff', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#2563eb' }}>
                <Layers size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>TỔNG DANH MỤC</div>
                <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#0f172a' }}>{catStats.total || catTotal}</div>
              </div>
            </div>

            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
                <CheckCircle2 size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>ĐANG HOẠT ĐỘNG</div>
                <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#16a34a' }}>{catStats.active}</div>
              </div>
            </div>

            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
                <PowerOff size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>ĐÃ NGỪNG HOẠT ĐỘNG</div>
                <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#dc2626' }}>{catStats.inactive}</div>
              </div>
            </div>
          </div>

          {/* TOOLBAR */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
            flexWrap: 'wrap',
            backgroundColor: '#ffffff',
            padding: '16px',
            borderRadius: '12px',
            border: '1px solid #e2e8f0'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '300px' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Tìm kiếm danh mục theo tên..."
                  value={catSearch}
                  onChange={(e) => setCatSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px 8px 36px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <select
                value={catTypeFilter}
                onChange={(e) => setCatTypeFilter(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  outline: 'none'
                }}
              >
                <option value="">Tất cả loại hình</option>
                <option value="bookable">Dịch vụ đặt chỗ (Bookable)</option>
                <option value="listing">Dịch vụ tin đăng (Listing)</option>
              </select>

              <select
                value={catActiveFilter}
                onChange={(e) => setCatActiveFilter(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  outline: 'none'
                }}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="true">Đang hoạt động</option>
                <option value="false">Đã ngừng hoạt động</option>
              </select>

              <button
                onClick={() => fetchCategories(catPage)}
                title="Làm mới"
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <RefreshCw size={15} />
              </button>
            </div>

            <button
              onClick={() => handleOpenCatModal()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 18px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#2563eb',
                color: '#ffffff',
                fontWeight: '700',
                fontSize: '0.88rem',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)'
              }}
            >
              <Plus size={16} />
              Thêm Danh mục Mới
            </button>
          </div>

          {/* TABLE OF CATEGORIES */}
          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: '700', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '14px 20px', width: '70px' }}>ID</th>
                  <th style={{ padding: '14px 20px' }}>Tên Danh Mục</th>
                  <th style={{ padding: '14px 20px' }}>Loại Hình Dịch Vụ</th>
                  <th style={{ padding: '14px 20px', textAlign: 'center' }}>Trạng Thái</th>
                  <th style={{ padding: '14px 20px', textAlign: 'center' }}>Số Dịch Vụ Trực Thuộc</th>
                  <th style={{ padding: '14px 20px', textAlign: 'right' }}>Thao Tác</th>
                </tr>
              </thead>
              <tbody>
                {catLoading ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                      <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 10px', display: 'block' }} />
                      Đang tải danh mục...
                    </td>
                  </tr>
                ) : categories.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                      Không tìm thấy danh mục nào.
                    </td>
                  </tr>
                ) : (
                  categories.map((cat) => (
                    <tr key={cat.id} style={{ borderBottom: '1px solid #f1f5f9', opacity: cat.is_active ? 1 : 0.7, backgroundColor: cat.is_active ? '#ffffff' : '#fcfcfd' }}>
                      <td style={{ padding: '14px 20px', color: '#64748b', fontWeight: '600' }}>#{cat.id}</td>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: '700', color: '#0f172a' }}>{cat.name}</div>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        {cat.service_type === 'bookable' ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#eff6ff',
                            color: '#1d4ed8',
                            border: '1px solid #bfdbfe',
                            padding: '3px 10px',
                            borderRadius: '20px',
                            fontSize: '0.78rem',
                            fontWeight: '700'
                          }}>
                            ● Đặt chỗ (Bookable)
                          </span>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            backgroundColor: '#faf5ff',
                            color: '#7e22ce',
                            border: '1px solid #e9d5ff',
                            padding: '3px 10px',
                            borderRadius: '20px',
                            fontSize: '0.78rem',
                            fontWeight: '700'
                          }}>
                            ● Tin đăng (Listing)
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                        <button
                          onClick={() => handleToggleActive('category', cat)}
                          title={cat.is_active ? 'Bấm để ngừng hoạt động' : 'Bấm để kích hoạt lại'}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '3px 10px',
                            borderRadius: '16px',
                            fontSize: '0.78rem',
                            fontWeight: '700',
                            border: 'none',
                            cursor: 'pointer',
                            backgroundColor: cat.is_active ? '#ecfdf5' : '#f1f5f9',
                            color: cat.is_active ? '#059669' : '#64748b'
                          }}
                        >
                          {cat.is_active ? <Power size={12} color="#059669" /> : <PowerOff size={12} color="#64748b" />}
                          {cat.is_active ? 'Đang hoạt động' : 'Đã ngừng'}
                        </button>
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                        <button
                          onClick={() => handleViewServices('category', cat)}
                          title="Bấm để xem danh sách bài đăng trực thuộc"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 12px',
                            borderRadius: '16px',
                            backgroundColor: cat.services_count > 0 ? '#eff6ff' : '#f8fafc',
                            color: cat.services_count > 0 ? '#1d4ed8' : '#94a3b8',
                            fontWeight: '700',
                            fontSize: '0.82rem',
                            border: cat.services_count > 0 ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                            cursor: cat.services_count > 0 ? 'pointer' : 'default',
                            transition: 'all 0.15s'
                          }}
                        >
                          <Eye size={13} />
                          {cat.services_count || 0} bài đăng
                          {cat.services_count > 0 && <span style={{ fontSize: '10px' }}>↗</span>}
                        </button>
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            onClick={() => handleOpenCatModal(cat)}
                            title="Chỉnh sửa"
                            style={{
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: '#334155',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.82rem'
                            }}
                          >
                            <Edit3 size={14} color="#2563eb" />
                            Sửa
                          </button>
                          <button
                            onClick={() => handleOpenActionModal('category', cat)}
                            title="Xử lý xóa hoặc ngừng hoạt động"
                            style={{
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #fecaca',
                              backgroundColor: '#fff5f5',
                              color: '#dc2626',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.82rem'
                            }}
                          >
                            <Trash2 size={14} />
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {catTotalPages > 1 && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 20px',
                borderTop: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                fontSize: '0.85rem',
                color: '#64748b'
              }}>
                <div>Trang {catPage} / {catTotalPages} (Tổng cộng {catStats.total || catTotal} danh mục)</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    disabled={catPage <= 1}
                    onClick={() => fetchCategories(catPage - 1)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: catPage <= 1 ? '#f1f5f9' : '#ffffff',
                      color: catPage <= 1 ? '#94a3b8' : '#334155',
                      cursor: catPage <= 1 ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <ChevronLeft size={14} /> Trước
                  </button>
                  <button
                    disabled={catPage >= catTotalPages}
                    onClick={() => fetchCategories(catPage + 1)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: catPage >= catTotalPages ? '#f1f5f9' : '#ffffff',
                      color: catPage >= catTotalPages ? '#94a3b8' : '#334155',
                      cursor: catPage >= catTotalPages ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    Sau <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* SUB-TAB 2: REGIONS */}
      {/* ========================================================================= */}
      {subTab === 'regions' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px' }}>
            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#ecfdf5', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#059669' }}>
                <MapPin size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>TỔNG KHU VỰC ĐỊA BÀN</div>
                <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#0f172a' }}>{regStats.total || regTotal}</div>
              </div>
            </div>

            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#f0fdf4', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#16a34a' }}>
                <CheckCircle2 size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>ĐANG HOẠT ĐỘNG</div>
                <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#16a34a' }}>{regStats.active}</div>
              </div>
            </div>

            <div style={{ backgroundColor: '#ffffff', border: '1px solid #e2e8f0', borderRadius: '12px', padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
              <div style={{ width: '44px', height: '44px', borderRadius: '10px', backgroundColor: '#fef2f2', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#dc2626' }}>
                <PowerOff size={22} />
              </div>
              <div>
                <div style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: '600' }}>ĐÃ NGỪNG HOẠT ĐỘNG</div>
                <div style={{ fontSize: '1.4rem', fontWeight: '800', color: '#dc2626' }}>{regStats.inactive}</div>
              </div>
            </div>
          </div>

          <div style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '14px',
            flexWrap: 'wrap',
            backgroundColor: '#ffffff',
            padding: '16px',
            borderRadius: '12px',
            border: '1px solid #e2e8f0'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1, minWidth: '300px' }}>
              <div style={{ position: 'relative', flex: 1 }}>
                <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
                <input
                  type="text"
                  placeholder="Tìm theo tên quận/huyện hoặc tỉnh/thành..."
                  value={regSearch}
                  onChange={(e) => setRegSearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px 8px 36px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.88rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <input
                type="text"
                placeholder="Lọc tỉnh/thành..."
                value={regProvinceFilter}
                onChange={(e) => setRegProvinceFilter(e.target.value)}
                style={{
                  width: '160px',
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  outline: 'none'
                }}
              />

              <select
                value={regActiveFilter}
                onChange={(e) => setRegActiveFilter(e.target.value)}
                style={{
                  padding: '8px 14px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  fontSize: '0.88rem',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  outline: 'none'
                }}
              >
                <option value="">Tất cả trạng thái</option>
                <option value="true">Đang hoạt động</option>
                <option value="false">Đã ngừng hoạt động</option>
              </select>

              <button
                onClick={() => fetchRegions(regPage)}
                title="Làm mới"
                style={{
                  padding: '8px 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <RefreshCw size={15} />
              </button>
            </div>

            <button
              onClick={() => handleOpenRegModal()}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '9px 18px',
                borderRadius: '8px',
                border: 'none',
                backgroundColor: '#059669',
                color: '#ffffff',
                fontWeight: '700',
                fontSize: '0.88rem',
                cursor: 'pointer',
                boxShadow: '0 2px 8px rgba(5, 150, 105, 0.25)'
              }}
            >
              <Plus size={16} />
              Thêm Khu vực Mới
            </button>
          </div>

          <div style={{ backgroundColor: '#ffffff', borderRadius: '12px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.88rem' }}>
              <thead>
                <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: '700', fontSize: '0.78rem', textTransform: 'uppercase' }}>
                  <th style={{ padding: '14px 20px', width: '70px' }}>ID</th>
                  <th style={{ padding: '14px 20px' }}>Quận / Huyện / Địa Phương</th>
                  <th style={{ padding: '14px 20px' }}>Tỉnh / Thành Phố</th>
                  <th style={{ padding: '14px 20px', textAlign: 'center' }}>Trạng Thái</th>
                  <th style={{ padding: '14px 20px', textAlign: 'center' }}>Số Dịch Vụ Trực Thuộc</th>
                  <th style={{ padding: '14px 20px', textAlign: 'right' }}>Thao Tác</th>
                </tr>
              </thead>
              <tbody>
                {regLoading ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                      <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 10px', display: 'block' }} />
                      Đang tải danh sách khu vực...
                    </td>
                  </tr>
                ) : regions.length === 0 ? (
                  <tr>
                    <td colSpan={6} style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                      Không tìm thấy khu vực nào.
                    </td>
                  </tr>
                ) : (
                  regions.map((reg) => (
                    <tr key={reg.id} style={{ borderBottom: '1px solid #f1f5f9', opacity: reg.is_active ? 1 : 0.7, backgroundColor: reg.is_active ? '#ffffff' : '#fcfcfd' }}>
                      <td style={{ padding: '14px 20px', color: '#64748b', fontWeight: '600' }}>#{reg.id}</td>
                      <td style={{ padding: '14px 20px' }}>
                        <div style={{ fontWeight: '700', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <Map size={16} color="#059669" />
                          {reg.name}
                        </div>
                      </td>
                      <td style={{ padding: '14px 20px' }}>
                        <span style={{
                          backgroundColor: '#f0fdf4',
                          color: '#166534',
                          border: '1px solid #bbf7d0',
                          padding: '3px 10px',
                          borderRadius: '6px',
                          fontWeight: '600',
                          fontSize: '0.82rem'
                        }}>
                          {reg.province}
                        </span>
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                        <button
                          onClick={() => handleToggleActive('region', reg)}
                          title={reg.is_active ? 'Bấm để ngừng hoạt động' : 'Bấm để kích hoạt lại'}
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '3px 10px',
                            borderRadius: '16px',
                            fontSize: '0.78rem',
                            fontWeight: '700',
                            border: 'none',
                            cursor: 'pointer',
                            backgroundColor: reg.is_active ? '#ecfdf5' : '#f1f5f9',
                            color: reg.is_active ? '#059669' : '#64748b'
                          }}
                        >
                          {reg.is_active ? <Power size={12} color="#059669" /> : <PowerOff size={12} color="#64748b" />}
                          {reg.is_active ? 'Đang hoạt động' : 'Đã ngừng'}
                        </button>
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'center' }}>
                        <button
                          onClick={() => handleViewServices('region', reg)}
                          title="Bấm để xem danh sách bài đăng trực thuộc"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '4px 12px',
                            borderRadius: '16px',
                            backgroundColor: reg.services_count > 0 ? '#eff6ff' : '#f8fafc',
                            color: reg.services_count > 0 ? '#1d4ed8' : '#94a3b8',
                            fontWeight: '700',
                            fontSize: '0.82rem',
                            border: reg.services_count > 0 ? '1px solid #bfdbfe' : '1px solid #e2e8f0',
                            cursor: reg.services_count > 0 ? 'pointer' : 'default',
                            transition: 'all 0.15s'
                          }}
                        >
                          <Eye size={13} />
                          {reg.services_count || 0} bài đăng
                          {reg.services_count > 0 && <span style={{ fontSize: '10px' }}>↗</span>}
                        </button>
                      </td>
                      <td style={{ padding: '14px 20px', textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '8px' }}>
                          <button
                            onClick={() => handleOpenRegModal(reg)}
                            title="Chỉnh sửa"
                            style={{
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: '#334155',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.82rem'
                            }}
                          >
                            <Edit3 size={14} color="#059669" />
                            Sửa
                          </button>
                          <button
                            onClick={() => handleOpenActionModal('region', reg)}
                            title="Xử lý xóa hoặc ngừng hoạt động"
                            style={{
                              padding: '6px 10px',
                              borderRadius: '6px',
                              border: '1px solid #fecaca',
                              backgroundColor: '#fff5f5',
                              color: '#dc2626',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              fontSize: '0.82rem'
                            }}
                          >
                            <Trash2 size={14} />
                            Xóa
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>

            {regTotalPages > 1 && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '14px 20px',
                borderTop: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                fontSize: '0.85rem',
                color: '#64748b'
              }}>
                <div>Trang {regPage} / {regTotalPages} (Tổng cộng {regStats.total || regTotal} khu vực)</div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    disabled={regPage <= 1}
                    onClick={() => fetchRegions(regPage - 1)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: regPage <= 1 ? '#f1f5f9' : '#ffffff',
                      color: regPage <= 1 ? '#94a3b8' : '#334155',
                      cursor: regPage <= 1 ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    <ChevronLeft size={14} /> Trước
                  </button>
                  <button
                    disabled={regPage >= regTotalPages}
                    onClick={() => fetchRegions(regPage + 1)}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      backgroundColor: regPage >= regTotalPages ? '#f1f5f9' : '#ffffff',
                      color: regPage >= regTotalPages ? '#94a3b8' : '#334155',
                      cursor: regPage >= regTotalPages ? 'not-allowed' : 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}
                  >
                    Sau <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: ASSOCIATED SERVICES DETAIL */}
      {/* ========================================================================= */}
      {servicesModalOpen && activeServicesTarget && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '16px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '840px',
            maxHeight: '88vh',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '20px 24px',
              borderBottom: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <FileText size={20} color="#2563eb" />
                  Danh Sách Bài Đăng Trực Thuộc
                </h3>
                <p style={{ margin: '4px 0 0 0', fontSize: '0.85rem', color: '#64748b' }}>
                  {activeServicesTarget.type === 'category' ? 'Danh mục:' : 'Khu vực:'}{' '}
                  <strong style={{ color: '#0f172a' }}>
                    {activeServicesTarget.type === 'category'
                      ? activeServicesTarget.item.name
                      : `${activeServicesTarget.item.name}, ${activeServicesTarget.item.province}`}
                  </strong>{' '}
                  ({associatedServices.length} bài đăng)
                </p>
              </div>
              <button
                onClick={() => setServicesModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{
              padding: '12px 24px',
              backgroundColor: '#eff6ff',
              borderBottom: '1px solid #bfdbfe',
              color: '#1e40af',
              fontSize: '0.84rem',
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <Info size={16} style={{ flexShrink: 0 }} />
              <div>
                <strong>Quy trình xử lý chuẩn:</strong> Khi ngừng kinh doanh danh mục/khu vực này, bạn chỉ cần chọn <strong>"Ngừng hoạt động"</strong>. Hệ thống sẽ tự động tạm ẩn toàn bộ các bài đăng trên khỏi trang tìm kiếm của khách hàng mà không làm mất lịch sử kế toán/booking.
              </div>
            </div>

            <div style={{ flex: 1, overflowY: 'auto', padding: '16px 24px' }}>
              {loadingServices ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                  <RefreshCw size={24} className="animate-spin" style={{ margin: '0 auto 10px', display: 'block' }} />
                  Đang tải danh sách bài đăng...
                </div>
              ) : associatedServices.length === 0 ? (
                <div style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                  Không có bài đăng nào trực thuộc mục này.
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '0.85rem' }}>
                  <thead>
                    <tr style={{ backgroundColor: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569', fontWeight: '700', fontSize: '0.75rem', textTransform: 'uppercase' }}>
                      <th style={{ padding: '10px 12px', width: '60px' }}>ID</th>
                      <th style={{ padding: '10px 12px' }}>Tiêu Đề Dịch Vụ</th>
                      <th style={{ padding: '10px 12px' }}>Nhà Cung Cấp (Provider)</th>
                      <th style={{ padding: '10px 12px' }}>Loại Hình</th>
                      <th style={{ padding: '10px 12px' }}>Giá Niêm Yết</th>
                      <th style={{ padding: '10px 12px' }}>Trạng Thái</th>
                    </tr>
                  </thead>
                  <tbody>
                    {associatedServices.map((svc) => {
                      const badge = STATUS_BADGE[svc.status] || STATUS_BADGE.draft;
                      return (
                        <tr key={svc.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '12px', color: '#64748b', fontWeight: '700' }}>#{svc.id}</td>
                          <td style={{ padding: '12px' }}>
                            <div style={{ fontWeight: '700', color: '#0f172a' }}>{svc.title}</div>
                            <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                              Ngày tạo: {new Date(svc.created_at).toLocaleDateString('vi-VN')}
                            </div>
                          </td>
                          <td style={{ padding: '12px', color: '#334155', fontWeight: '600' }}>
                            {svc.provider_name || 'Chưa cập nhật'}
                          </td>
                          <td style={{ padding: '12px', color: '#475569', textTransform: 'capitalize' }}>
                            {svc.service_type_display || svc.service_type}
                          </td>
                          <td style={{ padding: '12px', fontWeight: '700', color: '#0f172a' }}>
                            {formatCurrency(svc.price)}
                          </td>
                          <td style={{ padding: '12px' }}>
                            <span style={{
                              display: 'inline-block',
                              padding: '3px 8px',
                              borderRadius: '12px',
                              fontSize: '0.75rem',
                              fontWeight: '700',
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`
                            }}>
                              {badge.label}
                            </span>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{
              display: 'flex',
              justifyContent: 'flex-end',
              padding: '16px 24px',
              borderTop: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc'
            }}>
              <button
                type="button"
                onClick={() => setServicesModalOpen(false)}
                style={{
                  padding: '9px 20px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Đóng
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================================================================= */}
      {/* MODAL: SMART DEACTIVATE & DELETE DIALOG (XỬ LÝ DỨT KHOÁT THEO CHUẨN) */}
      {/* ========================================================================= */}
      {actionModalOpen && itemTarget && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '16px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '580px',
            maxHeight: '90vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
            overflow: 'hidden'
          }}>
            <div style={{ padding: '24px 24px 16px 24px', textAlign: 'center' }}>
              <div style={{
                width: '56px',
                height: '56px',
                borderRadius: '50%',
                backgroundColor: itemTarget.item.services_count > 0 ? '#fffbeb' : '#fee2e2',
                color: itemTarget.item.services_count > 0 ? '#d97706' : '#dc2626',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 14px'
              }}>
                {itemTarget.item.services_count > 0 ? <ShieldAlert size={30} /> : <Trash2 size={30} />}
              </div>

              <h3 style={{ margin: '0 0 6px 0', fontSize: '1.25rem', fontWeight: '800', color: '#0f172a' }}>
                {itemTarget.item.services_count > 0 
                  ? 'Quyết Định Xử Lý Danh Mục / Khu Vực' 
                  : `Xác nhận xóa ${itemTarget.type === 'category' ? 'Danh mục' : 'Khu vực'}?`}
              </h3>

              <p style={{ margin: '0 0 14px 0', color: '#64748b', fontSize: '0.9rem', lineHeight: '1.5' }}>
                Mục đã chọn:{' '}
                <strong style={{ color: '#0f172a' }}>
                  {itemTarget.type === 'category'
                    ? itemTarget.item.name
                    : `${itemTarget.item.name}, ${itemTarget.item.province}`}
                </strong>
              </p>

              {/* NẾU ĐANG CÓ BÀI ĐĂNG LIÊN KẾT */}
              {itemTarget.item.services_count > 0 ? (
                <div style={{
                  backgroundColor: '#fffbeb',
                  border: '1px solid #fde68a',
                  color: '#92400e',
                  borderRadius: '12px',
                  padding: '16px',
                  fontSize: '0.85rem',
                  textAlign: 'left',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '12px'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <AlertCircle size={20} color="#d97706" style={{ flexShrink: 0 }} />
                    <span style={{ fontWeight: '700', fontSize: '0.9rem' }}>
                      Đang có {itemTarget.item.services_count} bài đăng dịch vụ trực thuộc mục này:
                    </span>
                  </div>

                  {/* Danh sách tóm tắt */}
                  <div style={{
                    maxHeight: '120px',
                    overflowY: 'auto',
                    backgroundColor: '#ffffff',
                    borderRadius: '8px',
                    border: '1px solid #fde68a',
                    padding: '8px 12px'
                  }}>
                    {loadingPreview ? (
                      <div style={{ textAlign: 'center', padding: '10px', color: '#64748b' }}>
                        Đang nạp bài đăng liên kết...
                      </div>
                    ) : servicesPreview.length > 0 ? (
                      <ul style={{ margin: 0, paddingLeft: '18px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        {servicesPreview.map((svc) => (
                          <li key={svc.id} style={{ fontSize: '0.82rem', color: '#334155' }}>
                            <strong>#{svc.id} - {svc.title}</strong>{' '}
                            <span style={{ color: '#64748b' }}>({svc.provider_name})</span>
                          </li>
                        ))}
                      </ul>
                    ) : (
                      <div style={{ color: '#64748b', fontSize: '0.82rem' }}>
                        Có {itemTarget.item.services_count} dịch vụ trong cơ sở dữ liệu.
                      </div>
                    )}
                  </div>

                  <div style={{ fontSize: '0.83rem', lineHeight: '1.5', color: '#78350f' }}>
                    <strong>Hệ thống đề xuất 2 phương án xử lý:</strong>
                    <ul style={{ margin: '6px 0 0 0', paddingLeft: '18px' }}>
                      <li>
                        <strong>Phương án 1 (Khuyên dùng):</strong> Ngừng hoạt động mục này. Hệ thống sẽ <strong>tự động tạm ẩn toàn bộ {itemTarget.item.services_count} bài đăng</strong> khỏi giao diện tìm kiếm của khách, bảo toàn toàn bộ đơn hàng lịch sử và tài chính.
                      </li>
                      <li>
                        <strong>Phương án 2 (Xóa triệt để):</strong> Xóa sạch mục này cùng {itemTarget.item.services_count} bài đăng (chỉ thực hiện được khi các bài này chưa từng phát sinh đơn đặt chỗ).
                      </li>
                    </ul>
                  </div>
                </div>
              ) : (
                <div style={{
                  backgroundColor: '#f0fdf4',
                  border: '1px solid #bbf7d0',
                  color: '#166534',
                  borderRadius: '10px',
                  padding: '14px',
                  fontSize: '0.88rem'
                }}>
                  Mục này hiện không có dịch vụ nào trực thuộc. Có thể xóa vĩnh viễn an toàn ngay bây giờ.
                </div>
              )}
            </div>

            {/* BUTTON ACTIONS */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'flex-end',
              flexWrap: 'wrap',
              gap: '10px',
              padding: '16px 24px',
              borderTop: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc'
            }}>
              <button
                type="button"
                onClick={() => {
                  setActionModalOpen(false);
                  setItemTarget(null);
                }}
                style={{
                  padding: '10px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#475569',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                Hủy bỏ
              </button>

              {itemTarget.item.services_count > 0 ? (
                <>
                  <button
                    type="button"
                    disabled={actionSubmitting}
                    onClick={() => handleExecuteDelete(true)}
                    title="Xóa sạch mục và toàn bộ bài đăng nếu chưa có đơn đặt chỗ"
                    style={{
                      padding: '10px 16px',
                      borderRadius: '8px',
                      border: '1px solid #fecaca',
                      backgroundColor: '#fff5f5',
                      color: '#dc2626',
                      fontWeight: '700',
                      cursor: actionSubmitting ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px',
                      fontSize: '0.84rem'
                    }}
                  >
                    <Flame size={15} />
                    Xóa Triệt Để
                  </button>

                  <button
                    type="button"
                    disabled={actionSubmitting}
                    onClick={handleExecuteDeactivate}
                    style={{
                      padding: '10px 20px',
                      borderRadius: '8px',
                      border: 'none',
                      backgroundColor: '#d97706',
                      color: '#ffffff',
                      fontWeight: '700',
                      cursor: actionSubmitting ? 'not-allowed' : 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <PowerOff size={16} />
                    {actionSubmitting ? 'Đang xử lý...' : '🛑 Ngừng Hoạt Động & Tạm Ẩn Dịch Vụ'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  disabled={actionSubmitting}
                  onClick={() => handleExecuteDelete(false)}
                  style={{
                    padding: '10px 22px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#dc2626',
                    color: '#ffffff',
                    fontWeight: '700',
                    cursor: actionSubmitting ? 'not-allowed' : 'pointer'
                  }}
                >
                  {actionSubmitting ? 'Đang xóa...' : 'Đồng ý Xóa Vĩnh Viễn'}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT CATEGORY */}
      {catModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '16px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '520px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '18px 24px',
              borderBottom: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc'
            }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800', color: '#0f172a' }}>
                {editingCategory ? 'Chỉnh sửa Danh mục' : 'Thêm mới Danh mục Dịch vụ'}
              </h3>
              <button
                onClick={() => setCatModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveCategory} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div>
                <label style={{ display: 'block', fontWeight: '700', fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                  Tên danh mục <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Tour du lịch, Thuê xe máy, Căn hộ dịch vụ..."
                  value={catFormData.name}
                  onChange={(e) => setCatFormData({ ...catFormData, name: e.target.value })}
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.9rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: '700', fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                  Loại hình dịch vụ <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <select
                  value={catFormData.service_type}
                  onChange={(e) => setCatFormData({ ...catFormData, service_type: e.target.value })}
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.9rem',
                    backgroundColor: '#ffffff',
                    color: '#334155',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                >
                  <option value="bookable">Dịch vụ đặt chỗ (Bookable - Tour có ngày khởi hành, đặt chỗ trực tiếp)</option>
                  <option value="listing">Dịch vụ tin đăng (Listing - Thuê nhà, Xe, Sim 4G, Tuyển dụng)</option>
                </select>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <input
                  type="checkbox"
                  id="cat_is_active"
                  checked={catFormData.is_active}
                  onChange={(e) => setCatFormData({ ...catFormData, is_active: e.target.checked })}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <label htmlFor="cat_is_active" style={{ fontSize: '0.9rem', fontWeight: '600', color: '#334155', cursor: 'pointer' }}>
                  Kích hoạt danh mục này ngay (Đang hoạt động)
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setCatModalOpen(false)}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={catSubmitting}
                  style={{
                    padding: '9px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#2563eb',
                    color: '#ffffff',
                    fontWeight: '700',
                    cursor: catSubmitting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Check size={16} />
                  {catSubmitting ? 'Đang lưu...' : 'Lưu Danh Mục'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL: CREATE / EDIT REGION */}
      {regModalOpen && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '16px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '520px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.2)',
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '18px 24px',
              borderBottom: '1px solid #e2e8f0',
              backgroundColor: '#f8fafc'
            }}>
              <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800', color: '#0f172a' }}>
                {editingRegion ? 'Chỉnh sửa Khu vực' : 'Thêm mới Khu vực Địa bàn'}
              </h3>
              <button
                onClick={() => setRegModalOpen(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={handleSaveRegion} style={{ padding: '24px', display: 'flex', flexDirection: 'column', gap: '18px' }}>
              <div>
                <label style={{ display: 'block', fontWeight: '700', fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                  Tên quận / huyện / địa phương <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Hải Châu, Hoàn Kiếm, Quận 1, Phú Quốc..."
                  value={regFormData.name}
                  onChange={(e) => setRegFormData({ ...regFormData, name: e.target.value })}
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.9rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: '700', fontSize: '0.85rem', color: '#334155', marginBottom: '6px' }}>
                  Tỉnh / Thành phố trực thuộc <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="Ví dụ: Đà Nẵng, Hà Nội, TP. Hồ Chí Minh, Kiên Giang..."
                  value={regFormData.province}
                  onChange={(e) => setRegFormData({ ...regFormData, province: e.target.value })}
                  required
                  style={{
                    width: '100%',
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '0.9rem',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <input
                  type="checkbox"
                  id="reg_is_active"
                  checked={regFormData.is_active}
                  onChange={(e) => setRegFormData({ ...regFormData, is_active: e.target.checked })}
                  style={{ width: '18px', height: '18px', cursor: 'pointer' }}
                />
                <label htmlFor="reg_is_active" style={{ fontSize: '0.9rem', fontWeight: '600', color: '#334155', cursor: 'pointer' }}>
                  Kích hoạt khu vực này ngay (Đang hoạt động)
                </label>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '10px' }}>
                <button
                  type="button"
                  onClick={() => setRegModalOpen(false)}
                  style={{
                    padding: '9px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#475569',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Hủy bỏ
                </button>
                <button
                  type="submit"
                  disabled={regSubmitting}
                  style={{
                    padding: '9px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#059669',
                    color: '#ffffff',
                    fontWeight: '700',
                    cursor: regSubmitting ? 'not-allowed' : 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Check size={16} />
                  {regSubmitting ? 'Đang lưu...' : 'Lưu Khu Vực'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
