import React, { useState } from 'react';
import { Routes, Route, useLocation } from 'react-router-dom';
import { Toaster } from 'sonner';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import EmergencyModal from './components/EmergencyModal';
import ProtectedRoute from './components/ProtectedRoute';
import ErrorBoundary from './components/ErrorBoundary';

import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProviderRegisterPage from './pages/ProviderRegisterPage';
import ProviderDashboard from './pages/provider/ProviderDashboard';
import AdminDashboard from './pages/admin/AdminDashboard';
import VerifyEmailPage from './pages/VerifyEmailPage';
import ResendVerificationPage from './pages/ResendVerificationPage';
import ProfilePage from './pages/ProfilePage';
import ChatPage from './pages/ChatPage';
import FloatingChatWidget from './components/FloatingChatWidget';
import CategoryPage from './pages/CategoryPage';
import ArticleDetailPage from './pages/ArticleDetailPage';
import EmergencyPage from './pages/EmergencyPage';
import ServicesPage from './pages/ServicesPage';
import ServiceDetailPage from './pages/ServiceDetailPage';
import MyBookingsPage from './pages/MyBookingsPage';

export default function App() {
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);
  const location = useLocation();

  // Kiểm tra nếu route thuộc phạm vi Admin hoặc Provider Portal
  const isAdminRoute = location.pathname.startsWith('/admin');
  const isProviderRoute = location.pathname.startsWith('/provider');

  // Giao diện Admin tách biệt hoàn toàn khỏi Foreigner/Provider
  if (isAdminRoute) {
    return (
      <ErrorBoundary>
        <div className="admin-root-container">
          <Toaster richColors position="top-right" duration={3500} closeButton />
          <Routes>
            <Route path="/admin/dashboard" element={<AdminDashboard />} />
            <Route path="/admin/*" element={<AdminDashboard />} />
          </Routes>
        </div>
      </ErrorBoundary>
    );
  }

  // Giao diện Cổng Đối tác Nhà Cung Cấp (Provider Portal) tách biệt hoàn toàn, không dùng chung Navbar/Footer khách
  if (isProviderRoute) {
    return (
      <ErrorBoundary>
        <div className="provider-root-container min-h-screen bg-slate-50 text-slate-800 flex flex-col">
          <Toaster richColors position="top-right" duration={3500} closeButton />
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
        </div>
      </ErrorBoundary>
    );
  }

  // Giao diện người dùng thông thường (Khách du lịch / Foreigners)
  return (
    <ErrorBoundary>
      <div className="app-container">
        {/* Global Toast Notifications */}
        <Toaster richColors position="top-right" duration={3500} closeButton />

        <Navbar onOpenEmergency={() => setIsEmergencyOpen(true)} />

        <main className="main-content">
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/register" element={<RegisterPage />} />
            <Route path="/register-provider" element={<ProviderRegisterPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/resend-verification" element={<ResendVerificationPage />} />
            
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
            
            {/* Handbook & Category Routes */}
            <Route path="/categories" element={<CategoryPage />} />
            <Route path="/categories/:slug" element={<CategoryPage />} />
            <Route path="/articles/:slug" element={<ArticleDetailPage />} />
            <Route path="/emergency" element={<EmergencyPage />} />
            
            {/* Fallback to Home */}
            <Route path="*" element={<HomePage />} />
          </Routes>
        </main>

        <Footer />

        {/* Global AI Assistant Floating Widget for Foreigner */}
        <FloatingChatWidget />

        {/* Emergency Quick Hub Modal */}
        <EmergencyModal
          isOpen={isEmergencyOpen}
          onClose={() => setIsEmergencyOpen(false)}
        />
      </div>
    </ErrorBoundary>
  );
}
