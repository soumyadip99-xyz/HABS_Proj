import { Link } from 'react-router-dom';
import { HOSPITAL } from '../../config/hospital.js';

const REASONS = [
  ['bi-person-heart', 'Patient-first care', 'Doctors take time to listen and explain your treatment clearly.'],
  ['bi-cpu', 'Modern diagnostics', 'In-house laboratory, imaging and ECG services for faster answers.'],
  ['bi-calendar2-check', 'Short waiting times', 'Online slot booking means you arrive at your time, not in a queue.'],
  ['bi-currency-rupee', 'Transparent fees', 'Consultation fees are shown on each doctor profile before you book.'],
];

export default function About() {
  return (
    <>
      <div className="page-head">
        <div className="container">
          <h1 className="mb-1">About us</h1>
          <p className="section-lead mb-0">Learn who we are and what we stand for.</p>
        </div>
      </div>

      <section className="section">
        <div className="container">
          <div className="row g-5">
            <div className="col-lg-6">
              <h2 className="section-title">Who we are</h2>
              <p>
                {HOSPITAL.name} is a multi-speciality hospital serving families across Kolkata. We combine experienced
                doctors, caring nurses and modern equipment to deliver treatment that is safe, affordable and easy to access.
              </p>
              <p>
                Our online appointment system lets patients choose a doctor, see real availability and confirm a visit
                without standing in line.
              </p>
            </div>
            <div className="col-lg-6">
              <h2 className="section-title">Our history</h2>
              <p>
                The hospital started in 2005 as a small 30-bed clinic with four departments. Over the years it grew into
                a full hospital with eight specialities, a 24-hour emergency unit and a team of more than fifty
                consultants. In 2024 we introduced online booking so that every patient can plan their visit.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="section bg-mist">
        <div className="container">
          <div className="row g-4">
            <div className="col-md-6">
              <div className="info-card h-100">
                <h3 className="h4">Our mission</h3>
                <p className="mb-0">To provide compassionate, high-quality healthcare that every family in our community can reach, with respect for each patient's time, dignity and privacy.</p>
              </div>
            </div>
            <div className="col-md-6">
              <div className="info-card h-100">
                <h3 className="h4">Our vision</h3>
                <p className="mb-0">To be the most trusted neighbourhood hospital, known for clinical excellence, honest communication and technology that makes care simpler.</p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="container">
          <h2 className="section-title mb-4">Why patients choose us</h2>
          <div className="row g-3">
            {REASONS.map(([icon, title, text]) => (
              <div className="col-sm-6 col-lg-3" key={title}>
                <div className="highlight">
                  <i className={`bi ${icon}`}></i>
                  <h5 className="mt-2 mb-1">{title}</h5>
                  <p className="text-muted small mb-0">{text}</p>
                </div>
              </div>
            ))}
          </div>
          <div className="mt-4">
            <Link to="/patient/book" className="btn btn-primary btn-lg">Book an appointment</Link>
          </div>
        </div>
      </section>
    </>
  );
}
