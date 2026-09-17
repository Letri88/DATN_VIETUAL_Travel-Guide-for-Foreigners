# 🇻🇳 Vietual - Cẩm Nang Số Đa Ngôn Ngữ Cho Người Nước Ngoài Tại Việt Nam

Vietual là nền tảng cẩm nang số hỗ trợ người nước ngoài sinh sống, làm việc và du lịch tại Việt Nam với trải nghiệm đa ngôn ngữ (Tiếng Việt 🇻🇳, Tiếng Anh 🇬🇧, Tiếng Hàn 🇰🇷, Tiếng Nhật 🇯🇵, Tiếng Trung 🇨🇳).

---

## 📁 Cấu Trúc Toàn Bộ Dự Án (Monorepo)

```text
Vietual/
├── backend/                      # Django + Django REST Framework Backend
│   ├── .venv/                    # Môi trường ảo Python (cô lập độc lập)
│   ├── apps/                     # Các module nghiệp vụ (Core, Users, Handbook)
│   │   ├── core/                 # Base model, Health check API
│   │   ├── users/                # Custom User, JWT Authentication, Profile
│   │   └── handbook/             # Danh mục cẩm nang, bài viết, số khẩn cấp đa ngôn ngữ
│   ├── vietmate_core/            # Cấu hình dự án Django (Settings, URLs, WSGI, ASGI)
│   ├── locale/                   # Tài nguyên dịch i18n
│   ├── requirements/             # Quản lý dependencies (base.txt, dev.txt)
│   ├── .env.example              # Mẫu biến môi trường
│   ├── .env                      # File biến môi trường cục bộ
│   └── manage.py
├── frontend/                     # React Single Page Application (Vite)
│   ├── src/
│   │   ├── api/                  # Axios Client, Auth & Handbook API
│   │   ├── components/           # Navbar, Footer, HeroBanner, CategoryCard, ArticleCard, EmergencyModal
│   │   ├── context/              # AuthContext, ThemeContext (Dark/Light mode)
│   │   ├── i18n/                 # Cấu hình i18next (vi, en, ko, ja, zh)
│   │   ├── pages/                # HomePage, CategoryPage, ArticleDetailPage, EmergencyPage, Auth
│   │   ├── styles/               # Design System (variables, global, components)
│   │   ├── App.jsx
│   │   └── main.jsx
│   ├── package.json
│   └── vite.config.js
├── .gitignore
└── README.md
```

---

## 🚀 Hướng Dẫn Khởi Chạy Hệ Thống

### 1. Khởi chạy Backend (Django REST Framework)

**Kích hoạt Virtual Environment và chạy server:**
```powershell
cd backend
.\.venv\Scripts\Activate.ps1
python manage.py runserver
```

Truy cập:
- **API Health Check**: [http://127.0.0.1:8000/api/v1/core/health/](http://127.0.0.1:8000/api/v1/core/health/)
- **Swagger Documentation**: [http://127.0.0.1:8000/api/docs/](http://127.0.0.1:8000/api/docs/)
- **Django Admin**: [http://127.0.0.1:8000/admin/](http://127.0.0.1:8000/admin/)

---

### 2. Khởi chạy Frontend (React + Vite)

**Mở terminal thứ hai và khởi chạy Vite Dev Server:**
```powershell
cd frontend
npm run dev
```

Truy cập ứng dụng giao diện tại: [http://localhost:5173/](http://localhost:5173/)

---

## 🌐 Các Tính Năng Đã Tích Hợp Sẵn

1. **Hệ thống đa ngôn ngữ (i18n)**:
   - Chuyển đổi tức thời 5 thứ tiếng: Tiếng Việt 🇻🇳, English 🇬🇧, 한국어 🇰🇷, 日本語 🇯🇵, 简体中文 🇨🇳.
   - Tự động gắn header `Accept-Language` khi gửi yêu cầu REST tới Backend.
2. **Trung tâm cứu hộ khẩn cấp (Emergency Hub)**:
   - Nút bấm quay số nhanh 1 chạm: Cấp cứu 115, Cảnh sát 113, Cứu hỏa 114.
   - Danh bạ Đại sứ quán và số trợ giúp du khách quốc tế.
3. **Thiết kế giao diện hiện đại (Rich Aesthetics)**:
   - Hỗ trợ chế độ Sáng / Tối (Dark & Light Mode).
   - Glassmorphism, hiệu ứng chuyển động Micro-animations và font chữ *Plus Jakarta Sans*.
4. **Xác thực JWT & Quản lý hồ sơ người dùng quốc tế**:
   - Đăng nhập, đăng ký và quản lý quốc tịch / ngôn ngữ ưa thích.
