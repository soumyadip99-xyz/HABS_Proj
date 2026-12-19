import { useState } from 'react';
import DoctorAppointmentList from '../../components/DoctorAppointmentList.jsx';

const TABS = [
  ['pending', 'Pending requests', 'No pending requests.'],
  ['today', 'Today', 'No appointments for today.'],
  ['upcoming', 'Upcoming', 'No upcoming appointments.'],
  ['history', 'History', 'No past appointments yet.'],
  ['all', 'All', 'No appointments yet.'],
];

export default function DoctorAppointments() {
  const [scope, setScope] = useState('pending');
  const current = TABS.find((t) => t[0] === scope);
  return (
    <>
      <h1 className="h3 mb-3">Appointments</h1>
      <ul className="nav nav-pills mb-3 flex-wrap">
        {TABS.map(([key, label]) => (
          <li className="nav-item" key={key}><button className={`nav-link ${scope === key ? 'active' : ''}`} onClick={() => setScope(key)}>{label}</button></li>
        ))}
      </ul>
      <DoctorAppointmentList key={scope} scope={scope} emptyText={current[2]} />
    </>
  );
}
