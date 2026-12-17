import apiClient from './client';

/**
 * Lấy danh sách mã giảm giá đang khả dụng cho dịch vụ / loại đơn
 */
export async function getAvailableVouchers(params = {}) {
  const res = await apiClient.get('/api/vouchers/available/', { params });
  return res.data;
}

/**
 * Kiểm tra & tính toán số tiền giảm của mã Voucher trước khi tạo đơn
 */
export async function validateVoucher({ code, service_id, booking_type, amount }) {
  const res = await apiClient.post('/api/vouchers/validate/', {
    code,
    service_id,
    booking_type,
    amount,
  });
  return res.data;
}

// ===== PROVIDER VOUCHER CRUD =====
export async function getProviderVouchers() {
  const res = await apiClient.get('/api/provider/vouchers/');
  return res.data;
}

export async function createProviderVoucher(payload) {
  const res = await apiClient.post('/api/provider/vouchers/', payload);
  return res.data;
}

export async function updateProviderVoucher(id, payload) {
  const res = await apiClient.patch(`/api/provider/vouchers/${id}/`, payload);
  return res.data;
}

export async function deleteProviderVoucher(id) {
  const res = await apiClient.delete(`/api/provider/vouchers/${id}/`);
  return res.data;
}

// ===== ADMIN VOUCHER CRUD =====
export async function getAdminVouchers(params = {}) {
  const res = await apiClient.get('/api/admin/vouchers/', { params });
  return res.data;
}

export async function createAdminVoucher(payload) {
  const res = await apiClient.post('/api/admin/vouchers/', payload);
  return res.data;
}

export async function updateAdminVoucher(id, payload) {
  const res = await apiClient.patch(`/api/admin/vouchers/${id}/`, payload);
  return res.data;
}

export async function deleteAdminVoucher(id) {
  const res = await apiClient.delete(`/api/admin/vouchers/${id}/`);
  return res.data;
}

// ===== ADMIN CELERY BEAT AUTOMATION =====
export async function getAdminAutomationStatus() {
  const res = await apiClient.get('/api/admin/automation/status/');
  return res.data;
}

export async function runAdminAutomationNow(job = 'all') {
  const res = await apiClient.post('/api/admin/automation/run-now/', { job });
  return res.data;
}
