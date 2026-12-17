import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { 
  Plus, MessageSquare, Edit, Trash2, CheckCircle, Clock, AlertCircle, FileText, 
  MapPin, Users, Eye, X, RefreshCw, 
  UploadCloud, Image as ImageIcon, Star, AlertTriangle, Filter,
  LogOut, ExternalLink, ShieldCheck, Sparkles, Building2, BarChart3, Search, Inbox, BookOpen, Film, Tag
} from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../../context/AuthContext';
import { useDialog } from '../../context/DialogContext';
import notify from '../../utils/notify';
import NotificationBell from '../../components/NotificationBell';
import TourRouteMap from '../../components/TourRouteMap';
import LocationPickerInput from '../../components/LocationPickerInput';
import ServicePreviewModal from '../../components/ServicePreviewModal';
import ProviderBookingManagement from '../../components/ProviderBookingManagement';
import ProviderContactManagement from '../../components/ProviderContactManagement';
import ProviderRevenueStats from '../../components/ProviderRevenueStats';
import ProviderBusinessProfile from '../../components/ProviderBusinessProfile';
import HandbookArticleManager from '../../components/HandbookArticleManager';
import VideoPromoManager from '../../components/VideoPromoManager';
import VoucherManagerPanel from '../../components/VoucherManagerPanel';
import { 
  getProviderServices, 
  createProviderService, 
  updateProviderService, 
  deleteProviderService,
  getProviderServiceMeta,
  uploadServiceMedia,
  getProviderProfile
} from '../../api/services';

// Helper trích xuất thông báo lỗi an toàn (chuỗi thuần túy) từ response backend DRF
const extractErrorMessage = (error) => {
  if (!error) return 'Đã có lỗi xảy ra. Vui lòng thử lại sau.';
  if (typeof error === 'string') return error;

  const data = error.response?.data;
  if (!data) return error.message || 'Không thể kết nối đến máy chủ.';
  if (typeof data === 'string') return data;
  if (data.detail && typeof data.detail === 'string') return data.detail;
  if (data.error && typeof data.error === 'string') return data.error;

  const extractFirstString = (val) => {
    if (typeof val === 'string') return val;
    if (Array.isArray(val) && val.length > 0) return extractFirstString(val[0]);
    if (typeof val === 'object' && val !== null) {
      for (const k of Object.keys(val)) {
        const sub = extractFirstString(val[k]);
        if (sub) return `${k}: ${sub}`;
      }
    }
    return null;
  };

  const firstMsg = extractFirstString(data);
  if (firstMsg) {
    const fieldDict = {
      price: 'Giá dịch vụ',
      title: 'Tiêu đề dịch vụ',
      description: 'Mô tả dịch vụ',
      category: 'Danh mục dịch vụ',
      region: 'Khu vực hoạt động',
      service_type: 'Loại hình dịch vụ',
      file_url: 'Đường dẫn ảnh',
      media_files: 'Hình ảnh đính kèm',
      non_field_errors: 'Lỗi xác thực',
      detail: 'Chi tiết'
    };
    for (const [enKey, viLabel] of Object.entries(fieldDict)) {
      if (firstMsg.startsWith(`${enKey}:`)) {
        return firstMsg.replace(`${enKey}:`, `${viLabel}:`);
      }
    }
    return firstMsg;
  }

  return 'Dữ liệu không hợp lệ. Vui lòng kiểm tra lại các trường thông tin.';
};

