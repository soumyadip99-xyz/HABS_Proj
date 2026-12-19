import { HOSPITAL } from '../config/hospital.js';
import { ageFrom, formatDate, formatTime } from '../utils/format.js';

// Read-only, print-friendly prescription. Used on the patient's prescription page.
export default function PrescriptionSheet({ rx }) {
  const age = ageFrom(rx.patient_dob);
  return (
    <div className="rx-sheet">
      <div className="rx-head">
        <div>
          <div className="rx-hospital">{HOSPITAL.name}</div>
          <div className="small text-muted">{HOSPITAL.tagline}</div>
        </div>
        <div className="text-end small">
          <div><strong>Prescription #{rx.id}</strong></div>
          <div>Visit: {formatDate(rx.appointment_date)}, {formatTime(rx.appointment_time)}</div>
        </div>
      </div>

      <div className="row g-3 my-1">
        <div className="col-sm-6">
          <div className="text-muted small">Patient</div>
          <div className="fw-semibold">{rx.patient_name}</div>
          <div className="small">{[age != null && `${age} yrs`, rx.patient_gender, rx.patient_blood_group && `Blood group ${rx.patient_blood_group}`].filter(Boolean).join(' · ') || '-'}</div>
        </div>
        <div className="col-sm-6">
          <div className="text-muted small">Doctor</div>
          <div className="fw-semibold">{rx.doctor_name}</div>
          <div className="small">{[rx.specialization, rx.qualification].filter(Boolean).join(' · ')}</div>
        </div>
      </div>

      <h6 className="mt-3">Diagnosis</h6>
      <p className="mb-3" style={{ whiteSpace: 'pre-wrap' }}>{rx.diagnosis}</p>

      <h6>Medicines</h6>
      <div className="table-responsive">
        <table className="table table-sm align-middle">
          <thead><tr><th>#</th><th>Medicine</th><th>Dosage</th><th>How often</th><th>Duration</th><th>Instructions</th></tr></thead>
          <tbody>
            {rx.items.map((m, i) => (
              <tr key={i}>
                <td>{i + 1}</td>
                <td className="fw-semibold">{m.medicine_name}</td>
                <td>{m.dosage}</td>
                <td>{m.frequency}</td>
                <td>{m.duration}</td>
                <td className="small">{m.instructions || '-'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {rx.advice && (<><h6 className="mt-3">Advice</h6><p style={{ whiteSpace: 'pre-wrap' }}>{rx.advice}</p></>)}
      {rx.follow_up_date && <p className="mb-0"><strong>Follow-up:</strong> {formatDate(rx.follow_up_date)}</p>}

      <div className="rx-foot small text-muted">
        This prescription was issued electronically by {HOSPITAL.name}. Follow your doctor's instructions and ask a pharmacist or doctor if you are unsure.
      </div>
    </div>
  );
}
