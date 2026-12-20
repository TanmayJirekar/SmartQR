import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MapPin, Phone, MessageCircle, Share2, Clock, Search, Package } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../lib/supabase';
import AdSlot from '../components/common/AdSlot';

export default function Storefront() {
  const { slug } = useParams();
  const [business, setBusiness] = useState(null);
  const [products, setProducts] = useState([]);
  const [services, setServices] = useState([]);
  const [query, setQuery] = useState('');
  const [cart, setCart] = useState([]);
  const [customer, setCustomer] = useState({ name: '', message: '' });
  const [enquiring, setEnquiring] = useState(false);

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from('businesses').select('*').eq('slug', slug).eq('is_published', true).maybeSingle();
      setBusiness(data);
      if (!data) return;
      const [productData, serviceData] = await Promise.all([
        supabase.from('products').select('*').eq('business_id', data.id).eq('is_available', true).order('created_at'),
        supabase.from('services').select('*').eq('business_id', data.id).eq('is_available', true).order('created_at'),
      ]);
      setProducts(productData.data || []); setServices(serviceData.data || []);
      supabase.from('analytics_events').insert({ business_id: data.id, event_type: 'storefront_visit', session_id: getSessionId(), referrer_type: document.referrer ? 'referrer' : 'direct' });
    }
    load();
  }, [slug]);

  if (!business) return <div className="store-not-found"><h1>Storefront unavailable</h1><p>This business may be unpublished or the link may be incorrect.</p></div>;

  const visibleProducts = products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()));
  const total = cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);

  function addToCart(product) {
    setCart((current) => {
      const found = current.find((item) => item.id === product.id);
      if (found) return current.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      return [...current, { ...product, quantity: 1 }];
    });
  }

  function whatsappOrder() {
    if (!customer.name) return toast.error('Enter your name');
    const lines = ['Hello ' + business.name + ',', 'I would like to place an enquiry.', '', 'Name: ' + customer.name];
    cart.forEach((item) => lines.push(`- ${item.name} x ${item.quantity} - ₹${item.price * item.quantity}`));
    lines.push('', `Estimated total: ₹${total}`, customer.message && `Message: ${customer.message}`);
    const url = `https://wa.me/${String(business.whatsapp || '').replace(/\D/g, '')}?text=${encodeURIComponent(lines.filter(Boolean).join('\n'))}`;
    supabase.from('analytics_events').insert({ business_id: business.id, event_type: 'whatsapp_click', session_id: getSessionId(), referrer_type: 'storefront' });
    window.open(url, '_blank', 'noopener,noreferrer');
  }

  async function submitEnquiry(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setEnquiring(true);
    const { error } = await supabase.from('enquiries').insert({
      business_id: business.id,
      customer_name: form.get('name'),
      customer_phone: form.get('phone'),
      customer_email: form.get('email') || null,
      message: form.get('message'),
      status: 'new',
    });
    setEnquiring(false);
    if (error) return toast.error('Could not submit your enquiry.');
    supabase.from('analytics_events').insert({ business_id: business.id, event_type: 'enquiry_submission', session_id: getSessionId(), referrer_type: 'storefront' });
    event.currentTarget.reset();
    toast.success('Enquiry submitted');
  }

  async function share() {
    if (navigator.share) await navigator.share({ title: business.name, url: window.location.href });
    else { await navigator.clipboard.writeText(window.location.href); toast.success('Storefront link copied'); }
  }

  return (
    <div className="public-store" style={{ '--brand': business.theme_color || '#2563EB' }}>
      <div className="store-cover" style={{ backgroundImage: business.cover_url ? `url(${business.cover_url})` : undefined }}></div>
      <div className="store-container">
        <div className="store-profile"><div className="store-logo">{business.logo_url ? <img src={business.logo_url} alt="" /> : business.name?.[0]}</div><div><h1>{business.name}</h1><p>{business.category}</p></div><button className="icon-button" onClick={share} aria-label="Share"><Share2 /></button></div>
        <p className="store-description">{business.description}</p>
        <div className="store-contact"><span><MapPin />{[business.address, business.city, business.state].filter(Boolean).join(', ')}</span>{business.phone && <a href={`tel:${business.phone}`} onClick={() => track(business.id, 'phone_click')}><Phone /> Call</a>}<span><Clock /> Check timings</span></div>
        {business.address && <a className="directions" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([business.address,business.city,business.state].filter(Boolean).join(', '))}`}>Get directions</a>}
        <AdSlot type="storefront-footer" />
        <div className="store-toolbar"><label><Search /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search products" /></label></div>
        {visibleProducts.length > 0 && <section className="store-section"><h2>Products</h2><div className="store-grid">{visibleProducts.map((product) => <article className="product-card" key={product.id}><div className="product-image">{product.image_url ? <img src={product.image_url} alt={product.name} /> : <Package />}</div><h3>{product.name}</h3><p>{product.description}</p><div className="product-bottom"><strong>₹{product.price}</strong><button onClick={() => addToCart(product)}>Add</button></div></article>)}</div></section>}
        {services.length > 0 && <section className="store-section"><h2>Services</h2><div className="service-list">{services.map((service) => <article key={service.id}><div><h3>{service.name}</h3><p>{service.description}</p></div><strong>{service.price ? `₹${service.price}` : 'Enquire'}</strong></article>)}</div></section>}
        <section className="enquiry-card"><h2>Send an enquiry</h2><form className="form" onSubmit={submitEnquiry}><div className="form-grid"><label>Name<input name="name" required /></label><label>Phone number<input name="phone" required /></label><label>Email <small>(optional)</small><input name="email" type="email" /></label><label className="span-2">Message<textarea name="message" required /></label></div><button className="button primary" disabled={enquiring}>{enquiring ? 'Submitting...' : 'Submit enquiry'}</button></form></section>
        {cart.length > 0 && <section className="cart-panel"><h2>Enquiry cart <span>{cart.length}</span></h2>{cart.map((item) => <div className="cart-item" key={item.id}><div><strong>{item.name}</strong><small>₹{item.price}</small></div><div className="quantity"><button onClick={() => setCart(cart.map((x) => x.id === item.id ? { ...x, quantity: Math.max(1, x.quantity - 1) } : x))}>−</button><b>{item.quantity}</b><button onClick={() => setCart(cart.map((x) => x.id === item.id ? { ...x, quantity: x.quantity + 1 } : x))}>+</button></div></div>)}<input className="cart-input" value={customer.name} onChange={(e) => setCustomer({ ...customer, name: e.target.value })} placeholder="Your name" /><textarea className="cart-input" value={customer.message} onChange={(e) => setCustomer({ ...customer, message: e.target.value })} placeholder="Optional message" /><div className="cart-total"><span>Estimated total</span><strong>₹{total}</strong></div><button className="button whatsapp full" onClick={whatsappOrder}><MessageCircle /> Order on WhatsApp</button><small>Enquiry only — not a confirmed order or payment.</small></section>}
      </div>
    </div>
  );
}

function getSessionId() {
  const key = 'smartqr-session';
  let value = sessionStorage.getItem(key);
  if (!value) { value = crypto.randomUUID(); sessionStorage.setItem(key, value); }
  return value;
}
function track(businessId, eventType) {
  supabase.from('analytics_events').insert({ business_id: businessId, event_type: eventType, session_id: getSessionId(), referrer_type: 'storefront' });
}
