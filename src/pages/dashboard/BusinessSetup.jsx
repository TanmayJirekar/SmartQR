import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const categories = ['Restaurant', 'Cafe', 'Bakery', 'Salon', 'Beauty Parlour', 'Grocery Store', 'Clothing Store', 'Electronics', 'Local Service'];

export default function BusinessSetup({ edit = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState({
    name: '', category: 'Restaurant', description: '', phone: '', whatsapp: '', email: '', website: '',
    address: '', city: '', state: '', postal_code: '', theme_color: '#2563EB', opening_hours: {},
  });

  useEffect(() => {
    if (!user) return;
    supabase.from('businesses').select('*').eq('owner_id', user.id).limit(1).maybeSingle().then(({ data: existing }) => {
      if (existing) setData(existing);
    });
  }, [user]);

  function update(field, value) { setData((current) => ({ ...current, [field]: value })); }

  async function submit(publish = false) {
    if (!user) return;
    setBusy(true);
    const slug = data.slug || data.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    const payload = { ...data, owner_id: user.id, slug, is_published: publish };
    delete payload.id; delete payload.created_at; delete payload.updated_at;
    let result;
    if (data.id) result = await supabase.from('businesses').update(payload).eq('id', data.id);
    else result = await supabase.from('businesses').insert(payload).select().single();
    setBusy(false);
    if (result.error) return toast.error(result.error.message);
    toast.success(publish ? 'Business published' : 'Changes saved');
    navigate('/dashboard');
  }

  return (
    <div className="wizard">
      <div className="wizard-steps">{['Business', 'Contact', 'Timings', 'Branding', 'Preview'].map((label, index) => <button className={step === index + 1 ? 'active' : ''} key={label} onClick={() => setStep(index + 1)}><span>{index + 1}</span>{label}</button>)}</div>
      <div className="wizard-panel">
        {step === 1 && <div className="form-grid"><div className="form-heading"><span className="eyebrow">Step 1</span><h1>Business information</h1></div><label>Business name<input value={data.name} onChange={(e) => update('name', e.target.value)} required /></label><label>Category<select value={data.category} onChange={(e) => update('category', e.target.value)}>{categories.map((value) => <option key={value}>{value}</option>)}</select></label><label className="span-2">Description<textarea value={data.description || ''} onChange={(e) => update('description', e.target.value)} rows={5} /></label></div>}
        {step === 2 && <div className="form-grid"><div className="form-heading span-2"><span className="eyebrow">Step 2</span><h1>Contact information</h1></div><label>Phone number<input value={data.phone || ''} onChange={(e) => update('phone', e.target.value)} /></label><label>WhatsApp number<input value={data.whatsapp || ''} onChange={(e) => update('whatsapp', e.target.value)} placeholder="919876543210" /></label><label>Email<input type="email" value={data.email || ''} onChange={(e) => update('email', e.target.value)} /></label><label>Website<input type="url" value={data.website || ''} onChange={(e) => update('website', e.target.value)} /></label><label>Address<textarea value={data.address || ''} onChange={(e) => update('address', e.target.value)} /></label><label>City<input value={data.city || ''} onChange={(e) => update('city', e.target.value)} /></label><label>State<input value={data.state || ''} onChange={(e) => update('state', e.target.value)} /></label><label>Postal code<input value={data.postal_code || ''} onChange={(e) => update('postal_code', e.target.value)} /></label></div>}
        {step === 3 && <div><div className="form-heading"><span className="eyebrow">Step 3</span><h1>Business timings</h1></div><div className="hours-list">{['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'].map((day) => <label className="hours-row" key={day}><strong>{day}</strong><input type="time" /><span>to</span><input type="time" /><span className="checkbox"><input type="checkbox" /> Closed</span></label>)}</div></div>}
        {step === 4 && <div className="form-grid"><div className="form-heading span-2"><span className="eyebrow">Step 4</span><h1>Storefront branding</h1></div><label>Theme color<input type="color" value={data.theme_color || '#2563EB'} onChange={(e) => update('theme_color', e.target.value)} /></label><label>Logo position<select><option>Left</option><option>Center</option></select></label></div>}
        {step === 5 && <div className="storefront-preview"><div className="preview-cover" style={{ background: data.theme_color }}></div><div className="preview-card"><div className="preview-logo" style={{ background: data.theme_color }}>{data.name?.[0] || 'B'}</div><h2>{data.name || 'Your business name'}</h2><p>{data.description || 'Your business description'}</p><div className="preview-actions"><button className="button primary">WhatsApp</button><button className="button ghost">Call</button></div></div></div>}
        <div className="wizard-actions"><button className="button ghost" disabled={step === 1} onClick={() => setStep(step - 1)}>Back</button>{step < 5 ? <button className="button primary" onClick={() => setStep(step + 1)} disabled={step === 1 && !data.name}>Continue</button> : <><button className="button ghost" disabled={busy} onClick={() => submit(false)}>Save draft</button><button className="button primary" disabled={busy} onClick={() => submit(true)}>Publish storefront</button></>}</div>
      </div>
    </div>
  );
}
