import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MapPin, Phone, MessageCircle, Share2, Search, Package, ArrowUpRight, Sparkles, ShoppingBag, CalendarDays, Clock3 } from 'lucide-react';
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
  const [loading, setLoading] = useState(true);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [bookingServices, setBookingServices] = useState([]);
  const [bookingServiceId, setBookingServiceId] = useState('');
  const [bookingDate, setBookingDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [bookingSlots, setBookingSlots] = useState([]);
  const [bookingSlot, setBookingSlot] = useState('');
  const [bookingSubmitting, setBookingSubmitting] = useState(false);

  useEffect(() => {
    async function load() {
      const { data } = await supabase.from('businesses').select('*').eq('slug', slug).eq('is_published', true).maybeSingle();
      setBusiness(data);
      if (!data) {
        setLoading(false);
        return;
      }
      const [productData, serviceData, bookingServiceData] = await Promise.all([
        supabase.from('products').select('*').eq('business_id', data.id).eq('is_available', true).order('created_at'),
        supabase.from('services').select('*').eq('business_id', data.id).eq('is_available', true).order('created_at'),
        supabase.from('booking_services').select('*').eq('business_id', data.id).eq('is_active', true).order('display_order'),
      ]);
      setProducts(productData.data || []); setServices(serviceData.data || []);
      const availableBookingServices = bookingServiceData.data || [];
      setBookingServices(availableBookingServices);
      if (availableBookingServices[0]) setBookingServiceId(availableBookingServices[0].id);
      supabase.from('analytics_events').insert({ business_id: data.id, event_type: 'storefront_visit', session_id: getSessionId(), referrer_type: document.referrer ? 'referrer' : 'direct' });
      setLoading(false);
    }
    load();
  }, [slug]);

  useEffect(() => {
    if (!business || !bookingServiceId || !bookingDate) return;
    supabase.rpc('get_available_booking_slots', {
      p_business_id: business.id,
      p_service_id: bookingServiceId,
      p_booking_date: bookingDate,
    }).then(({ data, error }) => {
      if (error) setBookingSlots([]);
      else setBookingSlots(data || []);
      setBookingSlot('');
    });
  }, [business, bookingServiceId, bookingDate]);

  if (loading) return <div className="store-loading"><span></span><p>Opening storefront...</p></div>;
  if (!business) return <div className="store-not-found"><span className="store-not-found-icon"><ShoppingBag /></span><h1>Storefront unavailable</h1><p>This business may be unpublished or the link may be incorrect.</p><a className="button ghost" href="/">Go to SmartQR Business</a></div>;

  const visibleProducts = products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()) && (!featuredOnly || p.is_featured));
  const visibleServices = services.filter((service) => service.name.toLowerCase().includes(query.toLowerCase()));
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
    const whatsappNumber = String(business.whatsapp || '').replace(/\D/g, '');
    if (!whatsappNumber) return toast.error('This business has not added a WhatsApp number yet.');
    const lines = ['Hello ' + business.name + ',', 'I would like to place an enquiry.', '', 'Name: ' + customer.name];
    cart.forEach((item) => lines.push(`- ${item.name} x ${item.quantity} - ₹${item.price * item.quantity}`));
    lines.push('', `Estimated total: ₹${total}`, customer.message && `Message: ${customer.message}`);
    const url = `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(lines.filter(Boolean).join('\n'))}`;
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

  async function submitBooking(event) {
    event.preventDefault();
    if (!bookingSlot) return toast.error('Choose an available time');
    const form = new FormData(event.currentTarget);
    setBookingSubmitting(true);
    const { data, error } = await supabase.rpc('create_booking', {
      p_business_id: business.id,
      p_service_id: bookingServiceId,
      p_customer_name: form.get('name'),
      p_customer_phone: form.get('phone'),
      p_customer_email: form.get('email') || null,
      p_notes: form.get('notes') || null,
      p_booking_date: bookingDate,
      p_start_time: bookingSlot,
    });
    setBookingSubmitting(false);
    if (error) return toast.error(error.message || 'Could not create the booking.');
    supabase.from('analytics_events').insert({
      business_id: business.id,
      event_type: 'booking_submission',
      session_id: getSessionId(),
      referrer_type: 'storefront',
    });
    event.currentTarget.reset();
    setBookingSlot('');
    toast.success('Booking request submitted');
  }

  async function share() {
    if (navigator.share) await navigator.share({ title: business.name, url: window.location.href });
    else { await navigator.clipboard.writeText(window.location.href); toast.success('Storefront link copied'); }
  }

  function quickWhatsApp() {
    const number = String(business.whatsapp || '').replace(/\D/g, '');
    if (!number) return toast.error('This business has not added a WhatsApp number yet.');
    track(business.id, 'whatsapp_click');
    window.open(`https://wa.me/${number}`, '_blank', 'noopener,noreferrer');
  }

  return (
    <div className="public-store" style={{ '--brand': business.theme_color || '#2563EB' }}>
      <header className="storefront-nav"><a className="storefront-wordmark" href="/"><span><Sparkles size={16} /></span>SmartQR <b>Business</b></a><span className="storefront-pill">DIGITAL STOREFRONT</span></header>
      <div className={`store-cover premium-store-cover ${business.cover_url ? 'has-cover-image' : ''}`} style={business.cover_url ? { backgroundImage: `linear-gradient(100deg,rgba(15,23,42,.45),rgba(15,23,42,.04)),url("${business.cover_url}")` } : undefined}><div className="cover-glow"></div></div>
      <div className="store-container">
        <section className="store-profile premium-store-profile">
          <div className="store-logo">{business.logo_url ? <img src={business.logo_url} alt={`${business.name} logo`} /> : business.name?.[0]}</div>
          <div className="store-identity"><span className="store-category">{business.category || 'Local business'}</span><h1>{business.name}</h1><p>{business.description || 'Welcome to our store.'}</p></div>
          <button className="icon-button store-share" onClick={share} aria-label="Share storefront"><Share2 size={19} /></button>
          <div className="store-action-row">
            {business.whatsapp && <button className="button whatsapp" onClick={quickWhatsApp}><MessageCircle size={17} />Chat with us</button>}
            {business.phone && <a className="button ghost" href={`tel:${business.phone}`} onClick={() => track(business.id, 'phone_click')}><Phone size={17} />Call</a>}
          </div>
        </section>
        <div className="store-details-row">
          {business.address && <div className="store-detail"><span className="store-detail-icon"><MapPin size={17} /></span><span><strong>Visit us</strong><small>{[business.address, business.city, business.state, business.postal_code].filter(Boolean).join(', ')}</small></span><a target="_blank" rel="noreferrer" aria-label="Get directions" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([business.address,business.city,business.state].filter(Boolean).join(', '))}`}><ArrowUpRight size={17} /></a></div>}
          {business.email && <div className="store-detail"><span className="store-detail-icon"><MessageCircle size={17} /></span><span><strong>Email</strong><small>{business.email}</small></span><a href={`mailto:${business.email}`} aria-label="Email business"><ArrowUpRight size={17} /></a></div>}
        </div>
        <div className="store-layout">
          <main className="store-main-content">
            {products.length > 0 && <div className="store-toolbar premium-store-toolbar"><div><span className="eyebrow">Made for you</span><h2>Explore the collection</h2></div><label><Search size={18} /><input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Find something..." /></label></div>}
            {products.length > 0 && <div className="catalog-filters"><button className={!featuredOnly ? 'active' : ''} onClick={() => setFeaturedOnly(false)}>All items <span>{products.length}</span></button><button className={featuredOnly ? 'active' : ''} onClick={() => setFeaturedOnly(true)}>Featured</button></div>}
            {products.length > 0 && <section className="store-section premium-store-section"><div className="store-grid">{visibleProducts.map((product) => <article className="product-card premium-product-card" key={product.id}><div className="product-image">{product.image_url ? <img src={product.image_url} alt={product.name} loading="lazy" /> : <span className="product-placeholder"><Package size={28} /></span>}{product.is_featured && <span className="featured-ribbon"><Sparkles size={12} />Featured</span>}</div><div className="product-copy"><h3>{product.name}</h3><p>{product.description || 'Made with care. Contact us for details.'}</p><div className="product-bottom"><strong>{product.price != null ? `₹${product.discounted_price || product.price}` : 'Ask for price'}</strong><button onClick={() => { addToCart(product); track(business.id, 'product_click'); }}>{cart.some((item) => item.id === product.id) ? 'Add more +' : 'Add to list +'}</button></div></div></article>)}</div>{visibleProducts.length === 0 && <div className="store-empty-results">No matching products found. Try another search.</div>}</section>}
            {services.length > 0 && <section className="store-section premium-store-section"><div className="store-section-title"><div><span className="eyebrow">Personalised care</span><h2>Services</h2></div><span className="store-section-count">{visibleServices.length} available</span></div><div className="premium-service-list">{visibleServices.map((service) => <article className="premium-service-card" key={service.id}>{service.image_url ? <img src={service.image_url} alt={service.name} loading="lazy" /> : <div className="service-placeholder"><Sparkles size={22} /></div>}<div className="service-copy"><h3>{service.name}</h3><p>{service.description || 'Ask us for more information.'}</p>{service.duration && <small>{service.duration}</small>}</div><strong>{service.price ? `₹${service.price}` : 'Enquire'}</strong></article>)}</div></section>}
            {bookingServices.length > 0 && <section className="booking-card premium-booking-card">
              <div className="booking-heading"><span className="eyebrow">Reserve your time</span><h2>Book an appointment</h2><p>Choose a service, date and available slot.</p></div>
              <form className="form" onSubmit={submitBooking}>
                <div className="form-grid">
                  <label>Service<select value={bookingServiceId} onChange={(e) => setBookingServiceId(e.target.value)}>{bookingServices.map((service) => <option key={service.id} value={service.id}>{service.name}{service.price ? ` · ₹${service.price}` : ''}</option>)}</select></label>
                  <label>Date<input type="date" min={new Date().toISOString().slice(0, 10)} value={bookingDate} onChange={(e) => setBookingDate(e.target.value)} required /></label>
                </div>
                <div className="booking-slot-section">
                  <span className="booking-slot-label"><Clock3 size={15} />Available times</span>
                  <div className="booking-slots">{bookingSlots.map((slot) => <button type="button" key={slot.start_time} className={bookingSlot === slot.start_time ? 'active' : ''} onClick={() => setBookingSlot(slot.start_time)}>{String(slot.start_time).slice(0, 5)}{slot.available_capacity > 1 ? ` · ${slot.available_capacity} left` : ''}</button>)}</div>
                  {bookingSlots.length === 0 && <p className="booking-no-slots">No available times for this date.</p>}
                </div>
                <div className="form-grid">
                  <label>Name<input name="name" required placeholder="Your name" /></label>
                  <label>Phone<input name="phone" required placeholder="Your contact number" /></label>
                  <label>Email <small>(optional)</small><input name="email" type="email" placeholder="you@example.com" /></label>
                  <label>Notes <small>(optional)</small><input name="notes" placeholder="Anything we should know?" /></label>
                </div>
                <button className="button primary" disabled={bookingSubmitting || !bookingSlot}><CalendarDays size={17} />{bookingSubmitting ? 'Submitting...' : 'Request booking'}</button>
              </form>
            </section>}
            <section className="enquiry-card premium-enquiry-card"><div className="enquiry-heading"><span className="eyebrow">We’re here to help</span><h2>Let’s talk about what you need</h2><p>Send a message and the business will get back to you.</p></div><form className="form" onSubmit={submitEnquiry}><div className="form-grid"><label>Name<input name="name" required placeholder="Your name" /></label><label>Phone number<input name="phone" required placeholder="Your contact number" /></label><label>Email <small>(optional)</small><input name="email" type="email" placeholder="you@example.com" /></label><label className="span-2">Message<textarea name="message" required placeholder="How can we help?" rows="4" /></label></div><button className="button primary" disabled={enquiring}>{enquiring ? 'Sending...' : 'Send enquiry'}<ArrowUpRight size={17} /></button></form></section>
          </main>
          <aside className="store-aside"><div className="store-aside-card"><span className="eyebrow">A little about us</span><h3>{business.name}</h3><p>{business.description || 'Discover our products and services, and get in touch with our team.'}</p><div className="aside-divider"></div>{business.website && <a className="aside-link" href={business.website} target="_blank" rel="noreferrer"><span>Visit website</span><ArrowUpRight size={16} /></a>}{business.address && <a className="aside-link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([business.address,business.city,business.state].filter(Boolean).join(', '))}`}><span>Get directions</span><ArrowUpRight size={16} /></a>}<button className="aside-link share-link" onClick={share}><span>Share this store</span><Share2 size={16} /></button></div><AdSlot type="storefront-footer" /></aside>
        </div>
        <footer className="storefront-footer"><a href="/">Made with <b>SmartQR Business</b></a><span>{business.name}</span></footer>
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
