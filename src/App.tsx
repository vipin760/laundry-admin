import { lazy, Suspense } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { OrderSirenProvider } from './context/OrderSirenContext';
import { ProtectedRoute } from './components/ProtectedRoute';
import { LoginPage } from './pages/LoginPage';
import { HomePage } from './pages/HomePage';
import './App.css';
import { PageErrorBoundary } from './components/PageErrorBoundary';

import { ThemeProvider } from './context/ThemeContext';

// Login and the dashboard ship in the first download; every other page is
// fetched the first time it is opened.
const UsersPage = lazy(() => import('./pages/UsersPage').then((m) => ({ default: m.UsersPage })));
const ServicesPage = lazy(() => import('./pages/ServicesPage').then((m) => ({ default: m.ServicesPage })));
const OrdersPage = lazy(() => import('./pages/OrdersPage').then((m) => ({ default: m.OrdersPage })));
const MessagesPage = lazy(() => import('./pages/MessagesPage').then((m) => ({ default: m.MessagesPage })));
const LocationsPage = lazy(() => import('./pages/LocationsPage').then((m) => ({ default: m.LocationsPage })));
const TimeSlotsPage = lazy(() => import('./pages/TimeSlotsPage').then((m) => ({ default: m.TimeSlotsPage })));
const ClothTypesPage = lazy(() => import('./pages/ClothTypesPage').then((m) => ({ default: m.ClothTypesPage })));
const ReferralPage = lazy(() => import('./pages/ReferralPage').then((m) => ({ default: m.ReferralPage })));
const ReferralAnalyticsPage = lazy(() => import('./pages/ReferralAnalyticsPage').then((m) => ({ default: m.ReferralAnalyticsPage })));
const DeleteRequestsPage = lazy(() => import('./pages/DeleteRequestsPage').then((m) => ({ default: m.DeleteRequestsPage })));
const CouponsListPage = lazy(() => import('./pages/CouponsListPage').then((m) => ({ default: m.CouponsListPage })));
const CouponFormPage = lazy(() => import('./pages/CouponFormPage').then((m) => ({ default: m.CouponFormPage })));
const CouponDetailsPage = lazy(() => import('./pages/CouponDetailsPage').then((m) => ({ default: m.CouponDetailsPage })));

function App() {
  return (
    <Router>
      <ThemeProvider>
        <AuthProvider>
          <OrderSirenProvider>
          <PageErrorBoundary>
          <Suspense fallback={<div role="status" className="min-h-screen flex items-center justify-center text-sm font-semibold text-slate-500">Loading…</div>}>
          <Routes>
            <Route path="/login" element={<LoginPage />} />

            <Route
              path="/home"
              element={
                <ProtectedRoute>
                  <HomePage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/users"
              element={
                <ProtectedRoute>
                  <UsersPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/services"
              element={
                <ProtectedRoute>
                  <ServicesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/cloth-types"
              element={
                <ProtectedRoute>
                  <ClothTypesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/orders"
              element={
                <ProtectedRoute>
                  <OrdersPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/locations"
              element={
                <ProtectedRoute>
                  <LocationsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/messages"
              element={
                <ProtectedRoute>
                  <MessagesPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/time-slots"
              element={
                <ProtectedRoute>
                  <TimeSlotsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/referrals"
              element={
                <ProtectedRoute>
                  <ReferralPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/referrals/analytics"
              element={
                <ProtectedRoute>
                  <ReferralAnalyticsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/delete-requests"
              element={
                <ProtectedRoute>
                  <DeleteRequestsPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/coupons"
              element={
                <ProtectedRoute>
                  <CouponsListPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/coupons/new"
              element={
                <ProtectedRoute>
                  <CouponFormPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/coupons/:id/edit"
              element={
                <ProtectedRoute>
                  <CouponFormPage />
                </ProtectedRoute>
              }
            />

            <Route
              path="/coupons/:id"
              element={
                <ProtectedRoute>
                  <CouponDetailsPage />
                </ProtectedRoute>
              }
            />

            <Route path="/" element={<Navigate to="/login" replace />} />
          </Routes>
          </Suspense>
          </PageErrorBoundary>
          </OrderSirenProvider>
        </AuthProvider>
      </ThemeProvider>
    </Router>
  );
}

export default App;
