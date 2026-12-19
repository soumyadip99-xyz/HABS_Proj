export default function Loader({ text = 'Loading...' }) {
  return (
    <div className="text-center py-5" role="status">
      <div className="spinner-border text-primary" aria-hidden="true"></div>
      <div className="text-muted mt-2 small">{text}</div>
    </div>
  );
}
