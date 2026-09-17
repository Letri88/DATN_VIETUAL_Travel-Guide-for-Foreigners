import apiClient from './client';

// Dữ liệu mẫu phong phú fallback khi backend chưa chạy
export const MOCK_CATEGORIES = [
  { id: 1, name: 'Visa & Pháp Lý', slug: 'visa-legal', icon: 'FileText', description: 'Thủ tục visa điện tử, giấy phép lao động, thẻ tạm trú.' },
  { id: 2, name: 'Ẩm Thực & Văn Hóa', slug: 'food-culture', icon: 'Utensils', description: 'Phở, Bánh Mì, Cà Phê Trứng & Văn hóa ứng xử.' },
  { id: 3, name: 'Giao Thông & Đi Lại', slug: 'transport', icon: 'Navigation', description: 'Grab, Xanh SM, thuê xe máy, tàu hỏa & xe khách.' },
  { id: 4, name: 'Nhà Ở & Sinh Hoạt', slug: 'housing', icon: 'Home', description: 'Thuê căn hộ, mua SIM 4G/5G, siêu thị, điện nước.' },
  { id: 5, name: 'Cứu Hộ & Y Tế', slug: 'emergency', icon: 'ShieldAlert', description: 'Số 113, 114, 115, bệnh viện quốc tế và đại sứ quán.' },
];

export const MOCK_ARTICLES = [
  {
    id: 1,
    title: 'Hướng Dẫn Toàn Diện Thủ Tục E-Visa Việt Nam Mới Nhất 2026',
    slug: 'huong-dan-e-visa-viet-nam-2026',
    category_slug: 'visa-legal',
    category_name: 'Visa & Pháp Lý',
    summary: 'Quy trình nộp hồ sơ e-visa 90 ngày, thanh toán lệ phí, kiểm tra kết quả và các lưu ý khi nhập cảnh tại sân bay Nội Bài / Tân Sơn Nhất.',
    content: 'Việt Nam hiện cấp thị thực điện tử (E-visa) thời hạn lên đến 90 ngày, có giá trị nhập cảnh một lần hoặc nhiều lần cho công dân tất cả các quốc gia và vùng lãnh thổ...',
    thumbnail: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
    views_count: 3420,
    is_featured: true,
    created_at: '2026-09-10T10:00:00Z',
  },
  {
    id: 2,
    title: 'Top 10 Món Ăn Đường Phố Nhất Định Phải Thử Tại Hà Nội & Sài Gòn',
    slug: 'top-10-mon-an-duong-pho-viet-nam',
    category_slug: 'food-culture',
    category_name: 'Ẩm Thực & Văn Hóa',
    summary: 'Từ Phở Bò, Bún Chả, Bánh Mì kẹp thịt đến Cà Phê Trứng béo ngậy. Hướng dẫn cách gọi món và địa chỉ quán ngon chuẩn vị.',
    content: 'Ẩm thực Việt Nam là sự kết hợp hoàn hảo giữa vị ngọt thanh, thảo mộc tươi mát và gia vị đậm đà...',
    thumbnail: 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
    views_count: 5120,
    is_featured: true,
    created_at: '2026-09-12T14:30:00Z',
  },
  {
    id: 3,
    title: 'Bí Kíp Đi Lại: Grab, Xe Bus Điện VinBus và Thuê Xe Máy An Toàn',
    slug: 'bi-kip-di-lai-tai-viet-nam',
    category_slug: 'transport',
    category_name: 'Giao Thông & Đi Lại',
    summary: 'Cách cài đặt ứng dụng xe công nghệ, quy tắc an toàn khi tham gia giao thông và giấy phép lái xe quốc tế (IDP).',
    content: 'Giao thông ở các đô thị lớn như Hà Nội và TP.HCM có thể khiến bạn bỡ ngỡ trong những ngày đầu...',
    thumbnail: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=80',
    views_count: 2890,
    is_featured: true,
    created_at: '2026-09-14T08:15:00Z',
  },
  {
    id: 4,
    title: 'Kinh Nghiệm Thuê Căn Hộ Dài Hạn Cho Chuyên Gia & Digital Nomads',
    slug: 'kinh-nghiem-thue-can-ho-viet-nam',
    category_slug: 'housing',
    category_name: 'Nhà Ở & Sinh Hoạt',
    summary: 'Hợp đồng thuê nhà, tiền đặt cọc, thủ tục đăng ký tạm trú với công an phường và các khu phố expat được ưa chuộng nhất (Tây Hồ, Thảo Điền).',
    content: 'Tìm kiếm không gian sống lý tưởng tại Việt Nam trở nên dễ dàng nếu bạn nắm rõ quy trình đăng ký tạm trú...',
    thumbnail: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
    views_count: 1980,
    is_featured: false,
    created_at: '2026-09-15T09:00:00Z',
  },
];

