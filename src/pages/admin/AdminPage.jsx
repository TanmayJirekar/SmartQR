import { useEffect, useState } from 'react';
import { Building2, Package, MessageSquare, ScanLine, Megaphone, Users } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';

export default function AdminPage() {
  const [stats, setStats] = useState({ users: 0, businesses: 0, published: 0, products: 0, enquiries: 0, scans: 0, ads: 0 });
  const [businesses, setBusinesses] = useState([]);
  const [search, setSearch] = useState('');
  useEffect(() => {
    async function load() {
      const [profiles, businessesResult, published, products, enquiries, scans, ads] = await Promise.all([
        supabase.from('profiles').select('id', { count: 'exact', head: true }),
        supabase.from('businesses').select('*').order('created_at', { ascending: false }),
        supabase.from('businesses').select('id', { count: 'exact', head: true }).eq('is_published', true),
        supabase.from('products').select('id', { count: 'exact', head: true }),
        supabase.from('enquiries').select('id', { count: 'exact', head: true }),
        supabase.from('analytics_events').select('id', { count: 'exact', head: true }).eq('event_type', 'storefront_visit'),
        supabase.from('advertisements').select('id', { count: 'exact', head: true }).eq('status', 'active'),
      ]);
      setStats({ users: profiles.count || 0, businesses: businessesResult.data?.length || 0, published: published.count || 0, products: products.count || 0, enquiries: enquiries.count || 0, scans: scans.count || 0, ads: ads.count || 0 });
      setBusinesses(businessesResult.data || []);
    }
    load();
  }, []);

  async function togglePublish(business) {
    const { error } = await supabase.from('businesses').update({ is_published: !business.is_published }).eq('id', business.id);
    if (error) return toast.error(error.message);
    setBusinesses((current) => current.map((item) => item.id === business.id ? { ...item, is_published: !item.is_published } : item));
    toast.success(business.is_published ? 'Business unpublished' : 'Business restored');
  }

  const visible = businesses.filter((business) => business.name?.toLowerCase().includes(search.toLowerCase()));
  return (
    <>
      <div className="page-header"><div><span className="eyebrow">Platform</span><h1>Administrator</h1></div></div>
      <div className="stat-grid admin-stats">{[
        ['Users', stats.users, Users], ['Businesses', stats.businesses, Building2], ['Published', stats.published, Building2],
        ['Products', stats.products, Package], ['Enquiries', stats.enquiries, MessageSquare], ['QR visits', stats.scans, ScanLine], ['Active ads', stats.ads, Megaphone],
      ].map(([label, value, Icon]) => <article className="stat-card" key={label}><div className="stat-icon"><Icon /></div><div><span>{label}</span><strong>{value}</strong></div></article>)}</div>
      <section className="panel"><div className="panel-header"><h2>Businesses</h2><input className="table-search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search businesses" /></div><div className="table-panel"><table><thead><tr><th>Business</th><th>Category</th><th>Status</th><th>Action</th></tr></thead><tbody>{visible.map((business) => <tr key={business.id}><td><strong>{business.name}</strong><small>/b/{business.slug}</small></td><td>{business.category}</td><td><span className={business.is_published ? 'status-live' : 'status-draft'}>{business.is_published ? 'Published' : 'Unpublished'}</span></td><td><button className="button ghost small" onClick={() => togglePublish(business)}>{business.is_published ? 'Unpublish' : 'Restore'}</button></td></tr>)}</tbody></table></div></section>
    </>
  );
}
