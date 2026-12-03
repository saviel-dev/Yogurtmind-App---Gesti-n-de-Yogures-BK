import { useEffect } from 'react';

function Toast({ toast, onDismiss }) {
  useEffect(() => {
    const timeout = window.setTimeout(() => onDismiss(toast.id), 3200);
    return () => window.clearTimeout(timeout);
  }, [toast.id, onDismiss]);

  return (
    <div className={`toast toast-${toast.type}`} role="status">
      <span className="toast-dot" />
      {toast.message}
      <button className="toast-close" type="button" aria-label="Cerrar notificación" onClick={() => onDismiss(toast.id)}>
        ×
      </button>
    </div>
  );
}

export default function ToastContainer({ toasts, onDismiss }) {
  return (
    <div className="toast-container" aria-live="polite">
      {toasts.map((toast) => (
        <Toast key={toast.id} toast={toast} onDismiss={onDismiss} />
      ))}
    </div>
  );
}
