import { useEffect, useState } from 'react';
import { Plus, Trash2, Pencil } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

export default function GenericPage({ type }) {
  const { user } = useAuth();
  const isProducts = type === 'products';
  const isServices = type === 'services';
  const [business, setBusiness] = useState(null);
  const [rows, setRows] = useState([]);
  const [show, setShow] = useState(false);
  const [edit, setEdit] = useState(null);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const { data: biz } = await supabase.from('businesses').select('*').eq('owner_id', user.id).limit(1).maybeSingle();
    setBusiness(biz);
    if (biz) {
      const { data, error } = await supabase.from(type).select('*').eq('business_id', biz.id).order('created_at', { ascending: false });
      if (!error) setRows(data || []);
    }
    setLoading(false);
  }
  useEffect(() => { if (user) load(); }, [user, type]);

  async function save(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = { business_id: business.id, name: form.get('name'), description: form.get('description'), price: form.get('price') || null, is_available: true };
    if (isServices) payload.duration = form.get('duration') || null;
    if (isProducts) payload.is_featured = form.get('featured') === 'on';
    let result;
    if (edit) result = await supabase.from(type).update(payload).eq('id', edit.id);
    else result = await supabase.from(type).insert(payload);
    if (result.error) return toast.error(result.error.message);
    toast.success(edit ? 'Updated successfully' : 'Created successfully');
    setShow(false); setEdit(null); load();
  }

  async function remove(row) {
    if (!window.confirm(`Delete "${row.name}"?`)) return;
    const { error } = await supabase.from(type).delete().eq('id', row.id);
    if (error) return toast.error(error.message);
    toast.success('Deleted');
    load();
  }

  return (
    <>
      <div className="page-header"><div><span className="eyebrow">Catalogue</span><h1>{isProducts ? 'Products' : 'Services'}</h1></div><button className="button primary" onClick={() => { setEdit(null); setShow(true); }} disabled={!business}><Plus size={17} />Add {isProducts ? 'product' : 'service'}</button></div>
      {!business ? <div className="empty-state"><h2>Set up a business first</h2><p>Add your business before creating catalogue items.</p></div> :
        loading ? <div className="panel">Loading...</div> :
        rows.length === 0 ? <div className="empty-state"><h2>No {type} yet</h2><p>Add your first item to the public storefront.</p></div> :
        <div className="table-panel"><table><thead><tr><th>Name</th><th>Price</th><th>Status</th><th></th></tr></thead><tbody>{rows.map((row) => <tr key={row.id}><td><strong>{row.name}</strong><small>{row.description}</small></td><td>{row.price ? `₹${row.price}` : '-'}</td><td><span className={row.is_available ? 'status-live' : 'status-draft'}>{row.is_available ? 'Available' : 'Unavailable'}</span></td><td><button className="icon-button" onClick={() => { setEdit(row); setShow(true); }}><Pencil size={16} /></button><button className="icon-button danger" onClick={() => remove(row)}><Trash2 size={16} /></button></td></tr>)}</tbody></table></div>}
      {show && <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setShow(false)}><form className="modal form" onSubmit={save}><div className="modal-header"><h2>{edit ? 'Edit' : 'Add'} {isProducts ? 'product' : 'service'}</h2><button type="button" className="icon-button" onClick={() => setShow(false)}>×</button></div><label>Name<input name="name" defaultValue={edit?.name} required /></label><label>Description<textarea name="description" defaultValue={edit?.description} /></label><label>Price (₹)<input name="price" type="number" min="0" step="0.01" defaultValue={edit?.price} /></label>{isServices && <label>Duration<input name="duration" defaultValue={edit?.duration} placeholder="30 minutes" /></label>}{isProducts && <label className="checkbox"><input type="checkbox" name="featured" defaultChecked={edit?.is_featured} />Featured product</label>}<button className="button primary full">{edit ? 'Save changes' : 'Create'}</button></form></div>}
    </>
  );
}
