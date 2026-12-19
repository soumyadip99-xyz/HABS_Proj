export default function StatCard({ icon, label, value, tone = '' }) {
  return (
    <div className="stat-card">
      <div className={`stat-icon ${tone ? `tone-${tone}` : ''}`}><i className={`bi ${icon}`}></i></div>
      <div>
        <div className="stat-value">{value ?? '-'}</div>
        <div className="text-muted small">{label}</div>
      </div>
    </div>
  );
}
