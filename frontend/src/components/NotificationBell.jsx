import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import api from '../services/api.js';
import { connectSocket } from '../services/socket.js';

const ICONS = {
  appointment_new: 'bi-calendar-plus',
  appointment_booked: 'bi-calendar2-plus',
  appointment_confirmed: 'bi-check-circle',
  appointment_rejected: 'bi-x-circle',
  appointment_completed: 'bi-clipboard2-check',
  appointment_cancelled: 'bi-calendar-x',
  appointment_reminder: 'bi-alarm',
  review_new: 'bi-star',
  prescription_new: 'bi-file-earmark-medical',
  prescription_updated: 'bi-file-earmark-medical',
};

const timeAgo = (ts) => {
  const s = Math.max(0, Math.floor(Date.now() / 1000 - ts));
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return `${Math.floor(s / 86400)} d ago`;
};

// Bell icon with unread count. New notifications arrive live (Socket.IO); a 60-second refresh is the safety net
// if the live connection is temporarily down.
export default function NotificationBell({ role }) {
  const navigate = useNavigate();
  const boxRef = useRef(null);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [open, setOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [failed, setFailed] = useState(false);

  const load = useCallback(async () => {
    try {
      const { data } = await api.get('/notifications?limit=15');
      setItems(data.notifications);
      setUnread(data.unread);
      setFailed(false);
    } catch {
      setFailed(true);
    }
  }, []);

  useEffect(() => {
    load();
    const socket = connectSocket(localStorage.getItem('token'));
    socket.on('notification', (n) => {
      setItems((prev) => [n, ...prev.filter((p) => p.id !== n.id)].slice(0, 15));
      setUnread((u) => u + 1);
      setToast(n);
    });
    const poll = setInterval(load, 60000);
    return () => { socket.disconnect(); clearInterval(poll); };
  }, [load]);

  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 6000);
    return () => clearTimeout(t);
  }, [toast]);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (boxRef.current && !boxRef.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open]);

  const openItem = async (n) => {
    if (!n.is_read) {
      setItems((prev) => prev.map((p) => (p.id === n.id ? { ...p, is_read: 1 } : p)));
      setUnread((u) => Math.max(0, u - 1));
      api.patch(`/notifications/${n.id}/read`).catch(() => load());
    }
    setOpen(false);
    setToast(null);
    navigate(n.type === 'review_new' ? `/${role}/profile` : n.type.startsWith('prescription') ? `/${role}/prescriptions` : `/${role}/appointments`);
  };

  const markAll = async () => {
    setItems((prev) => prev.map((p) => ({ ...p, is_read: 1 })));
    setUnread(0);
    api.patch('/notifications/read-all').catch(() => load());
  };

  return (
    <div className="notif" ref={boxRef}>
      <button type="button" className="notif-btn" aria-label={`Notifications, ${unread} unread`} aria-expanded={open} onClick={() => { setOpen(!open); if (!open) load(); }}>
        <i className="bi bi-bell"></i>
        {unread > 0 && <span className="notif-badge">{unread > 9 ? '9+' : unread}</span>}
      </button>

      {open && (
        <div className="notif-panel" role="dialog" aria-label="Notifications">
          <div className="notif-head">
            <strong>Notifications</strong>
            <button type="button" className="btn btn-link btn-sm p-0" onClick={markAll} disabled={unread === 0}>Mark all as read</button>
          </div>
          <div className="notif-list">
            {failed && <div className="p-3 small text-danger">Could not load notifications. Please try again.</div>}
            {!failed && items.length === 0 && <div className="p-4 text-center text-muted small">You have no notifications yet.</div>}
            {items.map((n) => (
              <button type="button" key={n.id} className={`notif-item ${n.is_read ? '' : 'unread'}`} onClick={() => openItem(n)}>
                <i className={`bi ${ICONS[n.type] || 'bi-bell'}`}></i>
                <span>
                  <span className="d-block fw-semibold">{n.title}</span>
                  <span className="d-block small">{n.message}</span>
                  <span className="d-block small text-muted">{timeAgo(n.ts)}</span>
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {toast && !open && (
        <button type="button" className="notif-toast" onClick={() => openItem(toast)} aria-live="polite">
          <i className={`bi ${ICONS[toast.type] || 'bi-bell'}`}></i>
          <span><strong className="d-block">{toast.title}</strong><span className="small">{toast.message}</span></span>
        </button>
      )}
    </div>
  );
}
