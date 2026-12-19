import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import Loader from '../../components/Loader.jsx';
import PrescriptionSheet from '../../components/PrescriptionSheet.jsx';
import { downloadFile } from '../../utils/download.js';

export default function PrescriptionDetail() {
  const { id } = useParams();
  const [rx, setRx] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/medical/prescriptions/${id}`).then(({ data }) => setRx(data.prescription)).catch((e) => setError(errMsg(e)));
  }, [id]);

  return (
    <>
      <div className="d-flex justify-content-between align-items-center mb-3 no-print">
        <Link to="/patient/prescriptions" className="btn btn-light btn-sm"><i className="bi bi-arrow-left me-1"></i>All prescriptions</Link>
        {rx && (
          <div className="d-flex gap-2">
            <button className="btn btn-outline-secondary btn-sm" onClick={() => downloadFile(`/medical/prescriptions/${rx.id}/pdf`, `prescription-${rx.id}.pdf`).catch((e) => setError(errMsg(e)))}><i className="bi bi-file-earmark-pdf me-1"></i>Download PDF</button>
            <button className="btn btn-primary btn-sm" onClick={() => window.print()}><i className="bi bi-printer me-1"></i>Print</button>
          </div>
        )}
      </div>
      {error && <div className="alert alert-danger">{error}</div>}
      {!rx && !error && <Loader />}
      {rx && <PrescriptionSheet rx={rx} />}
    </>
  );
}
