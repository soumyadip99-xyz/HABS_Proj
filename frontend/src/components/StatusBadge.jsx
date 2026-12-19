const STYLES = {
  Pending: 'bg-warning-subtle text-warning-emphasis',
  Confirmed: 'bg-success-subtle text-success-emphasis',
  Rejected: 'bg-danger-subtle text-danger-emphasis',
  Cancelled: 'bg-secondary-subtle text-secondary-emphasis',
  Completed: 'bg-primary-subtle text-primary-emphasis',
};

export default function StatusBadge({ status }) {
  return <span className={`badge rounded-pill px-3 py-2 ${STYLES[status] || 'bg-light text-dark'}`}>{status}</span>;
}
