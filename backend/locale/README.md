# VietMate Multi-Language System (i18n) Guide

Hệ thống quốc tế hoá (i18n) đa ngôn ngữ của VietMate được thiết kế chuẩn hoá end-to-end cho cả **Backend (Django + DRF)** và **Frontend (React + react-i18next)**.

---

## 1. Danh sách ngôn ngữ được hỗ trợ

| Mã App/API (`preferred_language`) | Mã ISO Django | Tên ngôn ngữ | Đối tượng chính |
| :---: | :---: | :---: | :---: |
| `vi` | `vi` | Tiếng Việt | Quản trị viên (Admin) / Nhà cung cấp (Provider) |
| `en` | `en` | English | **Ngôn ngữ Fallback toàn hệ thống** / Người nước ngoài |
| `zh` | `zh-hans` | 简体中文 | Khách nước ngoài |
| `ko` | `ko` | 한국어 | Khách nước ngoài |
| `ja` | `ja` | 日本語 | Khách nước ngoài |
| `ru` | `ru` | Русский | Khách nước ngoài |

> **Lưu ý**: Django quy ước tiếng Trung giản thể là `zh-hans`, trong khi model `User.preferred_language` và API dùng `zh`. Hệ thống Middleware tự động chuyển đổi hai chiều `zh` <-> `zh-hans`.

---

## 2. Cơ chế hoạt động Backend

### 2.1. Middleware kích hoạt ngôn ngữ (`UserPreferredLanguageMiddleware`)
Thay vì dùng `LocaleMiddleware` mặc định dựa vào session/cookie, VietMate sử dụng `apps.common.middleware.UserPreferredLanguageMiddleware`:
1. **Request đã xác thực (JWT Bearer Token)**: Đọc trường `user.preferred_language`.
2. **Request chưa đăng nhập (đăng ký, đăng nhập, quên mật khẩu)**:
   - Đọc query param `?lang=` (ví dụ: `/api/auth/register/?lang=ko`).
   - Nếu không có, đọc header `Accept-Language`.
   - Nếu không khớp ngôn ngữ nào, fallback về `en` (`settings.LANGUAGE_CODE = 'en'`).
3. Kích hoạt `translation.activate(lang)` cho request và `translation.deactivate()` sau khi hoàn tất.
4. Tự động đính kèm header `Content-Language: <lang>` vào HTTP response.

### 2.2. Quy trình thêm chuỗi dịch mới ở Backend

Khi viết serializer, view hoặc notification mới:

#### Bước 1: Dùng `_('...')` (gettext_lazy hoặc gettext)
Tuyệt đối **KHÔNG** hardcode chuỗi text tiếng Việt hoặc tiếng Anh trực tiếp trong code:

```python
from django.utils.translation import gettext_lazy as _
# Hoặc trong views: from django.utils.translation import gettext as _

# Trong Serializer:
raise serializers.ValidationError(_("Email is already in use."))

# Trong Response views:
return Response({
    "status": "success",
    "message": _("Registration successful! Please check your email to activate your account.")
})
```

#### Bước 2: Thêm bản dịch cho cả 6 ngôn ngữ
Mở `locale/<lang>/LC_MESSAGES/django.po` hoặc thêm vào từ điển catalog trong `scratch/build_full_catalogs.py`:

```po
msgid "Email is already in use."
msgstr "Email đã được sử dụng."
```

#### Bước 3: Biên dịch file nhị phân `.mo`
Chạy lệnh biên dịch catalog:
```bash
python scratch/build_full_catalogs.py
# Hoặc python manage.py compilemessages (nếu môi trường có cài đặt GNU gettext)
```

---

## 3. Mẫu thông báo đa ngôn ngữ (`Notification Templates`)

Các nội dung thông báo (#14) được định nghĩa tập trung tại `apps/interactions/notification_templates.py`:
- `TOUR_REMINDER`: Nhắc lịch khởi hành tour
- `VISA_REMINDER`: Nhắc hạn thị thực
- `LEASE_REMINDER`: Nhắc hạn hợp đồng thuê nhà
- `BOOKING_CONFIRMED`: Đơn đặt chỗ được xác nhận
- `BOOKING_CANCELLED`: Đơn đặt chỗ bị hủy
- `ACCOUNT_ACTIVATED`: Kích hoạt tài khoản thành công

Cách render thông báo theo ngôn ngữ người nhận:
```python
from apps.interactions.notification_templates import render_notification

message = render_notification(
    'VISA_REMINDER',
    context={'expiry_date': '2026-12-31'},
    lang=user.preferred_language  # Render theo đúng ngôn ngữ của user
)
```

---

## 4. Cơ chế hoạt động Frontend (React)

### 4.1. Cấu trúc thư mục locales
```
frontend/src/
  ├── locales/
  │    ├── vi/translation.json
  │    ├── en/translation.json
  │    ├── zh/translation.json
  │    ├── ko/translation.json
  │    ├── ja/translation.json
  │    └── ru/translation.json
  ├── utils/
  │    └── formatters.js       # Format số, tiền tệ, ngày tháng bằng Intl API
  └── i18n/
       └── index.js            # Khởi tạo i18next, fallbackLng: 'en'
```

### 4.2. Dùng hook `useTranslation()` trong Component
```jsx
import { useTranslation } from 'react-i18next';

export default function MyComponent() {
  const { t } = useTranslation();

  return (
    <div>
      <h1>{t('nav.home')}</h1>
      <button>{t('auth.login_btn')}</button>
    </div>
  );
}
```

### 4.3. Định dạng Số, Tiền tệ, Ngày tháng (`src/utils/formatters.js`)
Dùng API chuẩn `Intl` của JavaScript, không ghép chuỗi thủ công:
```javascript
import { formatCurrency, formatDate, formatNumber } from '../utils/formatters';
import { useTranslation } from 'react-i18next';

const { i18n } = useTranslation();

// Format tiền tệ theo ngôn ngữ đang chọn:
formatCurrency(500000, 'VND', i18n.language); // "500.000 ₫" (vi) hoặc "₫500,000" (en)

// Format ngày tháng:
formatDate(new Date(), i18n.language);
```

### 4.4. Đổi ngôn ngữ real-time & lưu localStorage
Khi user đổi `preferred_language`:
```javascript
import i18n from '../i18n';

// Đổi ngôn ngữ ngay lập tức không cần reload trang:
i18n.changeLanguage(newLang);
// Tự động lưu vào localStorage qua detector ('i18nextLng')
```

---

## 5. Ràng buộc & Kiểm thử

1. **Ràng buộc đầu vào**: Khi client gửi `preferred_language` lên (đăng ký hoặc cập nhật hồ sơ), nếu giá trị không thuộc `['en', 'zh', 'ko', 'ja', 'vi', 'ru']`, API trả về mã lỗi **HTTP 400 Bad Request** kèm thông báo lỗi cụ thể (không tự động fallback âm thầm khi nhận input).
2. **Ràng buộc hiển thị**: Khi một khoá dịch bị thiếu ở một ngôn ngữ cụ thể, hệ thống tự động fallback về bản dịch tiếng Anh (`en`) và ghi log cảnh báo (`console.warn`), không bao giờ để hiển thị khoá thô hoặc để trống.
3. **Bộ test tự động**: Chạy lệnh `python manage.py test apps.users.tests_i18n` để kiểm tra toàn bộ kịch bản i18n của hệ thống.
