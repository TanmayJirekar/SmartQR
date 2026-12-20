import { useEffect, useRef, useState } from 'react';
import QRCodeLib from 'qrcode';
import { Download, Printer } from 'lucide-react';
import { toPng } from 'html-to-image';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

export default function QRCodePage() {
  const { user } = useAuth();
  const canvasRef = useRef(null);
  const posterRef = useRef(null);
  const [business, setBusiness] = useState(null);
  const [foreground, setForeground] = useState('#0F172A');
  const [background, setBackground] = useState('#FFFFFF');
  const [size, setSize] = useState(512);

  useEffect(() => {
    if (!user) return;
    supabase.from('businesses').select('*').eq('owner_id', user.id).limit(1).maybeSingle().then(({ data }) => setBusiness(data));
  }, [user]);

  const url = business?.is_published
    ? `${import.meta.env.VITE_SITE_URL || window.location.origin}/b/${business.slug}`
    : '';

  useEffect(() => {
    if (canvasRef.current && url) {
      QRCodeLib.toCanvas(canvasRef.current, url, { width: size, margin: 4, color: { dark: foreground, light: background }, errorCorrectionLevel: 'H' });
    }
  }, [url, foreground, background, size]);

  async function download(format) {
    if (!url) return toast.error('Publish the business first');
    if (format === 'png') {
      await QRCodeLib.toDataURL(url, { width: size, margin: 4, color: { dark: foreground, light: background } });
      const anchor = document.createElement('a');
      anchor.href = await QRCodeLib.toDataURL(url, { width: size, margin: 4, color: { dark: foreground, light: background } });
      anchor.download = `${business.slug}-qr.png`; anchor.click();
    } else {
      const svg = await QRCodeLib.toString(url, { type: 'svg', width: size, margin: 4, color: { dark: foreground, light: background } });
      const blob = new Blob([svg], { type: 'image/svg+xml' });
      const anchor = document.createElement('a'); anchor.href = URL.createObjectURL(blob); anchor.download = `${business.slug}-qr.svg`; anchor.click();
    }
  }

  async function poster() {
    if (!posterRef.current) return;
    const dataUrl = await toPng(posterRef.current, { pixelRatio: 2 });
    const anchor = document.createElement('a'); anchor.href = dataUrl; anchor.download = `${business.slug}-poster.png`; anchor.click();
  }

  if (!business) return <div className="empty-state"><h1>QR code</h1><p>Set up and publish a business to generate a QR code.</p></div>;
  if (!business.is_published) return <div className="empty-state"><h1>QR code</h1><p>Publish your storefront before generating its permanent QR code.</p></div>;

  return (
    <>
      <div className="page-header"><div><span className="eyebrow">QR code</span><h1>Generate & download</h1></div></div>
      <div className="qr-layout">
        <section className="panel"><div className="qr-controls form"><label>Foreground<input type="color" value={foreground} onChange={(e) => setForeground(e.target.value)} /></label><label>Background<input type="color" value={background} onChange={(e) => setBackground(e.target.value)} /></label><label>Size<select value={size} onChange={(e) => setSize(Number(e.target.value))}><option value="256">256 px</option><option value="512">512 px</option><option value="1024">1024 px</option></select></label><div className="button-row"><button className="button primary" onClick={() => download('png')}><Download size={17} />PNG</button><button className="button ghost" onClick={() => download('svg')}><Download size={17} />SVG</button><button className="button ghost" onClick={() => window.print()}><Printer size={17} />Print</button></div></div></section>
        <section className="qr-preview"><div className="print-poster" ref={posterRef}><span>SmartQR Business</span><canvas ref={canvasRef} style={{ background }} /><strong>{business.name}</strong><small>Scan to visit</small></div><button className="button ghost full" onClick={poster}>Download printable poster</button></section>
      </div>
    </>
  );
}
