import { useEffect, useState } from 'react';
import { MapPin, PackageCheck } from 'lucide-react';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const statuses = ['pending', 'confirmed', 'preparing', 'ready', 'completed', 'cancelled'];

export default function OrdersPage() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const { data: biz, error: businessError } = await supabase
      .from('businesses').select('id').eq('owner_id', user.id).maybeSingle();
    if (businessError) {
      setLoading(false);
      return toast.error('Could not load your business.');
    }
    setBusiness(biz);
    if (!biz) {
      setLoading(false);
      return;
    }
    const { data, error } = await supabase
      .from('store_orders')
      .select('*,store_order_items(*)')
      .eq('business_id', biz.id)
      .order('created_at', { ascending: false });
    if (error) toast.error('Could not load orders.');
    else setOrders(data || []);
    setLoading(false);
  }

  useEffect(() => { if (user) load(); }, [user]);

  async function updateStatus(order, status) {
    const updatedAt = new Date().toISOString();
    const { error } = await supabase.from('store_orders').update({ status, updated_at: updatedAt }).eq('id', order.id);
    if (error) return toast.error(error.message);
    setOrders((current) => current.map((item) => item.id === order.id ? { ...item, status, updated_at: updatedAt } : item));
    toast.success('Order status updated');
  }

  return (
    <>
      <div className="page-header"><div><span className="eyebrow">Store orders</span><h1>Orders</h1></div></div>
      {!business ? <div className="empty-state"><h2>Set up a business first</h2><p>Customer orders will appear here once your storefront is published.</p></div> :
      loading ? <div className="panel">Loading orders...</div> :
      orders.length === 0 ? <div className="empty-state"><div className="empty-icon"><PackageCheck /></div><h2>No orders yet</h2><p>Orders placed from your QR storefront will appear here.</p></div> :
      <div className="store-order-list">{orders.map((order) => (
        <article className="panel store-order-card" key={order.id}>
          <div className="store-order-heading">
            <div><span className="eyebrow">Order #{order.id.slice(0, 8).toUpperCase()}</span><small>{new Date(order.created_at).toLocaleString()}</small></div>
            <select aria-label={`Status for order ${order.id}`} value={order.status} onChange={(event) => updateStatus(order, event.target.value)}>
              {statuses.map((status) => <option key={status} value={status}>{status.replaceAll('_', ' ')}</option>)}
            </select>
          </div>
          <div className="store-order-body">
            <section><h3>Items</h3>{(order.store_order_items || []).map((item) => (
              <div className="store-order-item" key={item.id}><span>{item.product_name} × {item.quantity}</span><strong>₹{Number(item.line_total).toFixed(2)}</strong></div>
            ))}<div className="store-order-total"><span>Total · collect offline</span><strong>₹{Number(order.total_amount).toFixed(2)}</strong></div></section>
            <section><h3>Customer</h3><strong>{order.customer_name}</strong><p>{order.customer_phone}{order.customer_email ? ` · ${order.customer_email}` : ''}</p><p className="store-order-address"><MapPin size={14} />{order.delivery_address}, {order.city} {order.postal_code}</p>{order.notes && <small>Note: {order.notes}</small>}</section>
          </div>
        </article>
      ))}</div>}
    </>
  );
}
