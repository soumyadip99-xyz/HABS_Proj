// Read-only stars for a rating such as 4.5 (rounded to the nearest half star).
export default function StarRating({ value, size = '1rem', label }) {
  const v = Math.round(Number(value) * 2) / 2;
  return (
    <span className="stars" style={{ fontSize: size }} role="img" aria-label={label || `${Number(value).toFixed(1)} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <i key={n} className={`bi ${v >= n ? 'bi-star-fill' : v >= n - 0.5 ? 'bi-star-half' : 'bi-star'}`}></i>
      ))}
    </span>
  );
}
