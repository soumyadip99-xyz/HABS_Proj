import { useEffect, useRef, useState } from 'react';
import api, { errMsg } from '../services/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import Avatar from './Avatar.jsx';
import ConfirmModal from './ConfirmModal.jsx';

const TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_MB = 2; // must match PROFILE_PHOTO_MAX_MB on the server; the server is the real gatekeeper

// Choose -> preview -> upload. Also replace and remove. Used by patients and doctors.
export default function ProfilePhotoUploader({ name, currentUrl, onChanged }) {
  const { updateUser } = useAuth();
  const inputRef = useRef(null);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [busy, setBusy] = useState(false);
  const [confirmRemove, setConfirmRemove] = useState(false);
  const [status, setStatus] = useState(null);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);

  const clearSelection = () => {
    setFile(null);
    setPreview(null);
    if (inputRef.current) inputRef.current.value = '';
  };

  const onPick = (e) => {
    const f = e.target.files?.[0];
    setStatus(null);
    if (!f) return;
    if (!TYPES.includes(f.type)) { setStatus({ type: 'danger', text: 'Please choose a JPG, PNG or WebP image.' }); clearSelection(); return; }
    if (f.size > MAX_MB * 1024 * 1024) { setStatus({ type: 'danger', text: `That image is larger than ${MAX_MB} MB. Please choose a smaller one.` }); clearSelection(); return; }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  };

  const upload = async () => {
    if (!file) return;
    setBusy(true);
    setStatus(null);
    try {
      const fd = new FormData();
      fd.append('photo', file);
      const { data } = await api.put('/profile/photo', fd);
      updateUser({ photo_url: data.photo_url });
      setStatus({ type: 'success', text: data.message });
      clearSelection();
      onChanged?.(data.photo_url);
    } catch (err) {
      setStatus({ type: 'danger', text: errMsg(err) });
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    try {
      const { data } = await api.delete('/profile/photo');
      updateUser({ photo_url: null });
      setStatus({ type: 'success', text: data.message });
      onChanged?.(null);
    } catch (err) {
      setStatus({ type: 'danger', text: errMsg(err) });
    } finally {
      setBusy(false);
      setConfirmRemove(false);
    }
  };

  return (
    <div className="photo-uploader">
      <Avatar name={name} src={preview || currentUrl} size={120} />
      {preview && <div className="small text-muted">Preview - not saved yet</div>}
      <input ref={inputRef} id="photo-input" type="file" accept="image/jpeg,image/png,image/webp" className="d-none" onChange={onPick} />
      <div className="photo-actions">
        {file ? (
          <>
            <button type="button" className="btn btn-primary btn-sm" onClick={upload} disabled={busy}>
              {busy && <span className="spinner-border spinner-border-sm me-2"></span>}Save photo
            </button>
            <button type="button" className="btn btn-light btn-sm" onClick={clearSelection} disabled={busy}>Cancel</button>
          </>
        ) : (
          <>
            <label htmlFor="photo-input" className="btn btn-outline-primary btn-sm mb-0">
              <i className="bi bi-camera me-1"></i>{currentUrl ? 'Replace photo' : 'Upload photo'}
            </label>
            {currentUrl && (
              <button type="button" className="btn btn-outline-danger btn-sm" onClick={() => setConfirmRemove(true)} disabled={busy}>
                <i className="bi bi-trash me-1"></i>Remove
              </button>
            )}
          </>
        )}
      </div>
      <div className="small text-muted">JPG, PNG or WebP, up to {MAX_MB} MB</div>
      {status && <div className={`alert alert-${status.type} py-2 px-3 mb-0 small`} role="status">{status.text}</div>}
      <ConfirmModal show={confirmRemove} title="Remove profile photo?" message="Your photo will be deleted and your initials will be shown instead." confirmText="Remove photo" variant="danger" busy={busy} onConfirm={remove} onCancel={() => setConfirmRemove(false)} />
    </div>
  );
}
