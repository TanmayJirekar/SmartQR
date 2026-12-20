import { useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { MapPin, Phone, MessageCircle, Share2, Search, Package, ArrowUpRight, Sparkles, ShoppingBag, CalendarDays, Clock3, ShoppingCart, X, Minus, Plus } from 'lucide-react';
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
  const [enquiring, setEnquiring] = useState(false);
  const [loading, setLoading] = useState(true);
  const [featuredOnly, setFeaturedOnly] = useState(false);
  const [activeProduct, setActiveProduct] = useState(null);
  const [activeService, setActiveService] = useState(null);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [orderSubmitting, setOrderSubmitting] = useState(false);
  const [bookingServices, setBookingServices] = useState([]);
  const [bookingServiceId, setBookingServiceId] = useState('');
  const [bookingDate, setBookingDate] = useState(new Date(Date.now() + 86400000).toISOString().slice(0, 10));
  const [bookingSlots, setBookingSlots] = useState([]);
  const [bookingSlot, setBookingSlot] = useState('');
  const [bookingSlotsLoading, setBookingSlotsLoading] = useState(false);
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
      track(data.id, 'storefront_visit', document.referrer ? 'referrer' : 'direct');
      setLoading(false);
    }
    load();
  }, [slug]);

  useEffect(() => {
    if (!business || !activeService || !bookingServiceId || !bookingDate) {
      setBookingSlots([]);
      setBookingSlotsLoading(false);
      return;
    }
    let cancelled = false;
    setBookingSlotsLoading(true);
    supabase.rpc('get_available_booking_slots', {
      p_business_id: business.id,
      p_service_id: bookingServiceId,
      p_booking_date: bookingDate,
    }).then(({ data, error }) => {
      if (cancelled) return;
      if (error) {
        setBookingSlots([]);
        toast.error('Could not load appointment times.');
      } else setBookingSlots(data || []);
      setBookingSlot('');
      setBookingSlotsLoading(false);
    });
    return () => { cancelled = true; };
  }, [business, activeService, bookingServiceId, bookingDate]);

  if (loading) return <div className="store-loading"><span></span><p>Opening storefront...</p></div>;
  if (!business) return <div className="store-not-found"><span className="store-not-found-icon"><ShoppingBag /></span><h1>Storefront unavailable</h1><p>This business may be unpublished or the link may be incorrect.</p><a className="button ghost" href="/">Go to SmartQR Business</a></div>;

  const visibleProducts = products.filter((p) => p.name.toLowerCase().includes(query.toLowerCase()) && (!featuredOnly || p.is_featured));
  const visibleServices = services.filter((service) => service.name.toLowerCase().includes(query.toLowerCase()));
  const total = cart.reduce((sum, item) => sum + Number(item.price || 0) * item.quantity, 0);

  function addToCart(product) {
    if (product.price == null) {
      toast.error('Contact the shop to confirm this product price.');
      return false;
    }
    if (!cart.some((item) => item.id === product.id) && cart.length >= 50) {
      toast.error('Your cart can contain up to 50 different products.');
      return false;
    }
    const price = product.discounted_price != null && Number(product.discounted_price) < Number(product.price)
      ? Number(product.discounted_price)
      : Number(product.price);
    if (!Number.isFinite(price)) {
      toast.error('Contact the shop to confirm this product price.');
      return false;
    }
    setCart((current) => {
      const found = current.find((item) => item.id === product.id);
      if (found) return current.map((item) => item.id === product.id ? { ...item, quantity: item.quantity + 1 } : item);
      return [...current, { ...product, price, quantity: 1 }];
    });
    return true;
  }

  function buyNow(product) {
    if (!addToCart(product)) return;
    setActiveProduct(null);
    setCheckoutOpen(true);
  }

  function openProduct(product) {
    setActiveProduct(product);
    track(business.id, 'product_click');
  }

  function changeQuantity(productId, amount) {
    if (amount > 0 && cart.find((item) => item.id === productId)?.quantity >= 99) {
      toast.error('You can add up to 99 of each product.');
      return;
    }
    setCart((current) => current
      .map((item) => item.id === productId ? { ...item, quantity: item.quantity + amount } : item)
      .filter((item) => item.quantity > 0));
  }

  function openService(service) {
    const bookingService = bookingServices.find((item) => item.catalog_service_id === service.id);
    setActiveService(service);
    setBookingServiceId(bookingService?.id || '');
    setBookingSlot('');
  }

  async function submitOrder(event) {
    event.preventDefault();
    if (!cart.length) return toast.error('Your cart is empty.');
    const form = new FormData(event.currentTarget);
    setOrderSubmitting(true);
    const { data: orderId, error } = await supabase.rpc('create_store_order', {
      p_business_id: business.id,
      p_customer_name: form.get('name'),
      p_customer_phone: form.get('phone'),
      p_customer_email: form.get('email') || null,
      p_delivery_address: form.get('address'),
      p_city: form.get('city'),
      p_postal_code: form.get('postal_code'),
      p_notes: form.get('notes') || null,
      p_items: cart.map((item) => ({ product_id: item.id, quantity: item.quantity })),
    });
    setOrderSubmitting(false);
    if (error) return toast.error(error.message || 'Could not submit your order.');
    track(business.id, 'order_submission');
    setCart([]);
    setCheckoutOpen(false);
    toast.success(`Order request sent · #${String(orderId).slice(0, 8).toUpperCase()}`);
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
    track(business.id, 'enquiry_submission');
    event.currentTarget.reset();
    toast.success('Enquiry submitted');
  }

  async function submitBooking(event) {
    event.preventDefault();
    if (!bookingSlot) return toast.error('Choose an available time');
    const form = new FormData(event.currentTarget);
    setBookingSubmitting(true);
    const { error } = await supabase.rpc('create_booking', {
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
    track(business.id, 'booking_submission');
    event.currentTarget.reset();
    setBookingSlot('');
    setActiveService(null);
    setBookingServiceId('');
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
    <div className={`public-store storefront-style-${business.storefront_style || 'classic'}`} style={{ '--brand': business.theme_color || '#2563EB', '--accent': business.accent_color || '#06B6D4' }}>
      <header className="storefront-nav"><a className="storefront-wordmark" href="/"><span><Sparkles size={16} /></span>SmartQR <b>Business</b></a><span className="storefront-pill">DIGITAL STOREFRONT</span></header>
      <div className={`store-cover premium-store-cover ${business.cover_url ? 'has-cover-image' : ''}`} style={business.cover_url ? { backgroundImage: `linear-gradient(100deg,rgba(15,23,42,.45),rgba(15,23,42,.04)),url("${business.cover_url}")`, backgroundPosition: `${business.cover_position_x ?? 50}% ${business.cover_position_y ?? 50}%` } : undefined}><div className="cover-glow"></div></div>
      <div className="store-container">
        <section className="store-profile premium-store-profile">
          <div className="store-logo">{business.logo_url ? <img src={business.logo_url} alt={`${business.name} logo`} style={{ objectPosition: `${business.logo_position_x ?? 50}% ${business.logo_position_y ?? 50}%` }} /> : business.name?.[0]}</div>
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
            {products.length > 0 && <section className="store-section premium-store-section"><div className="store-grid">{visibleProducts.map((product) => <article className="product-card premium-product-card" key={product.id}>
              <button type="button" className="product-detail-trigger" onClick={() => openProduct(product)}>
                <div className="product-image">{product.image_url ? <img src={product.image_url} alt={product.name} loading="lazy" /> : <span className="product-placeholder"><Package size={28} /></span>}{product.is_featured && <span className="featured-ribbon"><Sparkles size={12} />Featured</span>}</div>
                <h3>{product.name}</h3>
              </button>
              <div className="product-copy"><p>{product.description || 'Made with care. Contact us for details.'}</p><div className="product-bottom"><strong>{product.price != null ? `₹${getProductPrice(product)}` : 'Ask for price'}</strong><div><button disabled={product.price == null} onClick={() => { addToCart(product); track(business.id, 'product_click'); }}>{cart.some((item) => item.id === product.id) ? 'Add more +' : 'Add to cart'}</button><button className="buy-now-button" disabled={product.price == null} onClick={() => buyNow(product)}>Buy now</button></div></div></div>
            </article>)}</div>{visibleProducts.length === 0 && <div className="store-empty-results">No matching products found. Try another search.</div>}</section>}
            {services.length > 0 && <section className="store-section premium-store-section"><div className="store-section-title"><div><span className="eyebrow">Personalised care</span><h2>Services</h2></div><span className="store-section-count">{visibleServices.length} available</span></div><div className="premium-service-list">{visibleServices.map((service) => <button type="button" className="premium-service-card service-detail-trigger" key={service.id} onClick={() => openService(service)}>{service.image_url ? <img src={service.image_url} alt={service.name} loading="lazy" /> : <div className="service-placeholder"><Sparkles size={22} /></div>}<div className="service-copy"><h3>{service.name}</h3><p>{service.description || 'Ask us for more information.'}</p>{service.duration && <small>{service.duration}</small>}</div><strong>{service.price != null ? `₹${service.price}` : 'Enquire'}</strong><span className="service-book-action">{bookingServices.some((item) => item.catalog_service_id === service.id) ? 'Details & book' : 'View details'}</span></button>)}</div></section>}
            <section className="enquiry-card premium-enquiry-card"><div className="enquiry-heading"><span className="eyebrow">We’re here to help</span><h2>Let’s talk about what you need</h2><p>Send a message and the business will get back to you.</p></div><form className="form" onSubmit={submitEnquiry}><div className="form-grid"><label>Name<input name="name" required placeholder="Your name" /></label><label>Phone number<input name="phone" required placeholder="Your contact number" /></label><label>Email <small>(optional)</small><input name="email" type="email" placeholder="you@example.com" /></label><label className="span-2">Message<textarea name="message" required placeholder="How can we help?" rows="4" /></label></div><button className="button primary" disabled={enquiring}>{enquiring ? 'Sending...' : 'Send enquiry'}<ArrowUpRight size={17} /></button></form></section>
          </main>
          <aside className="store-aside"><div className="store-aside-card"><span className="eyebrow">A little about us</span><h3>{business.name}</h3><p>{business.description || 'Discover our products and services, and get in touch with our team.'}</p><div className="aside-divider"></div>{business.website && <a className="aside-link" href={business.website} target="_blank" rel="noreferrer"><span>Visit website</span><ArrowUpRight size={16} /></a>}{business.address && <a className="aside-link" target="_blank" rel="noreferrer" href={`https://www.google.com/maps/search/?api=1&query=${encodeURIComponent([business.address,business.city,business.state].filter(Boolean).join(', '))}`}><span>Get directions</span><ArrowUpRight size={16} /></a>}<button className="aside-link share-link" onClick={share}><span>Share this store</span><Share2 size={16} /></button></div><AdSlot type="storefront-footer" /></aside>
        </div>
        <footer className="storefront-footer"><a href="/">Made with <b>SmartQR Business</b></a><span>{business.name}</span></footer>
        {cart.length > 0 && <section className="cart-panel storefront-cart-panel">
          <div className="storefront-cart-heading"><h2><ShoppingCart size={19} />Cart <span>{cart.reduce((count, item) => count + item.quantity, 0)}</span></h2><strong>₹{total.toFixed(2)}</strong></div>
          <div className="storefront-cart-items">{cart.map((item) => <div className="cart-item" key={item.id}><div><strong>{item.name}</strong><small>₹{item.price.toFixed(2)} each</small></div><div className="quantity"><button aria-label={`Remove one ${item.name}`} onClick={() => changeQuantity(item.id, -1)}><Minus size={13} /></button><b>{item.quantity}</b><button aria-label={`Add one ${item.name}`} onClick={() => changeQuantity(item.id, 1)}><Plus size={13} /></button></div></div>)}</div>
          <div className="cart-total"><span>Estimated total</span><strong>₹{total.toFixed(2)}</strong></div>
          <button className="button primary full" onClick={() => setCheckoutOpen(true)}>Proceed to checkout <ArrowUpRight size={17} /></button>
          <small>Order request only. The shop will confirm your order and collect payment.</small>
        </section>}
        {activeProduct && <div className="modal-backdrop storefront-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setActiveProduct(null)}>
          <section className="modal storefront-item-modal" role="dialog" aria-modal="true" aria-labelledby="product-modal-title">
            <div className="modal-header"><div><span className="eyebrow">Product details</span><h2 id="product-modal-title">{activeProduct.name}</h2></div><button type="button" className="icon-button" aria-label="Close product details" onClick={() => setActiveProduct(null)}><X /></button></div>
            {activeProduct.image_url && <img className="storefront-modal-image" src={activeProduct.image_url} alt={activeProduct.name} />}
            <p className="storefront-modal-description">{activeProduct.description || 'Made with care. Contact the shop for more details.'}</p>
            <strong className="storefront-modal-price">{activeProduct.price != null ? `₹${getProductPrice(activeProduct).toFixed(2)}` : 'Contact shop for price'}</strong>
            <div className="storefront-modal-actions"><button className="button ghost" disabled={activeProduct.price == null} onClick={() => addToCart(activeProduct)}><ShoppingCart size={17} />Add to cart</button><button className="button primary" disabled={activeProduct.price == null} onClick={() => buyNow(activeProduct)}>Buy now</button></div>
          </section>
        </div>}
        {activeService && <div className="modal-backdrop storefront-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setActiveService(null)}>
          <section className="modal storefront-item-modal service-booking-modal" role="dialog" aria-modal="true" aria-labelledby="service-modal-title">
            <div className="modal-header"><div><span className="eyebrow">Service details</span><h2 id="service-modal-title">{activeService.name}</h2></div><button type="button" className="icon-button" aria-label="Close service details" onClick={() => setActiveService(null)}><X /></button></div>
            {activeService.image_url && <img className="storefront-modal-image" src={activeService.image_url} alt={activeService.name} />}
            <p className="storefront-modal-description">{activeService.description || 'Contact the shop to learn more about this service.'}</p>
            <div className="service-modal-meta"><strong>{activeService.price != null ? `₹${activeService.price}` : 'Price on request'}</strong>{activeService.duration && <span><Clock3 size={15} />{activeService.duration}</span>}</div>
            {bookingServiceId ? <form className="form service-booking-form" onSubmit={submitBooking}>
              <h3><CalendarDays size={18} />Choose appointment time</h3>
              <label>Date<input type="date" min={new Date().toISOString().slice(0, 10)} value={bookingDate} onChange={(event) => setBookingDate(event.target.value)} required /></label>
              <div className="booking-slot-section"><span className="booking-slot-label"><Clock3 size={15} />Available times</span>
                {bookingSlotsLoading ? <p className="booking-no-slots">Checking available times...</p> : <div className="booking-slots">{bookingSlots.map((slot) => <button type="button" key={slot.start_time} className={bookingSlot === slot.start_time ? 'active' : ''} onClick={() => setBookingSlot(slot.start_time)}>{String(slot.start_time).slice(0, 5)}{slot.available_capacity > 1 ? ` · ${slot.available_capacity} left` : ''}</button>)}</div>}
                {!bookingSlotsLoading && bookingSlots.length === 0 && <p className="booking-no-slots">No available times for this date.</p>}
              </div>
              <div className="form-grid"><label>Name<input name="name" required placeholder="Your name" /></label><label>Phone<input name="phone" required placeholder="Your contact number" /></label><label>Email <small>(optional)</small><input name="email" type="email" placeholder="you@example.com" /></label><label>Notes <small>(optional)</small><input name="notes" placeholder="Anything we should know?" /></label></div>
              <button className="button primary" disabled={bookingSubmitting || bookingSlotsLoading || !bookingSlot}><CalendarDays size={17} />{bookingSubmitting ? 'Submitting...' : 'Request booking'}</button>
            </form> : <div className="booking-setup-notice"><p>Online appointment booking is not set up for this service yet.</p>{business.whatsapp && <button className="button whatsapp" onClick={quickWhatsApp}><MessageCircle size={16} />Ask the shop on WhatsApp</button>}</div>}
          </section>
        </div>}
        {checkoutOpen && <div className="modal-backdrop storefront-modal-backdrop" onMouseDown={(event) => event.target === event.currentTarget && setCheckoutOpen(false)}>
          <form className="modal storefront-checkout-modal form" onSubmit={submitOrder}>
            <div className="modal-header"><div><span className="eyebrow">Secure checkout</span><h2>Delivery details</h2></div><button type="button" className="icon-button" aria-label="Close checkout" onClick={() => setCheckoutOpen(false)}><X /></button></div>
            <div className="checkout-summary"><strong>Your order</strong>{cart.map((item) => <div key={item.id}><span>{item.name} × {item.quantity}</span><strong>₹{(item.price * item.quantity).toFixed(2)}</strong></div>)}<div className="checkout-grand-total"><span>Total</span><strong>₹{total.toFixed(2)}</strong></div></div>
            <div className="form-grid"><label>Full name<input name="name" autoComplete="name" required minLength="2" maxLength="100" /></label><label>Phone number<input name="phone" type="tel" autoComplete="tel" required minLength="7" maxLength="30" /></label><label>Email <small>(optional)</small><input name="email" type="email" autoComplete="email" maxLength="254" /></label><label>City<input name="city" autoComplete="address-level2" required minLength="2" maxLength="100" /></label><label className="span-2">Delivery address<textarea name="address" autoComplete="street-address" rows="3" required minLength="5" maxLength="500" placeholder="House/flat, street, area" /></label><label>Postal code<input name="postal_code" autoComplete="postal-code" required minLength="3" maxLength="20" /></label><label>Delivery note <small>(optional)</small><input name="notes" maxLength="2000" placeholder="Landmark or delivery instructions" /></label></div>
            <div className="checkout-payment-note">No online payment is taken now. The shop will confirm your order and arrange payment.</div>
            <button className="button primary full" disabled={orderSubmitting}>{orderSubmitting ? 'Submitting order...' : 'Place order request · ₹' + total.toFixed(2)}</button>
          </form>
        </div>}
      </div>
    </div>
  );
}

function getSessionId() {
  const key = 'smartqr-session';
  try {
    const stored = sessionStorage.getItem(key);
    if (stored) return stored;
  } catch (error) {
    console.warn('Could not read the analytics session from browser storage.', error);
  }
  const browserCrypto = globalThis.crypto;
  const value = browserCrypto && typeof browserCrypto.randomUUID === 'function'
    ? browserCrypto.randomUUID()
    : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
  try {
    sessionStorage.setItem(key, value);
  } catch (error) {
    console.warn('Could not save the analytics session to browser storage.', error);
  }
  return value;
}
function track(businessId, eventType, referrerType = 'storefront') {
  supabase.rpc('record_analytics_event', {
    p_business_id: businessId,
    p_event_type: eventType,
    p_session_id: getSessionId(),
    p_referrer_type: referrerType,
  })
    .then(({ error }) => { if (error) console.error(`Could not record analytics event "${eventType}".`, error); })
    .catch((error) => console.error(`Could not record analytics event "${eventType}".`, error));
}

function getProductPrice(product) {
  const price = Number(product.price);
  const discountedPrice = Number(product.discounted_price);
  return product.discounted_price != null && discountedPrice < price ? discountedPrice : price;
}
