/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SettingsProvider } from './context/SettingsContext';

// Layouts
import KioskLayout from './layouts/KioskLayout';
import AdminLayout from './layouts/AdminLayout';

// Kiosk Pages
import ScanPage from './pages/kiosk/ScanPage';
import RatingPage from './pages/kiosk/RatingPage';
import NegativeFeedbackPage from './pages/kiosk/NegativeFeedbackPage';
import ThankYouPage from './pages/kiosk/ThankYouPage';

// Admin Pages
import LoginPage from './pages/admin/LoginPage';
import DashboardPage from './pages/admin/DashboardPage';
import EmployeesPage from './pages/admin/EmployeesPage';
import RatingsPage from './pages/admin/RatingsPage';
import SettingsPage from './pages/admin/SettingsPage';

function ProtectedRoute({ children, roles }: { children: React.ReactNode, roles?: string[] }) {
  const { isAuthenticated, user } = useAuth();
  
  if (!isAuthenticated) {
    return <Navigate to="/admin/login" replace />;
  }

  if (roles && user && !roles.includes(user.role)) {
    return <Navigate to="/admin" replace />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <SettingsProvider>
      <AuthProvider>
        <BrowserRouter>
          <Routes>
            {/* Kiosk Routes */}
            <Route element={<KioskLayout />}>
              <Route path="/" element={<ScanPage />} />
              <Route path="/rate" element={<RatingPage />} />
              <Route path="/feedback" element={<NegativeFeedbackPage />} />
              <Route path="/thank-you" element={<ThankYouPage />} />
            </Route>

            {/* Admin Routes */}
            <Route path="/admin/login" element={<LoginPage />} />
            
            <Route path="/admin" element={
              <ProtectedRoute>
                <AdminLayout />
              </ProtectedRoute>
            }>
              <Route index element={<DashboardPage />} />
              <Route path="employees" element={
                <ProtectedRoute roles={['admin', 'user']}>
                  <EmployeesPage />
                </ProtectedRoute>
              } />
              <Route path="ratings" element={
                <ProtectedRoute roles={['admin']}>
                  <RatingsPage />
                </ProtectedRoute>
              } />
              <Route path="settings" element={
                <ProtectedRoute roles={['admin']}>
                  <SettingsPage />
                </ProtectedRoute>
              } />
            </Route>
          </Routes>
        </BrowserRouter>
      </AuthProvider>
    </SettingsProvider>
  );
}
