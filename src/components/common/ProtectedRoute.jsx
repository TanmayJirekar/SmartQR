import { Navigate, Outlet } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export function ProtectedRoute({ admin = false }) {
  const { user, profile, loading, isConfigured } = useAuth();
  if (!isConfigured) return <Navigate to="/login" replace />;
  if (loading) return <div className="page-loading">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;
  if (admin && profile?.role !== 'admin') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
