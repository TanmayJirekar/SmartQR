import { useEffect, useRef, useState } from 'react';
import QRCodeLib from 'qrcode';
import { Download, ImagePlus, Printer, Sparkles } from 'lucide-react';
import { toPng } from 'html-to-image';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const imageTypes = ['image/jpeg', 'image/png', 'image/webp'];

export default function QRCodePage() {
  const { user } = useAuth();
  const canvasRef = useRef(null);
  const posterRef = useRef(null);
  const renderVersion = useRef(0);
  const [business, setBusiness] = useState(null);
  const [foreground, setForeground] = useState('#0F172A');
  const [background, setBackground] = useState('#FFFFFF');
  const [size, setSize] = useState(512);
  const [logoSource, setLogoSource] = useState('');
  const [posterStyle, setPosterStyle] = useState('aurora');

  useEffect(() => {
    if (!user) return;
    supabase.from('businesses').select('*').eq('owner_id', user.id).limit(1).maybeSingle().then(({ data, error }) => {
      if (error) return toast.error('Could not load your business QR settings.');
      setBusiness(data);
      setLogoSource(data?.logo_url || '');
    });
  }, [user]);

  const url = business?.is_published
    ? `${import.meta.env.VITE_SITE_URL || window.location.origin}/b/${business.slug}`
    : '';

  async function drawQr() {
    const canvas = canvasRef.current;
    if (!canvas || !url) return;
    const version = ++renderVersion.current;
    await QRCodeLib.toCanvas(canvas, url, {
      width: size,
      margin: 4,
      color: { dark: foreground, light: background },
      errorCorrectionLevel: 'H',
    });
    if (!logoSource) return;

    const image = await loadImage(logoSource);
    if (version !== renderVersion.current || !canvasRef.current) return;
    const context = canvas.getContext('2d');
    const backingSize = canvas.width * 0.235;
    const logoSize = canvas.width * 0.17;
    const left = (canvas.width - backingSize) / 2;
    const top = (canvas.height - backingSize) / 2;
    context.fillStyle = '#ffffff';
    drawRoundedRect(context, left, top, backingSize, backingSize, backingSize * 0.18);
    const logoLeft = (canvas.width - logoSize) / 2;
    const logoTop = (canvas.height - logoSize) / 2;
    context.save();
    drawRoundedRect(context, logoLeft, logoTop, logoSize, logoSize, logoSize * 0.12);
    context.clip();
    drawImageCover(
      context,
      image,
      logoLeft,
      logoTop,
      logoSize,
      logoSize,
      business?.logo_position_x ?? 50,
      business?.logo_position_y ?? 50,
    );
    context.restore();
  }

  useEffect(() => {
    if (url) drawQr().catch((error) => toast.error(error.message || 'Could not render the QR code.'));
  }, [url, foreground, background, size, logoSource]);

  function chooseLogo(event) {
    const file = event.target.files?.[0];
    if (!file) return;
    if (!imageTypes.includes(file.type)) {
      event.target.value = '';
      return toast.error('Choose a JPEG, PNG or WebP logo.');
    }
    if (file.size > 2 * 1024 * 1024) {
      event.target.value = '';
      return toast.error('QR logos must be 2 MB or smaller.');
    }
    const reader = new FileReader();
    reader.onload = () => setLogoSource(String(reader.result));
    reader.onerror = () => toast.error('Could not read the selected logo.');
    reader.readAsDataURL(file);
  }

  async function download(format) {
    if (!url) return toast.error('Publish the business first');
    try {
      await drawQr();
      if (format === 'png') {
        const anchor = document.createElement('a');
        anchor.href = canvasRef.current.toDataURL('image/png');
        anchor.download = `${business.slug}-qr.png`;
        anchor.click();
        return;
      }

      let svg = await QRCodeLib.toString(url, {
        type: 'svg',
        width: size,
        margin: 4,
        color: { dark: foreground, light: background },
        errorCorrectionLevel: 'H',
      });
      if (logoSource) {
        const embeddedLogo = await imageAsDataUrl(logoSource);
        const logoImage = await loadImage(embeddedLogo);
        const match = svg.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
        if (!match) throw new Error('Could not prepare the SVG QR code.');
        const width = Number(match[1]);
        const height = Number(match[2]);
        const plate = Math.min(width, height) * 0.235;
        const logo = Math.min(width, height) * 0.17;
        const x = (width - plate) / 2;
        const y = (height - plate) / 2;
        const imageScale = Math.max(logo / logoImage.naturalWidth, logo / logoImage.naturalHeight);
        const sourceWidth = logo / imageScale;
        const sourceHeight = logo / imageScale;
        const sourceX = (logoImage.naturalWidth - sourceWidth) * ((business.logo_position_x ?? 50) / 100);
        const sourceY = (logoImage.naturalHeight - sourceHeight) * ((business.logo_position_y ?? 50) / 100);
        const imageX = (width - logo) / 2;
        const imageY = (height - logo) / 2;
        const clippedLogo = `<svg x="${imageX}" y="${imageY}" width="${logo}" height="${logo}" viewBox="${sourceX} ${sourceY} ${sourceWidth} ${sourceHeight}" preserveAspectRatio="none"><image x="0" y="0" width="${logoImage.naturalWidth}" height="${logoImage.naturalHeight}" href="${embeddedLogo}"/></svg>`;
        svg = svg.replace('</svg>', `<rect x="${x}" y="${y}" width="${plate}" height="${plate}" rx="${plate * 0.18}" fill="#ffffff"/>${clippedLogo}</svg>`);
      }
      downloadBlob(new Blob([svg], { type: 'image/svg+xml;charset=utf-8' }), `${business.slug}-qr.svg`);
    } catch (error) {
      toast.error(error.message || 'Could not download the QR code.');
    }
  }

  async function poster() {
    if (!posterRef.current) return;
    try {
      await drawQr();
      const dataUrl = await toPng(posterRef.current, { pixelRatio: 2 });
      const anchor = document.createElement('a');
      anchor.href = dataUrl;
      anchor.download = `${business.slug}-poster.png`;
      anchor.click();
    } catch (error) {
      toast.error(error.message || 'Could not create the QR poster.');
    }
  }

  if (!business) return <div className="empty-state"><h1>QR code</h1><p>Set up a business to create your QR code.</p></div>;
  if (!business.is_published) return <div className="empty-state"><h1>QR code</h1><p>Publish your storefront before generating its permanent QR code.</p></div>;

  return (
    <>
      <div className="page-header"><div><span className="eyebrow"><Sparkles size={14} /> Your brand, on every scan</span><h1>Make your QR stand out</h1></div></div>
      <div className="qr-layout premium-qr-layout">
        <section className="panel premium-qr-controls">
          <div className="qr-intro"><span className="qr-intro-icon"><Sparkles /></span><div><h2>Make it yours</h2><p>Personalise a high-contrast QR and create a print-ready poster.</p></div></div>
          <div className="qr-color-row">
            <label>QR color<input type="color" value={foreground} onChange={(e) => setForeground(e.target.value)} /></label>
            <label>Background<input type="color" value={background} onChange={(e) => setBackground(e.target.value)} /></label>
          </div>
          <label className="qr-select-label">Image size<select value={size} onChange={(e) => setSize(Number(e.target.value))}><option value="256">256 px · digital</option><option value="512">512 px · standard</option><option value="1024">1024 px · print</option></select></label>
          <label className="qr-select-label">Poster style<select value={posterStyle} onChange={(e) => setPosterStyle(e.target.value)}><option value="aurora">Aurora gradient</option><option value="midnight">Midnight</option><option value="paper">Clean paper</option></select></label>
          <div className="qr-logo-control">
            <div className="qr-logo-label"><span className="qr-logo-icon"><ImagePlus size={19} /></span><span><strong>Center logo</strong><small>Keep it small for easy scanning</small></span></div>
            <label className="button ghost small qr-file-button">Upload logo<input type="file" accept="image/jpeg,image/png,image/webp" onChange={chooseLogo} /></label>
            {logoSource && <button className="text-button" type="button" onClick={() => setLogoSource(business.logo_url || '')}>{business.logo_url ? 'Use business logo' : 'Remove logo'}</button>}
          </div>
          <div className="qr-safety-note">High error correction and a clear quiet zone help keep your code scannable. Test it before printing.</div>
          <div className="button-row qr-downloads"><button className="button primary" onClick={() => download('png')}><Download size={17} />Download PNG</button><button className="button ghost" onClick={() => download('svg')}><Download size={17} />Download SVG</button></div>
        </section>
        <section className="qr-preview premium-qr-preview">
          <div className={`print-poster poster-${posterStyle}`} ref={posterRef}>
            <div className="poster-topline"><span className="poster-brand-mark"><Sparkles size={17} /></span><span>SCAN TO DISCOVER</span></div>
            <div className="poster-qr-frame"><canvas ref={canvasRef} style={{ background }} /></div>
            <strong>{business.name}</strong>
            <span className="poster-tagline">Your next great find is one scan away.</span>
            <small className="poster-url">{url}</small>
          </div>
          <div className="qr-preview-actions"><button className="button primary full" onClick={poster}><Download size={17} />Download premium poster</button><button className="button ghost full" onClick={() => window.print()}><Printer size={17} />Print</button></div>
        </section>
      </div>
    </>
  );
}

