import { useEffect, useState } from 'react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

export function AnalyticsPage() {
  const { user } = useAuth();
  const [days, setDays] = useState('30');
  const [events, setEvents] = useState([]);
  useEffect(() => {
    if (!user) return;
    supabase.from('businesses').select('id').eq('owner_id', user.id).maybeSingle().then(({ data: business }) => {
      if (!business) return;
      const since = new Date(Date.now() - Number(days) * 86400000).toISOString();
      supabase.from('analytics_events').select('event_type,created_at').eq('business_id', business.id).gte('created_at', since).order('created_at').then(({ data }) => setEvents(data || []));
    });
  }, [user, days]);
  const chart = Object.values(events.reduce((acc, event) => {
    const day = event.created_at.slice(0, 10);
    acc[day] ||= { date: day, visits: 0, enquiries: 0, orders: 0 };
    if (event.event_type === 'storefront_visit') acc[day].visits++;
    if (event.event_type === 'enquiry_submission') acc[day].enquiries++;
    if (event.event_type === 'order_submission') acc[day].orders++;
    return acc;
  }, {}));
  return <><div className="page-header"><div><span className="eyebrow">Real-time data</span><h1>Analytics</h1></div><select className="range-select" value={days} onChange={(e) => setDays(e.target.value)}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></div><div className="chart-panel panel"><h2>Visits, enquiries & orders</h2>{chart.length ? <ResponsiveContainer width="100%" height={320}><LineChart data={chart}><XAxis dataKey="date" /><YAxis allowDecimals={false} /><Tooltip /><Line type="monotone" dataKey="visits" stroke="#2563EB" strokeWidth={3} /><Line type="monotone" dataKey="enquiries" stroke="#06B6D4" strokeWidth={3} /><Line type="monotone" dataKey="orders" stroke="#16A34A" strokeWidth={3} /></LineChart></ResponsiveContainer> : <div className="empty-inline">No analytics in this period.</div>}</div></>;
}

export function SettingsPage() {
  const { user } = useAuth();
  const [email, setEmail] = useState(user?.email || '');
  async function exportData() {
    const { data: businesses } = await supabase.from('businesses').select('*').eq('owner_id', user.id);
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), businesses: businesses || [] }, null, 2)], { type: 'application/json' });
    const anchor = document.createElement('a'); anchor.href = URL.createObjectURL(blob); anchor.download = 'smartqr-business-export.json'; anchor.click();
  }
  async function deleteAccount() {
    if (!window.confirm('Delete your account data? This cannot be undone.')) return;
    toast.error('Account deletion requires a verified server-side confirmation flow.');
  }
  return <><div className="page-header"><div><span className="eyebrow">Account</span><h1>Settings</h1></div></div><div className="settings-grid"><section className="panel"><h2>Account</h2><label>Email<input value={email} disabled /></label></section><section className="panel"><h2>Data & privacy</h2><button className="button ghost" onClick={exportData}>Export business data</button><button className="button danger-outline" onClick={deleteAccount}>Request account deletion</button></section></div></>;
}

export function StorefrontDesignPage() {
  const { user } = useAuth();
  const [color, setColor] = useState('#2563EB');
  const [business, setBusiness] = useState(null);
  useEffect(() => { if (user) supabase.from('businesses').select('*').eq('owner_id', user.id).maybeSingle().then(({ data }) => { if (data) { setBusiness(data); setColor(data.theme_color || '#2563EB'); } }); }, [user]);
  async function save() {
    const { error } = await supabase.from('businesses').update({ theme_color: color }).eq('id', business.id);
    if (error) toast.error(error.message); else toast.success('Design saved');
  }
  return <><div className="page-header"><div><span className="eyebrow">Customization</span><h1>Storefront Design</h1></div></div><section className="panel design-panel"><label>Primary theme color<input type="color" value={color} onChange={(e) => setColor(e.target.value)} /></label><div className="design-preview" style={{ '--preview': color }}><div className="preview-cover"></div><div className="preview-logo">S</div><h3>{business?.name || 'Your Business'}</h3><button className="button primary">Preview action</button></div><button className="button primary" disabled={!business} onClick={save}>Save design</button></section></>;
}
