import { useEffect, useState } from 'react';
import {
  Area, AreaChart, Bar, BarChart, CartesianGrid, Cell, Legend, Pie, PieChart,
  ResponsiveContainer, Tooltip, XAxis, YAxis,
} from 'recharts';
import { BarChart3, Download, ImagePlus, MessageSquare, Package, Printer, RefreshCw, TrendingUp, UserRound } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { removeBusinessImage, removeProfileAvatar, uploadBusinessImage, uploadProfileAvatar } from '../../lib/uploadImage';

export function AnalyticsPage() {
  const { user } = useAuth();
  const [days, setDays] = useState('30');
  const [business, setBusiness] = useState(null);
  const [report, setReport] = useState({ events: [], enquiries: [], bookings: [], orders: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [warnings, setWarnings] = useState([]);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    async function load() {
      setLoading(true);
      setError('');
      setWarnings([]);
      const { data: currentBusiness, error: businessError } = await supabase
        .from('businesses').select('id,name,slug').eq('owner_id', user.id).order('created_at').limit(1).maybeSingle();
      if (cancelled) return;
      if (businessError) {
        setError('We could not load your business analytics. Please try again.');
        setLoading(false);
        return;
      }
      setBusiness(currentBusiness);
      if (!currentBusiness) {
        setReport({ events: [], enquiries: [], bookings: [], orders: [] });
        setLoading(false);
        return;
      }

      const start = new Date();
      start.setDate(start.getDate() - Number(days) + 1);
      start.setHours(0, 0, 0, 0);
      const since = start.toISOString();
      const results = await Promise.allSettled([
        fetchAnalyticsRows('analytics_events', 'id,event_type,created_at,referrer_type', currentBusiness.id, since),
        fetchAnalyticsRows('enquiries', 'id,created_at', currentBusiness.id, since),
        fetchAnalyticsRows('bookings', 'id,created_at,status', currentBusiness.id, since),
        fetchAnalyticsRows('store_orders', 'id,created_at,status,total_amount', currentBusiness.id, since),
      ]);
      if (cancelled) return;

      const labels = ['analytics events', 'enquiries', 'bookings', 'orders'];
      const warningsFound = [];
      const rows = results.map((result, index) => {
        if (result.status === 'fulfilled') return result.value;
        warningsFound.push(`${labels[index]} could not be loaded.`);
        return [];
      });
      if (results[0].status === 'rejected') {
        setError('Analytics events could not be loaded. Check your Supabase connection and analytics table policies.');
      } else {
        setReport({ events: rows[0], enquiries: rows[1], bookings: rows[2], orders: rows[3] });
        setWarnings(warningsFound);
      }
      setLoading(false);
    }
    load().catch(() => {
      if (cancelled) return;
      setError('Analytics could not be loaded. Please try again.');
      setLoading(false);
    });
    return () => { cancelled = true; };
  }, [user, days, reloadToken]);

  const startDate = new Date();
  startDate.setDate(startDate.getDate() - Number(days) + 1);
  startDate.setHours(0, 0, 0, 0);
  const daily = [];
  for (let offset = 0; offset < Number(days); offset++) {
    const date = new Date(startDate);
    date.setDate(startDate.getDate() + offset);
    daily.push({
      key: localDateKey(date),
      date: date.toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
      visits: 0, productClicks: 0, enquiries: 0, bookings: 0, orders: 0, whatsapp: 0, calls: 0,
    });
  }
  const byDay = new Map(daily.map((row) => [row.key, row]));
  report.events.forEach((event) => {
    const row = byDay.get(localDateKey(event.created_at));
    if (!row) return;
    if (event.event_type === 'storefront_visit' || event.event_type === 'qr_visit') row.visits++;
    if (event.event_type === 'product_click') row.productClicks++;
    if (event.event_type === 'whatsapp_click') row.whatsapp++;
    if (event.event_type === 'phone_click') row.calls++;
  });
  report.enquiries.forEach((item) => { const row = byDay.get(localDateKey(item.created_at)); if (row) row.enquiries++; });
  report.bookings.forEach((item) => { const row = byDay.get(localDateKey(item.created_at)); if (row) row.bookings++; });
  report.orders.forEach((item) => { const row = byDay.get(localDateKey(item.created_at)); if (row) row.orders++; });

  const totals = daily.reduce((summary, day) => {
    Object.keys(summary).forEach((key) => { summary[key] += day[key]; });
    return summary;
  }, { visits: 0, productClicks: 0, enquiries: 0, bookings: 0, orders: 0, whatsapp: 0, calls: 0 });
  const requests = totals.enquiries + totals.bookings + totals.orders;
  const conversionRate = totals.visits ? (requests / totals.visits) * 100 : 0;
  const requestedOrderValue = report.orders
    .filter((order) => order.status !== 'cancelled')
    .reduce((sum, order) => sum + Number(order.total_amount || 0), 0);
  const actionData = [
    { name: 'Product interest', value: totals.productClicks, color: '#6366f1' },
    { name: 'Enquiries', value: totals.enquiries, color: '#06b6d4' },
    { name: 'Bookings', value: totals.bookings, color: '#8b5cf6' },
    { name: 'Orders', value: totals.orders, color: '#16a34a' },
    { name: 'WhatsApp', value: totals.whatsapp, color: '#22c55e' },
    { name: 'Phone calls', value: totals.calls, color: '#f59e0b' },
  ].filter((item) => item.value > 0);
  const hasActivity = Object.values(totals).some((value) => value > 0);

  function downloadCsv() {
    if (!business) return toast.error('Set up a business before exporting analytics.');
    const rows = [
      ['SmartQR Analytics Report'],
      ['Business', business.name],
      ['Period', `Last ${days} days`],
      ['Generated', new Date().toLocaleString()],
      ['Data warnings', warnings.join(' ') || 'None'],
      [],
      ['Summary metric', 'Value'],
      ['Storefront visits', totals.visits],
      ['Product interests', totals.productClicks],
      ['Enquiries', totals.enquiries],
      ['Bookings', totals.bookings],
      ['Order requests', totals.orders],
      ['Requested order value (₹)', requestedOrderValue.toFixed(2)],
      ['WhatsApp clicks', totals.whatsapp],
      ['Phone clicks', totals.calls],
      ['Request conversion rate (%)', conversionRate.toFixed(2)],
      [],
      ['Date', 'Visits', 'Product interests', 'Enquiries', 'Bookings', 'Orders', 'WhatsApp clicks', 'Phone clicks'],
      ...daily.map((day) => [day.key, day.visits, day.productClicks, day.enquiries, day.bookings, day.orders, day.whatsapp, day.calls]),
    ];
    const csv = `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}`;
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${business.slug}-analytics-last-${days}-days.csv`;
    anchor.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    toast.success('Analytics report downloaded');
  }

  return (
    <div className="analytics-page">
      <div className="page-header analytics-page-header">
        <div><span className="eyebrow"><TrendingUp size={15} />Business performance</span><h1>Analytics</h1><p>Understand how customers discover and interact with your storefront.</p></div>
        <div className="analytics-toolbar">
          <select className="range-select" value={days} onChange={(event) => setDays(event.target.value)} aria-label="Analytics date range"><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select>
          <button className="button ghost" onClick={downloadCsv} disabled={!business || loading}><Download size={16} />Download CSV</button>
          <button className="button ghost analytics-print-button" onClick={() => window.print()} disabled={!business || loading}><Printer size={16} />Print / PDF</button>
        </div>
      </div>
      {loading ? <div className="panel analytics-loading"><span className="analytics-spinner"></span><p>Loading your analytics...</p></div> :
      error ? <div className="panel analytics-error"><h2>Analytics unavailable</h2><p>{error}</p><button className="button ghost" onClick={() => setReloadToken((current) => current + 1)}><RefreshCw size={16} />Try again</button></div> :
      !business ? <div className="empty-state"><h2>Set up a business first</h2><p>Your storefront analytics will appear here after you publish your business.</p></div> :
      <>
        <div className="analytics-report-heading"><div><strong>{business.name}</strong><span>Last {days} days · generated {new Date().toLocaleDateString()}</span></div></div>
        {warnings.length > 0 && <div className="info-banner analytics-warning">Some data sources could not be loaded: {warnings.join(' ')} Apply the latest Supabase migrations and try again.</div>}
        <div className="analytics-stat-grid">
          <article className="analytics-stat-card"><span className="analytics-stat-icon visits"><TrendingUp /></span><div><small>Storefront visits</small><strong>{totals.visits.toLocaleString()}</strong><span>People who opened your page</span></div></article>
          <article className="analytics-stat-card"><span className="analytics-stat-icon interests"><Package /></span><div><small>Product interest</small><strong>{totals.productClicks.toLocaleString()}</strong><span>Product card interactions</span></div></article>
          <article className="analytics-stat-card"><span className="analytics-stat-icon requests"><MessageSquare /></span><div><small>Customer requests</small><strong>{requests.toLocaleString()}</strong><span>{totals.enquiries} enquiries · {totals.bookings} bookings · {totals.orders} orders</span></div></article>
          <article className="analytics-stat-card"><span className="analytics-stat-icon conversion"><BarChart3 /></span><div><small>Request conversion</small><strong>{conversionRate.toFixed(1)}%</strong><span>Requests compared with visits</span></div></article>
        </div>
        <section className="panel analytics-chart-panel">
          <div className="analytics-panel-heading"><div><h2>Storefront activity</h2><p>Daily visits and product interest</p></div><span className="analytics-period-pill">{days} day view</span></div>
          <div className="analytics-chart"><ResponsiveContainer width="100%" height="100%"><AreaChart data={daily} margin={{ top: 10, right: 12, left: -18, bottom: 0 }}>
            <defs><linearGradient id="visitFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#2563eb" stopOpacity={0.24} /><stop offset="95%" stopColor="#2563eb" stopOpacity={0} /></linearGradient><linearGradient id="interestFill" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor="#8b5cf6" stopOpacity={0.18} /><stop offset="95%" stopColor="#8b5cf6" stopOpacity={0} /></linearGradient></defs>
            <CartesianGrid stroke="#eef2f7" vertical={false} /><XAxis dataKey="date" tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} minTickGap={24} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} /><Tooltip /><Legend /><Area type="monotone" dataKey="visits" name="Visits" stroke="#2563eb" strokeWidth={3} fill="url(#visitFill)" activeDot={{ r: 5 }} /><Area type="monotone" dataKey="productClicks" name="Product interest" stroke="#8b5cf6" strokeWidth={2} fill="url(#interestFill)" activeDot={{ r: 4 }} />
          </AreaChart></ResponsiveContainer></div>
          {!hasActivity && <p className="analytics-chart-empty">No activity recorded in this period yet. Share your QR code to start seeing customer visits and actions.</p>}
        </section>
        <div className="analytics-lower-grid">
          <section className="panel analytics-chart-panel">
            <div className="analytics-panel-heading"><div><h2>Customer actions</h2><p>What visitors did after opening your storefront</p></div></div>
            {actionData.length ? <div className="analytics-action-chart"><ResponsiveContainer width="100%" height="100%"><BarChart data={actionData} margin={{ top: 8, right: 12, left: -18, bottom: 5 }}>
              <CartesianGrid stroke="#eef2f7" vertical={false} /><XAxis dataKey="name" tickLine={false} axisLine={false} tick={{ fill: '#64748b', fontSize: 10 }} interval={0} /><YAxis allowDecimals={false} tickLine={false} axisLine={false} tick={{ fill: '#94a3b8', fontSize: 11 }} /><Tooltip /><Bar dataKey="value" name="Actions" radius={[7, 7, 0, 0]}>{actionData.map((item) => <Cell key={item.name} fill={item.color} />)}</Bar>
            </BarChart></ResponsiveContainer></div> : <div className="analytics-no-chart">Customer actions will appear here as people interact with your store.</div>}
          </section>
          <section className="panel analytics-chart-panel">
            <div className="analytics-panel-heading"><div><h2>Requests by type</h2><p>Enquiries, appointments and orders</p></div></div>
            {requests ? <div className="analytics-request-breakdown"><div className="analytics-donut"><ResponsiveContainer width="100%" height="100%"><PieChart><Pie data={[{ name: 'Enquiries', value: totals.enquiries, color: '#06b6d4' }, { name: 'Bookings', value: totals.bookings, color: '#8b5cf6' }, { name: 'Orders', value: totals.orders, color: '#16a34a' }].filter((item) => item.value > 0)} dataKey="value" nameKey="name" innerRadius="62%" outerRadius="88%" paddingAngle={4}>{[{ name: 'Enquiries', value: totals.enquiries, color: '#06b6d4' }, { name: 'Bookings', value: totals.bookings, color: '#8b5cf6' }, { name: 'Orders', value: totals.orders, color: '#16a34a' }].filter((item) => item.value > 0).map((item) => <Cell key={item.name} fill={item.color} />)}</Pie><Tooltip /></PieChart></ResponsiveContainer><strong>{requests}<small>requests</small></strong></div><div className="analytics-legend">{[['Enquiries', totals.enquiries, '#06b6d4'], ['Bookings', totals.bookings, '#8b5cf6'], ['Orders', totals.orders, '#16a34a']].map(([label, value, color]) => <div key={label}><span style={{ background: color }}></span><label>{label}</label><strong>{value}</strong></div>)}<p>Requested order value <strong>₹{requestedOrderValue.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</strong></p></div></div> : <div className="analytics-no-chart">Customer requests will appear here when someone contacts, books or orders from your store.</div>}
          </section>
        </div>
        {!hasActivity && <div className="analytics-empty-tip"><strong>How to get started</strong><span>Publish your storefront, scan its QR code, and ask a customer to explore it. Visits, enquiries, bookings and orders will show here.</span></div>}
      </>}
    </div>
  );
}

async function fetchAnalyticsRows(table, columns, businessId, since) {
  const rows = [];
  const pageSize = 1000;
  for (let offset = 0; ; offset += pageSize) {
    const { data, error } = await supabase.from(table).select(columns)
      .eq('business_id', businessId)
      .gte('created_at', since)
      .order('created_at')
      .order('id')
      .range(offset, offset + pageSize - 1);
    if (error) throw error;
    rows.push(...(data || []));
    if (!data || data.length < pageSize) return rows;
  }
}

function localDateKey(value) {
  const date = new Date(value);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
}

function csvCell(value) {
  const text = String(value ?? '');
  return `"${text.replaceAll('"', '""')}"`;
}

export function SettingsPage() {
  const { user, profile, refreshProfile } = useAuth();
  const [fullName, setFullName] = useState(profile?.full_name || '');
  const [avatarFile, setAvatarFile] = useState(null);
  const [avatarPreview, setAvatarPreview] = useState(profile?.avatar_url || '');
  const [avatarRemoved, setAvatarRemoved] = useState(false);
  const [positionX, setPositionX] = useState(profile?.avatar_position_x ?? 50);
  const [positionY, setPositionY] = useState(profile?.avatar_position_y ?? 50);
  const [savingProfile, setSavingProfile] = useState(false);

  useEffect(() => {
    if (avatarFile) return;
    if (!avatarRemoved) setAvatarPreview(profile?.avatar_url || '');
    setFullName(profile?.full_name || '');
    setPositionX(profile?.avatar_position_x ?? 50);
    setPositionY(profile?.avatar_position_y ?? 50);
  }, [profile, avatarFile, avatarRemoved]);

  useEffect(() => {
    if (!avatarFile) return;
    const previewUrl = URL.createObjectURL(avatarFile);
    setAvatarPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [avatarFile]);

  function chooseAvatar(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      return toast.error('Choose a JPEG, PNG or WebP profile picture.');
    }
    if (file.size > 5 * 1024 * 1024) return toast.error('Profile pictures must be 5 MB or smaller.');
    setAvatarFile(file);
    setAvatarRemoved(false);
  }

  function removeAvatar() {
    setAvatarFile(null);
    setAvatarPreview('');
    setAvatarRemoved(true);
  }

  async function saveProfile(event) {
    event.preventDefault();
    if (!user) return;
    setSavingProfile(true);
    const previousAvatarPath = profile?.avatar_path || null;
    let avatarPath = avatarRemoved ? null : previousAvatarPath;
    let uploadedAvatar;
    if (avatarFile) {
      try {
        uploadedAvatar = await uploadProfileAvatar(avatarFile, user.id);
        avatarPath = uploadedAvatar.path;
      } catch (error) {
        setSavingProfile(false);
        return toast.error(error.message || 'Profile picture upload failed.');
      }
    }
    const { error } = await supabase.from('profiles').update({
      full_name: fullName.trim(),
      avatar_path: avatarPath,
      avatar_position_x: positionX,
      avatar_position_y: positionY,
      updated_at: new Date().toISOString(),
    }).eq('id', user.id);
    if (error) {
      if (uploadedAvatar) {
        try { await removeProfileAvatar(uploadedAvatar.path); }
        catch (cleanupError) { console.error('Could not clean up an unused profile picture upload.', cleanupError); }
      }
      setSavingProfile(false);
      return toast.error(error.message);
    }
    setAvatarFile(null);
    setAvatarRemoved(false);
    setSavingProfile(false);
    if (previousAvatarPath && previousAvatarPath !== avatarPath) {
      try { await removeProfileAvatar(previousAvatarPath); }
      catch (cleanupError) { toast.error(`Profile saved, but the old image could not be removed: ${cleanupError.message}`); }
    }
    try { await refreshProfile(); }
    catch (refreshError) { toast.error(`Profile saved, but could not refresh the dashboard profile: ${refreshError.message}`); }
    toast.success('Profile saved');
  }

  async function exportData() {
    const { data: businesses } = await supabase.from('businesses').select('*').eq('owner_id', user.id);
    const blob = new Blob([JSON.stringify({ exportedAt: new Date().toISOString(), businesses: businesses || [] }, null, 2)], { type: 'application/json' });
    const anchor = document.createElement('a'); anchor.href = URL.createObjectURL(blob); anchor.download = 'smartqr-business-export.json'; anchor.click();
  }
  async function deleteAccount() {
    if (!window.confirm('Delete your account data? This cannot be undone.')) return;
    toast.error('Account deletion requires a verified server-side confirmation flow.');
  }
  return <>
    <div className="page-header"><div><span className="eyebrow">Account</span><h1>Settings</h1></div></div>
    <div className="settings-grid">
      <form className="panel account-profile-panel" onSubmit={saveProfile}>
        <h2>Profile</h2>
        <div className="profile-image-editor">
          <div className="profile-image-preview">{avatarPreview ? <img src={avatarPreview} alt="Profile preview" style={{ objectPosition: `${positionX}% ${positionY}%` }} /> : <UserRound size={32} />}</div>
          <div className="profile-image-actions"><strong>Profile picture</strong><small>Shown in your dashboard. JPEG, PNG or WebP · up to 5 MB.</small><div className="button-row"><label className="button ghost small image-picker-button"><ImagePlus size={15} />Upload or replace<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseAvatar} /></label>{avatarPreview && <button className="button ghost small" type="button" onClick={removeAvatar}>Remove image</button>}</div></div>
        </div>
        {avatarPreview && <div className="image-position-controls"><label>Horizontal crop<input type="range" min="0" max="100" value={positionX} onChange={(event) => setPositionX(Number(event.target.value))} /><small>{positionX}%</small></label><label>Vertical crop<input type="range" min="0" max="100" value={positionY} onChange={(event) => setPositionY(Number(event.target.value))} /><small>{positionY}%</small></label></div>}
        <label>Full name<input value={fullName} onChange={(event) => setFullName(event.target.value)} maxLength="100" /></label>
        <label>Email<input value={user?.email || ''} disabled /></label>
        <button className="button primary" disabled={savingProfile}>{savingProfile ? 'Saving profile...' : 'Save profile'}</button>
      </form>
      <section className="panel data-privacy-panel"><h2>Data & privacy</h2><button className="button ghost" onClick={exportData}>Export business data</button><button className="button danger-outline" onClick={deleteAccount}>Request account deletion</button></section>
    </div>
  </>;
}

