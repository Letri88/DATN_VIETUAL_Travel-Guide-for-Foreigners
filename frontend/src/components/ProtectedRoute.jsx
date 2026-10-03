import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';

/**
 * Route guard that redirects unauthenticated visitors to /login
 * and remembers the intended destination.
 */
export default function ProtectedRoute({ children }) {
  const location = useLocation();
  const token = localStorage.getItem('vietual_access_token');

  if (!token) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return children;
}
