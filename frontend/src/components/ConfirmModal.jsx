import Modal from './Modal.jsx';

export default function ConfirmModal({ show, title, message, confirmText = 'Confirm', variant = 'primary', busy = false, onConfirm, onCancel, children }) {
  return (
    <Modal
      show={show}
      title={title}
      onClose={busy ? undefined : onCancel}
      footer={
        <>
          <button className="btn btn-light" onClick={onCancel} disabled={busy}>Go back</button>
          <button className={`btn btn-${variant}`} onClick={onConfirm} disabled={busy}>
            {busy && <span className="spinner-border spinner-border-sm me-2"></span>}
            {confirmText}
          </button>
        </>
      }
    >
      {message && <p className="mb-0">{message}</p>}
      {children}
    </Modal>
  );
}