export default function ProviderDashboard() {
  const [searchParams, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { logout, user } = useAuth();
  const dialog = useDialog();
  const [profile, setProfile] = useState(null);
  const [services, setServices] = useState([]);
  const [meta, setMeta] = useState({ categories: [], regions: [], service_types: [] });
  const [loading, setLoading] = useState(true);
  const [activeMainTab, setActiveMainTab] = useState(searchParams.get('tab') || 'revenue'); // 'revenue' | 'services' | 'bookings' | 'contacts' | 'profile'
  const [sidebarSearch, setSidebarSearch] = useState('');

  const handleLogout = async () => {
    try {
      await logout();
      notify.logout('Đã đăng xuất khỏi Cổng đối tác Vietual.');
      navigate('/login');
    } catch {
      navigate('/login');
    }
  };

  useEffect(() => {
    const tabParam = searchParams.get('tab');
    if (tabParam && ['services', 'bookings', 'contacts', 'revenue', 'profile', 'vouchers'].includes(tabParam)) {
      setActiveMainTab(tabParam);
    }
  }, [searchParams]);
  
  // Filters
  const [selectedServiceMode, setSelectedServiceMode] = useState('all'); // 'all' | 'tour' | 'house' | 'vehicle' | 'sim' | 'job'
  const [filterType, setFilterType] = useState('');
  const [filterStatus, setFilterStatus] = useState('');
  
  // Modal State
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingService, setEditingService] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  
  // Preview Modal State
  const [isPreviewOpen, setIsPreviewOpen] = useState(false);

  // Map Modal State
  const [mapModalService, setMapModalService] = useState(null);

  // Multi-image upload state
  const [isDragging, setIsDragging] = useState(false);
  const [uploadingImages, setUploadingImages] = useState(false);
  const [uploadProgressText, setUploadProgressText] = useState('');
  const fileInputRef = useRef(null);

  // Form State
  const initialFormState = {
    category: '',
    region: '',
    service_type: '',
    title: '',
    description: '',
    price: '',
    images: [],
    // Tour specific
    tour_category: 'Du lịch văn hóa & Lịch sử',
    duration_days: 1,
    duration_nights: 0,
    has_child_pricing: false,
    child_free_under_age: 5,
    child_min_age: 5,
    child_max_age: 11,
    child_price: '',
    pickup_type: 'meeting_point',
    meeting_point_address: '',
    cancellation_policy_tier: 'moderate',
    refund_policy: 'Gói Tiêu chuẩn: Hoàn 100% nếu hủy trước 5 ngày khởi hành. Hoàn 80% nếu hủy trước 2-4 ngày. Không hoàn tiền nếu hủy dưới 48h trước giờ đi.',
    is_active_visibility: true,
    status: 'published',
    itinerary: [
      { day: 1, title: '', description: '', location_name: '', lat: null, lng: null }
    ],
    max_seats_per_departure: 20,
    default_departure_time: '08:00',
    departures: [
      { departure_date: '', departure_time: '08:00', seats_available: 20 }
    ],
    // Listing general
    detailed_address: '',
    handover_time: '08:00',
    // House specific
    area_sqm: '',
    min_lease_months: 1,
    allows_short_term: false,
    daily_price: '',
    min_lease_days: 1,
    deposit_amount: '',
    property_type: 'Căn hộ chung cư cao cấp (Condo)',
    bedrooms: '1 phòng ngủ',
    furnishing: 'Đầy đủ nội thất cao cấp (Fully Furnished)',
    pet_friendly: false,
    trc_support: true,
    state_utility: true,
    // Vehicle specific (Thuê xe chi tiết)
    min_rental_days: 1,
    vehicle_type: 'Xe máy tay ga (Scooter)',
    vehicle_model: '',
    vehicle_engine: '125cc',
    vehicle_transmission: 'Tự động (Automatic)',
    vehicle_seats: '2 chỗ',
    vehicle_fuel: 'Xăng (Gasoline)',
    included_helmets: true,
    included_phone_mount: true,
    delivery_available: true,
    // SIM specific
    sim_type: 'eSIM (Kích hoạt qua mã QR online)',
    carrier: 'Viettel',
    data_allowance: '5GB / ngày',
    validity_days: '15 ngày',
    // Job specific
    job_position: '',
    job_type: 'Toàn thời gian (Full-time)',
    language_required: 'Tiếng Anh trôi chảy (Fluent English)',
    extra_attributes: {}
  };

  const [formData, setFormData] = useState(initialFormState);

  // Fetch initial data
  const fetchData = async () => {
    try {
      setLoading(true);
      const [profileData, metaData, servicesData] = await Promise.all([
        getProviderProfile(),
        getProviderServiceMeta(),
        getProviderServices({ 
          service_type: filterType || undefined, 
          status: filterStatus || undefined 
        })
      ]);
      setProfile(profileData);
      setMeta(metaData);
      setServices(servicesData);
    } catch (err) {
      console.error('Lỗi khi tải dữ liệu Provider:', err);
      toast.error(extractErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [filterType, filterStatus]);

  // Các danh mục/loại hình được Admin duyệt cho Provider (ví dụ: ['tour'])
  const approvedCategoriesList = profile?.categories?.filter(c => c.status === 'approved') || [];
  let approvedCategoryKeys = approvedCategoriesList.map(c => c.category);
  // Nếu profile chưa load xong danh mục duyệt nhưng đã có services, lấy theo services thực tế của họ
  if (approvedCategoryKeys.length === 0 && services.length > 0) {
    approvedCategoryKeys = [...new Set(services.map(s => s.service_type))];
  }

  // Phân loại nghiệp vụ CHÍNH XÁC theo danh mục được cấp phép của Provider
  const hasTour = approvedCategoryKeys.includes('tour');
  const hasHouse = approvedCategoryKeys.includes('house');
  const hasVehicle = approvedCategoryKeys.includes('vehicle');
  const hasSim = approvedCategoryKeys.includes('sim');
  const hasJob = approvedCategoryKeys.includes('job');
  const hasListing = hasHouse || hasVehicle || hasSim || hasJob;
  const canUseInquiries = hasListing || hasTour || approvedCategoryKeys.length > 0 || services.length > 0;

  // Tự động chuyển tab phòng trường hợp Provider đổi danh mục hoặc không có quyền xem
  useEffect(() => {
    if (!canUseInquiries && activeMainTab === 'contacts') {
      setActiveMainTab('services');
    }
  }, [canUseInquiries, activeMainTab]);

  // Lọc danh mục phù hợp theo service_type (Tour du lịch, Nhà ở, Thuê xe...)
  const getCategoriesForType = (serviceType) => {
    if (!meta.categories || meta.categories.length === 0) return [];
    if (!serviceType) return meta.categories;

    const type = serviceType.toLowerCase();
    const filtered = meta.categories.filter(cat => {
      const name = cat.name.toLowerCase();
      if (type === 'tour') return name.includes('tour') || cat.service_type === 'bookable';
      if (type === 'house') return name.includes('nhà') || name.includes('căn hộ');
      if (type === 'vehicle') return name.includes('xe');
      if (type === 'sim') return name.includes('sim') || name.includes('viễn thông');
      if (type === 'job') return name.includes('việc') || name.includes('tuyển');
      return true;
    });

    return filtered.length > 0 ? filtered : meta.categories;
  };

  const availableCategories = getCategoriesForType(formData.service_type);

  // Xử lý Upload nhiều file ảnh trực tiếp
  const handleFilesUpload = async (fileList) => {
    if (!fileList || fileList.length === 0) return;
    const files = Array.from(fileList);
    const validTypes = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'];
    const validFiles = [];

    for (const file of files) {
      if (!validTypes.includes(file.type)) {
        toast.error(`Tệp "${file.name}" không hợp lệ. Vui lòng chọn ảnh: JPG, PNG, WEBP hoặc GIF.`);
        continue;
      }
      if (file.size > 10 * 1024 * 1024) {
        toast.error(`Ảnh "${file.name}" vượt quá kích thước 10MB.`);
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    try {
      setUploadingImages(true);
      setUploadProgressText(`Đang tải lên ${validFiles.length} hình ảnh...`);
      
      const res = await uploadServiceMedia(validFiles);
      const newImages = [];
      const apiBase = import.meta.env.VITE_API_BASE_URL || 'http://localhost:8000';

      if (res && Array.isArray(res.files) && res.files.length > 0) {
        res.files.forEach(f => {
          const fullUrl = f.file_url.startsWith('http') ? f.file_url : `${apiBase}${f.file_url}`;
          newImages.push({
            file_url: fullUrl,
            thumbnail_url: fullUrl,
            name: f.original_name || f.filename
          });
        });
      } else if (res && res.file_url) {
        const fullUrl = res.file_url.startsWith('http') ? res.file_url : `${apiBase}${res.file_url}`;
        newImages.push({
          file_url: fullUrl,
          thumbnail_url: fullUrl
        });
      }

      if (newImages.length > 0) {
        setFormData(prev => ({
          ...prev,
          images: [...(prev.images || []), ...newImages]
        }));
        toast.success(`Đã tải lên thành công ${newImages.length} hình ảnh minh họa!`);
      }
    } catch (err) {
      console.error('Lỗi khi tải ảnh:', err);
      toast.error(extractErrorMessage(err) || 'Không thể tải ảnh lên. Vui lòng thử lại.');
    } finally {
      setUploadingImages(false);
      setUploadProgressText('');
      if (fileInputRef.current) {
        fileInputRef.current.value = '';
      }
    }
  };

  const handleFileInputChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      handleFilesUpload(e.target.files);
    }
  };

  // Drag and Drop handlers
  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = (e) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      handleFilesUpload(e.dataTransfer.files);
    }
  };

  // Đặt ảnh làm ảnh bìa chính (di chuyển về vị trí đầu tiên index 0)
  const handleSetCoverImage = (index) => {
    if (index === 0) return;
    setFormData(prev => {
      const list = [...(prev.images || [])];
      const [chosen] = list.splice(index, 1);
      list.unshift(chosen);
      return { ...prev, images: list };
    });
    toast.success('Đã chọn làm ảnh bìa đại diện của dịch vụ!');
  };

  // Xóa ảnh khỏi danh sách
  const handleRemoveImage = (index) => {
    setFormData(prev => ({
      ...prev,
      images: (prev.images || []).filter((_, i) => i !== index)
    }));
  };

  // Mở modal tạo dịch vụ mới
  const openCreateModal = () => {
    setEditingService(null);
    // Tự động chọn loại hình nếu Provider đang lọc theo chuyên mục hoặc chỉ được duyệt 1 loại
    const defaultType = (selectedServiceMode && selectedServiceMode !== 'all' && approvedCategoryKeys.includes(selectedServiceMode))
      ? selectedServiceMode
      : (approvedCategoryKeys.length > 0 ? approvedCategoryKeys[0] : '');
    const cats = getCategoriesForType(defaultType);
    const defaultCat = cats.length > 0 ? String(cats[0].id) : '';
    const defaultRegion = meta.regions.length > 0 ? String(meta.regions[0].id) : '';

    setFormData({
      ...initialFormState,
      service_type: defaultType,
      category: defaultCat,
      region: defaultRegion
    });
    setIsModalOpen(true);
  };

  // Mở modal chỉnh sửa dịch vụ
  const openEditModal = (service) => {
    setEditingService(service);
    
    const existingImages = Array.isArray(service.media_files)
      ? service.media_files.map(m => ({
          file_url: m.file_url,
          thumbnail_url: m.thumbnail_url || m.file_url,
          id: m.id
        }))
      : [];

    setFormData({
      category: String(service.category || ''),
      region: String(service.region || ''),
      service_type: service.service_type || '',
      title: service.title || '',
      description: service.description || '',
      price: service.price || '',
      images: existingImages,
      // Tour
      tour_category: service.tour_detail?.tour_category || 'Du lịch văn hóa & Lịch sử',
      duration_days: service.tour_detail?.duration_days ?? 1,
      duration_nights: service.tour_detail?.duration_nights ?? 0,
      has_child_pricing: Boolean(
        service.tour_detail?.has_child_pricing ??
        (parseFloat(service.tour_detail?.child_price || 0) > 0)
      ),
      child_free_under_age: service.tour_detail?.child_free_under_age ?? 5,
      child_min_age: service.tour_detail?.child_min_age ?? 5,
      child_max_age: service.tour_detail?.child_max_age ?? 11,
      child_price: service.tour_detail?.child_price !== undefined && service.tour_detail?.child_price !== null ? service.tour_detail.child_price : '',
      pickup_type: service.tour_detail?.pickup_type || 'meeting_point',
      meeting_point_address: service.tour_detail?.meeting_point_address || '',
      cancellation_policy_tier: service.tour_detail?.cancellation_policy_tier || 'moderate',
      refund_policy: service.tour_detail?.refund_policy || 'Gói Tiêu chuẩn: Hoàn 100% nếu hủy trước 5 ngày khởi hành. Hoàn 80% nếu hủy trước 2-4 ngày. Không hoàn tiền nếu hủy dưới 48h trước giờ đi.',
      is_active_visibility: service.tour_detail?.is_active_visibility ?? (service.status !== 'hidden'),
      status: service.status || 'published',
      itinerary: service.tour_detail?.itinerary?.length > 0
        ? service.tour_detail.itinerary
        : [{ day: 1, title: '', description: '', location_name: '', lat: null, lng: null }],
      max_seats_per_departure: service.tour_detail?.max_seats_per_departure || 20,
      default_departure_time: service.tour_detail?.default_departure_time || '08:00',
      departures: service.tour_detail?.departures?.length > 0
        ? service.tour_detail.departures.map((d) => ({
            ...d,
            departure_time: d.departure_time ? String(d.departure_time).slice(0, 5) : (service.tour_detail?.default_departure_time || '08:00'),
          }))
        : [{ departure_date: '', departure_time: service.tour_detail?.default_departure_time || '08:00', seats_available: 20 }],
      // Listing general
      detailed_address: service.listing_detail?.extra_attributes?.detailed_address || '',
      handover_time: service.listing_detail?.extra_attributes?.handover_time || (service.service_type === 'house' ? '14:00' : '08:00'),
      // House
      area_sqm: service.listing_detail?.area_sqm || '',
      min_lease_months: service.listing_detail?.min_lease_months || 1,
      allows_short_term: Boolean(service.listing_detail?.allows_short_term),
      daily_price: service.listing_detail?.daily_price || '',
      min_lease_days: service.listing_detail?.min_lease_days || 1,
      deposit_amount: service.listing_detail?.deposit_amount || '',
      property_type: service.listing_detail?.extra_attributes?.property_type || 'Căn hộ chung cư cao cấp (Condo)',
      bedrooms: service.listing_detail?.extra_attributes?.bedrooms || '1 phòng ngủ',
      furnishing: service.listing_detail?.extra_attributes?.furnishing || 'Đầy đủ nội thất cao cấp (Fully Furnished)',
      pet_friendly: !!(
        service.listing_detail?.extra_attributes?.pet_friendly ??
        service.listing_detail?.extra_attributes?.house_rules?.pet_friendly
      ),
      trc_support:
        service.listing_detail?.extra_attributes?.trc_support !== undefined
          ? !!service.listing_detail.extra_attributes.trc_support
          : service.listing_detail?.extra_attributes?.TRC_registration !== undefined
          ? !!service.listing_detail.extra_attributes.TRC_registration
          : true,
      state_utility:
        service.listing_detail?.extra_attributes?.state_utility !== undefined
          ? !!service.listing_detail.extra_attributes.state_utility
          : service.listing_detail?.extra_attributes?.state_utility_price !== undefined
          ? !!service.listing_detail.extra_attributes.state_utility_price
          : true,
      // Vehicle details
      min_rental_days: service.listing_detail?.extra_attributes?.min_rental_days || 1,
      vehicle_type: service.listing_detail?.extra_attributes?.vehicle_type || 'Xe máy tay ga (Scooter)',
      vehicle_model: service.listing_detail?.extra_attributes?.vehicle_model || '',
      vehicle_engine: service.listing_detail?.extra_attributes?.vehicle_engine || '125cc',
      vehicle_transmission: service.listing_detail?.extra_attributes?.vehicle_transmission || 'Tự động (Automatic)',
      vehicle_seats: service.listing_detail?.extra_attributes?.vehicle_seats || '2 chỗ',
      vehicle_fuel: service.listing_detail?.extra_attributes?.vehicle_fuel || 'Xăng (Gasoline)',
      included_helmets: service.listing_detail?.extra_attributes?.included_helmets !== undefined ? !!service.listing_detail.extra_attributes.included_helmets : true,
      included_phone_mount: service.listing_detail?.extra_attributes?.included_phone_mount !== undefined ? !!service.listing_detail.extra_attributes.included_phone_mount : true,
      delivery_available: service.listing_detail?.extra_attributes?.delivery_available !== undefined ? !!service.listing_detail.extra_attributes.delivery_available : true,
      // SIM
      sim_type: service.listing_detail?.extra_attributes?.sim_type || 'eSIM (Kích hoạt qua mã QR online)',
      carrier: service.listing_detail?.extra_attributes?.carrier || 'Viettel',
      data_allowance: service.listing_detail?.extra_attributes?.data_allowance || '5GB / ngày',
      validity_days: service.listing_detail?.extra_attributes?.validity_days || '15 ngày',
      // Job
      job_position: service.listing_detail?.extra_attributes?.job_position || service.title || '',
      job_type: service.listing_detail?.extra_attributes?.job_type || 'Toàn thời gian (Full-time)',
      language_required: service.listing_detail?.extra_attributes?.language_required || 'Tiếng Anh trôi chảy (Fluent English)',
      extra_attributes: service.listing_detail?.extra_attributes || {}
    });

    setIsModalOpen(true);
  };

  // Xóa dịch vụ (hỗ trợ phát hiện ProtectedError khi có booking và chuyển sang Tạm ẩn bằng Custom Dialog)
  const handleDeleteService = async (serviceId) => {
    const confirmed = await dialog.confirm({
      title: 'Xác nhận xóa dịch vụ',
      message: 'Bạn có chắc chắn muốn xóa dịch vụ này khỏi danh sách không? Thao tác xóa vĩnh viễn không thể hoàn tác.',
      confirmText: 'Xóa dịch vụ',
      cancelText: 'Giữ lại',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      const res = await deleteProviderService(serviceId);
      if (res?.soft_deleted) {
        notify.info('Đã chuyển sang Tạm ẩn', res.message || 'Dịch vụ đã được ẩn khỏi Sàn khách du lịch.');
      } else {
        notify.success('Đã xóa dịch vụ', res?.message || 'Dịch vụ đã được xóa hoàn toàn khỏi hệ thống.');
      }
      fetchData();
    } catch (err) {
      const errData = err.response?.data;
      if (errData?.has_bookings) {
        const confirmHide = await dialog.confirm({
          title: 'Dịch vụ đã phát sinh đơn đặt chỗ',
          message: `${errData.error}\n\n${errData.detail}\n\nBạn có muốn chuyển ngay dịch vụ này sang trạng thái "Tạm ẩn" (Ngừng nhận khách) không?`,
          confirmText: 'Chuyển sang Tạm ẩn',
          cancelText: 'Đóng',
          variant: 'warning',
        });
        if (confirmHide) {
          try {
            const softRes = await deleteProviderService(serviceId, { soft_delete: true });
            notify.success('Đã chuyển sang Tạm ẩn', softRes?.message || 'Dịch vụ đã ngừng hiển thị nhận khách trên Sàn.');
            fetchData();
          } catch (softErr) {
            notify.error('Không thể cập nhật trạng thái', extractErrorMessage(softErr));
          }
        }
      } else {
        notify.error('Không thể xóa dịch vụ', extractErrorMessage(err));
      }
    }
  };

  // Xử lý gửi Form Đăng/Sửa dịch vụ
  const handleSubmit = async (e) => {
    e.preventDefault();
    setSubmitting(true);

    try {
      const payload = {
        category: parseInt(formData.category),
        region: parseInt(formData.region),
        title: formData.title.trim(),
        description: formData.description.trim(),
        price: parseFloat(formData.price) || 0
      };

      payload.service_type = editingService ? editingService.service_type : formData.service_type;

      // Xử lý danh sách ảnh minh họa (ServiceMedia)
      if (formData.images && formData.images.length > 0) {
        payload.media_files = formData.images.map((img, idx) => ({
          media_type: 'image',
          file_url: typeof img === 'string' ? img : img.file_url,
          thumbnail_url: typeof img === 'string' ? img : (img.thumbnail_url || img.file_url),
          order_index: idx
        }));
      } else {
        payload.media_files = [];
      }

      // Thêm dữ liệu đa hình theo loại hình dịch vụ
      const activeType = editingService ? editingService.service_type : formData.service_type;
      if (activeType === 'tour') {
        if (formData.pickup_type === 'meeting_point' && !(formData.meeting_point_address || '').trim()) {
          notify.warning(
            'Thiếu địa chỉ điểm tập trung',
            'Bạn đang chọn "Đón tập trung tại điểm hẹn". Vui lòng nhập địa chỉ cụ thể để hệ thống chỉ đường Google Maps cho du khách.'
          );
          setSubmitting(false);
          return;
        }
        const hasChild = !!formData.has_child_pricing;
        const freeUnderAge = parseInt(formData.child_free_under_age);
        const childMinAge = parseInt(formData.child_min_age);
        const childMaxAge = parseInt(formData.child_max_age);
        const parsedChildPrice = formData.child_price !== '' && formData.child_price !== null ? parseFloat(formData.child_price) : 0;

        if (hasChild) {
          if (childMinAge > childMaxAge) {
            notify.warning('Khoảng tuổi trẻ em chưa hợp lệ', 'Tuổi bắt đầu tính vé trẻ em không được lớn hơn tuổi tối đa.');
            setSubmitting(false);
            return;
          }
          if (freeUnderAge > childMinAge) {
            notify.warning('Mức tuổi miễn phí chưa hợp lệ', 'Độ tuổi được miễn phí (dưới X tuổi) không được vượt quá tuổi bắt đầu tính vé trẻ em.');
            setSubmitting(false);
            return;
          }
          if (parsedChildPrice <= 0) {
            notify.warning('Thiếu giá vé trẻ em', 'Vui lòng nhập mức giá vé trẻ em lớn hơn 0 khi bật tùy chọn tính tiền trẻ em.');
            setSubmitting(false);
            return;
          }
        }

        payload.tour_detail = {
          tour_category: formData.tour_category || 'Du lịch văn hóa & Lịch sử',
          duration_days: parseInt(formData.duration_days) || 1,
          duration_nights: parseInt(formData.duration_nights) || 0,
          has_child_pricing: hasChild,
          child_free_under_age: Number.isNaN(freeUnderAge) ? 5 : freeUnderAge,
          child_min_age: Number.isNaN(childMinAge) ? 5 : childMinAge,
          child_max_age: Number.isNaN(childMaxAge) ? 11 : childMaxAge,
          child_price: hasChild ? parsedChildPrice : 0,
          pickup_type: formData.pickup_type || 'meeting_point',
          meeting_point_address: formData.pickup_type === 'meeting_point' ? (formData.meeting_point_address || '').trim() : '',
          cancellation_policy_tier: formData.cancellation_policy_tier || 'moderate',
          refund_policy: (formData.refund_policy || '').trim(),
          is_active_visibility: formData.status !== 'hidden',
          itinerary: formData.itinerary.filter(it => it.title || it.description),
          max_seats_per_departure: parseInt(formData.max_seats_per_departure) || 20,
          default_departure_time: formData.default_departure_time || '08:00',
          departures: formData.departures
            .filter(d => d.departure_date)
            .map(d => ({
              departure_date: d.departure_date,
              departure_time: d.departure_time || formData.default_departure_time || '08:00',
              seats_available: parseInt(d.seats_available) || 20,
            }))
        };
        if (formData.status) {
          payload.status = formData.status;
        }
      } else if (activeType === 'vehicle') {
        // THUÊ XE: Không có diện tích, lưu thông số xe chi tiết & địa chỉ giao nhận
        payload.listing_detail = {
          area_sqm: null,
          min_lease_months: null,
          extra_attributes: {
            ...(formData.extra_attributes || {}),
            detailed_address: (formData.detailed_address || '').trim(),
            handover_time: formData.handover_time || '08:00',
            min_rental_days: parseInt(formData.min_rental_days) || 1,
            rental_unit: 'day',
            vehicle_type: formData.vehicle_type || 'Xe máy tay ga (Scooter)',
            vehicle_model: (formData.vehicle_model || '').trim(),
            vehicle_engine: formData.vehicle_engine || '125cc',
            vehicle_transmission: formData.vehicle_transmission || 'Tự động (Automatic)',
            vehicle_seats: formData.vehicle_seats || '2 chỗ',
            vehicle_fuel: formData.vehicle_fuel || 'Xăng (Gasoline)',
            included_helmets: !!formData.included_helmets,
            included_phone_mount: !!formData.included_phone_mount,
            delivery_available: !!formData.delivery_available
          }
        };
      } else if (activeType === 'house') {
        if (formData.allows_short_term && (!formData.daily_price || parseFloat(formData.daily_price) <= 0)) {
          notify.warning('Thiếu đơn giá thuê theo ngày', 'Vui lòng nhập đơn giá thuê theo ngày (VND/ngày) khi bật cho phép thuê ngắn ngày.');
          setSubmitting(false);
          return;
        }
        payload.listing_detail = {
          area_sqm: formData.area_sqm ? parseFloat(formData.area_sqm) : null,
          min_lease_months: parseInt(formData.min_lease_months) || 1,
          allows_short_term: !!formData.allows_short_term,
          daily_price: formData.allows_short_term && formData.daily_price ? parseFloat(formData.daily_price) : null,
          min_lease_days: parseInt(formData.min_lease_days) || 1,
          deposit_amount: formData.deposit_amount ? parseFloat(formData.deposit_amount) : null,
          extra_attributes: {
            ...(formData.extra_attributes || {}),
            detailed_address: (formData.detailed_address || '').trim(),
            handover_time: formData.handover_time || '14:00',
            property_type: formData.property_type || 'Căn hộ chung cư',
            bedrooms: formData.bedrooms || '1 phòng ngủ',
            furnishing: formData.furnishing || 'Đầy đủ nội thất',
            pet_friendly: !!formData.pet_friendly,
            trc_support: !!formData.trc_support,
            TRC_registration: !!formData.trc_support,
            state_utility: !!formData.state_utility,
            state_utility_price: !!formData.state_utility
          }
        };
      } else if (activeType === 'sim') {
        // SIM: Loại bỏ diện tích/tháng, lưu gói cước data & nhà mạng
        payload.listing_detail = {
          area_sqm: null,
          min_lease_months: null,
          extra_attributes: {
            ...(formData.extra_attributes || {}),
            sim_type: formData.sim_type || 'eSIM',
            carrier: formData.carrier || 'Viettel',
            data_allowance: formData.data_allowance || '5GB / ngày',
            validity_days: formData.validity_days || '15 ngày'
          }
        };
      } else if (activeType === 'job') {
        // VIỆC LÀM: Loại bỏ diện tích/tháng, lưu vị trí & yêu cầu ngôn ngữ
        payload.listing_detail = {
          area_sqm: null,
          min_lease_months: null,
          extra_attributes: {
            ...(formData.extra_attributes || {}),
            job_position: (formData.job_position || formData.title || '').trim(),
            job_type: formData.job_type || 'Toàn thời gian (Full-time)',
            language_required: formData.language_required || 'Tiếng Anh',
            detailed_address: (formData.detailed_address || '').trim()
          }
        };
      }

      if (editingService) {
        await updateProviderService(editingService.id, payload);
        toast.success('Cập nhật dịch vụ thành công! Đã gửi hồ sơ duyệt lại tới quản trị viên.');
      } else {
        await createProviderService(payload);
        toast.success('Đăng tải dịch vụ mới thành công! Dịch vụ đang chờ quản trị viên phê duyệt.');
      }

      setIsModalOpen(false);
      fetchData();
    } catch (err) {
      console.error('Lỗi khi lưu dịch vụ:', err);
      toast.error(extractErrorMessage(err));
    } finally {
      setSubmitting(false);
    }
  };

  // Helper hiển thị badge trạng thái
  const renderStatusBadge = (status) => {
    switch (status) {
      case 'approved':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
            <CheckCircle className="w-3.5 h-3.5" /> Đã duyệt & Hiển thị
          </span>
        );
      case 'pending_review':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-50 text-amber-700 border border-amber-200">
            <Clock className="w-3.5 h-3.5" /> Chờ Admin duyệt
          </span>
        );
      case 'rejected':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-red-50 text-red-700 border border-red-200">
            <AlertCircle className="w-3.5 h-3.5" /> Bị từ chối
          </span>
        );
      case 'inactive':
        return (
          <span className="flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 border border-slate-200">
            Tạm dừng
          </span>
        );
      default:
        return null;
    }
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center', minHeight: '60vh' }}>
        <RefreshCw className="animate-spin text-blue-600" size={36} />
        <span style={{ marginLeft: '12px', fontSize: '16px', color: '#64748b' }}>Đang tải bảng điều khiển...</span>
      </div>
    );
  }

  const rejectedServicesCount = services.filter((s) => s.status === 'rejected').length;
  const partnerDisplayName =
    profile?.business_name || user?.full_name || (user?.email ? user.email.split('@')[0] : 'Đối tác Vietual');

  const partnerNavItems = [
    {
      id: 'revenue',
      label: 'Dashboard',
      subLabel: 'Thống kê & Doanh thu',
      icon: BarChart3,
      visible: true,
      badge: 0,
    },
    {
      id: 'services',
      label: 'Quản lý Dịch vụ',
      subLabel: 'Tours & Bài đăng',
      icon: FileText,
      visible: true,
      badge: services.length || 0,
      badgeColor: rejectedServicesCount > 0 ? '#ef4444' : '#2563eb',
    },
    {
      id: 'bookings',
      label: 'Đơn đặt chỗ & Khách',
      subLabel: 'Lịch trình & Khách hàng',
      icon: Users,
      visible: hasTour || hasHouse || hasVehicle || hasSim,
      badge: 0,
    },
    {
      id: 'contacts',
      label: 'Hỏi đáp & Tư vấn',
      subLabel: 'Yêu cầu liên hệ khách',
      icon: MessageSquare,
      visible: canUseInquiries,
      badge: 0,
    },
    {
      id: 'vouchers',
      label: 'Mã giảm giá (Voucher)',
      subLabel: 'Khuyến mãi & Ưu đãi',
      icon: Tag,
      visible: true,
      badge: 0,
    },
    {
      id: 'handbook',
      label: 'Bài viết Cẩm nang',
      subLabel: 'Bài viết & Quán ăn',
      icon: BookOpen,
      visible: true,
      badge: 0,
    },
    {
      id: 'videos',
      label: 'Video Quảng bá',
      subLabel: 'Reels & Trải nghiệm',
      icon: Film,
      visible: true,
      badge: 0,
    },
    {
      id: 'profile',
      label: 'Hồ sơ Đại lý',
      subLabel: 'Giấy phép & STK Napas',
      icon: Building2,
      visible: true,
      badge: 0,
    },
  ].filter((item) => item.visible);

  const filteredPartnerNav = partnerNavItems.filter((item) => {
    const q = sidebarSearch.trim().toLowerCase();
    if (!q) return true;
    return item.label.toLowerCase().includes(q) || item.subLabel.toLowerCase().includes(q);
  });

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        backgroundColor: '#f5f7fb',
        color: '#0f172a',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      }}
    >
      {/* =========================================================================
          LEFT WHITE SIDEBAR (ĐỒNG BỘ GIAO DIỆN HIỆN ĐẠI VỚI ADMIN PORTAL)
          ========================================================================= */}
      <aside
        style={{
          width: '264px',
          flexShrink: 0,
          backgroundColor: '#ffffff',
          borderRight: '1px solid #eef2f6',
          borderTopRightRadius: '26px',
          borderBottomRightRadius: '26px',
          boxShadow: '6px 0 28px rgba(15, 23, 42, 0.035)',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '24px 18px',
          position: 'sticky',
          top: 0,
          height: '100vh',
          overflowY: 'auto',
          zIndex: 40,
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* PARTNER PROFILE HEADER */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              padding: '4px 6px 16px',
              borderBottom: '1px solid #f1f5f9',
            }}
          >
            <div
              style={{
                width: '46px',
                height: '46px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #0284c7, #4f46e5)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 800,
                fontSize: '1.05rem',
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)',
                border: '2px solid #e0f2fe',
                flexShrink: 0,
              }}
            >
              {partnerDisplayName.charAt(0).toUpperCase()}
            </div>
            <div style={{ minWidth: 0, flex: 1 }}>
              <div
                style={{
                  fontWeight: 800,
                  fontSize: '0.92rem',
                  color: '#0f172a',
                  whiteSpace: 'nowrap',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                }}
                title={partnerDisplayName}
              >
                {partnerDisplayName}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '5px', marginTop: '3px' }}>
                {approvedCategoriesList.length > 0 ? (
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      fontSize: '0.72rem',
                      color: '#059669',
                      fontWeight: 700,
                    }}
                  >
                    <ShieldCheck size={12} /> Đã xác thực
                  </span>
                ) : (
                  <span style={{ fontSize: '0.72rem', color: '#d97706', fontWeight: 700 }}>
                    Chờ duyệt hồ sơ
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* SEARCH PILL INPUT */}
          <div style={{ position: 'relative', padding: '0 4px' }}>
            <Search
              size={15}
              color="#94a3b8"
              style={{ position: 'absolute', left: '16px', top: '50%', transform: 'translateY(-50%)' }}
            />
            <input
              type="text"
              value={sidebarSearch}
              onChange={(e) => setSidebarSearch(e.target.value)}
              placeholder="Tìm nhanh mục đối tác..."
              style={{
                width: '100%',
                padding: '9px 14px 9px 36px',
                borderRadius: '999px',
                border: '1px solid #e2e8f0',
                backgroundColor: '#f8fafc',
                fontSize: '0.8rem',
                color: '#334155',
                outline: 'none',
              }}
            />
          </div>

          {/* VERTICAL NAVIGATION ITEMS */}
          <nav style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
            {filteredPartnerNav.map((item) => {
              const IconComp = item.icon;
              const isActive = activeMainTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveMainTab(item.id)}
                  style={{
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px',
                    padding: '11px 14px',
                    borderRadius: '14px',
                    border: 'none',
                    backgroundColor: isActive ? '#f0f5ff' : 'transparent',
                    color: isActive ? '#0f172a' : '#475569',
                    fontSize: '0.88rem',
                    fontWeight: isActive ? 800 : 600,
                    cursor: 'pointer',
                    textAlign: 'left',
                    boxShadow: isActive ? '0 8px 20px -6px rgba(37, 99, 235, 0.16)' : 'none',
                    transition: 'all 0.18s ease',
                  }}
                >
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '12px', minWidth: 0 }}>
                    <IconComp
                      size={18}
                      color={isActive ? '#2563eb' : '#64748b'}
                      strokeWidth={isActive ? 2.3 : 1.9}
                    />
                    <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      {item.label}
                    </span>
                  </span>

                  {item.badge > 0 && (
                    <span
                      style={{
                        backgroundColor: item.badgeColor || '#2563eb',
                        color: '#ffffff',
                        borderRadius: '999px',
                        padding: '2px 7px',
                        fontSize: '0.7rem',
                        fontWeight: 800,
                        flexShrink: 0,
                      }}
                    >
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>

          {/* QUYỀN HOẠT ĐỘNG ĐƯỢC CẤP PHÉP (GIỮ NGUYÊN THÔNG TIN ĐẦY ĐỦ) */}
          <div
            style={{
              padding: '12px',
              borderRadius: '14px',
              backgroundColor: '#f8fafc',
              border: '1px solid #eef2f6',
              display: 'flex',
              flexDirection: 'column',
              gap: '7px',
            }}
          >
            <span style={{ fontSize: '0.73rem', fontWeight: 700, color: '#64748b' }}>
              Quyền hoạt động đã duyệt:
            </span>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px' }}>
              {approvedCategoriesList.length > 0 ? (
                approvedCategoriesList.map((cat) => {
                  const metaType = meta.service_types.find((st) => st.value === cat.category);
                  return (
                    <span
                      key={cat.id}
                      style={{
                        backgroundColor: '#eff6ff',
                        color: '#1d4ed8',
                        padding: '2px 8px',
                        borderRadius: '999px',
                        fontSize: '0.7rem',
                        fontWeight: 700,
                        border: '1px solid #bfdbfe',
                      }}
                    >
                      ✓ {metaType ? metaType.label : cat.category_display || cat.category.toUpperCase()}
                    </span>
                  );
                })
              ) : (
                <span style={{ color: '#dc2626', fontSize: '0.73rem', fontWeight: 600 }}>
                  Chưa có danh mục được phê duyệt.
                </span>
              )}
            </div>
          </div>
        </div>

        {/* SIDEBAR FOOTER: EXTERNAL LINK & LOGOUT */}
        <div
          style={{
            paddingTop: '16px',
            borderTop: '1px solid #f1f5f9',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div
            style={{
              padding: '8px 12px',
              borderRadius: '12px',
              backgroundColor: '#f8fafc',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              fontSize: '0.75rem',
              color: '#64748b',
            }}
          >
            <span>
              <strong style={{ color: '#0f172a' }}>VIET</strong>
              <strong style={{ color: '#0284c7' }}>UAL</strong> Partner
            </span>
            <a
              href="/services"
              target="_blank"
              rel="noopener noreferrer"
              style={{
                color: '#0284c7',
                textDecoration: 'none',
                fontWeight: 700,
                display: 'inline-flex',
                alignItems: 'center',
                gap: '3px',
              }}
              title="Mở giao diện khách du lịch xem dịch vụ trên Sàn"
            >
              Xem trang khách <ExternalLink size={12} />
            </a>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            style={{
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              padding: '10px 14px',
              backgroundColor: 'transparent',
              color: '#475569',
              border: '1px solid transparent',
              borderRadius: '12px',
              cursor: 'pointer',
              fontSize: '0.88rem',
              fontWeight: 700,
              textAlign: 'left',
              transition: 'all 0.15s',
            }}
          >
            <LogOut size={18} color="#ef4444" />
            <span>Đăng xuất</span>
          </button>
        </div>
      </aside>

      {/* =========================================================================
          MAIN CONTENT SHELL (CLEAN TOP BAR + WORKSPACE)
          ========================================================================= */}
      <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column' }}>
        <header
          style={{
            padding: '22px 32px 10px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          <div>
            <h1
              style={{
                fontSize: '1.6rem',
                fontWeight: 800,
                color: '#0f172a',
                margin: 0,
                letterSpacing: '-0.025em',
              }}
            >
              {activeMainTab === 'revenue' && 'Dashboard'}
              {activeMainTab === 'services' && 'Quản lý Dịch vụ & Bài đăng'}
              {activeMainTab === 'bookings' &&
                (hasTour ? 'Quản lý Khách đặt Tour & Lịch trình' : 'Quản lý Đơn đặt chỗ & Giữ chỗ')}
              {activeMainTab === 'contacts' && 'Hộp thư Hỏi đáp & Tư vấn Khách hàng'}
              {activeMainTab === 'profile' && 'Hồ sơ Doanh nghiệp & Giấy phép Hoạt động'}
            </h1>
            <span style={{ fontSize: '0.8rem', color: '#64748b', fontWeight: 500 }}>
              {profile?.business_name || user?.email || 'Đại lý đối tác'} • Cổng Đối tác Nhà cung cấp Vietual
            </span>
          </div>

          {/* RIGHT ACTION CLUSTER */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
            {activeMainTab === 'services' && (
              <button
                type="button"
                onClick={openCreateModal}
                disabled={approvedCategoryKeys.length === 0}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '9px 18px',
                  backgroundColor: approvedCategoryKeys.length === 0 ? '#94a3b8' : '#2563eb',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '12px',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: approvedCategoryKeys.length === 0 ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 12px rgba(37, 99, 235, 0.22)',
                }}
              >
                <Plus size={17} /> Đăng tải Dịch vụ mới
              </button>
            )}

            {canUseInquiries && (
              <button
                type="button"
                onClick={() => setActiveMainTab('contacts')}
                title="Hộp thư hỏi đáp & tư vấn khách hàng"
                style={{
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  color: '#334155',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
                }}
              >
                <Inbox size={18} />
              </button>
            )}

            {(hasTour || hasHouse || hasVehicle || hasSim) && (
              <button
                type="button"
                onClick={() => setActiveMainTab('bookings')}
                title="Quản lý đơn đặt chỗ & lịch trình"
                style={{
                  position: 'relative',
                  width: '40px',
                  height: '40px',
                  borderRadius: '12px',
                  backgroundColor: '#ffffff',
                  border: '1px solid #e2e8f0',
                  color: '#2563eb',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
                }}
              >
                <FileText size={18} />
                <span
                  style={{
                    position: 'absolute',
                    top: '-8px',
                    backgroundColor: '#1e293b',
                    color: '#ffffff',
                    fontSize: '9px',
                    fontWeight: 700,
                    padding: '1px 5px',
                    borderRadius: '4px',
                  }}
                >
                  đơn
                </span>
              </button>
            )}

            <div
              style={{
                width: '40px',
                height: '40px',
                borderRadius: '12px',
                backgroundColor: '#ffffff',
                border: '1px solid #e2e8f0',
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.03)',
              }}
            >
              <NotificationBell />
            </div>
          </div>
        </header>

        {/* Main Workspace Body */}
        <div style={{ maxWidth: '1520px', width: '100%', margin: '0 auto', padding: '10px 32px 32px', flex: 1 }}>
      
      {/* Hidden File Input for Multiple Image Upload */}
      <input
        type="file"
        ref={fileInputRef}
        onChange={handleFileInputChange}
        style={{ display: 'none' }}
        multiple
        accept="image/jpeg,image/png,image/webp,image/gif"
      />

      {activeMainTab === 'revenue' ? (
        <ProviderRevenueStats providerProfile={profile} onNavigateTab={setActiveMainTab} />
      ) : activeMainTab === 'vouchers' ? (
        <VoucherManagerPanel mode="provider" services={services} />
      ) : activeMainTab === 'handbook' ? (
        <HandbookArticleManager mode="provider" />
      ) : activeMainTab === 'videos' ? (
        <VideoPromoManager mode="provider" />
      ) : activeMainTab === 'profile' ? (
        <ProviderBusinessProfile profile={profile} onProfileUpdated={fetchData} />
      ) : activeMainTab === 'bookings' ? (
        <ProviderBookingManagement providerProfile={profile} hasTour={hasTour} hasHouse={hasHouse} hasVehicle={hasVehicle} hasSim={hasSim} />
      ) : activeMainTab === 'contacts' && canUseInquiries ? (
        <ProviderContactManagement providerProfile={profile} hasHouse={hasHouse} hasTour={hasTour} />
      ) : (
        <>
          {/* THÔNG BÁO NỔI BẬT NẾU CÓ BÀI BỊ ADMIN TỪ CHỐI (YÊU CẦU 3) */}
      {services.filter(s => s.status === 'rejected').length > 0 && (
        <div style={{
          backgroundColor: '#fef2f2',
          border: '2px solid #f87171',
          borderRadius: '12px',
          padding: '16px 20px',
          marginBottom: '24px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          boxShadow: '0 4px 6px -1px rgba(239, 68, 68, 0.1)',
          animation: 'fadeIn 0.2s ease-out'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              backgroundColor: '#fee2e2',
              borderRadius: '10px',
              padding: '10px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#dc2626'
            }}>
              <AlertTriangle size={24} />
            </div>
            <div>
              <h4 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#991b1b' }}>
                Bạn có {services.filter(s => s.status === 'rejected').length} dịch vụ cần chỉnh sửa và gửi duyệt lại
              </h4>
              <p style={{ margin: '4px 0 0', fontSize: '13px', color: '#b91c1c' }}>
                Quản trị viên đã gửi lý do từ chối cụ thể. Vui lòng kiểm tra và bấm "Sửa lại và gửi duyệt lại" để bài đăng được xét duyệt lại.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setFilterStatus('rejected');
              window.scrollTo({ top: 380, behavior: 'smooth' });
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px',
              padding: '10px 18px',
              backgroundColor: '#dc2626',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 2px 4px rgba(220, 38, 38, 0.2)',
              transition: 'all 0.15s'
            }}
          >
            <Filter size={16} /> Lọc dịch vụ bị từ chối ngay
          </button>
        </div>
      )}

      {/* THANH CHUYỂN ĐỔI CHẾ ĐỘ XEM CHUYÊN BIỆT THEO LOẠI DỊCH VỤ CỦA PROVIDER */}
      {approvedCategoryKeys.length > 1 ? (
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '14px',
          padding: '8px',
          marginBottom: '20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          overflowX: 'auto',
          boxShadow: '0 1px 3px rgba(0,0,0,0.03)'
        }}>
          <span style={{ fontSize: '12px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', padding: '0 10px', whiteSpace: 'nowrap' }}>
            Chế độ xem:
          </span>
          {[
            { key: 'all', label: 'Tất cả dịch vụ của bạn', icon: '🌐', color: '#0f172a' },
            { key: 'tour', label: 'Tour du lịch', icon: '🧭', color: '#0284c7' },
            { key: 'house', label: 'Căn hộ & Nhà ở', icon: '🏠', color: '#7c3aed' },
            { key: 'vehicle', label: 'Thuê xe tự lái', icon: '🛵', color: '#ea580c' },
            { key: 'sim', label: 'SIM & Viễn thông', icon: '📱', color: '#059669' },
            { key: 'job', label: 'Việc làm & Tuyển dụng', icon: '💼', color: '#d97706' }
          ].filter(mode => mode.key === 'all' || approvedCategoryKeys.includes(mode.key)).map(mode => {
            const isActive = selectedServiceMode === mode.key;
            const count = mode.key === 'all' 
              ? services.length 
              : services.filter(s => s.service_type === mode.key).length;

            return (
              <button
                key={mode.key}
                type="button"
                onClick={() => {
                  setSelectedServiceMode(mode.key);
                  setFilterType(mode.key === 'all' ? '' : mode.key);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '8px 14px',
                  borderRadius: '10px',
                  border: isActive ? `1.5px solid ${mode.color}` : '1px solid transparent',
                  backgroundColor: isActive ? (mode.key === 'all' ? '#f1f5f9' : `${mode.color}15`) : 'transparent',
                  color: isActive ? mode.color : '#475569',
                  fontSize: '13px',
                  fontWeight: isActive ? '800' : '600',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease'
                }}
              >
                <span>{mode.icon}</span>
                <span>{mode.label}</span>
                <span style={{
                  padding: '1px 6px',
                  borderRadius: '10px',
                  fontSize: '11px',
                  fontWeight: '700',
                  backgroundColor: isActive ? mode.color : '#e2e8f0',
                  color: isActive ? '#ffffff' : '#475569'
                }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>
      ) : approvedCategoryKeys.length === 1 ? (
        <div style={{
          backgroundColor: '#ffffff',
          borderRadius: '12px',
          padding: '12px 20px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '12px',
          marginBottom: '20px',
          boxShadow: '0 1px 3px rgba(0,0,0,0.02)'
        }}>
          <span style={{ fontSize: '13px', fontWeight: '700', color: '#334155' }}>Lĩnh vực hoạt động đã duyệt:</span>
          <span style={{
            backgroundColor: '#eff6ff',
            color: '#1d4ed8',
            padding: '4px 12px',
            borderRadius: '8px',
            fontSize: '13px',
            fontWeight: '800',
            border: '1px solid #bfdbfe'
          }}>
            {meta.service_types.find(st => st.value === approvedCategoryKeys[0])?.label || approvedCategoryKeys[0].toUpperCase()}
          </span>
          <span style={{ fontSize: '12.5px', color: '#64748b' }}>
            (Toàn bộ giao diện được tối ưu riêng biệt cho {meta.service_types.find(st => st.value === approvedCategoryKeys[0])?.label || approvedCategoryKeys[0]})
          </span>
        </div>
      ) : null}

      {/* THẺ KPI METRICS CHUYÊN BIỆT - CHỈ HIỂN THỊ DỊCH VỤ MÀ PROVIDER ĐƯỢC DUYỆT */}
      {(() => {
        const activeKpi = approvedCategoryKeys.length === 1 ? approvedCategoryKeys[0] : selectedServiceMode;

        if (activeKpi === 'tour' && hasTour) {
          return (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #0284c7' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>TỔNG SỐ TOUR DU LỊCH</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'tour').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#64748b' }}>Đang quản lý trên Sàn</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #16a34a' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>TOUR ĐANG MỞ BÁN</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#16a34a', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'tour' && s.status === 'approved').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#16a34a' }}>✓ Đã kiểm duyệt sẵn sàng đón khách</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #d97706' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>CHỜ ADMIN PHÊ DUYỆT</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#d97706', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'tour' && s.status === 'pending_review').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#d97706' }}>⏳ Đang chờ kiểm duyệt nội dung</span>
              </div>
            </div>
          );
        }

        if (activeKpi === 'house' && hasHouse) {
          return (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #7c3aed' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>CĂN HỘ / NHÀ Ở CHO THUÊ</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#7c3aed', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'house').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#64748b' }}>Đang niêm yết trên hệ thống</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #059669' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>HỖ TRỢ TẠM TRÚ (TRC)</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#059669', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'house' && s.extra_attributes?.trc_support).length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#059669' }}>🛂 Đăng ký tạm trú cho khách nước ngoài</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #ea580c' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>CHO NUÔI THÚ CƯNG</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#ea580c', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'house' && s.extra_attributes?.pet_friendly).length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#ea580c' }}>🐾 Căn hộ Pet-friendly</span>
              </div>
            </div>
          );
        }

        if (activeKpi === 'vehicle' && hasVehicle) {
          return (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #ea580c' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>TỔNG XE CHO THUÊ</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#ea580c', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'vehicle').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#64748b' }}>Đang niêm yết trong đội xe</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #0284c7' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>GIAO XE TẬN KHÁCH SẠN</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'vehicle' && s.extra_attributes?.delivery_available).length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#0284c7' }}>🛵 Hỗ trợ giao nhận tận nơi</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #16a34a' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>SẴN SÀNG BÀN GIAO</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#16a34a', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'vehicle' && s.status === 'approved').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#16a34a' }}>✓ Khách nước ngoài có thể đặt ngay</span>
              </div>
            </div>
          );
        }

        if (activeKpi === 'sim' && hasSim) {
          return (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #059669' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>GÓI SIM & ESIM 4G</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#059669', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'sim').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#64748b' }}>Gói cước viễn thông cho khách</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #0284c7' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>GÓI ESIM KỸ THUẬT SỐ</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#0284c7', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'sim' && s.extra_attributes?.sim_type?.toLowerCase()?.includes('esim')).length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#0284c7' }}>📱 Nhận mã QR kích hoạt online</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #16a34a' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>ĐANG MỞ BÁN ONLINE</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#16a34a', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'sim' && s.status === 'approved').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#16a34a' }}>✓ Sẵn sàng nhận đơn Escrow</span>
              </div>
            </div>
          );
        }

        if (activeKpi === 'job' && hasJob) {
          return (
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', marginBottom: '24px' }}>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #d97706' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>VỊ TRÍ TUYỂN DỤNG EXPAT</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#d97706', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'job').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#64748b' }}>Đang tìm kiếm nhân sự</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #059669' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>HỖ TRỢ WORK PERMIT & TRC</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#059669', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'job' && s.extra_attributes?.work_permit_sponsorship).length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#059669' }}>🛡 Tài trợ thủ tục pháp lý lao động</span>
              </div>
              <div style={{ backgroundColor: '#ffffff', padding: '16px 20px', borderRadius: '12px', border: '1px solid #e2e8f0', borderLeft: '4px solid #2563eb' }}>
                <div style={{ fontSize: '12px', color: '#64748b', fontWeight: '700' }}>ĐANG NHẬN HỒ SƠ CV</div>
                <div style={{ fontSize: '24px', fontWeight: '800', color: '#2563eb', marginTop: '4px' }}>
                  {services.filter(s => s.service_type === 'job' && s.status === 'approved').length}
                </div>
                <span style={{ fontSize: '11.5px', color: '#2563eb' }}>📄 Ứng viên có thể nộp CV trực tiếp</span>
              </div>
            </div>
          );
        }

        return null;
      })()}

      {/* Bộ lọc và Danh sách dịch vụ */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', flexWrap: 'wrap', gap: '12px' }}>
        <h2 style={{ fontSize: '18px', fontWeight: '700', color: '#1e293b', margin: 0 }}>
          Danh sách Dịch vụ của bạn ({services.length})
        </h2>

        {/* Filters */}
        <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap' }}>
          {approvedCategoryKeys.length > 1 && (
            <select
              value={filterType}
              onChange={(e) => setFilterType(e.target.value)}
              style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
            >
              <option value="">Tất cả loại hình</option>
              {meta.service_types
                .filter(t => approvedCategoryKeys.includes(t.value))
                .map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
            </select>
          )}

          <select
            value={filterStatus}
            onChange={(e) => setFilterStatus(e.target.value)}
            style={{ padding: '8px 14px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
          >
            <option value="">Tất cả trạng thái</option>
            <option value="approved">Đã duyệt & Hiển thị</option>
            <option value="pending_review">Chờ kiểm duyệt</option>
            <option value="rejected">Bị từ chối</option>
            <option value="inactive">Tạm dừng</option>
          </select>
        </div>
      </div>

      {/* Services Grid */}
      {services.length === 0 ? (
        <div style={{ 
          backgroundColor: '#fff', 
          borderRadius: '16px', 
          padding: '60px 20px', 
          textAlign: 'center',
          border: '1px dashed #cbd5e1'
        }}>
          <FileText size={48} style={{ color: '#94a3b8', margin: '0 auto 16px' }} />
          <h3 style={{ fontSize: '16px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
            Chưa có dịch vụ nào phù hợp
          </h3>
          <p style={{ color: '#64748b', fontSize: '13px', maxWidth: '420px', margin: '0 auto 20px' }}>
            Bắt đầu mở rộng kinh doanh bằng cách bấm nút Đăng tải Dịch vụ mới để tiếp cận hàng ngàn khách du lịch và người nước ngoài.
          </p>
          {approvedCategoryKeys.length > 0 && (
            <button
              onClick={openCreateModal}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 20px',
                backgroundColor: '#2563eb',
                color: '#fff',
                borderRadius: '8px',
                fontWeight: '600',
                border: 'none',
                cursor: 'pointer'
              }}
            >
              <Plus size={18} /> Đăng tải ngay
            </button>
          )}
        </div>
      ) : (
        <div style={{ 
          display: 'grid', 
          gridTemplateColumns: 'repeat(auto-fill, minmax(360px, 1fr))', 
          gap: '24px' 
        }}>
          {services.map((svc) => {
            const hasMultipleImages = Array.isArray(svc.media_files) && svc.media_files.length > 1;
            const coverImg = (Array.isArray(svc.media_files) && svc.media_files.length > 0 && svc.media_files[0]?.file_url)
              ? svc.media_files[0].file_url 
              : 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80';

            return (
              <div 
                key={svc.id}
                style={{
                  backgroundColor: '#ffffff',
                  borderRadius: '14px',
                  overflow: 'hidden',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.04)',
                  border: svc.status === 'rejected' ? '1.5px solid #fecaca' : '1px solid #e2e8f0',
                  display: 'flex',
                  flexDirection: 'column',
                  transition: 'transform 0.2s, box-shadow 0.2s'
                }}
              >
                {/* Cover Image & Badges */}
                <div style={{ position: 'relative', height: '190px', backgroundColor: '#f1f5f9' }}>
                  <img
                    src={coverImg}
                    alt={svc.title}
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80'; }}
                  />
                  <div style={{ position: 'absolute', top: '12px', left: '12px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ 
                      backgroundColor: 'rgba(15, 23, 42, 0.75)', 
                      backdropFilter: 'blur(4px)',
                      color: '#ffffff', 
                      fontSize: '11px', 
                      fontWeight: '600', 
                      padding: '4px 8px', 
                      borderRadius: '6px' 
                    }}>
                      {svc.category_name}
                    </span>
                  </div>

                  {/* Số lượng hình ảnh badge */}
                  {Array.isArray(svc.media_files) && svc.media_files.length > 0 && (
                    <div style={{ 
                      position: 'absolute', 
                      bottom: '10px', 
                      right: '10px', 
                      backgroundColor: 'rgba(0, 0, 0, 0.72)', 
                      backdropFilter: 'blur(4px)',
                      color: '#fff', 
                      fontSize: '11px', 
                      fontWeight: '600', 
                      padding: '3px 8px', 
                      borderRadius: '6px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      <ImageIcon size={13} /> {svc.media_files.length} ảnh
                    </div>
                  )}

                  <div style={{ position: 'absolute', top: '12px', right: '12px' }}>
                    {renderStatusBadge(svc.status)}
                  </div>
                </div>

                {/* Card Content */}
                <div style={{ padding: '20px', flex: 1, display: 'flex', flexDirection: 'column' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: '#64748b', fontSize: '12px', marginBottom: '8px', flexWrap: 'wrap' }}>
                    <MapPin size={14} className="text-red-500" />
                    <span>{svc.service_type === 'vehicle' && svc.listing_detail?.extra_attributes?.detailed_address 
                      ? svc.listing_detail.extra_attributes.detailed_address 
                      : svc.region_name}</span>
                    <span>•</span>
                    <span style={{ textTransform: 'uppercase', fontWeight: '600', color: '#2563eb' }}>{svc.service_type}</span>
                    {svc.service_type === 'tour' && (
                      <>
                        {svc.tour_category && (
                          <span style={{ backgroundColor: '#eff6ff', color: '#1d4ed8', padding: '1px 7px', borderRadius: '4px', fontSize: '11px', fontWeight: '600' }}>
                            {svc.tour_category}
                          </span>
                        )}
                        {svc.duration_display && (
                          <span style={{ backgroundColor: '#f0fdf4', color: '#15803d', padding: '1px 7px', borderRadius: '4px', fontSize: '11px', fontWeight: '600' }}>
                            ⏱ {svc.duration_display}
                          </span>
                        )}
                      </>
                    )}
                    {svc.service_type === 'vehicle' && svc.listing_detail?.extra_attributes?.min_rental_days && (
                      <span style={{ backgroundColor: '#fff7ed', color: '#c2410c', padding: '1px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '600' }}>
                        Thuê từ {svc.listing_detail.extra_attributes.min_rental_days} ngày
                      </span>
                    )}
                  </div>

                  <h3 style={{ fontSize: '16px', fontWeight: '700', color: '#0f172a', margin: '0 0 8px 0', lineHeight: 1.4 }}>
                    {svc.title}
                  </h3>

                  <p style={{ 
                    color: '#64748b', 
                    fontSize: '13px', 
                    margin: '0 0 16px 0', 
                    lineHeight: 1.5,
                    display: '-webkit-box',
                    WebkitLineClamp: 2,
                    WebkitBoxOrient: 'vertical',
                    overflow: 'hidden'
                  }}>
                    {svc.description || 'Chưa có mô tả chi tiết.'}
                  </p>

                  {/* Dải ảnh minh họa nhỏ bổ sung */}
                  {hasMultipleImages && (
                    <div style={{ display: 'flex', gap: '6px', marginBottom: '14px', alignItems: 'center' }}>
                      {svc.media_files.slice(0, 4).map((m, idx) => (
                        <img 
                          key={idx} 
                          src={m.file_url} 
                          alt="preview" 
                          style={{ 
                            width: '32px', 
                            height: '32px', 
                            borderRadius: '6px', 
                            objectFit: 'cover', 
                            border: idx === 0 ? '2px solid #2563eb' : '1px solid #e2e8f0' 
                          }} 
                        />
                      ))}
                      {svc.media_files.length > 4 && (
                        <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>
                          +{svc.media_files.length - 4}
                        </span>
                      )}
                    </div>
                  )}

                  {/* THÔNG BÁO LÝ DO TỪ CHỐI NẾU BỊ TỪ CHỐI */}
                  {svc.status === 'rejected' && (
                    <div style={{
                      backgroundColor: '#fef2f2',
                      border: '1px solid #fecaca',
                      borderRadius: '8px',
                      padding: '12px 14px',
                      marginBottom: '16px',
                      fontSize: '12px',
                      color: '#b91c1c'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', marginBottom: '4px' }}>
                        <AlertCircle size={16} className="text-red-600" />
                        <span>Lý do từ chối phê duyệt từ Admin:</span>
                      </div>
                      <div style={{ lineHeight: '1.4', color: '#991b1b' }}>
                        {svc.rejection_reason || 'Nội dung chưa đáp ứng tiêu chuẩn của nền tảng. Vui lòng cập nhật lại thông tin.'}
                      </div>
                    </div>
                  )}

                  {/* Price & Action Buttons */}
                  <div style={{ 
                    marginTop: 'auto', 
                    paddingTop: '16px', 
                    borderTop: '1px solid #f1f5f9', 
                    display: 'flex', 
                    justifyContent: 'space-between', 
                    alignItems: 'center' 
                  }}>
                    <div>
                      <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Mức giá niêm yết</span>
                      <span style={{ fontSize: '16px', fontWeight: '700', color: '#0f172a' }}>
                        {parseFloat(svc.price).toLocaleString('vi-VN')} đ{svc.service_type === 'vehicle' ? ' / ngày' : (svc.service_type === 'house' ? ' / tháng' : (svc.service_type === 'job' ? ' / tháng' : (svc.service_type === 'tour' ? ' / người lớn' : '')))}
                      </span>
                      {svc.service_type === 'tour' && svc.child_price !== undefined && svc.child_price !== null && (
                        <span style={{ fontSize: '11.5px', color: '#059669', display: 'block', fontWeight: '600', marginTop: '2px' }}>
                          Trẻ em: {parseFloat(svc.child_price) > 0 ? `${parseFloat(svc.child_price).toLocaleString('vi-VN')} đ` : 'Miễn phí'}
                        </span>
                      )}
                    </div>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      {svc.status === 'rejected' ? (
                        <button
                          onClick={() => openEditModal(svc)}
                          title="Sửa lại và gửi duyệt lại"
                          style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '6px',
                            padding: '7px 12px',
                            borderRadius: '6px',
                            border: 'none',
                            backgroundColor: '#dc2626',
                            color: '#ffffff',
                            cursor: 'pointer',
                            fontSize: '12px',
                            fontWeight: '600'
                          }}
                        >
                          <RefreshCw size={12} /> Sửa lại & Gửi duyệt lại
                        </button>
                      ) : (
                        <button
                          onClick={() => openEditModal(svc)}
                          title="Chỉnh sửa dịch vụ"
                          style={{
                            padding: '7px',
                            borderRadius: '6px',
                            border: '1px solid #cbd5e1',
                            backgroundColor: '#f8fafc',
                            color: '#334155',
                            cursor: 'pointer'
                          }}
                        >
                          <Edit size={16} />
                        </button>
                      )}

                      <button
                        onClick={() => handleDeleteService(svc.id)}
                        title="Xóa dịch vụ"
                        style={{
                          padding: '7px',
                          borderRadius: '6px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          cursor: 'pointer'
                        }}
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
        </>
      )}

      {/* MODAL TẠO MỚI / CHỈNH SỬA DỊCH VỤ */}
      {isModalOpen && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          justifyContent: 'center',
          alignItems: 'center',
          zIndex: 1000,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '780px',
            maxHeight: '90vh',
            overflowY: 'auto',
            padding: '28px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1)'
          }}>
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '16px', borderBottom: '1px solid #e2e8f0' }}>
              <div>
                <h2 style={{ fontSize: '20px', fontWeight: '700', color: '#0f172a', margin: 0 }}>
                  {editingService ? (editingService.status === 'rejected' ? 'Sửa lại và gửi duyệt lại' : 'Chỉnh sửa Dịch vụ') : 'Đăng tải Dịch vụ mới'}
                </h2>
                <p style={{ fontSize: '13px', color: '#64748b', marginTop: '4px' }}>
                  {editingService 
                    ? 'Lưu ý: Mọi chỉnh sửa sẽ chuyển dịch vụ về trạng thái Chờ kiểm duyệt để Admin thẩm định lại.'
                    : 'Điền đầy đủ thông tin để gửi dịch vụ đến ban quản trị kiểm duyệt.'}
                </p>
              </div>
              <button 
                onClick={() => setIsModalOpen(false)}
                style={{ border: 'none', background: 'transparent', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={22} />
              </button>
            </div>

            {/* Modal Form */}
            <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
              
              {/* Row 1: Service Type (Loại hình dịch vụ) & Category (Danh mục phân loại) */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Loại hình dịch vụ <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  {editingService ? (
                    <input 
                      type="text" 
                      disabled 
                      value={meta.service_types.find(st => st.value === editingService.service_type)?.label || editingService.service_type.toUpperCase()} 
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #e2e8f0', backgroundColor: '#f1f5f9', color: '#64748b', fontSize: '14px' }}
                    />
                  ) : approvedCategoryKeys.length === 1 ? (
                    <div>
                      <input 
                        type="text" 
                        disabled 
                        value={meta.service_types.find(st => st.value === approvedCategoryKeys[0])?.label || approvedCategoryKeys[0].toUpperCase()} 
                        style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #bfdbfe', backgroundColor: '#eff6ff', color: '#1d4ed8', fontSize: '14px', fontWeight: '700' }}
                      />
                      <span style={{ fontSize: '11.5px', color: '#059669', display: 'block', marginTop: '4px', fontWeight: '600' }}>
                        ✓ Lĩnh vực hoạt động được cấp phép của đơn vị
                      </span>
                    </div>
                  ) : (
                    <select
                      required
                      value={formData.service_type}
                      onChange={(e) => {
                        const newType = e.target.value;
                        const cats = getCategoriesForType(newType);
                        setFormData({ 
                          ...formData, 
                          service_type: newType, 
                          category: cats.length > 0 ? String(cats[0].id) : '' 
                        });
                      }}
                      style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#fff' }}
                    >
                      <option value="">-- Chọn loại hình được phép --</option>
                      {meta.service_types
                        .filter(t => approvedCategoryKeys.includes(t.value))
                        .map(t => (
                          <option key={t.value} value={t.value}>
                            {t.label}
                          </option>
                        ))}
                    </select>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Danh mục phân loại <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <select
                    required
                    value={formData.category}
                    onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#fff' }}
                  >
                    <option value="">-- Chọn danh mục --</option>
                    {availableCategories.map(c => (
                      <option key={c.id} value={c.id}>{c.name}</option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Row 2: Region & Price */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    Khu vực hoạt động <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <select
                    required
                    value={formData.region}
                    onChange={(e) => setFormData({ ...formData, region: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', backgroundColor: '#fff' }}
                  >
                    <option value="">-- Chọn khu vực --</option>
                    {meta.regions.map(r => (
                      <option key={r.id} value={r.id}>{r.name} ({r.province})</option>
                    ))}
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                    {(() => {
                      const t = editingService ? editingService.service_type : formData.service_type;
                      if (t === 'vehicle') return 'Mức giá thuê (VNĐ / ngày)';
                      if (t === 'house') return 'Mức giá thuê (VNĐ / tháng)';
                      if (t === 'job') return 'Mức lương / Thu nhập (VNĐ / tháng)';
                      return 'Mức giá niêm yết (VNĐ)';
                    })()} <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    placeholder="Ví dụ: 500000"
                    value={formData.price}
                    onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                    style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                  />
                </div>
              </div>

              {/* Row 3: Title */}
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                  Tiêu đề dịch vụ <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  placeholder="Ví dụ: Tour Trải Nghiệm Ẩm Thực Đường Phố Phố Cổ Hà Nội"
                  value={formData.title}
                  onChange={(e) => setFormData({ ...formData, title: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px' }}
                />
              </div>

              {/* Row 4: Description */}
              <div>
                <label style={{ display: 'block', fontSize: '13px', fontWeight: '600', color: '#334155', marginBottom: '6px' }}>
                  Mô tả chi tiết dịch vụ
                </label>
                <textarea
                  rows="3"
                  placeholder="Mô tả cụ thể về tổng quan dịch vụ, chính sách, cam kết hoặc điểm nổi bật..."
                  value={formData.description}
                  onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                  style={{ width: '100%', padding: '10px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '14px', fontFamily: 'inherit' }}
                />
              </div>

              {/* SECTION: TẢI NHIỀU ẢNH MINH HỌA TRỰC TIẾP */}
              <div style={{
                border: '1px solid #e2e8f0',
                borderRadius: '12px',
                padding: '16px',
                backgroundColor: '#fafbfc'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <div>
                    <label style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <ImageIcon size={18} className="text-blue-600" />
                      Hình ảnh minh họa dịch vụ (Tải tệp trực tiếp)
                    </label>
                    <p style={{ fontSize: '12px', color: '#64748b', margin: '2px 0 0' }}>
                      Chọn hoặc kéo-thả nhiều ảnh từ máy tính. Ảnh đầu tiên được dùng làm <strong>Ảnh bìa đại diện</strong>.
                    </p>
                  </div>

                  {formData.images?.length > 0 && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      disabled={uploadingImages}
                      style={{
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '6px',
                        padding: '6px 12px',
                        backgroundColor: '#eff6ff',
                        color: '#2563eb',
                        border: '1px solid #bfdbfe',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '600',
                        cursor: uploadingImages ? 'not-allowed' : 'pointer'
                      }}
                    >
                      <Plus size={14} /> Thêm ảnh
                    </button>
                  )}
                </div>

                {/* Dropzone Kéo thả hoặc chọn tệp */}
                <div
                  onDragOver={handleDragOver}
                  onDragLeave={handleDragLeave}
                  onDrop={handleDrop}
                  onClick={() => !uploadingImages && fileInputRef.current?.click()}
                  style={{
                    border: isDragging ? '2px dashed #2563eb' : '2px dashed #cbd5e1',
                    borderRadius: '10px',
                    padding: formData.images?.length > 0 ? '16px' : '28px 16px',
                    textAlign: 'center',
                    backgroundColor: isDragging ? '#eff6ff' : '#ffffff',
                    cursor: uploadingImages ? 'wait' : 'pointer',
                    transition: 'all 0.2s',
                    marginBottom: formData.images?.length > 0 ? '14px' : '0'
                  }}
                >
                  {uploadingImages ? (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <RefreshCw className="animate-spin text-blue-600" size={28} />
                      <span style={{ fontSize: '13px', color: '#2563eb', fontWeight: '600' }}>
                        {uploadProgressText || 'Đang tải ảnh lên hệ thống...'}
                      </span>
                    </div>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '6px' }}>
                      <UploadCloud size={formData.images?.length > 0 ? 24 : 36} style={{ color: isDragging ? '#2563eb' : '#64748b' }} />
                      <span style={{ fontSize: '13px', fontWeight: '600', color: '#1e293b' }}>
                        {formData.images?.length > 0 ? 'Bấm hoặc kéo-thả để chọn thêm ảnh' : 'Kéo thả nhiều ảnh vào đây hoặc bấm để chọn từ máy tính'}
                      </span>
                      <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                        Hỗ trợ JPG, PNG, WEBP, GIF (Tối đa 10MB/ảnh - Cho phép chọn nhiều ảnh cùng lúc)
                      </span>
                    </div>
                  )}
                </div>

                {/* Gallery hiển thị danh sách ảnh đã chọn */}
                {formData.images && formData.images.length > 0 && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', fontWeight: '600', color: '#475569' }}>
                        Đã chọn {formData.images.length} ảnh:
                      </span>
                      <span style={{ fontSize: '11px', color: '#64748b' }}>
                        Bấm "Đặt làm bìa" để thay đổi ảnh đại diện
                      </span>
                    </div>

                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                      gap: '12px'
                    }}>
                      {formData.images.map((img, idx) => {
                        const imgUrl = typeof img === 'string' ? img : img.file_url;
                        const isCover = idx === 0;

                        return (
                          <div
                            key={idx}
                            style={{
                              position: 'relative',
                              borderRadius: '8px',
                              overflow: 'hidden',
                              border: isCover ? '2px solid #2563eb' : '1px solid #cbd5e1',
                              backgroundColor: '#fff',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
                            }}
                          >
                            <img
                              src={imgUrl}
                              alt={`Service img ${idx + 1}`}
                              style={{ width: '100%', height: '90px', objectFit: 'cover', display: 'block' }}
                              onError={(e) => { e.target.src = 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=600&auto=format&fit=crop&q=80'; }}
                            />

                            {/* Badge Ảnh bìa */}
                            {isCover ? (
                              <div style={{
                                position: 'absolute',
                                top: '5px',
                                left: '5px',
                                backgroundColor: '#2563eb',
                                color: '#ffffff',
                                fontSize: '10px',
                                fontWeight: '700',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                display: 'flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}>
                                <Star size={10} fill="#fff" /> Ảnh bìa
                              </div>
                            ) : (
                              <button
                                type="button"
                                onClick={() => handleSetCoverImage(idx)}
                                title="Đặt làm ảnh bìa chính"
                                style={{
                                  position: 'absolute',
                                  top: '5px',
                                  left: '5px',
                                  backgroundColor: 'rgba(15, 23, 42, 0.75)',
                                  color: '#ffffff',
                                  fontSize: '10px',
                                  fontWeight: '500',
                                  padding: '2px 5px',
                                  borderRadius: '4px',
                                  border: 'none',
                                  cursor: 'pointer'
                                }}
                              >
                                Đặt làm bìa
                              </button>
                            )}

                            {/* Nút xóa ảnh */}
                            <button
                              type="button"
                              onClick={() => handleRemoveImage(idx)}
                              title="Xóa ảnh này"
                              style={{
                                position: 'absolute',
                                top: '5px',
                                right: '5px',
                                backgroundColor: 'rgba(239, 68, 68, 0.9)',
                                color: '#ffffff',
                                borderRadius: '50%',
                                width: '20px',
                                height: '20px',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                border: 'none',
                                cursor: 'pointer'
                              }}
                            >
                              <X size={12} />
                            </button>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              {/* FORM ĐA HÌNH CHO TOUR: CÁC TRƯỜNG CHUYÊN NGHIỆP, LỊCH TRÌNH VÀ LỊCH KHỞI HÀNH */}
              {(formData.service_type === 'tour' || editingService?.service_type === 'tour') && (
                <div style={{ border: '1px solid #bfdbfe', borderRadius: '12px', padding: '20px', backgroundColor: '#f0f7ff', display: 'flex', flexDirection: 'column', gap: '18px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '10px' }}>
                    <div>
                      <h4 style={{ fontSize: '16px', fontWeight: '800', color: '#1e40af', margin: '0 0 4px 0', display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Sparkles size={18} /> Cấu hình Tour du lịch chuyên nghiệp
                      </h4>
                      <p style={{ fontSize: '12.5px', color: '#475569', margin: 0 }}>
                        Cung cấp thông tin loại hình tour, thời lượng ngày/đêm, chính sách vé người lớn & trẻ em, trạng thái hiển thị và chính sách hoàn tiền minh bạch.
                      </p>
                    </div>

                    {/* TRƯỜNG 2: TRẠNG THÁI TOUR (HOẠT ĐỘNG HOẶC TẠM ẨN) */}
                    <div style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      backgroundColor: '#ffffff',
                      padding: '6px 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1'
                    }}>
                      <span style={{ fontSize: '12px', fontWeight: '700', color: '#334155' }}>Trạng thái mở bán:</span>
                      <button
                        type="button"
                        onClick={() => setFormData(prev => ({
                          ...prev,
                          status: prev.status === 'hidden' ? 'published' : 'hidden',
                          is_active_visibility: prev.status === 'hidden'
                        }))}
                        style={{
                          padding: '4px 10px',
                          borderRadius: '6px',
                          border: 'none',
                          fontSize: '12px',
                          fontWeight: '700',
                          cursor: 'pointer',
                          backgroundColor: formData.status === 'hidden' ? '#fee2e2' : '#dcfce7',
                          color: formData.status === 'hidden' ? '#b91c1c' : '#15803d',
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '4px',
                          transition: 'all 0.15s ease'
                        }}
                      >
                        {formData.status === 'hidden' ? '⏸️ Tạm ẩn' : '🟢 Đang hoạt động'}
                      </button>
                    </div>
                  </div>

                  {/* TRƯỜNG 1: LOẠI TOUR CHUYÊN NGHIỆP */}
                  <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '14px', border: '1px solid #dbeafe' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#1e3a8a', marginBottom: '8px' }}>
                      🏷️ Phân loại hình thức Tour <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
                      {[
                        'Du lịch miệt vườn & Sinh thái',
                        'Du lịch văn hóa & Lịch sử',
                        'Du lịch biển đảo & Nghỉ dưỡng',
                        'Du lịch ẩm thực & Phố cổ',
                        'Du lịch mạo hiểm & Khám phá',
                        'City Tour & Trải nghiệm địa phương'
                      ].map((catName) => {
                        const isChosen = formData.tour_category === catName;
                        return (
                          <button
                            key={catName}
                            type="button"
                            onClick={() => setFormData({ ...formData, tour_category: catName })}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '20px',
                              border: isChosen ? '2px solid #2563eb' : '1px solid #cbd5e1',
                              backgroundColor: isChosen ? '#eff6ff' : '#f8fafc',
                              color: isChosen ? '#1d4ed8' : '#475569',
                              fontSize: '12px',
                              fontWeight: isChosen ? '700' : '500',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            {isChosen ? '✓ ' : ''}{catName}
                          </button>
                        );
                      })}
                    </div>
                    <input
                      type="text"
                      placeholder="Hoặc nhập loại hình tour khác..."
                      value={formData.tour_category}
                      onChange={(e) => setFormData({ ...formData, tour_category: e.target.value })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                    />
                  </div>

                  {/* TRƯỜNG 4: SỐ NGÀY SỐ ĐÊM & PREVIEW */}
                  <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '14px', border: '1px solid #dbeafe' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px', flexWrap: 'wrap', gap: '6px' }}>
                      <label style={{ fontSize: '13px', fontWeight: '700', color: '#1e3a8a' }}>
                        ⏱️ Thời lượng chuyến đi (Số ngày & Số đêm) <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <span style={{
                        backgroundColor: '#eff6ff',
                        color: '#1d4ed8',
                        padding: '4px 10px',
                        borderRadius: '6px',
                        fontSize: '12px',
                        fontWeight: '700',
                        border: '1px solid #bfdbfe'
                      }}>
                        Xem trước nhãn: {
                          parseInt(formData.duration_nights || 0) === 0
                            ? `${formData.duration_days || 1} Ngày (Đi về trong ngày)`
                            : `${formData.duration_days || 1} Ngày ${formData.duration_nights} Đêm`
                        }
                      </span>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div>
                        <span style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '4px' }}>Số ngày:</span>
                        <input
                          type="number"
                          min="1"
                          max="30"
                          value={formData.duration_days}
                          onChange={(e) => setFormData({ ...formData, duration_days: Math.max(1, parseInt(e.target.value) || 1) })}
                          style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                        />
                      </div>
                      <div>
                        <span style={{ fontSize: '12px', color: '#64748b', display: 'block', marginBottom: '4px' }}>Số đêm:</span>
                        <input
                          type="number"
                          min="0"
                          max="30"
                          value={formData.duration_nights}
                          onChange={(e) => setFormData({ ...formData, duration_nights: Math.max(0, parseInt(e.target.value) || 0) })}
                          style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                        />
                      </div>
                    </div>
                  </div>

                  {/* TRƯỜNG 3: GIÁ VÉ NGƯỜI LỚN, TÙY CHỌN TÍNH TIỀN TRẺ EM & ĐỘ TUỔI MIỄN PHÍ */}
                  <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '14px', border: '1px solid #dbeafe' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#1e3a8a', marginBottom: '10px' }}>
                      🎟️ Chính sách Giá vé Người lớn, Trẻ em & Mức tuổi Miễn phí
                    </label>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '12px' }}>
                      <div>
                        <span style={{ fontSize: '12px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                          Giá vé Người lớn / Tiêu chuẩn (VNĐ / khách) <span style={{ color: '#ef4444' }}>*</span>
                        </span>
                        <input
                          type="number"
                          min="0"
                          placeholder="Ví dụ: 1200000"
                          value={formData.price}
                          onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                          style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '600' }}
                        />
                      </div>

                      <div>
                        <span style={{ fontSize: '12px', fontWeight: '600', color: '#15803d', display: 'block', marginBottom: '4px' }}>
                          Mức tuổi được Miễn phí 0đ (Trẻ dưới bao nhiêu tuổi?)
                        </span>
                        <input
                          type="number"
                          min="0"
                          max="15"
                          value={formData.child_free_under_age}
                          onChange={(e) => setFormData({ ...formData, child_free_under_age: Math.max(0, parseInt(e.target.value) || 0) })}
                          style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #86efac', fontSize: '13px', fontWeight: '700' }}
                        />
                        <span style={{ fontSize: '11px', color: '#15803d', display: 'block', marginTop: '2px' }}>
                          VD: Nhập 5 → Trẻ dưới 5 tuổi được miễn phí hoàn toàn.
                        </span>
                      </div>
                    </div>

                    <label style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      padding: '10px 12px', borderRadius: '8px',
                      backgroundColor: formData.has_child_pricing ? '#eff6ff' : '#f8fafc',
                      border: formData.has_child_pricing ? '1.5px solid #2563eb' : '1px solid #e2e8f0',
                      cursor: 'pointer', fontWeight: '700', fontSize: '13px', color: '#1e293b', marginBottom: '10px'
                    }}>
                      <input
                        type="checkbox"
                        checked={!!formData.has_child_pricing}
                        onChange={(e) => setFormData({ ...formData, has_child_pricing: e.target.checked })}
                      />
                      <span>Áp dụng tính tiền vé trẻ em riêng (theo khoảng độ tuổi)</span>
                    </label>

                    {formData.has_child_pricing && (
                      <div style={{
                        display: 'grid', gridTemplateColumns: '1fr 1fr 1.4fr', gap: '12px',
                        padding: '12px', borderRadius: '8px', backgroundColor: '#f8fafc', border: '1px solid #cbd5e1', marginBottom: '10px'
                      }}>
                        <div>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                            Tính tiền trẻ em từ (tuổi):
                          </span>
                          <input
                            type="number"
                            min="0"
                            max="17"
                            value={formData.child_min_age}
                            onChange={(e) => setFormData({ ...formData, child_min_age: Math.max(0, parseInt(e.target.value) || 0) })}
                            style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '700' }}
                          />
                        </div>
                        <div>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: '#334155', display: 'block', marginBottom: '4px' }}>
                            Đến tối đa (tuổi):
                          </span>
                          <input
                            type="number"
                            min="1"
                            max="17"
                            value={formData.child_max_age}
                            onChange={(e) => setFormData({ ...formData, child_max_age: Math.max(1, parseInt(e.target.value) || 1) })}
                            style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '700' }}
                          />
                        </div>
                        <div>
                          <span style={{ fontSize: '12px', fontWeight: '600', color: '#b45309', display: 'block', marginBottom: '4px' }}>
                            Giá vé Trẻ em (VNĐ / bé) <span style={{ color: '#ef4444' }}>*</span>
                          </span>
                          <input
                            type="number"
                            min="0"
                            placeholder="VD: 600000"
                            value={formData.child_price}
                            onChange={(e) => setFormData({ ...formData, child_price: e.target.value })}
                            style={{ width: '100%', padding: '8px 10px', borderRadius: '6px', border: '1px solid #fcd34d', fontSize: '13px', fontWeight: '700' }}
                          />
                        </div>
                      </div>
                    )}

                    <div style={{ fontSize: '12px', color: '#1e3a8a', backgroundColor: '#eff6ff', padding: '9px 12px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                      👁️ <strong>Hiển thị cho khách hàng:</strong> Trẻ dưới <strong>{formData.child_free_under_age ?? 5} tuổi</strong> được miễn phí (0đ).{' '}
                      {formData.has_child_pricing ? (
                        <>
                          Trẻ từ <strong>{formData.child_min_age} – {formData.child_max_age} tuổi</strong> tính vé trẻ em{' '}
                          <strong>{Number(formData.child_price || 0).toLocaleString('vi-VN')} đ/vé</strong>; từ{' '}
                          <strong>{(parseInt(formData.child_max_age) || 11) + 1} tuổi trở lên</strong> tính vé người lớn{' '}
                          <strong>{Number(formData.price || 0).toLocaleString('vi-VN')} đ/vé</strong>.
                        </>
                      ) : (
                        <>
                          Không tách giá trẻ em riêng — từ <strong>{formData.child_free_under_age ?? 5} tuổi trở lên</strong> tính chung giá vé tiêu chuẩn{' '}
                          <strong>{Number(formData.price || 0).toLocaleString('vi-VN')} đ/vé</strong>.
                        </>
                      )}
                    </div>
                  </div>

                  {/* TRƯỜNG ĐÓN KHÁCH & CHỈ ĐƯỜNG GOOGLE MAPS HAI CHIỀU */}
                  <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '14px', border: '1px solid #dbeafe' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#1e3a8a', marginBottom: '10px' }}>
                      📍 Hình thức đón khách & Chỉ đường Google Maps <span style={{ color: '#ef4444' }}>*</span>
                    </label>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '12px' }}>
                      {[
                        {
                          value: 'meeting_point',
                          title: '🚌 Đón tập trung tại điểm hẹn',
                          desc: 'Khách tự di chuyển tới địa chỉ tập kết của đoàn (Maps chỉ đường cho khách tới đây).'
                        },
                        {
                          value: 'customer_location',
                          title: '🚕 Đón khách tận nơi',
                          desc: 'Khách nhập địa chỉ khách sạn/nhà riêng lúc đặt vé (Maps chỉ đường cho tài xế tới đón khách).'
                        }
                      ].map((opt) => {
                        const active = formData.pickup_type === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            onClick={() => setFormData({ ...formData, pickup_type: opt.value })}
                            style={{
                              textAlign: 'left',
                              padding: '12px 14px',
                              borderRadius: '10px',
                              border: active ? '2px solid #2563eb' : '1px solid #cbd5e1',
                              backgroundColor: active ? '#eff6ff' : '#f8fafc',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                          >
                            <div style={{ fontSize: '13px', fontWeight: '800', color: active ? '#1d4ed8' : '#0f172a', marginBottom: '4px' }}>
                              {opt.title}
                            </div>
                            <div style={{ fontSize: '11.5px', color: '#64748b', lineHeight: 1.45 }}>
                              {opt.desc}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    {formData.pickup_type === 'meeting_point' ? (
                      <div>
                        <span style={{ fontSize: '12px', fontWeight: '700', color: '#334155', display: 'block', marginBottom: '5px' }}>
                          Địa chỉ điểm hẹn tập trung cụ thể <span style={{ color: '#ef4444' }}>*</span>
                        </span>
                        <div style={{ display: 'flex', gap: '8px' }}>
                          <input
                            type="text"
                            placeholder="VD: Cổng chính Nhà hát Lớn Đà Nẵng, 84 Hùng Vương, Hải Châu, Đà Nẵng"
                            value={formData.meeting_point_address}
                            onChange={(e) => setFormData({ ...formData, meeting_point_address: e.target.value })}
                            style={{ flex: 1, padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                          />
                          {formData.meeting_point_address?.trim() && (
                            <button
                              type="button"
                              onClick={() => window.open(`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(formData.meeting_point_address.trim())}`, '_blank', 'noopener,noreferrer')}
                              style={{ padding: '0 12px', borderRadius: '8px', border: '1px solid #bfdbfe', backgroundColor: '#eff6ff', color: '#1d4ed8', fontSize: '12px', fontWeight: '700', cursor: 'pointer', whiteSpace: 'nowrap' }}
                            >
                              Xem thử Maps
                            </button>
                          )}
                        </div>
                      </div>
                    ) : (
                      <div style={{ padding: '10px 12px', borderRadius: '8px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', fontSize: '12.5px', color: '#065f46', fontWeight: '600' }}>
                        ✓ Khi đặt tour này, khách hàng sẽ bắt buộc nhập địa chỉ khách sạn/nơi ở. Nút "Chỉ đường đón khách" trong mục Đơn đặt chỗ sẽ dẫn thẳng tới địa chỉ khách cung cấp.
                      </div>
                    )}
                  </div>

                  {/* TRƯỜNG 5: GÓI CHÍNH SÁCH HOÀN TIỀN & HỦY TOUR CHUẨN OTA */}
                  <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '14px', border: '1px solid #dbeafe' }}>
                    <label style={{ display: 'block', fontSize: '13px', fontWeight: '700', color: '#1e3a8a', marginBottom: '8px' }}>
                      🛡️ Gói chính sách hoàn hủy tự động (Tham chiếu chuẩn Airbnb / Klook / Booking.com)
                    </label>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', marginBottom: '12px' }}>
                      {[
                        {
                          tier: 'flexible',
                          name: 'Linh hoạt (Flexible)',
                          badge: 'Dễ chốt đơn',
                          color: '#059669',
                          summary: 'Trước >= 2 ngày: hoàn 100% • Trước 1 ngày: hoàn 80%',
                          text: 'Gói Linh hoạt: Hoàn tiền 100% nếu hủy trước ngày khởi hành từ 2 ngày trở lên. Hoàn 80% nếu hủy trước 1 ngày. Không hoàn tiền trong ngày khởi hành.'
                        },
                        {
                          tier: 'moderate',
                          name: 'Tiêu chuẩn (Moderate)',
                          badge: 'Khuyên dùng',
                          color: '#2563eb',
                          summary: 'Trước >= 5 ngày: hoàn 100% • 2-4 ngày: hoàn 80%',
                          text: 'Gói Tiêu chuẩn: Hoàn tiền 100% nếu hủy trước ngày khởi hành từ 5 ngày trở lên. Hoàn 80% nếu hủy trước 2-4 ngày. Không hoàn tiền dưới 48h trước giờ đi.'
                        },
                        {
                          tier: 'strict',
                          name: 'Nghiêm ngặt (Strict)',
                          badge: 'Tour dài ngày',
                          color: '#c2410c',
                          summary: 'Trước >= 14 ngày: hoàn 100% • 7-13 ngày: hoàn 50%',
                          text: 'Gói Nghiêm ngặt: Hoàn tiền 100% nếu hủy trước ngày khởi hành từ 14 ngày trở lên. Hoàn 50% nếu hủy trước 7-13 ngày. Không hoàn tiền trong vòng 7 ngày cuối.'
                        }
                      ].map((item) => {
                        const selected = (formData.cancellation_policy_tier || 'moderate') === item.tier;
                        return (
                          <button
                            key={item.tier}
                            type="button"
                            onClick={() => setFormData({
                              ...formData,
                              cancellation_policy_tier: item.tier,
                              refund_policy: item.text
                            })}
                            style={{
                              textAlign: 'left',
                              padding: '10px 12px',
                              borderRadius: '9px',
                              border: selected ? `2px solid ${item.color}` : '1px solid #cbd5e1',
                              backgroundColor: selected ? `${item.color}12` : '#f8fafc',
                              cursor: 'pointer'
                            }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '4px', marginBottom: '4px' }}>
                              <span style={{ fontSize: '12.5px', fontWeight: '800', color: selected ? item.color : '#0f172a' }}>
                                {selected ? '✓ ' : ''}{item.name}
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#475569', lineHeight: 1.4 }}>
                              {item.summary}
                            </div>
                          </button>
                        );
                      })}
                    </div>

                    <textarea
                      rows="3"
                      placeholder="Ghi chú chi tiết thêm về điều kiện hoàn hủy cho khách hàng..."
                      value={formData.refund_policy}
                      onChange={(e) => setFormData({ ...formData, refund_policy: e.target.value })}
                      style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', lineHeight: 1.5, fontFamily: 'inherit' }}
                    />
                  </div>
                  
                  {/* Số chỗ tối đa & Giờ khởi hành tiêu chuẩn + Quy định giờ khóa sổ tự động của Hệ thống */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', alignItems: 'start' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '600', color: '#334155', marginBottom: '4px' }}>
                        Số chỗ tối đa mỗi chuyến <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={formData.max_seats_per_departure}
                        onChange={(e) => setFormData({ ...formData, max_seats_per_departure: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#1e3a8a', marginBottom: '4px' }}>
                        ⏰ Giờ khởi hành tiêu chuẩn <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        type="time"
                        required
                        value={formData.default_departure_time || '08:00'}
                        onChange={(e) => {
                          const newTime = e.target.value || '08:00';
                          const updatedDeps = (formData.departures || []).map(d => ({
                            ...d,
                            departure_time: (!d.departure_time || d.departure_time === formData.default_departure_time) ? newTime : d.departure_time
                          }));
                          setFormData({
                            ...formData,
                            default_departure_time: newTime,
                            departures: updatedDeps
                          });
                        }}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #93c5fd', fontSize: '13px', fontWeight: '700', backgroundColor: '#fff', color: '#0f172a' }}
                      />
                    </div>
                  </div>

                  {/* KHUNG QUY ĐỊNH GIỜ KHÓA ĐẶT CHỖ TỰ ĐỘNG CỦA HỆ THỐNG (OTA BENCHMARK) */}
                  {(() => {
                    const durDays = parseInt(formData.duration_days, 10) || 1;
                    const sysCutoffHours = durDays >= 2 ? 12 : (formData.pickup_type === 'customer_location' ? 6 : 4);
                    const policyReason = durDays >= 2
                      ? 'Tour dài ngày (≥ 2 ngày, có lưu trú) — Cần thời gian chốt phòng khách sạn & bảo hiểm lữ hành'
                      : formData.pickup_type === 'customer_location'
                        ? 'Tour trong ngày có xe đón tận nơi — Cần thời gian điều phối lộ trình xe trung chuyển'
                        : 'Tour trong ngày tập trung tại điểm hẹn — Chốt danh sách vé tham quan & điểm danh đoàn';
                    return (
                      <div style={{
                        padding: '12px 14px',
                        borderRadius: '10px',
                        backgroundColor: '#fffbeb',
                        border: '1px solid #fde68a',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                          <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#92400e' }}>
                            🔒 Giờ khóa đặt chỗ (Hệ thống tự động quy định theo chuẩn Klook / GetYourGuide):
                          </span>
                          <span style={{
                            padding: '3px 10px',
                            borderRadius: '999px',
                            backgroundColor: '#fef3c7',
                            border: '1px solid #f59e0b',
                            color: '#b45309',
                            fontSize: '12px',
                            fontWeight: '800'
                          }}>
                            Tự động khóa trước {sysCutoffHours} giờ so với giờ khởi hành
                          </span>
                        </div>
                        <div style={{ fontSize: '11.5px', color: '#78350f', lineHeight: 1.45 }}>
                          • Phân loại áp dụng: <strong>{policyReason}</strong>.<br />
                          • Sau mốc {sysCutoffHours} giờ trước giờ khởi hành, trang dịch vụ sẽ tự động đóng nút đặt chỗ cho chuyến đó. Sau giờ khởi hành, khách hàng mới được mở quyền báo cáo sự cố / khiếu nại.
                        </div>
                      </div>
                    );
                  })()}

                  {/* 1. LỊCH KHỞI HÀNH (DEPARTURES - NGÀY ĐI & GIỜ KHỞI HÀNH CỤ THỂ) */}
                  <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '14px', border: '1px solid #dbeafe' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <div>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e3a8a' }}>
                          📅 Lịch khởi hành cụ thể (Ngày đi, Giờ khởi hành & Số chỗ mở bán)
                        </span>
                        <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0' }}>
                          Khách du lịch sẽ chọn chuyến từ danh sách này. Hệ thống tự động khóa đặt chỗ khi đến hạn trước giờ khởi hành.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setFormData({
                          ...formData,
                          departures: [
                            ...formData.departures,
                            {
                              departure_date: '',
                              departure_time: formData.default_departure_time || '08:00',
                              seats_available: formData.max_seats_per_departure || 20
                            }
                          ]
                        })}
                        style={{ fontSize: '12px', color: '#2563eb', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '6px', padding: '4px 10px', cursor: 'pointer', fontWeight: '600' }}
                      >
                        + Thêm ngày khởi hành
                      </button>
                    </div>

                    {formData.departures.map((dep, idx) => (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '12px', fontWeight: '600', color: '#475569', minWidth: '70px' }}>
                          Chuyến {idx + 1}:
                        </span>
                        <input
                          type="date"
                          value={dep.departure_date}
                          onChange={(e) => {
                            const newDeps = [...formData.departures];
                            newDeps[idx].departure_date = e.target.value;
                            setFormData({ ...formData, departures: newDeps });
                          }}
                          style={{ padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                        />
                        <div style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                          <span style={{ fontSize: '12px', color: '#64748b' }}>Giờ đi:</span>
                          <input
                            type="time"
                            value={dep.departure_time || formData.default_departure_time || '08:00'}
                            onChange={(e) => {
                              const newDeps = [...formData.departures];
                              newDeps[idx].departure_time = e.target.value || '08:00';
                              setFormData({ ...formData, departures: newDeps });
                            }}
                            style={{ padding: '6px 8px', borderRadius: '6px', border: '1px solid #93c5fd', fontSize: '13px', fontWeight: '600' }}
                          />
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{ fontSize: '12px', color: '#64748b' }}>Chỗ mở bán:</span>
                          <input
                            type="number"
                            min="1"
                            value={dep.seats_available}
                            onChange={(e) => {
                              const newDeps = [...formData.departures];
                              newDeps[idx].seats_available = parseInt(e.target.value) || 20;
                              setFormData({ ...formData, departures: newDeps });
                            }}
                            style={{ width: '70px', padding: '6px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                          />
                        </div>
                        {formData.departures.length > 1 && (
                          <button
                            type="button"
                            onClick={() => setFormData({
                              ...formData,
                              departures: formData.departures.filter((_, i) => i !== idx)
                            })}
                            style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', padding: '4px' }}
                            title="Xóa chuyến này"
                          >
                            <Trash2 size={16} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>

                  {/* 2. LỊCH TRÌNH HOẠT ĐỘNG THEO NGÀY (ITINERARY - GHIM BẢN ĐỒ LỘ TRÌNH) */}
                  <div style={{ backgroundColor: '#ffffff', borderRadius: '10px', padding: '14px', border: '1px solid #dbeafe' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                      <div>
                        <span style={{ fontSize: '13px', fontWeight: '700', color: '#1e3a8a' }}>
                          🗺️ Lộ trình hoạt động theo ngày & Ghim bản đồ số (Visual Route Map)
                        </span>
                        <p style={{ fontSize: '11px', color: '#64748b', margin: '2px 0 0' }}>
                          Chọn địa danh hoặc ghim vị trí cho từng ngày để hệ thống tự động vẽ bản đồ lộ trình nối các điểm cho du khách nước ngoài.
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => setFormData({ 
                          ...formData, 
                          itinerary: [
                            ...formData.itinerary, 
                            { day: formData.itinerary.length + 1, title: '', description: '', location_name: '', lat: null, lng: null }
                          ] 
                        })}
                        style={{ fontSize: '12px', color: '#2563eb', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '6px', padding: '4px 10px', cursor: 'pointer', fontWeight: '600' }}
                      >
                        + Thêm ngày lịch trình
                      </button>
                    </div>

                    {formData.itinerary.map((item, idx) => (
                      <div 
                        key={idx} 
                        style={{ 
                          display: 'flex', 
                          flexDirection: 'column', 
                          gap: '8px', 
                          marginBottom: '12px', 
                          padding: '12px', 
                          backgroundColor: '#f8fafc', 
                          borderRadius: '8px', 
                          border: '1px solid #e2e8f0' 
                        }}
                      >
                        {/* Hàng 1: Tiêu đề chặng & Nút xóa */}
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span style={{ fontSize: '12px', fontWeight: '700', minWidth: '60px', color: '#1e40af' }}>
                            Ngày {item.day || idx + 1}:
                          </span>
                          <input
                            type="text"
                            placeholder="Tiêu đề chặng (VD: Đón khách sân bay & Check-in Phố Cổ)"
                            value={item.title}
                            onChange={(e) => {
                              const newIt = [...formData.itinerary];
                              newIt[idx].title = e.target.value;
                              setFormData({ ...formData, itinerary: newIt });
                            }}
                            style={{ flex: 1, padding: '7px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                          />
                          {formData.itinerary.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setFormData({
                                ...formData,
                                itinerary: formData.itinerary.filter((_, i) => i !== idx)
                              })}
                              style={{ border: 'none', background: 'transparent', color: '#dc2626', cursor: 'pointer', padding: '4px' }}
                              title="Xóa ngày này"
                            >
                              <Trash2 size={16} />
                            </button>
                          )}
                        </div>

                        {/* Hàng 2: Ghim địa danh / Tọa độ bản đồ */}
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'flex-start' }}>
                          <span style={{ fontSize: '11px', fontWeight: '600', minWidth: '60px', color: '#475569', paddingTop: '6px' }}>
                            📍 Điểm ghim:
                          </span>
                          <div style={{ flex: 1 }}>
                            <LocationPickerInput
                              value={item.location_name}
                              lat={item.lat}
                              lng={item.lng}
                              regionHint={meta.regions.find((r) => String(r.id) === String(formData.region))?.name || ''}
                              onChange={({ location_name, lat, lng }) => {
                                const newIt = [...formData.itinerary];
                                newIt[idx].location_name = location_name;
                                newIt[idx].lat = lat;
                                newIt[idx].lng = lng;
                                setFormData({ ...formData, itinerary: newIt });
                              }}
                              placeholder="Gõ có/không dấu, tên khách sạn/bãi biển, dán link Google Maps hoặc chọn trên bản đồ..."
                            />
                          </div>
                        </div>

                        {/* Hàng 3: Mô tả hoạt động */}
                        <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                          <span style={{ fontSize: '11px', fontWeight: '600', minWidth: '60px', color: '#475569' }}>
                            📝 Hoạt động:
                          </span>
                          <input
                            type="text"
                            placeholder="Chi tiết hoạt động trong ngày (VD: 8h đón tại KS, 10h lên du thuyền...)"
                            value={item.description}
                            onChange={(e) => {
                              const newIt = [...formData.itinerary];
                              newIt[idx].description = e.target.value;
                              setFormData({ ...formData, itinerary: newIt });
                            }}
                            style={{ flex: 1, padding: '6px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px' }}
                          />
                        </div>
                      </div>
                    ))}

                    {/* LIVE PREVIEW BẢN ĐỒ LỘ TRÌNH NGAY TRONG FORM */}
                    <div style={{ marginTop: '14px' }}>
                      <TourRouteMap 
                        itinerary={formData.itinerary} 
                        height="200px" 
                        title="Xem trước bản đồ lộ trình của Tour (Live Visual Route Preview)" 
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* 1. THUÊ XE (VEHICLE): THÔNG SỐ XE CHI TIẾT & TIỆN ÍCH */}
              {(editingService ? editingService.service_type : formData.service_type) === 'vehicle' && (
                <div style={{ border: '1px solid #fed7aa', borderRadius: '12px', padding: '18px', backgroundColor: '#fffbeb', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#9a3412', margin: 0, display: 'flex', alignItems: 'center', gap: '6px' }}>
                    🚗 Thông số kỹ thuật & Tiện ích xe chi tiết
                  </h4>

                  {/* Địa chỉ nhận / giao xe chi tiết */}
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                      Địa chỉ nhận xe / giao xe chi tiết <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="Ví dụ: Số 12 Tràng Thi, Hàng Trống, Hoàn Kiếm, Hà Nội (hoặc Ga Hà Nội / Sân bay Nội Bài)"
                      value={formData.detailed_address}
                      onChange={(e) => setFormData({ ...formData, detailed_address: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                    />
                  </div>

                  {/* Hàng 1: Dòng xe / Model & Động cơ/Phân khối */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Dòng xe / Model cụ thể <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: Honda Air Blade 125, Vision 2023, Toyota Vios..."
                        value={formData.vehicle_model}
                        onChange={(e) => setFormData({ ...formData, vehicle_model: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Phân khối / Động cơ
                      </label>
                      <select
                        value={formData.vehicle_engine}
                        onChange={(e) => setFormData({ ...formData, vehicle_engine: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="110cc">110cc (Xe nhỏ tiết kiệm xăng)</option>
                        <option value="125cc">125cc (Phổ biến, mạnh mẽ)</option>
                        <option value="150cc - 160cc">150cc - 160cc (Đường trường)</option>
                        <option value="1.5L - 2.0L (Ô tô)">1.5L - 2.0L (Ô tô 4-7 chỗ)</option>
                        <option value="Động cơ điện (Electric)">Động cơ điện (Pin sạc nhanh)</option>
                      </select>
                    </div>
                  </div>

                  {/* Hàng 2: Hộp số, Số chỗ & Nhiên liệu */}
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Hộp số truyền động
                      </label>
                      <select
                        value={formData.vehicle_transmission}
                        onChange={(e) => setFormData({ ...formData, vehicle_transmission: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="Tự động (Automatic / Tay ga)">Tự động (Automatic / Tay ga)</option>
                        <option value="Số sàn (Manual)">Số sàn (Manual)</option>
                        <option value="Số côn tay (Clutch)">Số côn tay (Clutch)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Số chỗ ngồi
                      </label>
                      <select
                        value={formData.vehicle_seats}
                        onChange={(e) => setFormData({ ...formData, vehicle_seats: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="2 chỗ (Xe máy)">2 chỗ (Xe máy)</option>
                        <option value="4 - 5 chỗ (Ô tô sedan/hatchback)">4 - 5 chỗ (Ô tô sedan/hatchback)</option>
                        <option value="7 chỗ (Ô tô SUV/MPV)">7 chỗ (Ô tô SUV/MPV)</option>
                        <option value="16 chỗ (Xe du lịch)">16 chỗ (Xe du lịch)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Nhiên liệu
                      </label>
                      <select
                        value={formData.vehicle_fuel}
                        onChange={(e) => setFormData({ ...formData, vehicle_fuel: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="Xăng (Gasoline)">Xăng (Gasoline)</option>
                        <option value="Điện (Electric)">Điện (Electric)</option>
                        <option value="Dầu Diesel">Dầu Diesel</option>
                      </select>
                    </div>
                  </div>

                  {/* Hàng 3: Thời gian thuê tối thiểu & Giờ nhận xe tiêu chuẩn */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px', alignItems: 'end' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Thời gian thuê tối thiểu (ngày) <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        type="number"
                        min="1"
                        required
                        value={formData.min_rental_days}
                        onChange={(e) => setFormData({ ...formData, min_rental_days: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#9a3412', marginBottom: '4px' }}>
                        ⏰ Giờ bàn giao / nhận xe tiêu chuẩn
                      </label>
                      <input
                        type="time"
                        value={formData.handover_time || '08:00'}
                        onChange={(e) => setFormData({ ...formData, handover_time: e.target.value || '08:00' })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #fdba74', fontSize: '13px', fontWeight: '700', backgroundColor: '#fff' }}
                      />
                    </div>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#9a3412', backgroundColor: '#ffedd5', padding: '8px 12px', borderRadius: '8px', border: '1px solid #fed7aa' }}>
                    🔒 <strong>Giờ khóa đặt chỗ hệ thống quy định:</strong> Với khách đặt nhận xe ngay trong ngày, hệ thống tự động khóa đặt trước <strong>2 giờ</strong> so với giờ bàn giao xe.
                  </div>

                  {/* Hàng 4: Tiện ích trang bị đi kèm */}
                  <div style={{ paddingTop: '8px', borderTop: '1px dashed #fed7aa', display: 'flex', flexWrap: 'wrap', gap: '16px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#334155', cursor: 'pointer', fontWeight: '600' }}>
                      <input
                        type="checkbox"
                        checked={formData.included_helmets}
                        onChange={(e) => setFormData({ ...formData, included_helmets: e.target.checked })}
                      />
                      Kèm 02 mũ bảo hiểm đạt chuẩn
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#334155', cursor: 'pointer', fontWeight: '600' }}>
                      <input
                        type="checkbox"
                        checked={formData.included_phone_mount}
                        onChange={(e) => setFormData({ ...formData, included_phone_mount: e.target.checked })}
                      />
                      Có giá đỡ điện thoại / Cổng sạc USB
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', color: '#334155', cursor: 'pointer', fontWeight: '600' }}>
                      <input
                        type="checkbox"
                        checked={formData.delivery_available}
                        onChange={(e) => setFormData({ ...formData, delivery_available: e.target.checked })}
                      />
                      Hỗ trợ giao xe tận nơi (khách sạn, sân bay)
                    </label>
                  </div>
                </div>
              )}

              {/* 2. BẤT ĐỘNG SẢN / NHÀ Ở (HOUSE): ĐỊA CHỈ CHI TIẾT & THÔNG SỐ CĂN HỘ */}
              {(editingService ? editingService.service_type : formData.service_type) === 'house' && (
                <div style={{ border: '1px solid #bbf7d0', borderRadius: '12px', padding: '18px', backgroundColor: '#f0fdf4', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#166534', margin: 0 }}>
                    🏡 Chi tiết Bất động sản / Nhà ở & Căn hộ cho thuê
                  </h4>

                  {/* Địa chỉ căn hộ chi tiết */}
                  <div>
                    <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                      Địa chỉ nhà / căn hộ chi tiết <span style={{ color: '#ef4444' }}>*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="VD: Số 15 ngõ 12 Đặng Thai Mai, Phường Quảng An, Quận Tây Hồ, Hà Nội"
                      value={formData.detailed_address}
                      onChange={(e) => setFormData({ ...formData, detailed_address: e.target.value })}
                      style={{ width: '100%', padding: '9px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                    />
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Loại hình chỗ ở
                      </label>
                      <select
                        value={formData.property_type}
                        onChange={(e) => setFormData({ ...formData, property_type: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="Căn hộ dịch vụ (Serviced Apartment)">Căn hộ dịch vụ (Serviced Apartment)</option>
                        <option value="Chung cư cao cấp (Condominium)">Chung cư cao cấp (Condominium)</option>
                        <option value="Phòng Studio khép kín">Phòng Studio khép kín</option>
                        <option value="Biệt thự / Villa nghỉ dưỡng">Biệt thự / Villa nghỉ dưỡng</option>
                        <option value="Nhà nguyên căn (Townhouse)">Nhà nguyên căn (Townhouse)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Số phòng ngủ
                      </label>
                      <select
                        value={formData.bedrooms}
                        onChange={(e) => setFormData({ ...formData, bedrooms: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="Studio (0 phòng ngủ riêng)">Studio (0 phòng ngủ riêng)</option>
                        <option value="1 phòng ngủ">1 phòng ngủ</option>
                        <option value="2 phòng ngủ">2 phòng ngủ</option>
                        <option value="3 phòng ngủ">3 phòng ngủ</option>
                        <option value="4+ phòng ngủ">4+ phòng ngủ</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Diện tích (m²)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        placeholder="VD: 55"
                        value={formData.area_sqm}
                        onChange={(e) => setFormData({ ...formData, area_sqm: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Tình trạng nội thất
                      </label>
                      <select
                        value={formData.furnishing}
                        onChange={(e) => setFormData({ ...formData, furnishing: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="Đầy đủ nội thất cao cấp (Fully Furnished)">Đầy đủ nội thất (Full đồ)</option>
                        <option value="Nội thất cơ bản (Partially Furnished)">Nội thất cơ bản</option>
                        <option value="Nhà trống (Unfurnished)">Nhà trống</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Hạn thuê tối thiểu khi thuê dài hạn (tháng)
                      </label>
                      <input
                        type="number"
                        min="1"
                        value={formData.min_lease_months}
                        onChange={(e) => setFormData({ ...formData, min_lease_months: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      />
                    </div>
                  </div>

                  {/* KHỐI CẤU HÌNH THUÊ NGẮN NGÀY (THEO NGÀY) & THUÊ THEO THÁNG */}
                  <div style={{
                    backgroundColor: '#ffffff', borderRadius: '10px', padding: '14px',
                    border: '1px solid #bbf7d0'
                  }}>
                    <label style={{
                      display: 'flex', alignItems: 'center', gap: '8px',
                      fontSize: '13px', fontWeight: '800', color: '#166534', cursor: 'pointer', marginBottom: '10px'
                    }}>
                      <input
                        type="checkbox"
                        checked={!!formData.allows_short_term}
                        onChange={(e) => setFormData({ ...formData, allows_short_term: e.target.checked })}
                      />
                      <span>⚡ Cho phép khách hàng thuê ngắn ngày theo lịch (1 ngày, 2 ngày...)</span>
                    </label>

                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '12px', marginBottom: '10px' }}>
                      <div>
                        <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#1e40af', marginBottom: '4px' }}>
                          Đơn giá thuê theo Tháng (VND/tháng) <span style={{ color: '#ef4444' }}>*</span>
                        </label>
                        <input
                          type="number"
                          min="0"
                          placeholder="VD: 8000000"
                          value={formData.price}
                          onChange={(e) => setFormData({ ...formData, price: e.target.value })}
                          style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #93c5fd', fontSize: '13px', fontWeight: '700', backgroundColor: '#eff6ff' }}
                        />
                      </div>

                      {formData.allows_short_term && (
                        <>
                          <div>
                            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#166534', marginBottom: '4px' }}>
                              Đơn giá thuê theo Ngày (VND/ngày) <span style={{ color: '#ef4444' }}>*</span>
                            </label>
                            <input
                              type="number"
                              min="0"
                              step="10000"
                              placeholder="VD: 450000"
                              value={formData.daily_price}
                              onChange={(e) => setFormData({ ...formData, daily_price: e.target.value })}
                              style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #86efac', fontSize: '13px', fontWeight: '700', backgroundColor: '#f0fdf4' }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                              Số ngày thuê tối thiểu
                            </label>
                            <input
                              type="number"
                              min="1"
                              max="29"
                              value={formData.min_lease_days}
                              onChange={(e) => setFormData({ ...formData, min_lease_days: Math.max(1, parseInt(e.target.value) || 1) })}
                              style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '700' }}
                            />
                          </div>
                        </>
                      )}
                    </div>

                    <div style={{ fontSize: '11.5px', color: '#334155', backgroundColor: '#f8fafc', padding: '8px 12px', borderRadius: '8px', border: '1px dashed #cbd5e1' }}>
                      📊 <strong>Quy tắc hệ thống tự động tính tiền khi khách chọn lịch Nhận – Trả:</strong>{' '}
                      {formData.allows_short_term ? (
                        <>
                          Nếu khách chọn dưới 30 ngày → Tính theo ngày (<strong>Số ngày × {Number(formData.daily_price || 0).toLocaleString('vi-VN')} đ/ngày</strong>).{' '}
                          Nếu chọn từ 30 ngày trở lên → Tính theo tháng (<strong>Số tháng × {Number(formData.price || 0).toLocaleString('vi-VN')} đ/tháng</strong> + ngày lẻ tính theo đơn giá ngày).
                        </>
                      ) : (
                        <>
                          Đang tắt thuê ngắn ngày → Chỉ nhận khách đặt từ <strong>{formData.min_lease_months || 1} tháng</strong> trở lên với mức giá <strong>{Number(formData.price || 0).toLocaleString('vi-VN')} đ/tháng</strong>.
                        </>
                      )}
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '16px', alignItems: 'end' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Tiền đặt cọc giữ chỗ qua Sàn Escrow (VND) — <span style={{ fontWeight: '500', color: '#64748b' }}>Mặc định = 1 tháng thuê</span>
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="50000"
                        placeholder="VD: 5000000 (5.000.000 đ)"
                        value={formData.deposit_amount}
                        onChange={(e) => setFormData({ ...formData, deposit_amount: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#166534', marginBottom: '4px' }}>
                        ⏰ Giờ bàn giao nhận nhà tiêu chuẩn
                      </label>
                      <input
                        type="time"
                        value={formData.handover_time || '14:00'}
                        onChange={(e) => setFormData({ ...formData, handover_time: e.target.value || '14:00' })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #86efac', fontSize: '13px', fontWeight: '700', backgroundColor: '#fff' }}
                      />
                    </div>
                  </div>
                  <div style={{ fontSize: '11.5px', color: '#166534', backgroundColor: '#dcfce7', padding: '8px 12px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
                    🔒 <strong>Giờ khóa đặt chỗ hệ thống quy định:</strong> Với khách đặt cọc dọn vào nhận nhà ngay trong ngày, hệ thống tự động khóa đặt trước <strong>4 giờ</strong> so với giờ bàn giao nhà.
                  </div>

                  {/* Hàng 4: Tiện ích & Quy định chuẩn Expat (Thú cưng, Khai báo tạm trú, Điện nước giá nhà nước) */}
                  <div style={{ paddingTop: '10px', borderTop: '1px dashed #bbf7d0', display: 'flex', flexWrap: 'wrap', gap: '18px' }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: '#166534', cursor: 'pointer', fontWeight: '700' }}>
                      <input
                        type="checkbox"
                        checked={!!formData.pet_friendly}
                        onChange={(e) => setFormData({ ...formData, pet_friendly: e.target.checked })}
                      />
                      🐾 Cho nuôi thú cưng (Pet-friendly)
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: '#166534', cursor: 'pointer', fontWeight: '700' }}>
                      <input
                        type="checkbox"
                        checked={!!formData.trc_support}
                        onChange={(e) => setFormData({ ...formData, trc_support: e.target.checked })}
                      />
                      🛂 Hỗ trợ khai báo tạm trú (TRC)
                    </label>

                    <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', color: '#166534', cursor: 'pointer', fontWeight: '700' }}>
                      <input
                        type="checkbox"
                        checked={!!formData.state_utility}
                        onChange={(e) => setFormData({ ...formData, state_utility: e.target.checked })}
                      />
                      ⚡ Điện nước giá nhà nước
                    </label>
                  </div>
                </div>
              )}

              {/* 3. SIM & VIỄN THÔNG (SIM): THÔNG SỐ GÓI CƯỚC */}
              {(editingService ? editingService.service_type : formData.service_type) === 'sim' && (
                <div style={{ border: '1px solid #99f6e4', borderRadius: '12px', padding: '18px', backgroundColor: '#f0fdfa', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#0f766e', margin: 0 }}>
                    📶 Thông số Gói cước SIM & eSIM Du lịch
                  </h4>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Loại SIM
                      </label>
                      <select
                        value={formData.sim_type}
                        onChange={(e) => setFormData({ ...formData, sim_type: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="eSIM (Kích hoạt qua mã QR online)">eSIM (Gửi mã QR qua Email/WhatsApp)</option>
                        <option value="SIM vật lý (Giao tại khách sạn / sân bay)">SIM vật lý (Giao nhận tận nơi)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Nhà mạng phủ sóng
                      </label>
                      <select
                        value={formData.carrier}
                        onChange={(e) => setFormData({ ...formData, carrier: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="Viettel">Viettel (Sóng khỏe nhất toàn quốc)</option>
                        <option value="Vinaphone">Vinaphone (Tốc độ cao thành phố lớn)</option>
                        <option value="Mobifone">Mobifone</option>
                        <option value="Wintel">Wintel (Data không giới hạn)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Dung lượng Data tốc độ cao
                      </label>
                      <select
                        value={formData.data_allowance}
                        onChange={(e) => setFormData({ ...formData, data_allowance: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="3GB / ngày (Hết tốc độ cao về cơ bản)">3GB / ngày</option>
                        <option value="5GB / ngày (Khuyên dùng)">5GB / ngày (Khuyên dùng)</option>
                        <option value="10GB / ngày (Dung lượng lớn)">10GB / ngày</option>
                        <option value="Không giới hạn Data (Unlimited)">Không giới hạn Data (Unlimited)</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Thời hạn sử dụng gói cước
                      </label>
                      <select
                        value={formData.validity_days}
                        onChange={(e) => setFormData({ ...formData, validity_days: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="5 ngày">5 ngày (Du lịch ngắn ngày)</option>
                        <option value="7 ngày">7 ngày (1 tuần)</option>
                        <option value="15 ngày">15 ngày (2 tuần)</option>
                        <option value="30 ngày">30 ngày (1 tháng)</option>
                      </select>
                    </div>
                  </div>
                </div>
              )}

              {/* 4. VIỆC LÀM & TUYỂN DỤNG (JOB): THÔNG TIN VỊ TRÍ & MỨC LƯƠNG */}
              {(editingService ? editingService.service_type : formData.service_type) === 'job' && (
                <div style={{ border: '1px solid #e9d5ff', borderRadius: '12px', padding: '18px', backgroundColor: '#faf5ff', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                  <h4 style={{ fontSize: '15px', fontWeight: '700', color: '#7e22ce', margin: 0 }}>
                    💼 Thông tin Tuyển dụng & Yêu cầu Ứng viên
                  </h4>

                  <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Vị trí công việc cụ thể <span style={{ color: '#ef4444' }}>*</span>
                      </label>
                      <input
                        type="text"
                        required
                        placeholder="VD: Giáo viên Tiếng Anh bản ngữ, Lễ tân khách sạn..."
                        value={formData.job_position}
                        onChange={(e) => setFormData({ ...formData, job_position: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      />
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Hình thức làm việc
                      </label>
                      <select
                        value={formData.job_type}
                        onChange={(e) => setFormData({ ...formData, job_type: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="Toàn thời gian (Full-time)">Toàn thời gian (Full-time)</option>
                        <option value="Bán thời gian (Part-time)">Bán thời gian (Part-time)</option>
                        <option value="Làm việc từ xa (Remote)">Làm việc từ xa (Remote)</option>
                        <option value="Hợp đồng theo dự án (Freelance / Contract)">Hợp đồng theo dự án (Freelance)</option>
                      </select>
                    </div>
                  </div>

                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Yêu cầu ngôn ngữ
                      </label>
                      <select
                        value={formData.language_required}
                        onChange={(e) => setFormData({ ...formData, language_required: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      >
                        <option value="Tiếng Anh trôi chảy (Fluent English)">Tiếng Anh trôi chảy (Fluent English)</option>
                        <option value="Tiếng Hàn / Nhật (Korean / Japanese)">Tiếng Hàn / Nhật (Korean / Japanese)</option>
                        <option value="Tiếng Trung (Chinese)">Tiếng Trung (Chinese)</option>
                        <option value="Không bắt buộc biết tiếng Việt">Không bắt buộc biết tiếng Việt</option>
                      </select>
                    </div>

                    <div>
                      <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>
                        Địa điểm làm việc cụ thể
                      </label>
                      <input
                        type="text"
                        placeholder="VD: Quận 1, TP.HCM hoặc Online"
                        value={formData.detailed_address}
                        onChange={(e) => setFormData({ ...formData, detailed_address: e.target.value })}
                        style={{ width: '100%', padding: '8px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '13px', backgroundColor: '#fff' }}
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', marginTop: '12px', paddingTop: '16px', borderTop: '1px solid #e2e8f0' }}>
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#fff',
                    color: '#475569',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Hủy bỏ
                </button>

                {/* Nút Xem trước giao diện người dùng (Preview Mode) */}
                <button
                  type="button"
                  onClick={() => setIsPreviewOpen(true)}
                  title="Xem trước bài đăng trên giao diện máy tính và điện thoại"
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '10px 18px',
                    borderRadius: '8px',
                    border: '1px solid #bfdbfe',
                    backgroundColor: '#eff6ff',
                    color: '#1d4ed8',
                    fontWeight: '600',
                    cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  <Eye size={16} /> Xem trước (Preview)
                </button>

                <button
                  type="submit"
                  disabled={submitting || uploadingImages}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 24px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: (submitting || uploadingImages) ? '#93c5fd' : (editingService?.status === 'rejected' ? '#dc2626' : '#2563eb'),
                    color: '#fff',
                    fontWeight: '600',
                    cursor: (submitting || uploadingImages) ? 'not-allowed' : 'pointer'
                  }}
                >
                  {submitting ? 'Đang lưu...' : (editingService ? (editingService.status === 'rejected' ? 'Lưu & Gửi duyệt lại' : 'Lưu chỉnh sửa') : 'Đăng tải dịch vụ')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
          {/* MODAL XEM TRƯỚC GIAO DIỆN NGƯỜI DÙNG (PREVIEW MODE) */}
      <ServicePreviewModal
        isOpen={isPreviewOpen}
        onClose={() => setIsPreviewOpen(false)}
        formData={formData}
        meta={meta}
        providerProfile={profile}
        onSubmit={(e) => {
          setIsPreviewOpen(false);
          handleSubmit(e);
        }}
        submitting={submitting}
      />
        </div>
      </div>
    </div>
  );
}