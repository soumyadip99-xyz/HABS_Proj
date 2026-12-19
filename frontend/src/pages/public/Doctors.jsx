import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import api, { errMsg } from '../../services/api.js';
import DoctorCard from '../../components/DoctorCard.jsx';
import Pagination from '../../components/Pagination.jsx';
import Loader from '../../components/Loader.jsx';
import { todayISO } from '../../utils/format.js';

const SORTS = [
  ['relevance', 'Best match'], ['soonest', 'Available soonest'], ['rating', 'Highest rated'],
  ['experience', 'Most experienced'], ['fee_low', 'Fee: low to high'], ['fee_high', 'Fee: high to low'], ['name', 'Name A to Z'],
];
const FILTERS = ['search', 'department', 'specialization', 'available_on', 'min_rating', 'max_fee', 'min_experience'];
const PAGE_SIZE = 9;

// Used both on the public website and inside the patient dashboard (embedded).
// Every filter lives in the web address (?search=...&sort=...), so results can be bookmarked or shared and the Back button works.
export default function Doctors({ embedded = false }) {
  const [params, setParams] = useSearchParams();
  const paramsRef = useRef(params);
  paramsRef.current = params;
  const pushedSearch = useRef(params.get('search') || ''); // the search text we last put into the address
  const get = (k) => params.get(k) || '';
  const page = Math.max(parseInt(get('page'), 10) || 1, 1);
  const sort = get('sort') || 'relevance';

  const [searchText, setSearchText] = useState(get('search'));
  const [options, setOptions] = useState({ departments: [], specializations: [], fee: { min: 0, max: 0 } });
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showMore, setShowMore] = useState(false);

  const update = (changes, { keepPage = false, replace = true } = {}) => {
    const next = new URLSearchParams(paramsRef.current);
    Object.entries(changes).forEach(([k, v]) => { if (v === '' || v === null || v === undefined) next.delete(k); else next.set(k, v); });
    if (!keepPage) next.delete('page');
    setParams(next, { replace });
  };

  useEffect(() => { api.get('/doctors/filters').then(({ data }) => setOptions(data)).catch(() => {}); }, []);

  // typing: wait a moment before searching, so the server is not called on every key press
  useEffect(() => {
    const t = setTimeout(() => {
      const t2 = searchText.trim();
      if (t2 !== (paramsRef.current.get('search') || '')) { pushedSearch.current = t2; update({ search: t2 }); }
    }, 350);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchText]);
  // the address changed from elsewhere (Clear all, Back button): keep the box in sync
  useEffect(() => {
    const fromUrl = params.get('search') || '';
    if (fromUrl !== pushedSearch.current) { pushedSearch.current = fromUrl; setSearchText(fromUrl); }
  }, [params]);

  const qs = params.toString();
  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');
    const apiParams = { page, limit: PAGE_SIZE, sort };
    FILTERS.forEach((k) => { const val = paramsRef.current.get(k); if (val) apiParams[k === 'department' ? 'department_id' : k] = val; });
    api.get('/doctors', { params: apiParams })
      .then(({ data }) => { if (!cancelled) setResult(data); })
      .catch((e) => { if (!cancelled) { setError(errMsg(e)); setResult({ doctors: [], pagination: { page: 1, limit: PAGE_SIZE, total: 0, pages: 1 } }); } })
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qs]);

  // landed on a page number that no longer exists (filters got stricter): go back to page 1
  useEffect(() => {
    if (result && result.doctors.length === 0 && result.pagination.total > 0 && page > 1) update({ page: '' });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result]);

  const activeFilters = FILTERS.filter((k) => get(k) && k !== 'search').length;
  const anything = activeFilters > 0 || get('search') || sort !== 'relevance';
  const clearAll = () => { setSearchText(''); setParams({}, { replace: true }); };

  const feeChoices = [300, 500, 800, 1000, 1500, 2000, 3000].filter((f) => options.fee.max === 0 || f < options.fee.max * 1.5);
  const p = result?.pagination;
  const from = p && p.total ? (p.page - 1) * p.limit + 1 : 0;
  const to = p ? Math.min(p.page * p.limit, p.total) : 0;

  // a plain function (not a component) so the drop-downs are not rebuilt on every render
  const selectField = (label, value, onChange, children) => (
    <div className="col-6 col-md-4 col-lg-3">
      <label className="form-label small text-muted mb-1">{label}</label>
      <select className="form-select form-select-sm" value={value} onChange={(e) => onChange(e.target.value)}>{children}</select>
    </div>
  );

  return (
    <>
      {!embedded && (
        <div className="page-head">
          <div className="container">
            <h1 className="mb-1">Our doctors</h1>
            <p className="section-lead mb-0">Search by name or speciality, filter by fee and rating, and see who can see you soonest. No login needed - you only sign in when you book.</p>
          </div>
        </div>
      )}
      <section className={embedded ? '' : 'section'}>
        <div className={embedded ? '' : 'container'}>
          {embedded && <h2 className="h3 mb-3">Browse doctors</h2>}

          <div className="filter-bar mb-3">
            <div className="row g-2 align-items-end">
              <div className="col-md-5">
                <div className="input-group">
                  <span className="input-group-text bg-white"><i className="bi bi-search"></i></span>
                  <input className="form-control" placeholder="Name, speciality or department" value={searchText} onChange={(e) => setSearchText(e.target.value)} aria-label="Search doctors" maxLength={100} />
                </div>
              </div>
              <div className="col-6 col-md-3">
                <select className="form-select" value={get('department')} onChange={(e) => update({ department: e.target.value })} aria-label="Department">
                  <option value="">All departments</option>
                  {options.departments.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
                </select>
              </div>
              <div className="col-6 col-md-2">
                <select className="form-select" value={sort} onChange={(e) => update({ sort: e.target.value === 'relevance' ? '' : e.target.value })} aria-label="Sort by">
                  {SORTS.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
                </select>
              </div>
              <div className="col-md-2 d-grid">
                <button className="btn btn-outline-primary" onClick={() => setShowMore(!showMore)} aria-expanded={showMore}>
                  <i className="bi bi-sliders me-1"></i>Filters{activeFilters > 0 && <span className="badge text-bg-primary ms-1">{activeFilters}</span>}
                </button>
              </div>
            </div>

            {showMore && (
              <div className="row g-2 mt-1">
                {selectField("Speciality", get('specialization'), (v) => update({ specialization: v }), (<>
                  <option value="">Any</option>
                  {options.specializations.map((s) => <option key={s} value={s}>{s}</option>)}
                </>))}
                {selectField("Maximum fee", get('max_fee'), (v) => update({ max_fee: v }), (<>
                  <option value="">Any fee</option>
                  {feeChoices.map((f) => <option key={f} value={f}>Up to {'\u20B9'}{f.toLocaleString('en-IN')}</option>)}
                </>))}
                {selectField("Minimum rating", get('min_rating'), (v) => update({ min_rating: v }), (<>
                  <option value="">Any rating</option>
                  <option value="4.5">4.5 stars and up</option>
                  <option value="4">4 stars and up</option>
                  <option value="3">3 stars and up</option>
                </>))}
                {selectField("Experience", get('min_experience'), (v) => update({ min_experience: v }), (<>
                  <option value="">Any</option>
                  {[5, 10, 15, 20].map((y) => <option key={y} value={y}>{y}+ years</option>)}
                </>))}
                <div className="col-6 col-md-4 col-lg-3">
                  <label className="form-label small text-muted mb-1" htmlFor="f-date">Has a free slot on</label>
                  <input id="f-date" type="date" className="form-control form-control-sm" min={todayISO()} value={get('available_on')} onChange={(e) => update({ available_on: e.target.value })} />
                </div>
              </div>
            )}
            {anything && <div className="mt-2"><button className="btn btn-link btn-sm p-0" onClick={clearAll}><i className="bi bi-x-circle me-1"></i>Clear all filters</button></div>}
          </div>

          {error && <div className="alert alert-danger">{error}</div>}
          {!result && <Loader />}
          {result && (
            <>
              <div className="small text-muted mb-2" aria-live="polite">
                {p.total === 0 ? 'No doctors found' : `Showing ${from}-${to} of ${p.total} doctor${p.total === 1 ? '' : 's'}`}
              </div>
              {result.doctors.length === 0 && !error && (
                <div className="text-center text-muted py-5">
                  <i className="bi bi-search fs-1"></i>
                  <p className="mt-2 mb-1">No doctors match these filters.</p>
                  {anything && <button className="btn btn-outline-primary btn-sm" onClick={clearAll}>Clear all filters</button>}
                </div>
              )}
              <div className="row g-4" style={{ opacity: loading ? 0.5 : 1, transition: 'opacity .15s' }}>
                {result.doctors.map((d) => (
                  <div className="col-sm-6 col-lg-4" key={d.id}><DoctorCard doctor={d} embedded={embedded} /></div>
                ))}
              </div>
              <Pagination page={p.page} pages={p.pages} onChange={(n) => { update({ page: n === 1 ? '' : n }, { keepPage: true, replace: false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
            </>
          )}
        </div>
      </section>
    </>
  );
}
