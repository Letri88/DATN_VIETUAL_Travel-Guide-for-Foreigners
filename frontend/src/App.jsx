import React, { Suspense, lazy, useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import { DialogProvider } from './context/DialogContext';
import { WishlistProvider } from './context/WishlistContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import EmergencyModal from './components/EmergencyModal';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';

import HomePage from './pages/HomePage';
import NotFoundPage from './pages/NotFoundPage';

const LoginPage = lazy(() => import('./pages/LoginPage'));
const RegisterPage = lazy(() => import('./pages/RegisterPage'));
const ProviderRegisterPage = lazy(() => import('./pages/ProviderRegisterPage'));
const ProviderDashboard = lazy(() => import('./pages/provider/ProviderDashboard'));
const AdminDashboard = lazy(() => import('./pages/admin/AdminDashboard'));
const VerifyEmailPage = lazy(() => import('./pages/VerifyEmailPage'));
const ResendVerificationPage = lazy(() => import('./pages/ResendVerificationPage'));
const ForgotPasswordPage = lazy(() => import('./pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./pages/ResetPasswordPage'));
const WishlistPage = lazy(() => import('./pages/WishlistPage'));
const ProfilePage = lazy(() => import('./pages/ProfilePage'));
const ChatPage = lazy(() => import('./pages/ChatPage'));
const FloatingChatWidget = lazy(() => import('./components/FloatingChatWidget'));
const CategoryPage = lazy(() => import('./pages/CategoryPage'));
const ArticleDetailPage = lazy(() => import('./pages/ArticleDetailPage'));
const EmergencyPage = lazy(() => import('./pages/EmergencyPage'));
const FoodMapPage = lazy(() => import('./pages/FoodMapPage'));
const PromoVideosPage = lazy(() => import('./pages/PromoVideosPage'));
const ServicesPage = lazy(() => import('./pages/ServicesPage'));
const ServiceDetailPage = lazy(() => import('./pages/ServiceDetailPage'));
const MyBookingsPage = lazy(() => import('./pages/MyBookingsPage'));

const PageLoadingFallback = () => (
  <div style={{ padding: '48px 24px', textAlign: 'center', color: '#64748b', fontSize: '0.95rem' }}>
    Đang tải giao diện...
  </div>
);

export default function App() {
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);
  const location = useLocation();

  // Kiểm tra nếu route thuộc phạm vi Admin hoặc Provider Portal
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isProviderRoute = location.pathname.startsWith('/provider');

  let layoutContent;

  if (isAdminRoute) {
    // Giao diện Admin tách biệt hoàn toàn và bảo vệ bởi ProtectedRoute
    layoutContent = (
      <div className="admin-root-container">
        <Suspense fallback={<PageLoadingFallback />}>
          <Routes>
            <Route
              path="/admin/dashboard"
              element={
                <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/admin/*"
              element={
                <ProtectedRoute allowedRoles={['admin', 'superadmin']}>
                  <AdminDashboard />
                </ProtectedRoute>
              }
            />
          </Routes>
        </Suspense>
      </div>
    );
  } else if (isProviderRoute) {
    // Giao diện Cổng Đối tác Nhà Cung Cấp (Provider Portal) tách biệt hoàn toàn
    layoutContent = (
      <div className="provider-root-container min-h-screen bg-slate-50 text-slate-800 flex flex-col">
        <Suspense fallback={<PageLoadingFallback />}>
          <Routes>
            <Route
              path="/provider/dashboard"
              element={
                <ProtectedRoute allowedRoles={['provider']}>
                  <ProviderDashboard />
                </ProtectedRoute>
              }
            />
            <Route
              path="/provider/*"
              element={
                <ProtectedRoute allowedRoles={['provider']}>
                  <ProviderDashboard />
                </ProtectedRoute>
              }
            />
          </Routes>
        </Suspense>
      </div>
    );
  } else {
    // Giao diện người dùng thông thường (Khách du lịch / Foreigners)
    layoutContent = (
      <div className="app-container">
        <Navbar onOpenEmergency={() => setIsEmergencyOpen(true)} />

        <main className="main-content">
          <Suspense fallback={<PageLoadingFallback />}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />
              <Route path="/register-provider" element={<ProviderRegisterPage />} />
              <Route path="/verify-email" element={<VerifyEmailPage />} />
              <Route path="/resend-verification" element={<ResendVerificationPage />} />
              <Route path="/forgot-password" element={<ForgotPasswordPage />} />
              <Route path="/reset-password" element={<ResetPasswordPage />} />
              <Route
                path="/wishlist"
                element={
                  <ProtectedRoute>
                    <WishlistPage />
                  </ProtectedRoute>
                }
              />

              {/* Protected Profile Route */}
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Customer Bookings Route */}
              <Route
                path="/my-bookings"
                element={
                  <ProtectedRoute>
                    <MyBookingsPage />
                  </ProtectedRoute>
                }
              />

              {/* Services Routes */}
              <Route path="/services" element={<ServicesPage />} />
              <Route path="/services/:id" element={<ServiceDetailPage />} />

              {/* AI Chat Route */}
              <Route path="/chat" element={<ChatPage />} />

              {/* Handbook, Food Heatmap & Promo Videos Routes */}
              <Route path="/categories" element={<CategoryPage />} />
              <Route path="/categories/:slug" element={<CategoryPage />} />
              <Route path="/articles/:slug" element={<ArticleDetailPage />} />
              <Route path="/food-map" element={<FoodMapPage />} />
              <Route path="/videos" element={<PromoVideosPage />} />
              <Route path="/emergency" element={<EmergencyPage />} />

              {/* 404 & Fallback */}
              <Route path="/404" element={<NotFoundPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </main>

        <Footer />

        {/* Global AI Assistant & Emergency SOS Floating Dock for Foreigner */}
        <Suspense fallback={null}>
          <FloatingChatWidget onOpenEmergency={() => setIsEmergencyOpen(true)} />
        </Suspense>

        {/* Emergency Quick Hub Modal */}
        <EmergencyModal
          isOpen={isEmergencyOpen}
          onClose={() => setIsEmergencyOpen(false)}
        />
      </div>
    );
  }

  return (
    <ErrorBoundary>
      <DialogProvider>
        <WishlistProvider>
          {/* Global Unified Toast System - Không bị unmount khi chuyển route */}
          <Toaster
            richColors
            position="top-right"
            duration={3800}
            closeButton
            toastOptions={{
              style: {
                borderRadius: '14px',
                boxShadow: '0 14px 34px -6px rgba(15, 23, 42, 0.14)',
                fontSize: '13.5px',
              },
            }}
          />
          {layoutContent}
        </WishlistProvider>
      </DialogProvider>
    </ErrorBoundary>
  );
}
