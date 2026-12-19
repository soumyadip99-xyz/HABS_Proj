import { useCallback, useEffect, useState } from 'react';
import api, { errMsg } from '../../services/api.js';
import Modal from '../../components/Modal.jsx';
import ConfirmModal from '../../components/ConfirmModal.jsx';
import Loader from '../../components/Loader.jsx';

const EMPTY = { name: '', description: '', icon: 'bi-hospital', is_active: true };

export default function AdminDepartments() {
  const [list, setList] = useState(null);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(null); // null | 'new' | department
  const [form, setForm] = useState(EMPTY);
  const [formError, setFormError] = useState('');
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    api.get('/admin/departments').then(({ data }) => setList(data.departments)).catch((e) => { setError(errMsg(e)); setList([]); });
  }, []);
  useEffect(() => { load(); }, [load]);

  const openNew = () => { setForm(EMPTY); setFormError(''); setEditing('new'); };
  const openEdit = (d) => { setForm({ name: d.name, description: d.description || '', icon: d.icon, is_active: Boolean(d.is_active) }); setFormError(''); setEditing(d); };

  const save = async (e) => {
    e.preventDefault();
    setFormError('');
    if (form.name.trim().length < 2) { setFormError('Please enter a department name.'); return; }
    setSaving(true);
    try {
      const res = editing === 'new' ? await api.post('/departments', form) : await api.put(`/departments/${editing.id}`, form);
      setMessage(res.data.message);
      setEditing(null);
      load();
    } catch (err) {
      setFormError(errMsg(err));
    } finally {
      setSaving(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError('');
    try {
      const { data } = await api.delete(`/departments/${toDelete.id}`);
      setMessage(data.message);
      load();
    } catch (err) {
      setError(errMsg(err));
    } finally {
      setToDelete(null);
      setBusy(false);
    }
  };

  return (
    <>
      <div className="d-flex flex-wrap justify-content-between align-items-center gap-2 mb-3">
        <h1 className="h3 mb-0">Manage departments</h1>
        <button className="btn btn-primary" onClick={openNew}><i className="bi bi-plus-lg me-1"></i>Add department</button>
      </div>
      {message && <div className="alert alert-success">{message}</div>}
      {error && <div className="alert alert-danger">{error}</div>}
      <div className="panel">
        {!list && <Loader />}
        {list && list.length === 0 && <div className="text-center text-muted py-4">No departments yet.</div>}
        {list && list.length > 0 && (
          <div className="table-responsive">
            <table className="table align-middle">
              <thead><tr><th>Department</th><th>Description</th><th>Doctors</th><th>Status</th><th className="text-end">Actions</th></tr></thead>
              <tbody>
                {list.map((d) => (
                  <tr key={d.id}>
                    <td className="text-nowrap"><span className="dept-icon me-2" style={{ width: 36, height: 36, fontSize: '1.1rem' }}><i className={`bi ${d.icon}`}></i></span><strong>{d.name}</strong></td>
                    <td className="small text-muted" style={{ maxWidth: 360 }}>{d.description}</td>
                    <td>{d.doctor_count}</td>
                    <td>{d.is_active ? <span className="badge bg-success-subtle text-success-emphasis">Active</span> : <span className="badge bg-secondary-subtle text-secondary-emphasis">Inactive</span>}</td>
                    <td className="text-end text-nowrap">
                      <button className="btn btn-light btn-sm me-1" onClick={() => openEdit(d)}>Edit</button>
                      <button className="btn btn-outline-danger btn-sm" onClick={() => setToDelete(d)}>Delete</button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <Modal show={Boolean(editing)} title={editing === 'new' ? 'Add department' : 'Edit department'} onClose={() => !saving && setEditing(null)}>
        <form onSubmit={save} noValidate>
          {formError && <div className="alert alert-danger" role="alert">{formError}</div>}
          <div className="mb-3"><label className="form-label" htmlFor="dp-name">Name</label><input id="dp-name" className="form-control" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
          <div className="mb-3"><label className="form-label" htmlFor="dp-desc">Description</label><textarea id="dp-desc" rows="3" className="form-control" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></div>
          <div className="mb-3">
            <label className="form-label" htmlFor="dp-icon">Icon class</label>
            <div className="input-group">
              <span className="input-group-text"><i className={`bi ${form.icon}`}></i></span>
              <input id="dp-icon" className="form-control" value={form.icon} onChange={(e) => setForm({ ...form, icon: e.target.value })} />
            </div>
            <div className="form-text">Any Bootstrap Icons name, for example bi-heart-pulse or bi-eye.</div>
          </div>
          <div className="form-check mb-3">
            <input id="dp-active" type="checkbox" className="form-check-input" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} />
            <label className="form-check-label" htmlFor="dp-active">Show on the public website</label>
          </div>
          <div className="d-flex justify-content-end gap-2">
            <button type="button" className="btn btn-light" onClick={() => setEditing(null)} disabled={saving}>Cancel</button>
            <button className="btn btn-primary" disabled={saving}>{saving && <span className="spinner-border spinner-border-sm me-2"></span>}Save</button>
          </div>
        </form>
      </Modal>

      <ConfirmModal show={Boolean(toDelete)} variant="danger" title="Delete this department?" confirmText="Delete" busy={busy}
        message={toDelete && `"${toDelete.name}" will be removed permanently. A department that still has doctors cannot be deleted - mark it inactive instead.`}
        onConfirm={remove} onCancel={() => setToDelete(null)} />
    </>
  );
}
