import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart3, MessageSquare, Package, ScanLine, ShoppingBag, ExternalLink, ShoppingCart } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import AdSlot from '../../components/common/AdSlot';

export default function DashboardOverview() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [stats, setStats] = useState({ products: 0, services: 0, enquiries: 0, orders: 0, scans: 0, whatsapp: 0 });
  const [events, setEvents] = useState([]);

  useEffect(() => {
    if (!user) return;
    async function load() {
      const { data } = await supabase.from('businesses').select('*').eq('owner_id', user.id).order('created_at').limit(1).maybeSingle();
      setBusiness(data);
      if (!data) return;
      const [products, services, enquiries, orders, analytics] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }).eq('business_id', data.id),
        supabase.from('services').select('id', { count: 'exact', head: true }).eq('business_id', data.id),
        supabase.from('enquiries').select('id', { count: 'exact', head: true }).eq('business_id', data.id),
        supabase.from('store_orders').select('id', { count: 'exact', head: true }).eq('business_id', data.id),
        supabase.from('analytics_events').select('event_type').eq('business_id', data.id).order('created_at', { ascending: false }).limit(500),
      ]);
      const rows = analytics.data || [];
      setStats({
        products: products.count || 0,
        services: services.count || 0,
        enquiries: enquiries.count || 0,
        orders: orders.count || 0,
        scans: rows.filter((e) => e.event_type === 'storefront_visit').length,
        whatsapp: rows.filter((e) => e.event_type === 'whatsapp_click').length,
      });
      setEvents(rows.slice(0, 8));
    }
    load();
  }, [user]);

  const cards = [
    ['QR visits', stats.scans, ScanLine],
    ['WhatsApp clicks', stats.whatsapp, MessageSquare],
    ['Products', stats.products, Package],
    ['Enquiries', stats.enquiries, MessageSquare],
    ['Orders', stats.orders, ShoppingCart],
  ];

  if (!business) return (
    <div className="empty-state"><div className="empty-icon"><StoreIcon /></div><h1>Set up your business</h1><p>Create a storefront and your first QR code.</p><Link className="button primary" to="/setup">Start setup</Link></div>
  );

  return (
    <>
      <div className="page-header"><div><span className="eyebrow">Overview</span><h1>{business.name}</h1></div>{business.is_published && <a className="button ghost" href={`/b/${business.slug}`} target="_blank" rel="noreferrer">View storefront <ExternalLink size={16} /></a>}</div>
      <div className="stat-grid dashboard-overview-stats">{cards.map(([label, value, Icon]) => <article className="stat-card" key={label}><div className="stat-icon"><Icon /></div><div><span>{label}</span><strong>{value}</strong></div></article>)}</div>
      <AdSlot type="dashboard-banner" className="dashboard-ad" />
      <div className="dashboard-grid">
        <section className="panel"><div className="panel-header"><h2>Recent activity</h2></div>{events.length ? <div className="activity-list">{events.map((event, index) => <div key={index}><span className="activity-dot"></span><p>{event.event_type.replaceAll('_', ' ')}</p></div>)}</div> : <div className="empty-inline">No analytics events yet.</div>}</section>
        <section className="panel"><div className="panel-header"><h2>Business status</h2></div><div className="status-row"><span>Storefront</span><b className={business.is_published ? 'status-live' : 'status-draft'}>{business.is_published ? 'Published' : 'Draft'}</b></div><Link className="button ghost full" to="/dashboard/business">Manage business</Link></section>
      </div>
    </>
  );
}

function StoreIcon() { return <ShoppingBag />; }
