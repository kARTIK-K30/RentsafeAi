import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { DataProvider } from './context/DataContext';
import AddPropertyPage from './pages/AddPropertyPage';
import CompareInspectionsPage from './pages/CompareInspectionsPage';
import DashboardPage from './pages/DashboardPage';
import EmailConfirmationPage from './pages/EmailConfirmationPage';
import InspectionDetailsPage from './pages/InspectionDetailsPage';
import LandingPage from './pages/LandingPage';
import LoginPage from './pages/LoginPage';
import NewInspectionPage from './pages/NewInspectionPage';
import PdfReportPreviewPage from './pages/PdfReportPreviewPage';
import PhotoGalleryPage from './pages/PhotoGalleryPage';
import ProfilePage from './pages/ProfilePage';
import PropertyDetailsPage from './pages/PropertyDetailsPage';
import RegisterPage from './pages/RegisterPage';
import SettingsPage from './pages/SettingsPage';

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <DataProvider>
          <BrowserRouter>
            <Routes>
              {/* Public Routes */}
              <Route path="/" element={<LandingPage />} />
              <Route path="/login" element={<LoginPage />} />
              <Route path="/register" element={<RegisterPage />} />

              {/* Protected Routes */}
              <Route
                path="/dashboard"
                element={
                  <ProtectedRoute>
                    <DashboardPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/properties/new"
                element={
                  <ProtectedRoute>
                    <AddPropertyPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/properties/:propertyId"
                element={
                  <ProtectedRoute>
                    <PropertyDetailsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/properties/:propertyId/email-sent"
                element={
                  <ProtectedRoute>
                    <EmailConfirmationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inspections/new"
                element={
                  <ProtectedRoute>
                    <NewInspectionPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inspections/:inspectionId/edit"
                element={
                  <ProtectedRoute>
                    <NewInspectionPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/inspections/:inspectionId"
                element={
                  <ProtectedRoute>
                    <InspectionDetailsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/photos"
                element={
                  <ProtectedRoute>
                    <PhotoGalleryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/compare"
                element={
                  <ProtectedRoute>
                    <CompareInspectionsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports"
                element={
                  <ProtectedRoute>
                    <PdfReportPreviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/reports/:inspectionId"
                element={
                  <ProtectedRoute>
                    <PdfReportPreviewPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profile"
                element={
                  <ProtectedRoute>
                    <ProfilePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/settings"
                element={
                  <ProtectedRoute>
                    <SettingsPage />
                  </ProtectedRoute>
                }
              />

              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </BrowserRouter>
        </DataProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
