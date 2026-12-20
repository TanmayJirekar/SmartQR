import { useQuery } from '@tanstack/react-query';
import { supabase } from '../../lib/supabase';

export default function AdSlot({ type, className = '' }) {
  const { data: ads } = useQuery({
    queryKey: ['advertisements', type],
    enabled: Boolean(supabase),
    queryFn: async () => {
      const now = new Date().toISOString();
      const { data } = await supabase
        .from('advertisements')
        .select('id,title,image_url,destination_url')
        .eq('status', 'active')
        .eq('placement', type)
        .lte('start_date', now)
        .gte('end_date', now)
        .limit(1);
      return data ?? [];
    },
  });

  const ad = ads?.[0];
  if (!ad) {
    if (import.meta.env.VITE_ADSENSE_ENABLED === 'true' && import.meta.env.VITE_ADSENSE_CLIENT_ID) {
      return (
        <aside className={`ad-slot ${className}`} aria-label="Advertisement">
          <span className="ad-label">Advertisement</span>
          <ins className="adsbygoogle" style={{ display: 'block', width: '100%', minHeight: '90px' }} data-ad-client={import.meta.env.VITE_ADSENSE_CLIENT_ID} data-ad-format="auto" data-full-width-responsive="true" />
        </aside>
      );
    }
    return null;
  }
  return (
    <aside className={`ad-slot ${className}`} aria-label="Sponsored advertisement">
      <span className="ad-label">Sponsored</span>
      <a href={ad.destination_url} target="_blank" rel="noopener noreferrer sponsored">
        {ad.image_url ? <img src={ad.image_url} alt={ad.title} loading="lazy" /> : <strong>{ad.title}</strong>}
      </a>
    </aside>
  );
}
