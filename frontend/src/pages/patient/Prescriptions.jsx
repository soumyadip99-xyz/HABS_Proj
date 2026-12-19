import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';
import { formatDate } from '../../utils/format.js';
import { downloadFile } from '../../utils/download.js';

export default function Prescriptions() {
  const [list, setList] = useState(null);
  const [error, setError] = useState('');
  const pdf = async (rx) => {
    setError('');
    try { await downloadFile(`/medical/prescriptions/${rx.id}/pdf`, `prescription-${rx.id}.pdf`); } catch (err) { setError(errMsg(err)); }
  };

  useEffect(() => {
    api.get('/medical/prescriptions/my').then(({ data }) => setList(data.prescriptions)).catch((e) => { setError(errMsg(e)); setList([]); });
  }, []);

  return (
    <>
      <h1 className="h3 mb-3">My prescriptions</h1>
      {error && <div className="alert alert-danger">{error}</div>}
      {!list && <Loader />}
      {list && list.length === 0 && !error && <div className="panel text-center text-muted py-5">No prescriptions yet. After a visit, your doctor's prescription will appear here.</div>}
      <div className="row g-3">
        {list && list.map((rx) => (
          <div className="col-md-6" key={rx.id}>
            <div className="panel h-100">
              <div className="d-flex justify-content-between">
                <div className="fw-semibold">{rx.doctor_name}</div>
                <div className="small text-muted">{formatDate(rx.appointment_date)}</div>
              </div>
              <div className="small text-muted mb-2">{rx.department_name}</div>
              <div className="mb-2"><span className="text-muted small">Diagnosis:</span> {rx.diagnosis}</div>
              <div className="small mb-3">{rx.items.length} medicine{rx.items.length === 1 ? '' : 's'}: {rx.items.map((m) => m.medicine_name).join(', ')}</div>
              <Link to={`/patient/prescriptions/${rx.id}`} className="btn btn-outline-primary btn-sm me-2">View / print</Link>
              <button className="btn btn-outline-secondary btn-sm" onClick={() => pdf(rx)}><i className="bi bi-file-earmark-pdf me-1"></i>Download PDF</button>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
