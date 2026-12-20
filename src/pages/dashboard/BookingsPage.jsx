import { useEffect, useState } from 'react';
import { CalendarDays, Clock3, Plus, Trash2 } from 'lucide-react';
import { Link } from 'react-router-dom';
import toast from 'react-hot-toast';
import { supabase } from '../../lib/supabase';
import { useAuth } from '../../context/AuthContext';

const weekdays = [
  ['Sunday', 0], ['Monday', 1], ['Tuesday', 2], ['Wednesday', 3],
  ['Thursday', 4], ['Friday', 5], ['Saturday', 6],
];

export default function BookingsPage() {
  const { user } = useAuth();
  const [business, setBusiness] = useState(null);
  const [services, setServices] = useState([]);
  const [catalogueServices, setCatalogueServices] = useState([]);
  const [availability, setAvailability] = useState([]);
  const [bookings, setBookings] = useState([]);
  const [showService, setShowService] = useState(false);
  const [showHours, setShowHours] = useState(false);
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    const { data: biz } = await supabase.from('businesses').select('*').eq('owner_id', user.id).maybeSingle();
    setBusiness(biz);
    if (!biz) { setLoading(false); return; }
    const [serviceResult, catalogueResult, availabilityResult, bookingResult] = await Promise.all([
      supabase.from('booking_services').select('*').eq('business_id', biz.id).order('display_order'),
      supabase.from('services').select('id,name,description,price').eq('business_id', biz.id).eq('is_available', true).order('name'),
      supabase.from('booking_availability').select('*').eq('business_id', biz.id).order('weekday'),
      supabase.from('bookings').select('*,booking_services(name)').eq('business_id', biz.id).order('booking_date', { ascending: false }).order('start_time', { ascending: false }),
    ]);
    setServices(serviceResult.data || []);
    setCatalogueServices(catalogueResult.data || []);
    setAvailability(availabilityResult.data || []);
    setBookings(bookingResult.data || []);
    setLoading(false);
  }

  useEffect(() => { if (user) load(); }, [user]);

  async function saveService(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const catalogueService = catalogueServices.find((service) => service.id === form.get('catalog_service_id'));
    if (!catalogueService) return toast.error('Choose a service from your catalogue first');
    const payload = {
      business_id: business.id,
      catalog_service_id: catalogueService.id,
      name: catalogueService.name,
      description: catalogueService.description,
      duration_minutes: Number(form.get('duration')),
      slot_interval_minutes: Number(form.get('interval')),
      price: catalogueService.price,
      capacity: Number(form.get('capacity')),
      is_active: form.get('active') === 'on',
    };
    const { error } = await supabase.from('booking_services').insert(payload);
    if (error) return toast.error(error.message);
    toast.success('Booking service created');
    setShowService(false);
    load();
  }

  async function removeService(service) {
    if (!window.confirm(`Delete "${service.name}"? Existing bookings will remain on the dashboard.`)) return;
    const { error } = await supabase.from('booking_services').delete().eq('id', service.id);
    if (error) return toast.error(error.message);
    toast.success('Service deleted');
    load();
  }

  async function saveAvailability(event) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const activeRows = weekdays.filter(([_, weekday]) => form.get(`day-${weekday}`) === 'on');
    if (!activeRows.length) return toast.error('Select at least one booking day');
    await supabase.from('booking_availability').delete().eq('business_id', business.id);
    const rows = activeRows.map(([_, weekday]) => ({
      business_id: business.id,
      weekday,
      start_time: form.get(`start-${weekday}`),
      end_time: form.get(`end-${weekday}`),
      is_active: true,
    })).filter((row) => row.start_time && row.end_time && row.end_time > row.start_time);
    if (!rows.length) return toast.error('Add valid start and end times');
    const { error } = await supabase.from('booking_availability').insert(rows);
    if (error) return toast.error(error.message);
    toast.success('Availability saved');
    setShowHours(false);
    load();
  }

  async function updateStatus(booking, status) {
    const { error } = await supabase.from('bookings').update({ status }).eq('id', booking.id);
    if (error) return toast.error(error.message);
    setBookings((current) => current.map((row) => row.id === booking.id ? { ...row, status } : row));
    toast.success(`Booking ${status}`);
  }

  const servicesAvailableForBooking = catalogueServices.filter(
    (catalogueService) => !services.some((service) => service.catalog_service_id === catalogueService.id),
  );

  return (
    <>
      <div className="page-header">
        <div><span className="eyebrow">Appointments</span><h1>Bookings</h1></div>
        {business && <div className="button-row">
          <button className="button ghost" onClick={() => setShowHours(true)}><Clock3 size={16} />Availability</button>
          <button className="button primary" onClick={() => setShowService(true)} disabled={!servicesAvailableForBooking.length}><Plus size={16} />Add service</button>
        </div>}
      </div>
      {!business ? <div className="empty-state"><h2>Set up a business first</h2><p>Add your business before accepting bookings.</p></div> :
      loading ? <div className="panel">Loading bookings...</div> : <>
        <div className="stat-grid booking-stat-grid">
          <article className="stat-card"><div className="stat-icon"><CalendarDays /></div><div><span>Pending</span><strong>{bookings.filter((b) => b.status === 'pending').length}</strong></div></article>
          <article className="stat-card"><div className="stat-icon"><CalendarDays /></div><div><span>Confirmed</span><strong>{bookings.filter((b) => b.status === 'confirmed').length}</strong></div></article>
          <article className="stat-card"><div className="stat-icon"><Clock3 /></div><div><span>Services</span><strong>{services.filter((s) => s.is_active).length}</strong></div></article>
          <article className="stat-card"><div className="stat-icon"><CalendarDays /></div><div><span>Total</span><strong>{bookings.length}</strong></div></article>
        </div>

        <section className="panel booking-services-panel">
          <div className="panel-header"><h2>Bookable services</h2></div>
          {catalogueServices.length === 0 && <div className="info-banner">Add a service to your catalogue before enabling online bookings. <Link to="/dashboard/services">Go to Services</Link></div>}
          {services.length === 0 ? <div className="empty-inline">No booking services yet.</div> :
            <div className="booking-service-list">{services.map((service) => <article key={service.id}>
              <div><h3>{service.name}</h3><p>{service.description || 'No description'}</p><small>{service.duration_minutes} min · capacity {service.capacity} · every {service.slot_interval_minutes} min</small></div>
              <strong>{service.price ? `₹${service.price}` : 'Custom price'}</strong>
              <button className="icon-button danger" onClick={() => removeService(service)} aria-label={`Delete ${service.name}`}><Trash2 size={16} /></button>
            </article>)}</div>}
        </section>

        <section className="panel booking-table-panel">
          <div className="panel-header"><h2>Bookings</h2></div>
          {bookings.length === 0 ? <div className="empty-inline">No customer bookings yet.</div> :
            <div className="table-panel"><table><thead><tr><th>Customer</th><th>Service</th><th>Date & time</th><th>Status</th><th></th></tr></thead><tbody>{bookings.map((booking) => <tr key={booking.id}>
              <td><strong>{booking.customer_name}</strong><small>{booking.customer_phone}{booking.customer_email ? ` · ${booking.customer_email}` : ''}</small></td>
              <td>{booking.booking_services?.name || 'Service'}</td>
              <td><strong>{new Date(`${booking.booking_date}T00:00:00`).toLocaleDateString()}</strong><small>{booking.start_time.slice(0, 5)} - {booking.end_time.slice(0, 5)}</small></td>
              <td><select value={booking.status} onChange={(e) => updateStatus(booking, e.target.value)}><option value="pending">Pending</option><option value="confirmed">Confirmed</option><option value="completed">Completed</option><option value="cancelled">Cancelled</option><option value="no_show">No show</option></select></td>
              <td>{booking.notes && <small>{booking.notes}</small>}</td>
            </tr>)}</tbody></table></div>}
        </section>
      </>}

      {showService && <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setShowService(false)}>
        <form className="modal form" onSubmit={saveService}>
          <div className="modal-header"><div><span className="eyebrow">New service</span><h2>Add booking service</h2></div><button type="button" className="icon-button" onClick={() => setShowService(false)}>×</button></div>
          <label>Catalogue service<select name="catalog_service_id" required defaultValue=""><option value="" disabled>Choose a service</option>{servicesAvailableForBooking.map((service) => <option key={service.id} value={service.id}>{service.name}</option>)}</select></label>
          <div className="form-grid">
            <label>Duration (minutes)<input name="duration" type="number" min="5" max="1440" defaultValue="30" required /></label>
            <label>Slot interval (minutes)<input name="interval" type="number" min="5" max="1440" defaultValue="30" required /></label>
            <label>Price (₹)<input name="price" type="number" min="0" step="0.01" /></label>
            <label>Capacity<input name="capacity" type="number" min="1" max="500" defaultValue="1" required /></label>
          </div>
          <label className="checkbox"><input type="checkbox" name="active" defaultChecked />Active for booking</label>
          <button className="button primary full">Create service</button>
        </form>
      </div>}

      {showHours && <div className="modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && setShowHours(false)}>
        <form className="modal form availability-modal" onSubmit={saveAvailability}>
          <div className="modal-header"><div><span className="eyebrow">Schedule</span><h2>Weekly availability</h2></div><button type="button" className="icon-button" onClick={() => setShowHours(false)}>×</button></div>
          <p className="muted-copy">Set the hours customers can book. This schedule replaces any existing availability.</p>
          {weekdays.map(([name, weekday]) => {
            const existing = availability.find((row) => row.weekday === weekday);
            return <div className="availability-row" key={weekday}>
              <label className="checkbox"><input type="checkbox" name={`day-${weekday}`} defaultChecked={Boolean(existing)} />{name}</label>
              <input type="time" name={`start-${weekday}`} defaultValue={existing?.start_time?.slice(0, 5) || '09:00'} />
              <span>to</span>
              <input type="time" name={`end-${weekday}`} defaultValue={existing?.end_time?.slice(0, 5) || '18:00'} />
            </div>;
          })}
          <button className="button primary full">Save availability</button>
        </form>
      </div>}
    </>
  );
}
