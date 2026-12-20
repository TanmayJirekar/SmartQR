import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';
import { removeBusinessImage, uploadBusinessImage } from '../../lib/uploadImage';

const categories = ['Restaurant', 'Cafe', 'Bakery', 'Salon', 'Beauty Parlour', 'Grocery Store', 'Clothing Store', 'Electronics', 'Local Service'];

export default function BusinessSetup({ edit = false }) {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [step, setStep] = useState(1);
  const [busy, setBusy] = useState(false);
  const [logoFile, setLogoFile] = useState(null);
  const [logoPreview, setLogoPreview] = useState('');
  const [logoRemoved, setLogoRemoved] = useState(false);
  const [data, setData] = useState({
    name: '', category: 'Restaurant', description: '', phone: '', whatsapp: '', email: '', website: '',
    address: '', city: '', state: '', postal_code: '', theme_color: '#2563EB', opening_hours: {},
    logo_url: null, logo_position_x: 50, logo_position_y: 50,
  });

  useEffect(() => {
    if (!user) return;
    supabase.from('businesses').select('*').eq('owner_id', user.id).limit(1).maybeSingle().then(({ data: existing, error }) => {
      if (error) return toast.error('Could not load your business details.');
      if (existing) {
        setData(existing);
        setLogoPreview(existing.logo_url || '');
      }
    });
  }, [user]);

  useEffect(() => {
    if (!logoFile) return;
    const previewUrl = URL.createObjectURL(logoFile);
    setLogoPreview(previewUrl);
    return () => URL.revokeObjectURL(previewUrl);
  }, [logoFile]);

  function update(field, value) { setData((current) => ({ ...current, [field]: value })); }

  function chooseLogo(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      event.target.value = '';
      return toast.error('Choose a JPEG, PNG or WebP logo.');
    }
    if (file.size > 5 * 1024 * 1024) {
      event.target.value = '';
      return toast.error('Logo images must be 5 MB or smaller.');
    }
    setLogoFile(file);
    setLogoRemoved(false);
  }

  function removeLogo() {
    setLogoFile(null);
    setLogoPreview('');
    setLogoRemoved(true);
  }

  async function submit(publish = false) {
    if (!user) return;
    setBusy(true);
    const slug = data.slug || data.name.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '');
    let logoUrl = logoRemoved ? null : data.logo_url || null;
    let uploadedLogo;
    if (logoFile) {
      try {
        uploadedLogo = await uploadBusinessImage(logoFile, user.id, data.id || 'business', 'branding');
        logoUrl = uploadedLogo.url;
      } catch (error) {
        setBusy(false);
        return toast.error(error.message || 'Logo upload failed.');
      }
    }
    const payload = { ...data, logo_url: logoUrl, owner_id: user.id, slug, is_published: publish };
    delete payload.id; delete payload.created_at; delete payload.updated_at;
    let result;
    if (data.id) result = await supabase.from('businesses').update(payload).eq('id', data.id);
    else result = await supabase.from('businesses').insert(payload).select().single();
    setBusy(false);
    if (result.error) {
      if (uploadedLogo) {
        try { await removeBusinessImage(uploadedLogo.url); }
        catch (error) { console.error('Could not clean up an unused business logo upload.', error); }
      }
      return toast.error(result.error.message);
    }
    if (data.logo_url && data.logo_url !== logoUrl) {
      try { await removeBusinessImage(data.logo_url); }
      catch (error) { toast.error(`Saved, but the old logo could not be removed: ${error.message}`); }
    }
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
        {step === 4 && <div className="form-grid"><div className="form-heading span-2"><span className="eyebrow">Step 4</span><h1>Storefront branding</h1></div><label>Theme color<input type="color" value={data.theme_color || '#2563EB'} onChange={(e) => update('theme_color', e.target.value)} /></label><div className="business-logo-editor span-2"><div className="business-logo-preview" style={{ background: data.theme_color }}>{logoPreview ? <img src={logoPreview} alt="Business logo preview" style={{ objectPosition: `${data.logo_position_x ?? 50}% ${data.logo_position_y ?? 50}%` }} /> : <span>{data.name?.[0] || 'B'}</span>}</div><div className="business-logo-controls"><strong>Business logo</strong><small>Displayed on your public storefront and QR code. JPEG, PNG or WebP · up to 5 MB.</small><div className="button-row"><label className="button ghost small image-picker-button">Upload or replace<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseLogo} /></label>{logoPreview && <button className="button ghost small" type="button" onClick={removeLogo}>Remove image</button>}</div>{logoPreview && <div className="image-position-controls"><label>Horizontal crop<input type="range" min="0" max="100" value={data.logo_position_x ?? 50} onChange={(e) => update('logo_position_x', Number(e.target.value))} /><small>{data.logo_position_x ?? 50}%</small></label><label>Vertical crop<input type="range" min="0" max="100" value={data.logo_position_y ?? 50} onChange={(e) => update('logo_position_y', Number(e.target.value))} /><small>{data.logo_position_y ?? 50}%</small></label></div>}</div></div></div>}
        {step === 5 && <div className="storefront-preview"><div className="preview-cover" style={{ background: data.theme_color }}></div><div className="preview-card"><div className="preview-logo" style={{ background: data.theme_color, overflow: 'hidden' }}>{logoPreview ? <img src={logoPreview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', objectPosition: `${data.logo_position_x ?? 50}% ${data.logo_position_y ?? 50}%` }} /> : data.name?.[0] || 'B'}</div><h2>{data.name || 'Your business name'}</h2><p>{data.description || 'Your business description'}</p><div className="preview-actions"><button className="button primary">WhatsApp</button><button className="button ghost">Call</button></div></div></div>}
        <div className="wizard-actions"><button className="button ghost" disabled={step === 1} onClick={() => setStep(step - 1)}>Back</button>{step < 5 ? <button className="button primary" onClick={() => setStep(step + 1)} disabled={step === 1 && !data.name}>Continue</button> : <><button className="button ghost" disabled={busy} onClick={() => submit(false)}>Save draft</button><button className="button primary" disabled={busy} onClick={() => submit(true)}>Publish storefront</button></>}</div>
      </div>
    </div>
  );
}
