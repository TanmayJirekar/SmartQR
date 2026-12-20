import { useEffect, useState } from 'react';
import { Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

export default function EnquiriesPage() {
  const { user } = useAuth();
  const [rows, setRows] = useState([]);
  useEffect(() => {
    if (!user) return;
    supabase.from('businesses').select('id').eq('owner_id', user.id).limit(1).maybeSingle().then(({ data: business }) => {
      if (business) supabase.from('enquiries').select('*').eq('business_id', business.id).order('created_at', { ascending: false }).then(({ data }) => setRows(data || []));
    });
  }, [user]);

  async function updateStatus(row, status) {
    const { error } = await supabase.from('enquiries').update({ status }).eq('id', row.id);
    if (error) return toast.error(error.message);
    setRows((current) => current.map((item) => item.id === row.id ? { ...item, status } : item));
  }
  async function remove(row) {
    if (!window.confirm('Delete this enquiry?')) return;
    const { error } = await supabase.from('enquiries').delete().eq('id', row.id);
    if (error) return toast.error(error.message);
    setRows((current) => current.filter((item) => item.id !== row.id));
  }
  return (
    <>
      <div className="page-header"><div><span className="eyebrow">Customers</span><h1>Enquiries</h1></div></div>
      {rows.length === 0 ? <div className="empty-state"><h2>No enquiries yet</h2><p>Customer enquiries submitted on your storefront will appear here.</p></div> :
        <div className="enquiry-list">{rows.map((row) => <article className="panel" key={row.id}><div className="enquiry-head"><div><h3>{row.customer_name}</h3><p>{row.customer_phone}{row.customer_email ? ` · ${row.customer_email}` : ''}</p></div><select value={row.status} onChange={(e) => updateStatus(row, e.target.value)}><option value="new">New</option><option value="contacted">Contacted</option><option value="resolved">Resolved</option><option value="archived">Archived</option></select></div><p>{row.message}</p><div className="enquiry-foot"><small>{new Date(row.created_at).toLocaleString()}</small><button className="icon-button danger" onClick={() => remove(row)}><Trash2 size={16} /></button></div></article>)}</div>}
    </>
  );
}
