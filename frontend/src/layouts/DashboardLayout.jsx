import { useState } from 'react';
import { Link, NavLink, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { HOSPITAL } from '../config/hospital.js';
import Avatar from '../components/Avatar.jsx';
import NotificationBell from '../components/NotificationBell.jsx';

const MENUS = {
  patient: [
    { to: '/patient', label: 'Overview', icon: 'bi-grid', end: true },
    { to: '/patient/book', label: 'Book appointment', icon: 'bi-calendar2-plus' },
    { to: '/patient/appointments', label: 'My appointments', icon: 'bi-calendar-check' },
    { to: '/patient/prescriptions', label: 'My prescriptions', icon: 'bi-file-earmark-medical' },
    { to: '/patient/medical-history', label: 'Medical history', icon: 'bi-heart-pulse' },
    { to: '/patient/doctors', label: 'Browse doctors', icon: 'bi-person-vcard' },
    { to: '/patient/profile', label: 'My profile', icon: 'bi-person-circle' },
  ],
  doctor: [
    { to: '/doctor', label: 'Overview', icon: 'bi-grid', end: true },
    { to: '/doctor/appointments', label: 'Appointments', icon: 'bi-calendar-check' },
    { to: '/doctor/schedule', label: 'My schedule', icon: 'bi-calendar-week' },
    { to: '/doctor/profile', label: 'My profile', icon: 'bi-person-badge' },
  ],
  admin: [
    { to: '/admin', label: 'Overview', icon: 'bi-grid', end: true },
    { to: '/admin/appointments', label: 'Appointments', icon: 'bi-calendar-check' },
    { to: '/admin/doctors', label: 'Doctors', icon: 'bi-person-vcard' },
    { to: '/admin/departments', label: 'Departments', icon: 'bi-building' },
    { to: '/admin/patients', label: 'Patients', icon: 'bi-people' },
    { to: '/admin/holidays', label: 'Holidays', icon: 'bi-flag' },
    { to: '/admin/reviews', label: 'Reviews', icon: 'bi-star' },
  ],
};

const ROLE_LABEL = { patient: 'Patient', doctor: 'Doctor', admin: 'Administrator' };

export default function DashboardLayout({ role }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  const handleLogout = () => { logout(); navigate('/'); };

  return (
    <div className="dash">
      <aside className="dash-sidebar">
        <div className="d-flex align-items-center justify-content-between">
          <Link to="/" className="d-flex align-items-center gap-2 text-decoration-none">
            <span className="brand-mark"><i className="bi bi-plus-lg"></i></span>
            <span className="brand-name text-white fs-6">{HOSPITAL.name}</span>
          </Link>
          <button className="btn btn-sm btn-outline-light d-lg-none" onClick={() => setOpen(!open)} aria-label="Toggle menu">
            <i className={`bi ${open ? 'bi-x-lg' : 'bi-list'}`}></i>
          </button>
        </div>
        <div className={`side-links mt-4 ${open ? 'open' : ''}`}>
          <div className="small text-uppercase opacity-50 mb-2 px-2">{ROLE_LABEL[role]} panel</div>
          <nav className="nav flex-column gap-1">
            {MENUS[role].map((m) => (
              <NavLink key={m.to} to={m.to} end={m.end} className="nav-link" onClick={() => setOpen(false)}>
                <i className={`bi ${m.icon}`}></i> {m.label}
              </NavLink>
            ))}
          </nav>
          <hr className="border-secondary" />
          <Link to="/" className="nav-link"><i className="bi bi-house"></i> Hospital website</Link>
          <button className="nav-link btn btn-link w-100 text-start" onClick={handleLogout}>
            <i className="bi bi-box-arrow-right"></i> Logout
          </button>
        </div>
      </aside>
      <div className="dash-main">
        <header className="dash-topbar">
          <div className="fw-semibold">{ROLE_LABEL[role]} dashboard</div>
          <div className="d-flex align-items-center gap-3">
            <NotificationBell role={role} />
            <div className="text-end small">
              <div className="fw-semibold">{user?.name}</div>
              <div className="text-muted">{user?.email}</div>
            </div>
            <Avatar name={user?.name || ''} src={user?.photo_url} size={40} />
          </div>
        </header>
        <div className="dash-content"><Outlet /></div>
      </div>
    </div>
  );
}
