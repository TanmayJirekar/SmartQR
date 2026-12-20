import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { BarChart3, BriefcaseBusiness, CalendarDays, LayoutDashboard, LogOut, Menu, Package, QrCode, Settings, ShoppingBag, Store, UserRound, Megaphone, MessageSquare, ShoppingCart } from 'lucide-react';
import { useState } from 'react';
import { supabase } from '../../lib/supabase';
import toast from 'react-hot-toast';
import { useAuth } from '../../context/AuthContext';
import AdSlot from '../common/AdSlot';

export default function DashboardLayout() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { profile } = useAuth();
  const links = [
    ['/dashboard', LayoutDashboard, 'Overview'],
    ['/dashboard/business', BriefcaseBusiness, 'My Business'],
    ['/dashboard/products', Package, 'Products'],
    ['/dashboard/services', ShoppingBag, 'Services'],
    ['/dashboard/bookings', CalendarDays, 'Bookings'],
    ['/dashboard/orders', ShoppingCart, 'Orders'],
    ['/dashboard/enquiries', MessageSquare, 'Enquiries'],
    ['/dashboard/qr', QrCode, 'QR Code'],
    ['/dashboard/analytics', BarChart3, 'Analytics'],
    ['/dashboard/storefront', Store, 'Storefront Design'],
    ['/dashboard/advertisements', Megaphone, 'Advertisements'],
    ['/dashboard/settings', Settings, 'Settings'],
  ];
  async function logout() {
    await supabase.auth.signOut();
    toast.success('Signed out');
    navigate('/');
  }
  return (
    <div className="dashboard-shell">
      <aside className={open ? 'sidebar open' : 'sidebar'}>
        <Link className="brand" to="/"><span className="brand-mark"><QrCode size={20} /></span><span>SmartQR</span></Link>
        <nav>
          {links.map(([to, Icon, label]) => <NavLink key={to} to={to} end={to === '/dashboard'} onClick={() => setOpen(false)}><Icon size={18} />{label}</NavLink>)}
          {profile?.role === 'admin' && <NavLink to="/admin"><UserRound size={18} />Admin</NavLink>}
        </nav>
        <AdSlot type="dashboard-sidebar" className="sidebar-ad" />
        <button className="sidebar-logout" onClick={logout}><LogOut size={18} />Logout</button>
      </aside>
      {open && <button className="sidebar-backdrop" aria-label="Close menu" onClick={() => setOpen(false)} />}
      <div className="dashboard-main">
        <header className="dashboard-topbar"><button className="icon-button dashboard-menu" onClick={() => setOpen(true)}><Menu /></button><div className="dashboard-topbar-user">{profile?.avatar_url ? <img src={profile.avatar_url} alt="" style={{ objectPosition: `${profile.avatar_position_x ?? 50}% ${profile.avatar_position_y ?? 50}%` }} /> : <span className="dashboard-user-placeholder"><UserRound size={18} /></span>}<div><small>Welcome back</small><strong>{profile?.full_name || 'Business owner'}</strong></div></div></header>
        <div className="dashboard-content"><Outlet /></div>
      </div>
    </div>
  );
}
