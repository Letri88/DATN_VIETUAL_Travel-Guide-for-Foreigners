import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import NotFoundPage from '../pages/NotFoundPage';

/**
 * Route guard that redirects unauthenticated visitors to /login
 * and displays the themed 404 page when the user lacks the required role.
 */
export default function ProtectedRoute({ children, allowedRoles }) {
  const location = useLocation();
  const { user } = useAuth();
  const token = localStorage.getItem('vietual_access_token');

  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (Array.isArray(allowedRoles) && allowedRoles.length > 0) {
    let activeUser = user;
    if (!activeUser) {
      try {
        const saved = localStorage.getItem('vietual_user');
        activeUser = saved ? JSON.parse(saved) : null;
      } catch {
        activeUser = null;
      }
    }

    if (!activeUser || !allowedRoles.includes(activeUser.role)) {
      return <NotFoundPage withShell />;
    }
  }

  return children;
}
