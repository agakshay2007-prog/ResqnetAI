import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { NetworkProvider } from './context/NetworkContext';
import { ToastProvider } from './context/ToastContext';
import { SocketProvider } from './context/SocketContext';
import ProtectedRoute from './components/ProtectedRoute';

import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import RegisterPage from './pages/RegisterPage';
import ProfilePage from './pages/ProfilePage';

import CitizenDashboard from './pages/citizen/CitizenDashboard';
import ReportEmergencyPage from './pages/citizen/ReportEmergencyPage';
import MyRequestsPage from './pages/citizen/MyRequestsPage';
import TrackDeliveryPage from './pages/citizen/TrackDeliveryPage';
import NotificationsPage from './pages/citizen/NotificationsPage';

import AdminCommandCentre from './pages/admin/AdminCommandCentre';
import AdminEmergenciesPage from './pages/admin/AdminEmergenciesPage';
import AdminWarehousesPage from './pages/admin/AdminWarehousesPage';
import AdminInventoryPage from './pages/admin/AdminInventoryPage';
import AdminVehiclesPage from './pages/admin/AdminVehiclesPage';
import AdminAgentsPage from './pages/admin/AdminAgentsPage';
import AdminDeliveriesPage from './pages/admin/AdminDeliveriesPage';
import AdminAnalyticsPage from './pages/admin/AdminAnalyticsPage';
import AdminUsersPage from './pages/admin/AdminUsersPage';

import WarehouseDashboard from './pages/warehouse/WarehouseDashboard';
import WarehouseInventoryPage from './pages/warehouse/WarehouseInventoryPage';
import WarehouseRequestsPage from './pages/warehouse/WarehouseRequestsPage';

export default function App() {
  return (
    <BrowserRouter>
      <ToastProvider>
        <AuthProvider>
          <NetworkProvider>
            <SocketProvider>
              <Routes>
              {/* Public */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Citizen */}
              <Route
                path="/citizen"
                element={
                  <ProtectedRoute allowedRoles={['CITIZEN']}>
                    <CitizenDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/citizen/report"
                element={
                  <ProtectedRoute allowedRoles={['CITIZEN']}>
                    <ReportEmergencyPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/citizen/requests"
                element={
                  <ProtectedRoute allowedRoles={['CITIZEN']}>
                    <MyRequestsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/citizen/tracking"
                element={
                  <ProtectedRoute allowedRoles={['CITIZEN']}>
                    <TrackDeliveryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/citizen/notifications"
                element={
                  <ProtectedRoute allowedRoles={['CITIZEN']}>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />

              {/* Admin */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminCommandCentre />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/emergencies"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminEmergenciesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/warehouses"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminWarehousesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/inventory"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminInventoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/vehicles"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminVehiclesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/agents"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminAgentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/deliveries"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDeliveriesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/analytics"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminAnalyticsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/users"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminUsersPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute allowedRoles={['CITIZEN', 'ADMIN', 'WAREHOUSE_MANAGER']}>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />

              {/* Warehouse Manager */}
              <Route
                path="/warehouse"
                element={
                  <ProtectedRoute allowedRoles={['WAREHOUSE_MANAGER']}>
                    <WarehouseDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/warehouse/inventory"
                element={
                  <ProtectedRoute allowedRoles={['WAREHOUSE_MANAGER']}>
                    <WarehouseInventoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/warehouse/requests"
                element={
                  <ProtectedRoute allowedRoles={['WAREHOUSE_MANAGER']}>
                    <WarehouseRequestsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </SocketProvider>
          </NetworkProvider>
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
