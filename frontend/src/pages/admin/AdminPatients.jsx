import { useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';
import { ageFrom, formatDate } from '../../utils/format.js';

export default function AdminPatients() {
  const [list, setList] = useState(null);
  const [search, setSearch] = useState('');
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/patients').then(({ data }) => setList(data.patients)).catch((e) => { setError(errMsg(e)); setList([]); });
  }, []);

  const shown = (list || []).filter((p) => `${p.name} ${p.email} ${p.phone || ''}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <>
      <h1 className="h3 mb-3">Registered patients</h1>
      {error && <div className="alert alert-danger">{error}</div>}
      <input className="form-control mb-3" style={{ maxWidth: 360 }} placeholder="Search by name, email or phone" value={search} onChange={(e) => setSearch(e.target.value)} aria-label="Search patients" />
      <div className="panel">
        {!list && <Loader />}
        {list && shown.length === 0 && <div className="text-center text-muted py-4">No patients found.</div>}
        {list && shown.length > 0 && (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead><tr><th>#</th><th>Patient</th><th>Phone</th><th>Age</th><th>Gender</th><th>Appointments</th><th>Registered</th></tr></thead>
              <tbody>
                {shown.map((p) => (
                  <tr key={p.id}>
                    <td>{p.id}</td>
                    <td><div className="fw-semibold">{p.name}</div><div className="small text-muted">{p.email}</div></td>
                    <td>{p.phone || '-'}</td>
                    <td>{ageFrom(p.date_of_birth) ?? '-'}</td>
                    <td>{p.gender || '-'}</td>
                    <td>{p.appointment_count}</td>
                    <td>{formatDate(p.created_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </>
  );
}
