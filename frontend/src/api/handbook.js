import apiClient from './client';

export const MULTILINGUAL_DATA = {
  categories: {
    vi: [
      { id: 1, name: 'Thị Thực & Pháp Lý', slug: 'visa-legal', icon: 'file-text', description: 'Quy trình xin E-visa, gia hạn tạm trú, giấy phép lao động (Work Permit) và thẻ tạm trú (TRC).', articles_count: 14 },
      { id: 2, name: 'Nhà Ở & Đời Sống', slug: 'housing', icon: 'home', description: 'Kinh nghiệm thuê căn hộ, hợp đồng thuê, đăng ký tạm trú với công an và chi phí sinh hoạt.', articles_count: 18 },
      { id: 3, name: 'Ẩm Thực & Văn Hóa', slug: 'food-culture', icon: 'utensils', description: 'Bản đồ ẩm thực đường phố, món ngon 3 miền, nét đẹp văn hóa và phong tục tập quán Việt Nam.', articles_count: 26 },
      { id: 4, name: 'Giao Thông & Đi Lại', slug: 'transport', icon: 'navigation', description: 'Ứng dụng đặt xe (Grab, Be, Xanh SM), xe buýt điện VinBus, thuê xe máy và đổi bằng lái quốc tế.', articles_count: 12 },
      { id: 5, name: 'Y Tế & Bảo Hiểm', slug: 'healthcare', icon: 'heart-pulse', description: 'Hệ thống bệnh viện quốc tế, phòng khám đa khoa, bảo hiểm y tế và mua thuốc theo toa.', articles_count: 9 },
      { id: 6, name: 'Ngân Hàng & SIM 4G', slug: 'finance-telecom', icon: 'credit-card', description: 'Mở tài khoản ngân hàng cho người nước ngoài, ví điện tử Momo và mua SIM 4G/5G du lịch.', articles_count: 11 },
    ],
    en: [
      { id: 1, name: 'Visa & Legal Guide', slug: 'visa-legal', icon: 'file-text', description: 'E-visa application steps, visa run, work permits (WP), and temporary residence cards (TRC).', articles_count: 14 },
      { id: 2, name: 'Housing & Living', slug: 'housing', icon: 'home', description: 'Apartment rental tips, lease agreements, police registration, and monthly living costs.', articles_count: 18 },
      { id: 3, name: 'Food & Culture', slug: 'food-culture', icon: 'utensils', description: 'Street food guides, regional delicacies, cultural etiquette, and Vietnamese traditions.', articles_count: 26 },
      { id: 4, name: 'Transport & Commute', slug: 'transport', icon: 'navigation', description: 'Ride-hailing apps (Grab, Be, Xanh SM), VinBus EV, motorbike rental & international driving permits.', articles_count: 12 },
      { id: 5, name: 'Healthcare & Insurance', slug: 'healthcare', icon: 'heart-pulse', description: 'International hospitals, expat clinics, travel insurance claims, and pharmacy access.', articles_count: 9 },
      { id: 6, name: 'Banking & SIM 4G/5G', slug: 'finance-telecom', icon: 'credit-card', description: 'Opening local bank accounts, cashless payments, tourist eSIM & mobile data packages.', articles_count: 11 },
    ],
    zh: [
      { id: 1, name: '签证与法律指南', slug: 'visa-legal', icon: 'file-text', description: '电子签证(E-visa)申请、工作许可(Work Permit)与暂住证(TRC)全攻略。', articles_count: 14 },
      { id: 2, name: '租房与日常生活', slug: 'housing', icon: 'home', description: '公寓租赁合同注意事项、公安暂住登记及在越生活成本详解。', articles_count: 18 },
      { id: 3, name: '美食与风土人情', slug: 'food-culture', icon: 'utensils', description: '越南三大区域特色美食、街头小吃地图及当地文化风俗礼仪。', articles_count: 26 },
      { id: 4, name: '交通与出行指南', slug: 'transport', icon: 'navigation', description: '打车软件(Grab, Xanh SM)使用、电动巴士、摩托车租赁与国际驾照。', articles_count: 12 },
      { id: 5, name: '医疗与健康保险', slug: 'healthcare', icon: 'heart-pulse', description: '国际综合医院、外籍专属门诊、就医报销及药店购药指南。', articles_count: 9 },
      { id: 6, name: '银行开户与4G电话卡', slug: 'finance-telecom', icon: 'credit-card', description: '外籍人士银行开户、无现金移动支付、旅游eSIM与流量套餐。', articles_count: 11 },
    ],
    ko: [
      { id: 1, name: '비자 및 법률 가이드', slug: 'visa-legal', icon: 'file-text', description: '전자비자(E-visa) 신청, 비자 연장, 노동허가증(WP) 및 거주증(TRC) 발급 안내.', articles_count: 14 },
      { id: 2, name: '주거 및 현지 생활', slug: 'housing', icon: 'home', description: '아파트 임대 계약 요령, 거주 신고(거주등록) 및 베트남 생활비 총정리.', articles_count: 18 },
      { id: 3, name: '음식과 베트남 문화', slug: 'food-culture', icon: 'utensils', description: '3대 지역 대표 미식 투어, 길거리 음식 즐기기 및 현지 에티켓 문화.', articles_count: 26 },
      { id: 4, name: '교통 및 이동 수단', slug: 'transport', icon: 'navigation', description: '차량 호출 앱(Grab, Xanh SM), 빈버스 전기버스, 오토바이 렌트 및 국제면허.', articles_count: 12 },
      { id: 5, name: '의료 및 여행자 보험', slug: 'healthcare', icon: 'heart-pulse', description: '국제 종합병원, 한국인 진료 클리닉, 의료 보험 청구 및 약국 이용법.', articles_count: 9 },
      { id: 6, name: '은행 계좌 및 4G USIM', slug: 'finance-telecom', icon: 'credit-card', description: '외국인 은행 계좌 개설, 전자지갑 결제, 여행자 eSIM 및 4G/5G 패키지.', articles_count: 11 },
    ],
    ja: [
      { id: 1, name: 'ビザ・法的手続き', slug: 'visa-legal', icon: 'file-text', description: 'Eビザ申請手順、滞在延長、労働許可証(WP)、一時滞在カード(TRC)の解説。', articles_count: 14 },
      { id: 2, name: '住まい・現地生活', slug: 'housing', icon: 'home', description: '賃貸アパート契約の注意点、公安への一時滞在登録、生活費の相場。', articles_count: 18 },
      { id: 3, name: 'グルメ＆ベトナム文化', slug: 'food-culture', icon: 'utensils', description: '3大地域の郷土料理、名物ストリートフード、文化や習慣のマナー。', articles_count: 26 },
      { id: 4, name: '交通・移動手段', slug: 'transport', icon: 'navigation', description: '配車アプリ(Grab, Xanh SM)、電気バスVinBus、バイクレンタルと国際免許。', articles_count: 12 },
      { id: 5, name: '医療・健康保険', slug: 'healthcare', icon: 'heart-pulse', description: '国際総合病院、日本人常駐クリニック、海外旅行保険の請求手順。', articles_count: 9 },
      { id: 6, name: '銀行口座＆4G/5G SIM', slug: 'finance-telecom', icon: 'credit-card', description: '外国人向け銀行口座開設、キャッシュレス決済、ツーリストeSIM設定。', articles_count: 11 },
    ],
  },

  articles: {
    vi: [
      {
        id: 1,
        title: 'Hướng Dẫn Chi Tiết Xin E-Visa Việt Nam 90 Ngày Mới Nhất 2026',
        slug: 'huong-dan-xin-e-visa-viet-nam-2026',
        category_slug: 'visa-legal',
        category_name: 'Thị Thực & Pháp Lý',
        summary: 'Tất cả các bước nộp hồ sơ e-visa trực tuyến, lệ phí, thời gian xử lý và lưu ý nhập cảnh tại sân bay quốc tế Nội Bài, Tân Sơn Nhất, Đà Nẵng.',
        content: 'Chính sách thị thực điện tử (E-visa) của Việt Nam cho phép công dân tất cả các quốc gia và vùng lãnh thổ nộp đơn trực tuyến...',
        thumbnail: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
        views_count: 4320,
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
    ],
    en: [
      {
        id: 1,
        title: 'Comprehensive 90-Day Vietnam E-Visa Guide for 2026',
        slug: 'huong-dan-xin-e-visa-viet-nam-2026',
        category_slug: 'visa-legal',
        category_name: 'Visa & Legal Guide',
        summary: 'Step-by-step online application, processing fees, timeline, and airport entry rules for Hanoi, Da Nang, and Ho Chi Minh City.',
        content: 'Vietnam’s electronic visa (E-visa) is available for citizens of all countries and territories worldwide...',
        thumbnail: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
        views_count: 4320,
        is_featured: true,
        created_at: '2026-09-10T10:00:00Z',
      },
      {
        id: 2,
        title: 'Top 10 Street Foods You Must Try in Hanoi & Saigon',
        slug: 'top-10-mon-an-duong-pho-viet-nam',
        category_slug: 'food-culture',
        category_name: 'Food & Culture',
        summary: 'From traditional Beef Pho and Bun Cha to Banh Mi and creamy Egg Coffee. Best spots and how to order like a local.',
        content: 'Vietnamese gastronomy is a delicate harmony of fresh aromatic herbs, savory broths, and crispy textures...',
        thumbnail: 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
        views_count: 5120,
        is_featured: true,
        created_at: '2026-09-12T14:30:00Z',
      },
      {
        id: 3,
        title: 'Commute Hacks: Grab, VinBus EV & Motorbike Rental Tips',
        slug: 'bi-kip-di-lai-tai-viet-nam',
        category_slug: 'transport',
        category_name: 'Transport & Commute',
        summary: 'How to set up ride apps, traffic rules, navigation tips, and international driving permit requirements in Vietnam.',
        content: 'Navigating through the vibrant streets of Hanoi and Saigon is an adventure that gets easy once you master the apps...',
        thumbnail: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=80',
        views_count: 2890,
        is_featured: true,
        created_at: '2026-09-14T08:15:00Z',
      },
      {
        id: 4,
        title: 'Long-term Apartment Rental Guide for Expats & Nomads',
        slug: 'kinh-nghiem-thue-can-ho-viet-nam',
        category_slug: 'housing',
        category_name: 'Housing & Living',
        summary: 'Lease contracts, deposit security, ward police registration, and top expat neighborhoods (Tay Ho, Thao Dien).',
        content: 'Finding your ideal home in Vietnam is straightforward when you understand lease terms and local residence registration...',
        thumbnail: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
        views_count: 1980,
        is_featured: false,
        created_at: '2026-09-15T09:00:00Z',
      },
    ],
    zh: [
      {
        id: 1,
        title: '2026年最新越南90天电子签证(E-Visa)申请全攻略',
        slug: 'huong-dan-xin-e-visa-viet-nam-2026',
        category_slug: 'visa-legal',
        category_name: '签证与法律指南',
        summary: '在线申请全流程、官方规费、审批时效及河内、岘港、胡志明市国际机场入境须知。',
        content: '越南电子签证对全球所有国家与地区公民开放，全流程支持在线递交与查询...',
        thumbnail: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
        views_count: 4320,
        is_featured: true,
        created_at: '2026-09-10T10:00:00Z',
      },
      {
        id: 2,
        title: '河内与胡志明市必吃十大经典街头地道美食',
        slug: 'top-10-mon-an-duong-pho-viet-nam',
        category_slug: 'food-culture',
        category_name: '美食与风土人情',
        summary: '从传统牛肉河粉、烤肉米线、法包到浓郁蛋咖啡，附地道点餐技巧与老字号店铺推荐。',
        content: '越南美食以新鲜香草、清甜汤底与丰富口感闻名于世...',
        thumbnail: 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
        views_count: 5120,
        is_featured: true,
        created_at: '2026-09-12T14:30:00Z',
      },
      {
        id: 3,
        title: '出行秘籍：Grab叫车、VinBus电动公交与摩托车安全指南',
        slug: 'bi-kip-di-lai-tai-viet-nam',
        category_slug: 'transport',
        category_name: '交通与出行指南',
        summary: '打车软件绑定支付、城市交通规则、安全行驶要点及国际驾照使用说明。',
        content: '掌握叫车软件与电动巴士路线后，在越南各大城市的出行将变得极为便捷...',
        thumbnail: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=80',
        views_count: 2890,
        is_featured: true,
        created_at: '2026-09-14T08:15:00Z',
      },
      {
        id: 4,
        title: '外籍人士与数字游民在越长期公寓租赁完整指南',
        slug: 'kinh-nghiem-thue-can-ho-viet-nam',
        category_slug: 'housing',
        category_name: '租房与日常生活',
        summary: '租房合同条款、押金保障、辖区公安暂住申报及热门外籍社区（西湖区、草田区）解析。',
        content: '了解正规租赁流程与居留申报后，在越南寻找心仪的居所将变得十分省心...',
        thumbnail: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
        views_count: 1980,
        is_featured: false,
        created_at: '2026-09-15T09:00:00Z',
      },
    ],
    ko: [
      {
        id: 1,
        title: '2026 최신 베트남 90일 E-비자(전자비자) 신청 총정리',
        slug: 'huong-dan-xin-e-visa-viet-nam-2026',
        category_slug: 'visa-legal',
        category_name: '비자 및 법률 가이드',
        summary: '온라인 신청 절차, 수수료, 발급 소요 시간 및 하노이/다낭/호치민 국제공항 입국 팁.',
        content: '베트남 전자비자는 전 세계 모든 국가의 시민을 대상으로 온라인 신청이 가능합니다...',
        thumbnail: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
        views_count: 4320,
        is_featured: true,
        created_at: '2026-09-10T10:00:00Z',
      },
      {
        id: 2,
        title: '하노이 & 호치민에서 꼭 맛봐야 할 대표 길거리 음식 TOP 10',
        slug: 'top-10-mon-an-duong-pho-viet-nam',
        category_slug: 'food-culture',
        category_name: '음식과 베트남 문화',
        summary: '소고기 쌀국수(Pho), 분짜(Bun Cha), 반미(Banh Mi)부터 에그커피까지 현지인 추천 맛집.',
        content: '신선한 허브와 진한 육수의 조화가 돋보이는 베트남 미식을 완벽하게 즐겨보세요...',
        thumbnail: 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
        views_count: 5120,
        is_featured: true,
        created_at: '2026-09-12T14:30:00Z',
      },
      {
        id: 3,
        title: '이동 노하우: 그랩(Grab), 빈버스(VinBus) 및 오토바이 렌트 팁',
        slug: 'bi-kip-di-lai-tai-viet-nam',
        category_slug: 'transport',
        category_name: '교통 및 이동 수단',
        summary: '차량 호출 앱 설정, 교통 안전 수칙, 친환경 전기버스 이용법 및 국제운전면허증 안내.',
        content: '앱 활용법과 주요 대중교통 노선을 파악하면 대도시 이동이 훨씬 쾌적해집니다...',
        thumbnail: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=80',
        views_count: 2890,
        is_featured: true,
        created_at: '2026-09-14T08:15:00Z',
      },
      {
        id: 4,
        title: '외국인 및 디지털 노마드를 위한 장기 아파트 임대 완벽 가이드',
        slug: 'kinh-nghiem-thue-can-ho-viet-nam',
        category_slug: 'housing',
        category_name: '주거 및 현지 생활',
        summary: '임대차 계약서 주의점, 보증금 반환, 파출소 거주신고(땀주) 및 인기 거주지(서호, 타오디엔).',
        content: '거주 신고 절차와 임대 시장 구조를 이해하면 만족스러운 주거 공간을 쉽게 찾을 수 있습니다...',
        thumbnail: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
        views_count: 1980,
        is_featured: false,
        created_at: '2026-09-15T09:00:00Z',
      },
    ],
    ja: [
      {
        id: 1,
        title: '【2026年最新】ベトナム90日間Eビザ（電子ビザ）申請手順まとめ',
        slug: 'huong-dan-xin-e-visa-viet-nam-2026',
        category_slug: 'visa-legal',
        category_name: 'ビザ・法的手続き',
        summary: 'オンライン申請の手順、手数料、審査日数、ハノイ・ダナン・ホーチミン空港での入国ルール。',
        content: 'ベトナムの電子ビザ制度は世界中の全国家・地域の渡航者を対象にオンライン申請が可能です...',
        thumbnail: 'https://images.unsplash.com/photo-1528127269322-539801943592?auto=format&fit=crop&w=800&q=80',
        views_count: 4320,
        is_featured: true,
        created_at: '2026-09-10T10:00:00Z',
      },
      {
        id: 2,
        title: 'ハノイ＆ホーチミンで絶対食べるべき絶品ストリートフード10選',
        slug: 'top-10-mon-an-duong-pho-viet-nam',
        category_slug: 'food-culture',
        category_name: 'グルメ＆ベトナム文化',
        summary: '本場牛肉フォー、ブンチャー、バインミーから濃厚エッグコーヒーまで名店ガイド。',
        content: '新鮮なハーブと香り高いスープが織りなすベトナムの豊かな食文化を堪能しましょう...',
        thumbnail: 'https://images.unsplash.com/photo-1583417319070-4a69db38a482?auto=format&fit=crop&w=800&q=80',
        views_count: 5120,
        is_featured: true,
        created_at: '2026-09-12T14:30:00Z',
      },
      {
        id: 3,
        title: 'ベトナム交通完全攻略：Grab配車、EVバスVinBus＆バイク利用術',
        slug: 'bi-kip-di-lai-tai-viet-nam',
        category_slug: 'transport',
        category_name: '交通・移動手段',
        summary: '配車アプリの登録方法、交通マナー、電動バスの乗り方と国際運転免許証の注意点。',
        content: 'アプリと公共交通を組み合わせることで、大都市での移動が格段に快適になります...',
        thumbnail: 'https://images.unsplash.com/photo-1559592413-7cec4d0cae2b?auto=format&fit=crop&w=800&q=80',
        views_count: 2890,
        is_featured: true,
        created_at: '2026-09-14T08:15:00Z',
      },
      {
        id: 4,
        title: 'エキスパット＆ノマドのための長期アパート賃貸完全マニュアル',
        slug: 'kinh-nghiem-thue-can-ho-viet-nam',
        category_slug: 'housing',
        category_name: '住まい・現地生活',
        summary: '契約書の確認項目、デポジット、公安への一時滞在登録（タムチュー）と人気エリア（タイホー、タオディエン）。',
        content: '滞在登録の手続きと賃貸ルールを理解しておけば、安心で快適な住まいを確保できます...',
        thumbnail: 'https://images.unsplash.com/photo-1545324418-cc1a3fa10c00?auto=format&fit=crop&w=800&q=80',
        views_count: 1980,
        is_featured: false,
        created_at: '2026-09-15T09:00:00Z',
      },
    ],
  },

  emergency: {
    vi: [
      { id: 1, title: 'Cấp Cứu Y Tế Toàn Quốc', contact_type: 'medical', phone_number: '115', city: 'Toàn quốc', description: 'Gọi miễn phí từ mọi điện thoại khi cần cấp cứu y tế gấp.' },
      { id: 2, title: 'Cảnh Sát / Công An Phản Ứng Nhanh', contact_type: 'police', phone_number: '113', city: 'Toàn quốc', description: 'Trực ban 24/7 giải quyết các vụ việc an ninh trật tự, mất cắp, sự cố khẩn cấp.' },
      { id: 3, title: 'Cứu Nạn & Cứu Hỏa', contact_type: 'fire', phone_number: '114', city: 'Toàn quốc', description: 'Ứng cứu sự cố hỏa hoạn, mắc kẹt, sự cố thiên tai.' },
      { id: 4, title: 'Đường Dây Nóng Hỗ Trợ Du Khách Quốc Tế', contact_type: 'helpline', phone_number: '+84 24 3926 1515', city: 'Hà Nội & TP.HCM', description: 'Hỗ trợ đa ngôn ngữ, tư vấn và tiếp nhận phản ánh của du khách.' },
      { id: 5, title: 'Đại Sứ Quán Hoa Kỳ tại Hà Nội', contact_type: 'embassy', phone_number: '+84 24 3850 5000', city: 'Hà Nội', address: 'Số 7 Láng Hạ, Ba Đình, Hà Nội' },
      { id: 6, title: 'Đại Sứ Quán Hàn Quốc tại Hà Nội', contact_type: 'embassy', phone_number: '+84 24 3831 5111', city: 'Hà Nội', address: 'Lô SQ4, Đỗ Nhuận, Bắc Từ Liêm, Hà Nội' },
      { id: 7, title: 'Đại Sứ Quán Nhật Bản tại Hà Nội', contact_type: 'embassy', phone_number: '+84 24 3846 3000', city: 'Hà Nội', address: '27 Liễu Giai, Ba Đình, Hà Nội' },
    ],
    en: [
      { id: 1, title: 'National Medical Ambulance', contact_type: 'medical', phone_number: '115', city: 'Nationwide', description: 'Free call from any phone for urgent medical emergency.' },
      { id: 2, title: 'Rapid Response Police', contact_type: 'police', phone_number: '113', city: 'Nationwide', description: '24/7 emergency hotline for security, theft, and immediate assistance.' },
      { id: 3, title: 'Fire & Rescue Service', contact_type: 'fire', phone_number: '114', city: 'Nationwide', description: 'Emergency response for fires, entrapments, and natural hazards.' },
      { id: 4, title: 'International Tourist Support Hotline', contact_type: 'helpline', phone_number: '+84 24 3926 1515', city: 'Hanoi & HCMC', description: 'Multilingual support, guidance, and assistance for foreign visitors.' },
      { id: 5, title: 'US Embassy in Hanoi', contact_type: 'embassy', phone_number: '+84 24 3850 5000', city: 'Hanoi', address: '7 Lang Ha, Ba Dinh, Hanoi' },
      { id: 6, title: 'Embassy of the Republic of Korea in Hanoi', contact_type: 'embassy', phone_number: '+84 24 3831 5111', city: 'Hanoi', address: 'SQ4 Do Nhuan, Bac Tu Liem, Hanoi' },
      { id: 7, title: 'Embassy of Japan in Hanoi', contact_type: 'embassy', phone_number: '+84 24 3846 3000', city: 'Hanoi', address: '27 Lieu Giai, Ba Dinh, Hanoi' },
    ],
    zh: [
      { id: 1, title: '全越南国家医疗急救', contact_type: 'medical', phone_number: '115', city: '全越南', description: '发生突发伤病时从任何电话均可免费直拨。' },
      { id: 2, title: '治安警察快速反应热线', contact_type: 'police', phone_number: '113', city: '全越南', description: '24小时值班处理治安突发事件、财物遗失及紧急救助。' },
      { id: 3, title: '消防与特种救援', contact_type: 'fire', phone_number: '114', city: '全越南', description: '火灾、被困及自然灾害紧急出警救援。' },
      { id: 4, title: '国际游客维权与援助热线', contact_type: 'helpline', phone_number: '+84 24 3926 1515', city: '河内与胡志明市', description: '多语言服务，为在越外籍游客提供咨询与纠纷协助。' },
      { id: 5, title: '中国驻越南大使馆（河内）', contact_type: 'embassy', phone_number: '+84 24 3845 3736', city: '河内', address: '河内市巴亭区黄耀街46号' },
      { id: 6, title: '韩国驻越南大使馆（河内）', contact_type: 'embassy', phone_number: '+84 24 3831 5111', city: '河内', address: '河内市北慈廉区杜润路SQ4地块' },
      { id: 7, title: '日本驻越南大使馆（河内）', contact_type: 'embassy', phone_number: '+84 24 3846 3000', city: '河内', address: '河内市巴亭区柳佳街27号' },
    ],
    ko: [
      { id: 1, title: '전국 응급 의료 구급차', contact_type: 'medical', phone_number: '115', city: '베트남 전역', description: '응급 환자 발생 시 유무선 전화에서 무료 통화 가능.' },
      { id: 2, title: '경찰 113 긴급출동', contact_type: 'police', phone_number: '113', city: '베트남 전역', description: '도난, 치안 위협 및 교통사고 발생 시 24시간 긴급 대응.' },
      { id: 3, title: '소방 및 구조대', contact_type: 'fire', phone_number: '114', city: '베트남 전역', description: '화재 및 재난 발생 시 긴급 출동 구조.' },
      { id: 4, title: '외국인 관광객 지원 핫라인', contact_type: 'helpline', phone_number: '+84 24 3926 1515', city: '하노이 & 호치민', description: '다국어 안내 및 외국인 불편사항 접수 지원.' },
      { id: 5, title: '주베트남 대한민국 대사관 (하노이)', contact_type: 'embassy', phone_number: '+84 24 3831 5111', city: '하노이', address: '하노이 박뜨리엠구 도누언길 SQ4' },
      { id: 6, title: '주베트남 미국 대사관 (하노이)', contact_type: 'embassy', phone_number: '+84 24 3850 5000', city: '하노이', address: '하노이 바딘구 랑하 7호' },
      { id: 7, title: '주베트남 일본 대사관 (하노이)', contact_type: 'embassy', phone_number: '+84 24 3846 3000', city: '하노이', address: '하노이 바딘구 리에우자이 27호' },
    ],
    ja: [
      { id: 1, title: '全国 医療救急（救急車）', contact_type: 'medical', phone_number: '115', city: 'ベトナム全土', description: '緊急の怪我や病気の際、どの電話からでも無料通話可能。' },
      { id: 2, title: '警察 113 緊急出動', contact_type: 'police', phone_number: '113', city: 'ベトナム全土', description: '治安トラブル、盗難被害、事故対応の24時間窓口。' },
      { id: 3, title: '消防・レスキュー隊', contact_type: 'fire', phone_number: '114', city: 'ベトナム全土', description: '火災、閉じ込め事故、災害救助出動。' },
      { id: 4, title: '外国人観光客サポートホットライン', contact_type: 'helpline', phone_number: '+84 24 3926 1515', city: 'ハノイ・ホーチミン', description: '多言語対応、観光中のトラブルや相談受付。' },
      { id: 5, title: '在ベトナム日本国大使館（ハノイ）', contact_type: 'embassy', phone_number: '+84 24 3846 3000', city: 'ハノイ', address: 'ハノイ市バーディン区リエウザイ通り27番地' },
      { id: 6, title: '在ベトナム米国大使館（ハノイ）', contact_type: 'embassy', phone_number: '+84 24 3850 5000', city: 'ハノイ', address: 'ハノイ市バーディン区ランハー7番地' },
      { id: 7, title: '在ベトナム韓国大使館（ハノイ）', contact_type: 'embassy', phone_number: '+84 24 3831 5111', city: 'ハノイ', address: 'ハノイ市バクトゥーリエム区ドニュアンSQ4' },
    ],
  },
};

const getLocaleKey = (lang) => {
  if (!lang) return 'en';
  const prefix = lang.substring(0, 2).toLowerCase();
  return ['vi', 'en', 'zh', 'ko', 'ja', 'ru'].includes(prefix) ? prefix : 'en';
};

export const handbookAPI = {
  // Lấy danh sách Categories theo ngôn ngữ
  async getCategories(lang = 'en') {
    const locale = getLocaleKey(lang);
    try {
      const response = await apiClient.get('/api/v1/handbook/categories/', {
        params: { lang: locale }
      });
      return response.data.results || response.data;
    } catch (err) {
      return MULTILINGUAL_DATA.categories[locale] || MULTILINGUAL_DATA.categories.en;
    }
  },

  // Lấy danh sách Articles theo bộ lọc & ngôn ngữ
  async getArticles(params = {}) {
    const locale = getLocaleKey(params.lang);
    try {
      const response = await apiClient.get('/api/v1/handbook/articles/', { params });
      return response.data.results || response.data;
    } catch (err) {
      const list = MULTILINGUAL_DATA.articles[locale] || MULTILINGUAL_DATA.articles.en;
      let result = [...list];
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

  // Lấy chi tiết 1 Article theo slug & ngôn ngữ
  async getArticleDetail(slug, lang = 'en') {
    const locale = getLocaleKey(lang);
    try {
      const response = await apiClient.get(`/api/v1/handbook/articles/${slug}/`, {
        params: { lang: locale }
      });
      return response.data;
    } catch (err) {
      const list = MULTILINGUAL_DATA.articles[locale] || MULTILINGUAL_DATA.articles.en;
      const found = list.find(a => a.slug === slug);
      if (found) return found;
      // Fallback across any language
      for (const k of Object.keys(MULTILINGUAL_DATA.articles)) {
        const item = MULTILINGUAL_DATA.articles[k].find(a => a.slug === slug);
        if (item) return item;
      }
      throw new Error('Article not found');
    }
  },

  // Lấy danh bạ khẩn cấp theo ngôn ngữ
  async getEmergencyContacts(params = {}) {
    const locale = getLocaleKey(params.lang);
    try {
      const response = await apiClient.get('/api/v1/handbook/emergency/', { params });
      return response.data.results || response.data;
    } catch (err) {
      const list = MULTILINGUAL_DATA.emergency[locale] || MULTILINGUAL_DATA.emergency.en;
      let result = [...list];
      if (params.type && params.type !== 'all') {
        result = result.filter(c => c.contact_type === params.type);
      }
      if (params.city) {
        result = result.filter(c => c.city.toLowerCase().includes(params.city.toLowerCase()));
      }
      return result;
    }
  },

  // ===== PROVIDER HANDBOOK MANAGEMENT =====
  async getProviderArticles(params = {}) {
    const response = await apiClient.get('/api/v1/handbook/provider/articles/', { params });
    return response.data;
  },

  async createProviderArticle(formData) {
    const response = await apiClient.post('/api/v1/handbook/provider/articles/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  async updateProviderArticle(id, formData) {
    const response = await apiClient.patch(`/api/v1/handbook/provider/articles/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  async deleteProviderArticle(id) {
    const response = await apiClient.delete(`/api/v1/handbook/provider/articles/${id}/`);
    return response.data;
  },

  // ===== ADMIN HANDBOOK MANAGEMENT & MODERATION =====
  async createAdminCategory(payload) {
    const response = await apiClient.post('/api/v1/handbook/admin/categories/', payload);
    return response.data;
  },

  async getAdminArticles(params = {}) {
    const response = await apiClient.get('/api/v1/handbook/admin/articles/', { params });
    return response.data;
  },

  async createAdminArticle(formData) {
    const response = await apiClient.post('/api/v1/handbook/admin/articles/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  async updateAdminArticle(id, formData) {
    const response = await apiClient.patch(`/api/v1/handbook/admin/articles/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  async deleteAdminArticle(id) {
    const response = await apiClient.delete(`/api/v1/handbook/admin/articles/${id}/`);
    return response.data;
  },

  async moderateAdminArticle(id, payload) {
    const response = await apiClient.post(`/api/v1/handbook/admin/articles/${id}/moderate/`, payload);
    return response.data;
  },

  // ===== FOOD HEATMAP & CULINARY SPOTS =====
  async getFoodSpots(params = {}) {
    const response = await apiClient.get('/api/v1/handbook/food-spots/', { params });
    return response.data;
  },

  async trackFoodSpotDirection(id) {
    const response = await apiClient.post(`/api/v1/handbook/food-spots/${id}/track-direction/`);
    return response.data;
  },

  async getProviderFoodSpots(params = {}) {
    const response = await apiClient.get('/api/v1/handbook/provider/food-spots/', { params });
    return response.data;
  },

  async createProviderFoodSpot(formData) {
    const response = await apiClient.post('/api/v1/handbook/provider/food-spots/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  async updateProviderFoodSpot(id, formData) {
    const response = await apiClient.patch(`/api/v1/handbook/provider/food-spots/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  async deleteProviderFoodSpot(id) {
    const response = await apiClient.delete(`/api/v1/handbook/provider/food-spots/${id}/`);
    return response.data;
  },

  async getAdminFoodSpots(params = {}) {
    const response = await apiClient.get('/api/v1/handbook/admin/food-spots/', { params });
    return response.data;
  },

  async createAdminFoodSpot(formData) {
    const response = await apiClient.post('/api/v1/handbook/admin/food-spots/', formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  async updateAdminFoodSpot(id, formData) {
    const response = await apiClient.patch(`/api/v1/handbook/admin/food-spots/${id}/`, formData, {
      headers: { 'Content-Type': 'multipart/form-data' }
    });
    return response.data;
  },

  async deleteAdminFoodSpot(id) {
    const response = await apiClient.delete(`/api/v1/handbook/admin/food-spots/${id}/`);
    return response.data;
  },

  async moderateAdminFoodSpot(id, payload) {
    const response = await apiClient.post(`/api/v1/handbook/admin/food-spots/${id}/moderate/`, payload);
    return response.data;
  },
};
