import { Link, NavLink, Outlet } from 'react-router-dom';
import { QrCode, Sun, Moon, Menu, X } from 'lucide-react';
import { useState } from 'react';

export default function PublicLayout() {
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);

  function toggleTheme() {
    setDark((value) => {
      document.documentElement.classList.toggle('dark', !value);
      return !value;
    });
  }

  return (
    <div className="app-shell">
      <header className="nav">
        <Link className="brand" to="/" onClick={() => setOpen(false)}>
          <span className="brand-mark"><QrCode size={22} /></span>
          <span>SmartQR <b>Business</b></span>
        </Link>
        <button className="icon-button nav-toggle" onClick={() => setOpen(!open)} aria-label="Toggle menu">
          {open ? <X /> : <Menu />}
        </button>
        <nav className={open ? 'nav-links open' : 'nav-links'}>
          <NavLink to="/" end onClick={() => setOpen(false)}>Home</NavLink>
          <a href="/#features" onClick={() => setOpen(false)}>Features</a>
          <a href="/#how-it-works" onClick={() => setOpen(false)}>How It Works</a>
          <a href="/#businesses" onClick={() => setOpen(false)}>For Businesses</a>
          <a href="/#faq" onClick={() => setOpen(false)}>FAQ</a>
          <button className="icon-button" onClick={toggleTheme} aria-label="Toggle theme">
            {dark ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <Link className="button ghost" to="/login" onClick={() => setOpen(false)}>Login</Link>
          <Link className="button primary" to="/register" onClick={() => setOpen(false)}>Create Free Account</Link>
        </nav>
      </header>
      <main><Outlet /></main>
    </div>
  );
}