export function StorefrontDesignPage() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [brandColor, setBrandColor] = useState('#2563EB');
  const [accentColor, setAccentColor] = useState('#06B6D4');
  const [style, setStyle] = useState('classic');
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [logoPositionX, setLogoPositionX] = useState(50);
  const [logoPositionY, setLogoPositionY] = useState(50);
  const [coverFile, setCoverFile] = useState(null);
  const [coverPreview, setCoverPreview] = useState('');
  const [coverRemoved, setCoverRemoved] = useState(false);
  const [coverPositionX, setCoverPositionX] = useState(50);
  const [coverPositionY, setCoverPositionY] = useState(50);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!user) return;
    supabase.from('businesses').select('*').eq('owner_id', user.id).maybeSingle().then(({ data, error }) => {
      if (error) return toast.error('Could not load storefront design settings.');
      if (!data) return;
      setBusiness(data);
      setBrandColor(data.theme_color || '#2563EB');
      setAccentColor(data.accent_color || '#06B6D4');
      setStyle(data.storefront_style || 'classic');
      setLogoPreview(data.logo_url || '');
      setLogoPositionX(data.logo_position_x ?? 50);
      setLogoPositionY(data.logo_position_y ?? 50);
      setCoverPreview(data.cover_url || '');
      setCoverPositionX(data.cover_position_x ?? 50);
      setCoverPositionY(data.cover_position_y ?? 50);
    });
  }, [user]);

  useEffect(() => {
    if (!logoFile) return;
    const previewUrl = URL.createObjectURL(logoFile);
    setLogoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [logoFile]);

  useEffect(() => {
    if (!coverFile) return;
    const previewUrl = URL.createObjectURL(coverFile);
    setCoverPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [coverFile]);

  function chooseImage(event, setFile, message) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return false;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      toast.error('Choose a JPEG, PNG or WebP image.');
      return false;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error(`${message} images must be 5 MB or smaller.`);
      return false;
    }
    setFile(file);
    return true;
  }

  async function cleanupUploads(uploads) {
    for (const upload of uploads) {
      try { await removeBusinessImage(upload.url); }
      catch (error) { console.error('Could not clean up an unused storefront image upload.', error); }
    }
  }

  async function save() {
    if (!business) return;
    setSaving(true);
    const uploaded = [];
    let logoUrl = logoRemoved ? null : business.logo_url || null;
    let coverUrl = coverRemoved ? null : business.cover_url || null;
    try {
      if (logoFile) {
        const image = await uploadBusinessImage(logoFile, user.id, business.id, 'branding');
        uploaded.push(image);
        logoUrl = image.url;
      }
      if (coverFile) {
        const image = await uploadBusinessImage(coverFile, user.id, business.id, 'cover');
        uploaded.push(image);
        coverUrl = image.url;
      }
    } catch (error) {
      await cleanupUploads(uploaded);
      setSaving(false);
      return toast.error(error.message || 'Could not upload the selected image.');
    }
    const payload = {
      theme_color: brandColor,
      accent_color: accentColor,
      storefront_style: style,
      logo_url: logoUrl,
      logo_position_x: logoPositionX,
      logo_position_y: logoPositionY,
      cover_url: coverUrl,
      cover_position_x: coverPositionX,
      cover_position_y: coverPositionY,
      updated_at: new Date().toISOString(),
    };
    const { error } = await supabase.from('businesses').update(payload).eq('id', business.id);
    if (error) {
      await cleanupUploads(uploaded);
      setSaving(false);
      return toast.error(error.message);
    }
    const previousImages = [business.logo_url, business.cover_url];
    const nextImages = [logoUrl, coverUrl];
    for (let index = 0; index < previousImages.length; index++) {
      if (previousImages[index] && previousImages[index] !== nextImages[index]) {
        try { await removeBusinessImage(previousImages[index]); }
        catch (cleanupError) { toast.error(`Design saved, but an old image could not be removed: ${cleanupError.message}`); }
      }
    }
    const updatedBusiness = { ...business, ...payload };
    setBusiness(updatedBusiness);
    setLogoPreview(logoUrl || '');
    setCoverPreview(coverUrl || '');
    setLogoFile(null);
    setCoverFile(null);
    setLogoRemoved(false);
    setCoverRemoved(false);
    setSaving(false);
    toast.success('Storefront design saved');
  }
  return <>
    <div className="page-header"><div><span className="eyebrow">Brand studio</span><h1>Storefront Design</h1><p>Personalise the storefront customers see after scanning your QR.</p></div></div>
    {!business ? <div className="empty-state"><h2>Set up a business first</h2><p>Your storefront branding controls appear after business setup.</p></div> :
      <div className="store-design-workspace">
        <section className="panel store-design-controls">
          <div className="design-section-heading"><span className="eyebrow">Your identity</span><h2>Logo and cover</h2></div>
          <div className="design-image-control">
            <div className="design-logo-preview">{logoPreview ? <img src={logoPreview} alt="Business logo preview" style={{ objectPosition: `${logoPositionX}% ${logoPositionY}%` }} /> : <span>{business.name?.[0] || 'B'}</span>}</div>
            <div className="design-image-fields"><strong>Business logo</strong><small>Appears on your storefront and new QR downloads.</small><div className="button-row"><label className="button ghost small image-picker-button">Upload or replace<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { if (chooseImage(event, setLogoFile, 'Logo')) setLogoRemoved(false); }} /></label>{logoPreview && <button className="button ghost small" type="button" onClick={() => { setLogoFile(null); setLogoPreview(''); setLogoRemoved(true); }}>Remove logo</button>}</div></div>
          </div>
          {logoPreview && <div className="image-position-controls"><label>Logo horizontal crop<input type="range" min="0" max="100" value={logoPositionX} onChange={(event) => setLogoPositionX(Number(event.target.value))} /><small>{logoPositionX}%</small></label><label>Logo vertical crop<input type="range" min="0" max="100" value={logoPositionY} onChange={(event) => setLogoPositionY(Number(event.target.value))} /><small>{logoPositionY}%</small></label></div>}
          <div className="design-cover-control">
            <div className={`design-cover-preview ${coverPreview ? 'has-cover' : ''}`} style={coverPreview ? { backgroundImage: `linear-gradient(90deg,rgba(15,23,42,.35),rgba(15,23,42,.05)),url("${coverPreview}")`, backgroundPosition: `${coverPositionX}% ${coverPositionY}%` } : { '--brand': brandColor, '--accent': accentColor }}><span>{coverPreview ? 'Cover photo preview' : 'Storefront cover'}</span></div>
            <div className="design-image-fields"><strong>Cover image</strong><small>Wide image shown at the top of your storefront.</small><div className="button-row"><label className="button ghost small image-picker-button">Upload cover<input type="file" accept="image/jpeg,image/png,image/webp" onChange={(event) => { if (chooseImage(event, setCoverFile, 'Cover')) setCoverRemoved(false); }} /></label>{coverPreview && <button className="button ghost small" type="button" onClick={() => { setCoverFile(null); setCoverPreview(''); setCoverRemoved(true); }}>Remove cover</button>}</div></div>
          </div>
          {coverPreview && <div className="image-position-controls"><label>Cover horizontal crop<input type="range" min="0" max="100" value={coverPositionX} onChange={(event) => setCoverPositionX(Number(event.target.value))} /><small>{coverPositionX}%</small></label><label>Cover vertical crop<input type="range" min="0" max="100" value={coverPositionY} onChange={(event) => setCoverPositionY(Number(event.target.value))} /><small>{coverPositionY}%</small></label></div>}
          <div className="design-section-heading"><span className="eyebrow">Look and feel</span><h2>Colors and style</h2></div>
          <div className="design-color-controls"><label>Primary color<input type="color" value={brandColor} onChange={(event) => setBrandColor(event.target.value)} /></label><label>Accent color<input type="color" value={accentColor} onChange={(event) => setAccentColor(event.target.value)} /></label></div>
          <fieldset className="store-style-picker"><legend>Storefront style</legend>{[['classic', 'Classic', 'Light and clean'], ['midnight', 'Midnight', 'Dark and elegant'], ['aurora', 'Aurora', 'Colorful and bold']].map(([value, name, description]) => <label className={style === value ? 'selected' : ''} key={value}><input type="radio" name="storefront-style" value={value} checked={style === value} onChange={() => setStyle(value)} /><span><strong>{name}</strong><small>{description}</small></span><i style={{ '--brand': brandColor, '--accent': accentColor }}></i></label>)}</fieldset>
          <button className="button primary full" type="button" onClick={save} disabled={saving}>{saving ? 'Saving design...' : 'Save storefront design'}</button>
        </section>
        <section className="store-design-preview-panel">
          <div className="design-live-label"><span></span>Live preview</div>
          <div className={`store-design-live storefront-style-${style}`} style={{ '--brand': brandColor, '--accent': accentColor }}>
            <div className="store-design-live-cover" style={coverPreview ? { backgroundImage: `linear-gradient(90deg,rgba(15,23,42,.25),rgba(15,23,42,.02)),url("${coverPreview}")`, backgroundPosition: `${coverPositionX}% ${coverPositionY}%` } : undefined}></div>
            <div className="store-design-live-card"><div className="store-design-live-logo">{logoPreview ? <img src={logoPreview} alt="" style={{ objectPosition: `${logoPositionX}% ${logoPositionY}%` }} /> : business.name?.[0] || 'B'}</div><span className="store-category">{business.category || 'Local business'}</span><h2>{business.name}</h2><p>{business.description || 'Your business description will appear here.'}</p><div className="store-design-sample-items"><span></span><span></span><span></span></div><button className="button primary">Contact the shop</button></div>
          </div>
          <p className="store-design-preview-note">Preview your brand colors, image crop and storefront style before saving.</p>
        </section>
      </div>}
  </>;
}
