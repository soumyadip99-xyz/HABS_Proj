import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api from '../../services/api.js';
import DoctorCard from '../../components/DoctorCard.jsx';
import Loader from '../../components/Loader.jsx';
import { HOSPITAL } from '../../config/hospital.js';

function HeroArt() {
  return (
    <svg viewBox="0 0 480 340" role="img" aria-label="Illustration of a hospital building with a heartbeat line">
      <rect width="480" height="340" rx="18" fill="#eaf4fb" />
      <circle cx="400" cy="60" r="34" fill="#fff" opacity="0.9" />
      <rect x="120" y="90" width="240" height="190" rx="10" fill="#fff" stroke="#b9d3ea" strokeWidth="2" />
      <rect x="120" y="90" width="240" height="34" rx="10" fill="#1a6bb8" />
      <path d="M236 99h8v6h6v8h-6v6h-8v-6h-6v-8h6z" fill="#fff" />
      <g fill="#d4e7f7">
        <rect x="144" y="146" width="40" height="34" rx="4" /><rect x="220" y="146" width="40" height="34" rx="4" /><rect x="296" y="146" width="40" height="34" rx="4" />
        <rect x="144" y="196" width="40" height="34" rx="4" /><rect x="296" y="196" width="40" height="34" rx="4" />
      </g>
      <rect x="216" y="204" width="48" height="76" rx="6" fill="#1a6bb8" />
      <rect x="60" y="280" width="360" height="8" rx="4" fill="#b9d3ea" />
      <polyline points="30,318 120,318 140,298 160,330 184,286 206,318 450,318" fill="none" stroke="#1e9e92" strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

const HIGHLIGHTS = [
  { icon: 'bi-clock-history', title: '24/7 emergency care', text: 'Trauma and emergency doctors are available round the clock.' },
  { icon: 'bi-award', title: 'Experienced specialists', text: 'Qualified consultants across eight departments.' },
  { icon: 'bi-calendar2-check', title: 'Easy online booking', text: 'Pick a doctor, date and time slot in a few clicks.' },
  { icon: 'bi-shield-check', title: 'Safe and hygienic', text: 'Strict infection-control and patient-safety standards.' },
];

export default function Home() {
  const [departments, setDepartments] = useState(null);
  const [doctors, setDoctors] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    Promise.all([api.get('/departments'), api.get('/doctors', { params: { limit: 3 } })])
      .then(([d, doc]) => { setDepartments(d.data.departments); setDoctors(doc.data.doctors); })
      .catch(() => setError('Could not load departments and doctors. Please make sure the backend is running.'));
  }, []);

  return (
    <>
      <section className="hero">
        <div className="container">
          <div className="row align-items-center g-5">
            <div className="col-lg-6">
              <p className="text-primary fw-semibold mb-2">Welcome to {HOSPITAL.name}</p>
              <h1 className="mb-3">Expert care, booked in a few clicks</h1>
              <p className="hero-lead mb-4">
                {HOSPITAL.name} brings experienced doctors, modern diagnostics and friendly staff under one roof.
                Choose your doctor, pick a time that suits you and walk in without the waiting.
              </p>
              <div className="d-flex flex-wrap gap-2">
                <Link to="/patient/book" className="btn btn-primary btn-lg"><i className="bi bi-calendar2-plus me-2"></i>Book Appointment</Link>
                <Link to="/doctors" className="btn btn-outline-primary btn-lg">Explore Doctors</Link>
              </div>
            </div>
            <div className="col-lg-6">
              <div className="hero-art"><HeroArt /></div>
            </div>
          </div>
        </div>
      </section>

      <section className="section pt-4">
        <div className="container">
          <div className="row g-3">
            {HIGHLIGHTS.map((h) => (
              <div className="col-sm-6 col-lg-3" key={h.title}>
                <div className="highlight">
                  <i className={`bi ${h.icon}`}></i>
                  <h5 className="mt-2 mb-1">{h.title}</h5>
                  <p className="text-muted small mb-0">{h.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section bg-mist">
        <div className="container">
          <div className="d-flex flex-wrap justify-content-between align-items-end mb-4 gap-2">
            <div>
              <h2 className="section-title mb-1">Our medical departments</h2>
              <p className="section-lead mb-0">Specialist care for every member of your family.</p>
            </div>
            <Link to="/services" className="btn btn-outline-primary">View all services</Link>
          </div>
          {error && <div className="alert alert-danger">{error}</div>}
          {!departments && !error && <Loader />}
          <div className="row g-3">
            {departments?.map((d) => (
              <div className="col-sm-6 col-lg-3" key={d.id}>
                <Link to={`/doctors?department=${d.id}`} className="dept-card d-block text-reset">
                  <span className="dept-icon mb-3"><i className={`bi ${d.icon}`}></i></span>
                  <h5 className="mb-1">{d.name}</h5>
                  <p className="text-muted small mb-0">{d.doctor_count} {d.doctor_count === 1 ? 'doctor' : 'doctors'}</p>
                </Link>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <div className="d-flex flex-wrap justify-content-between align-items-end mb-4 gap-2">
            <div>
              <h2 className="section-title mb-1">Featured doctors</h2>
              <p className="section-lead mb-0">Meet some of the specialists our patients trust most.</p>
            </div>
            <Link to="/doctors" className="btn btn-outline-primary">See all doctors</Link>
          </div>
          {!doctors && !error && <Loader />}
          <div className="row g-4">
            {doctors?.map((d) => (
              <div className="col-md-6 col-lg-4" key={d.id}><DoctorCard doctor={d} /></div>
            ))}
          </div>
        </div>
      </section>

      <section className="section bg-sky">
        <div className="container">
          <div className="row g-4 align-items-center">
            <div className="col-lg-5">
              <h2 className="section-title">Visit or call us</h2>
              <p className="section-lead">Our front desk is happy to help with appointments, reports and directions.</p>
            </div>
            <div className="col-lg-7">
              <div className="row g-3">
                <div className="col-sm-6"><div className="info-card h-100"><i className="bi bi-geo-alt text-primary fs-4"></i><div className="fw-semibold mt-1">Address</div><div className="small text-muted">{HOSPITAL.address}</div></div></div>
                <div className="col-sm-6"><div className="info-card h-100"><i className="bi bi-telephone text-primary fs-4"></i><div className="fw-semibold mt-1">Phone</div><div className="small text-muted">{HOSPITAL.phone}<br />Emergency: {HOSPITAL.emergency}</div></div></div>
                <div className="col-sm-6"><div className="info-card h-100"><i className="bi bi-envelope text-primary fs-4"></i><div className="fw-semibold mt-1">Email</div><div className="small text-muted">{HOSPITAL.email}</div></div></div>
                <div className="col-sm-6"><div className="info-card h-100"><i className="bi bi-clock text-primary fs-4"></i><div className="fw-semibold mt-1">OPD hours</div><div className="small text-muted">Mon - Fri: 9 AM - 6 PM<br />Sat: 9 AM - 2 PM</div></div></div>
              </div>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
