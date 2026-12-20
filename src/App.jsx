import { Navigate, Route, Routes } from 'react-router-dom';
import PublicLayout from './components/layout/PublicLayout';
import DashboardLayout from './components/layout/DashboardLayout';
import { ProtectedRoute } from './components/common/ProtectedRoute';
import Home from './pages/Home';
import { Login, Register, ForgotPassword, ResetPassword } from './pages/Auth';
import DashboardOverview from './pages/dashboard/Dashboard';
import BusinessSetup from './pages/dashboard/BusinessSetup';
import GenericPage from './pages/dashboard/GenericPage';
import EnquiriesPage from './pages/dashboard/EnquiriesPage';
import QRCodePage from './pages/dashboard/QRCodePage';
import { AnalyticsPage, SettingsPage, StorefrontDesignPage } from './pages/dashboard/SimplePages';
import AdvertisementsPage from './pages/dashboard/AdvertisementsPage';
import BookingsPage from './pages/dashboard/BookingsPage';
import Storefront from './pages/Storefront';
import AdminPage from './pages/admin/AdminPage';

function LegalPage({ title, children }) {
  return <div className="legal-page"><h1>{title}</h1><p>{children}</p></div>;
}

export default function App() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="login" element={<Login />} />
        <Route path="register" element={<Register />} />
        <Route path="forgot-password" element={<ForgotPassword />} />
        <Route path="reset-password" element={<ResetPassword />} />
        <Route path="privacy" element={<LegalPage title="Privacy Policy">This application uses Supabase authentication and database services. Customer enquiries and privacy-conscious aggregate analytics are stored only for the purpose described in the product. Review applicable law and this deployment before public launch.</LegalPage>} />
        <Route path="terms" element={<LegalPage title="Terms of Service">Business owners are responsible for the accuracy of their listings and for their customer communications. WhatsApp enquiries are not confirmed payments or orders.</LegalPage>} />
        <Route path="cookies" element={<LegalPage title="Cookie Policy">Authentication and privacy-conscious session identifiers may use browser storage. External advertising scripts are loaded only when explicitly configured by the platform administrator.</LegalPage>} />
        <Route path="about" element={<LegalPage title="About SmartQR">SmartQR Business helps local businesses publish a mobile storefront and share it through a QR code.</LegalPage>} />
        <Route path="contact" element={<LegalPage title="Contact">Configure a public contact address in platform settings before production launch.</LegalPage>} />
        <Route path="abuse" element={<LegalPage title="Report Abuse">To report a storefront, document the public URL and submit an abuse report to the platform contact address configured for this deployment.</LegalPage>} />
      </Route>
      <Route path="/b/:slug" element={<Storefront />} />
      <Route element={<ProtectedRoute />}>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<DashboardOverview />} />
          <Route path="/dashboard/business" element={<BusinessSetup edit />} />
          <Route path="/dashboard/products" element={<GenericPage type="products" />} />
          <Route path="/dashboard/services" element={<GenericPage type="services" />} />
          <Route path="/dashboard/bookings" element={<BookingsPage />} />
          <Route path="/dashboard/enquiries" element={<EnquiriesPage />} />
          <Route path="/dashboard/qr" element={<QRCodePage />} />
          <Route path="/dashboard/analytics" element={<AnalyticsPage />} />
          <Route path="/dashboard/storefront" element={<StorefrontDesignPage />} />
          <Route path="/dashboard/advertisements" element={<AdvertisementsPage />} />
          <Route path="/dashboard/settings" element={<SettingsPage />} />
        </Route>
        <Route path="/setup" element={<BusinessSetup />} />
        <Route element={<ProtectedRoute admin />}>
          <Route element={<DashboardLayout />}>
            <Route path="/admin" element={<AdminPage />} />
          </Route>
        </Route>
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
