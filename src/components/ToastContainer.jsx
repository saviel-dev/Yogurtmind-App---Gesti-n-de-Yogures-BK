import { useEffect, useState } from 'react';

function Toast({ toast, onDismiss }) {
  const [actionRunning, setActionRunning] = useState(false);

  useEffect(() => {
    const timeout = window.setTimeout(() => onDismiss(toast.id), toast.duration ?? 3200);
    return () => window.clearTimeout(timeout);
  }, [toast.id, toast.duration, onDismiss]);

  async function handleAction() {
    if (!toast.action || actionRunning) return;
    setActionRunning(true);
    try {
      await toast.action.onClick();
    } finally {
      onDismiss(toast.id);
      setActionRunning(false);
    }
  }

  return (
    <div className={`toast toast-${toast.type}${toast.action ? ' toast-with-action' : ''}`} role="status">
      <span className="toast-dot" />
      <span className="toast-message">{toast.message}</span>
      {toast.action && (
        <button
          className="toast-action"
          type="button"
          onClick={handleAction}
          disabled={actionRunning}
        >
          {actionRunning ? 'Deshaciendo…' : toast.action.label}
        </button>
      )}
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
