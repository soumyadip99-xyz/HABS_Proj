import { Link } from 'react-router-dom';
import { HOSPITAL } from '../config/hospital.js';

export default function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="row g-4">
          <div className="col-lg-4">
            <div className="d-flex align-items-center gap-2 mb-3">
              <span className="brand-mark"><i className="bi bi-plus-lg"></i></span>
              <span className="brand-name text-white">{HOSPITAL.name}</span>
            </div>
            <p className="small">{HOSPITAL.tagline}. Book trusted doctors online and manage every appointment in one place.</p>
          </div>
          <div className="col-6 col-lg-2">
            <h6>Explore</h6>
            <ul className="list-unstyled small mb-0">
              <li className="mb-1"><Link to="/about">About us</Link></li>
              <li className="mb-1"><Link to="/services">Our services</Link></li>
              <li className="mb-1"><Link to="/doctors">Our doctors</Link></li>
              <li className="mb-1"><Link to="/contact">Contact us</Link></li>
            </ul>
          </div>
          <div className="col-6 col-lg-2">
            <h6>Patients</h6>
            <ul className="list-unstyled small mb-0">
              <li className="mb-1"><Link to="/patient/book">Book appointment</Link></li>
              <li className="mb-1"><Link to="/login">Login</Link></li>
              <li className="mb-1"><Link to="/register">Register</Link></li>
            </ul>
          </div>
          <div className="col-lg-4">
            <h6>Contact</h6>
            <ul className="list-unstyled small mb-0">
              <li className="mb-1"><i className="bi bi-geo-alt me-2"></i>{HOSPITAL.address}</li>
              <li className="mb-1"><i className="bi bi-telephone me-2"></i>{HOSPITAL.phone}</li>
              <li className="mb-1"><i className="bi bi-envelope me-2"></i>{HOSPITAL.email}</li>
            </ul>
          </div>
        </div>
        <hr className="border-secondary my-4" />
        <div className="small">&copy; {new Date().getFullYear()} {HOSPITAL.name}. College project - for demonstration only.</div>
      </div>
    </footer>
  );
}
