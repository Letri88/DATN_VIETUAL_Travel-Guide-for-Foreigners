import React, { useState } from 'react';
import { Routes, Route } from 'react-router-dom';
import { Toaster } from 'sonner';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import EmergencyModal from './components/EmergencyModal';
import ProtectedRoute from './components/ProtectedRoute';

import HomePage from './pages/HomePage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProviderRegisterPage from './pages/ProviderRegisterPage';
import ProviderDashboard from './pages/provider/ProviderDashboard';
import VerifyEmailPage from './pages/VerifyEmailPage';
import ResendVerificationPage from './pages/ResendVerificationPage';
import ProfilePage from './pages/ProfilePage';
import ChatPage from './pages/ChatPage';
import FloatingChatWidget from './components/FloatingChatWidget';
import CategoryPage from './pages/CategoryPage';
import ArticleDetailPage from './pages/ArticleDetailPage';
import EmergencyPage from './pages/EmergencyPage';

export default function App() {
  const [isEmergencyOpen, setIsEmergencyOpen] = useState(false);

  return (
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
          <Route path="/provider/dashboard" element={<ProviderDashboard />} />
          <Route path="/admin/dashboard" element={<div className="p-8 text-center text-2xl font-bold">Admin Dashboard (Coming Soon)</div>} />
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

      {/* Emergency Quick Hub Modal */}
            {/* Global AI Assistant Floating Widget */}
      <FloatingChatWidget />

      <EmergencyModal
        isOpen={isEmergencyOpen}
        onClose={() => setIsEmergencyOpen(false)}
      />
    </div>
  );
}
