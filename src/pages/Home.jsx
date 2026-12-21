import { Link } from 'react-router-dom';
import { ArrowRight, BarChart3, MessageCircle, Package, QrCode, ScanLine, ShoppingBag, Store, Users } from 'lucide-react';
import AdSlot from '../components/common/AdSlot';

const categories = ['Restaurants', 'Cafes', 'Bakeries', 'Salons', 'Beauty Parlours', 'Grocery Shops', 'Clothing', 'Electronics'];

export default function Home() {
  return (
    <>
      <section className="hero">
        <div className="hero-copy">
          <div className="eyebrow"><ScanLine size={16} /> Smart digital storefronts</div>
          <h1>Turn Every Scan Into a <span>Customer.</span></h1>
          <p>Create your digital business page, showcase products and services, and connect with customers through one simple QR code.</p>
          <div className="hero-actions">
            <Link className="button primary large" to="/register">Create Your Free QR <ArrowRight size={18} /></Link>
            <a className="button ghost large" href="/b/demo-business">Explore Demo</a>
          </div>
          <div className="trust-row"><b>Free to start</b><span>No card required</span><span>Mobile ready</span></div>
        </div>
        <div className="phone-stage">
          <div className="qr-card">
            <div className="mini-brand">SmartQR</div>
            <div className="qr-grid"><QrCode size={104} /></div>
            <strong>Scan to visit</strong>
          </div>
          <div className="phone">
            <div className="phone-notch"></div>
            <div className="store-cover"></div>
            <div className="store-logo">GL</div>
            <div className="store-info"><strong>Green Leaf Cafe</strong><small>Fresh food & coffee</small></div>
            <div className="product-row"><div></div><div></div><div></div></div>
          </div>
        </div>
      </section>

      <AdSlot type="homepage-banner" className="home-ad" />

      <section className="section" id="features">
        <div className="section-heading">
          <div className="eyebrow">Everything in one place</div>
          <h2>Everything your business needs</h2>
          <p>A practical digital storefront that works on every phone.</p>
        </div>
        <div className="feature-grid">
          {[
            [QrCode, 'Free QR generator', 'Generate, customise and download print-ready QR codes.'],
            [Store, 'Digital storefront', 'Give every business a fast, shareable public page.'],
            [Package, 'Product catalogue', 'Manage products, categories, pricing and availability.'],
            [ShoppingBag, 'Product ordering', 'Let customers add products to a cart and request delivery from your storefront.'],
            [Users, 'Customer enquiries', 'Receive and manage enquiries from your dashboard.'],
            [BarChart3, 'QR analytics', 'Understand visits, clicks and customer actions with real events.'],
          ].map(([Icon, title, text]) => (
            <article className="feature-card" key={title}>
              <div className="feature-icon"><Icon /></div>
              <h3>{title}</h3><p>{text}</p>
            </article>
          ))}
        </div>
      </section>

      <section className="section alt" id="how-it-works">
        <div className="section-heading"><div className="eyebrow">Simple setup</div><h2>From signup to QR in minutes</h2></div>
        <div className="steps">
          {[
            ['1', 'Register', 'Create your free owner account.'],
            ['2', 'Set up', 'Add your business details and branding.'],
            ['3', 'Add catalogue', 'Create products and services.'],
            ['4', 'Publish & share', 'Generate and print your permanent QR.'],
          ].map(([number, title, text]) => (
            <article className="step" key={number}><span>{number}</span><h3>{title}</h3><p>{text}</p></article>
          ))}
        </div>
      </section>

      <section className="section" id="businesses">
        <div className="section-heading"><div className="eyebrow">Built for local business</div><h2>Works for every kind of store</h2></div>
        <div className="category-grid">
          {categories.map((category) => <button className="category-card" key={category} onClick={() => document.getElementById('register')?.scrollIntoView()}>{category}<ArrowRight size={17} /></button>)}
        </div>
      </section>

      <section className="section alt" id="faq">
        <div className="section-heading"><div className="eyebrow">FAQ</div><h2>Common questions</h2></div>
        <div className="faq-grid">
          {[
            ['Is SmartQR free?', 'Yes. Core storefront, catalogue, QR and enquiry tools do not require a subscription.'],
            ['Do customers need an account?', 'No. Published storefronts and enquiry actions are available without login.'],
            ['Can I print the QR code?', 'Yes. Generate PNG, SVG or printable poster formats from the dashboard.'],
            ['How do orders work?', 'Customers send an order request with delivery details. The shop confirms availability and arranges payment directly.'],
          ].map(([q, a]) => <details key={q}><summary>{q}</summary><p>{a}</p></details>)}
        </div>
      </section>

      <footer className="footer">
        <div className="brand"><span className="brand-mark"><QrCode size={22} /></span><span>SmartQR <b>Business</b></span></div>
        <div className="footer-links">
          <a href="/about">About</a><a href="/contact">Contact</a><a href="/privacy">Privacy Policy</a>
          <a href="/terms">Terms</a><a href="/cookies">Cookie Policy</a><a href="/abuse">Report Abuse</a>
        </div>
        <p>© {new Date().getFullYear()} SmartQR Business</p>
      </footer>
    </>
  );
}