export const MOCK_EMERGENCY = [
  { id: 1, title: 'Cấp Cứu Y Tế Toàn Quốc', contact_type: 'medical', phone_number: '115', city: 'Toàn quốc', description: 'Gọi miễn phí từ mọi điện thoại di động hoặc cố định khi cần cấp cứu gấp.' },
  { id: 2, title: 'Cảnh Sát / Công An Phản Ứng Nhanh', contact_type: 'police', phone_number: '113', city: 'Toàn quốc', description: 'Trực ban 24/7 giải quyết các vụ việc an ninh trật tự, mất cắp, tai nạn giao thông.' },
  { id: 3, title: 'Cứu Nạn & Cứu Hỏa', contact_type: 'fire', phone_number: '114', city: 'Toàn quốc', description: 'Ứng cứu sự cố hỏa hoạn, mắc kẹt, cứu hộ thiên tai.' },
  { id: 4, title: 'Đường Dây Nóng Hỗ Trợ Du Khách Quốc Tế', contact_type: 'helpline', phone_number: '+84 24 3926 1515', city: 'Hà Nội & TP.HCM', description: 'Hỗ trợ bằng tiếng Anh, tư vấn và tiếp nhận phản ánh của khách du lịch.' },
  { id: 5, title: 'Đại Sứ Quán Hoa Kỳ tại Hà Nội', contact_type: 'embassy', phone_number: '+84 24 3850 5000', city: 'Hà Nội', address: 'Số 7 Láng Hạ, Ba Đình, Hà Nội' },
  { id: 6, title: 'Đại Sứ Quán Hàn Quốc tại Hà Nội', contact_type: 'embassy', phone_number: '+84 24 3831 5111', city: 'Hà Nội', address: 'Lô SQ4, Đỗ Nhuận, Bắc Từ Liêm, Hà Nội' },
  { id: 7, title: 'Đại Sứ Quán Nhật Bản tại Hà Nội', contact_type: 'embassy', phone_number: '+84 24 3846 3000', city: 'Hà Nội', address: '27 Liễu Giai, Ba Đình, Hà Nội' },
];

export const handbookAPI = {
  // Lấy danh sách Categories
  async getCategories() {
    try {
      const response = await apiClient.get('/v1/handbook/categories/');
      return response.data.results || response.data;
    } catch (err) {
      console.warn('Backend API unavailable, using fallback categories data', err);
      return MOCK_CATEGORIES;
    }
  },

  // Lấy danh sách Articles
  async getArticles(params = {}) {
    try {
      const response = await apiClient.get('/v1/handbook/articles/', { params });
      return response.data.results || response.data;
    } catch (err) {
      console.warn('Backend API unavailable, using fallback articles data', err);
      let result = [...MOCK_ARTICLES];
      if (params.category) {
        result = result.filter(a => a.category_slug === params.category);
      }
      if (params.featured) {
        result = result.filter(a => a.is_featured);
      }
      if (params.search) {
        result = result.filter(a => a.title.toLowerCase().includes(params.search.toLowerCase()));
      }
      return result;
    }
  },

  // Lấy chi tiết 1 Article
  async getArticleDetail(slug) {
    try {
      const response = await apiClient.get(`/v1/handbook/articles/${slug}/`);
      return response.data;
    } catch (err) {
      const found = MOCK_ARTICLES.find(a => a.slug === slug);
      if (found) return found;
      throw new Error('Article not found');
    }
  },

  // Lấy danh bạ khẩn cấp
  async getEmergencyContacts(params = {}) {
    try {
      const response = await apiClient.get('/v1/handbook/emergency/', { params });
      return response.data.results || response.data;
    } catch (err) {
      return MOCK_EMERGENCY;
    }
  },
};
