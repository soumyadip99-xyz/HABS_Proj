// Page numbers with "..." for long lists. Keyboard and screen-reader friendly.
export default function Pagination({ page, pages, onChange }) {
  if (pages <= 1) return null;
  const shown = [...new Set([1, pages, page - 1, page, page + 1].filter((n) => n >= 1 && n <= pages))].sort((a, b) => a - b);
  const items = [];
  shown.forEach((n, i) => {
    if (i > 0 && n - shown[i - 1] > 1) items.push({ gap: true, key: `gap-${n}` });
    items.push({ n, key: n });
  });
  return (
    <nav aria-label="Pages" className="mt-4">
      <ul className="pagination justify-content-center flex-wrap mb-0">
        <li className={`page-item ${page === 1 ? 'disabled' : ''}`}>
          <button className="page-link" onClick={() => onChange(page - 1)} disabled={page === 1} aria-label="Previous page">&laquo;</button>
        </li>
        {items.map((it) => (it.gap
          ? <li className="page-item disabled" key={it.key}><span className="page-link">&hellip;</span></li>
          : (
            <li className={`page-item ${it.n === page ? 'active' : ''}`} key={it.key}>
              <button className="page-link" onClick={() => onChange(it.n)} aria-current={it.n === page ? 'page' : undefined} aria-label={`Page ${it.n}`}>{it.n}</button>
            </li>
          )))}
        <li className={`page-item ${page === pages ? 'disabled' : ''}`}>
          <button className="page-link" onClick={() => onChange(page + 1)} disabled={page === pages} aria-label="Next page">&raquo;</button>
        </li>
      </ul>
    </nav>
  );
}
