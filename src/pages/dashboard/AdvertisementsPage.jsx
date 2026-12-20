import { useEffect, useState } from 'react';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

export default function AdvertisementsPage() {
  const { profile } = useAuth();
  const [ads, setAds] = useState([]);
  useEffect(() => {
    supabase.from('advertisements').select('*').order('created_at', { ascending: false }).then(({ data }) => setAds(data || []));
  }, []);
  return (
    <>
      <div className="page-header"><div><span className="eyebrow">Monetization</span><h1>Advertisements</h1></div></div>
      {profile?.role !== 'admin' && <div className="info-banner">Advertisement campaigns are managed by the platform administrator. Ads shown below are active on your relevant placements.</div>}
      {ads.length === 0 ? <div className="empty-state"><h2>No advertisements available</h2><p>Promotional placements appear here when the administrator activates a campaign.</p></div> : <div className="ad-admin-grid">{ads.map((ad) => <article className="panel" key={ad.id}>{ad.image_url && <img src={ad.image_url} alt="" />}<h3>{ad.title}</h3><p>{ad.placement}</p><span className={ad.status === 'active' ? 'status-live' : 'status-draft'}>{ad.status}</span></article>)}</div>}
    </>
  );
}
