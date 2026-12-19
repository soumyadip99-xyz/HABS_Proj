import { useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth, homeFor } from '../context/AuthContext.jsx';
import { HOSPITAL } from '../config/hospital.js';

export default function Navbar() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);

  const handleLogout = () => { logout(); close(); navigate('/'); };

  return (
    <>
      <div className="topbar py-1 d-none d-md-block">
        <div className="container d-flex justify-content-between">
          <span><i className="bi bi-telephone me-1"></i> Emergency: <a href={`tel:${HOSPITAL.emergency}`}>{HOSPITAL.emergency}</a></span>
          <span><i className="bi bi-clock me-1"></i> OPD: Mon - Sat, 9 AM - 6 PM</span>
        </div>
      </div>
      <nav className="site-nav navbar navbar-expand-lg">
        <div className="container">
          <Link to="/" className="navbar-brand d-flex align-items-center gap-2" onClick={close}>
            <span className="brand-mark"><i className="bi bi-plus-lg"></i></span>
            <span className="brand-name">{HOSPITAL.name}</span>
          </Link>
          <button className="navbar-toggler" type="button" aria-label="Toggle navigation" aria-expanded={open} onClick={() => setOpen(!open)}>
            <span className="navbar-toggler-icon"></span>
          </button>
          <div className={`collapse navbar-collapse ${open ? 'show' : ''}`}>
            <ul className="navbar-nav ms-auto align-items-lg-center gap-lg-1">
              <li className="nav-item"><NavLink end to="/" className="nav-link" onClick={close}>Home</NavLink></li>
              <li className="nav-item"><NavLink to="/about" className="nav-link" onClick={close}>About Us</NavLink></li>
              <li className="nav-item"><NavLink to="/services" className="nav-link" onClick={close}>Our Services</NavLink></li>
              <li className="nav-item"><NavLink to="/doctors" className="nav-link" onClick={close}>Our Doctors</NavLink></li>
              <li className="nav-item"><NavLink to="/contact" className="nav-link" onClick={close}>Contact Us</NavLink></li>
              {user ? (
                <>
                  <li className="nav-item"><NavLink to={homeFor(user.role)} className="nav-link" onClick={close}>My Dashboard</NavLink></li>
                  <li className="nav-item"><button className="nav-link btn btn-link" onClick={handleLogout}>Logout</button></li>
                </>
              ) : (
                <>
                  <li className="nav-item"><NavLink to="/login" className="nav-link" onClick={close}>Login</NavLink></li>
                  <li className="nav-item"><NavLink to="/register" className="nav-link" onClick={close}>Register</NavLink></li>
                </>
              )}
              <li className="nav-item ms-lg-2 mt-2 mt-lg-0">
                <Link to="/patient/book" className="btn btn-primary" onClick={close}>
                  <i className="bi bi-calendar2-plus me-1"></i> Book Appointment
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </nav>
    </>
  );
}