function loadImage(source) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    if (!source.startsWith('data:')) image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Could not load the logo. Try uploading a PNG, JPEG or WebP file.'));
    image.src = source;
  });
}

function drawRoundedRect(context, x, y, width, height, radius) {
  context.beginPath();
  if (typeof context.roundRect === 'function') context.roundRect(x, y, width, height, radius);
  else context.rect(x, y, width, height);
  context.fill();
}

function drawImageCover(context, image, x, y, width, height, positionX = 50, positionY = 50) {
  const scale = Math.max(width / image.naturalWidth, height / image.naturalHeight);
  const sourceWidth = width / scale;
  const sourceHeight = height / scale;
  const sourceX = (image.naturalWidth - sourceWidth) * (positionX / 100);
  const sourceY = (image.naturalHeight - sourceHeight) * (positionY / 100);
  context.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, x, y, width, height);
}

async function imageAsDataUrl(source) {
  if (source.startsWith('data:')) return source;
  const response = await fetch(source);
  if (!response.ok) throw new Error('Could not embed the logo in the SVG. Try uploading it again.');
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Could not embed the logo in the SVG.'));
    reader.readAsDataURL(blob);
  });
}

function downloadBlob(blob, filename) {
  const objectUrl = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = objectUrl;
  anchor.download = filename;
  anchor.click();
  window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
}
