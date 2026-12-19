import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';

export default function Services() {
  const [departments, setDepartments] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/departments').then(({ data }) => setDepartments(data.departments)).catch((e) => setError(errMsg(e)));
  }, []);

  return (
    <>
      <div className="page-head">
        <div className="container">
          <h1 className="mb-1">Our services</h1>
          <p className="section-lead mb-0">Departments and specialist services available at the hospital.</p>
        </div>
      </div>
      <section className="section">
        <div className="container">
          {error && <div className="alert alert-danger">{error}</div>}
          {!departments && !error && <Loader />}
          <div className="row g-4">
            {departments?.map((d) => (
              <div className="col-md-6 col-lg-4" key={d.id}>
                <div className="dept-card d-flex flex-column">
                  <span className="dept-icon mb-3"><i className={`bi ${d.icon}`}></i></span>
                  <h4>{d.name}</h4>
                  <p className="text-muted">{d.description}</p>
                  <Link to={`/doctors?department=${d.id}`} className="mt-auto fw-semibold">
                    {d.doctor_count} {d.doctor_count === 1 ? 'doctor' : 'doctors'} - view <i className="bi bi-arrow-right"></i>
                  </Link>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>
    </>
  );
}
