import { useEffect } from 'react';
import { X } from 'lucide-react';
import { formatCurrency, getCustomerName } from '../data.js';

export default function ReceivableDetailsModal({ account, onClose }) {
  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!account) return null;
  const customer = account.customer || getCustomerName(account.description);
  const descriptionParts = String(account.description || '').split(/\s+[—–-]\s+/u);
  const details = descriptionParts.slice(1).join(' — ') || 'Sin detalle del pedido';

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal panel sale-detail-modal" role="dialog" aria-modal="true" aria-labelledby="receivable-detail-title">
        <header className="sale-detail-heading">
          <div>
            <h2 id="receivable-detail-title">Detalle de cuenta</h2>
            <span>{account.id}</span>
          </div>
          <div className="sale-detail-actions">
            <button className="icon-button" type="button" aria-label="Cerrar detalles" title="Cerrar" onClick={onClose}>
              <X size={17} aria-hidden="true" />
            </button>
          </div>
        </header>

        <div className="sale-detail-ticket">
          <div className="sale-detail-brand">YOGURTMIND</div>
          <div className="sale-detail-subtitle">CUENTA POR COBRAR</div>
          <div className="sale-detail-meta">
            <div><span>Cliente</span><strong>{customer || 'No especificado'}</strong></div>
            <div><span>WhatsApp</span><strong>{account.whatsapp || 'No registrado'}</strong></div>
            <div><span>Fecha</span><strong>{account.date || 'Sin fecha'}</strong></div>
            <div><span>Estado</span><strong>{account.status || 'Sin estado'}</strong></div>
          </div>
          <div className="sale-detail-items">
            <div className="sale-detail-item">
              <div>
                <small>Pedido / detalle</small>
                <strong>{details}</strong>
              </div>
            </div>
          </div>
          <div className="sale-detail-total">
            <span>Saldo pendiente</span>
            <strong>{formatCurrency(account.amount)}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}
