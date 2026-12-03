import { useEffect } from 'react';
import { X } from 'lucide-react';
import { formatCurrency, getCustomerName } from '../data.js';

const paymentMethodLabels = {
  cash: 'Efectivo',
  transfer: 'Transferencia',
  mobile_payment: 'Pago móvil',
  other: 'Otro',
};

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
          <div className="sale-detail-meta">
            <div><span>Monto original</span><strong>{formatCurrency(account.originalAmount ?? account.amount)}</strong></div>
            <div><span>Abonado</span><strong>{formatCurrency(account.paidAmount || 0)}</strong></div>
          </div>
          {account.payments?.length > 0 && (
            <div className="sale-detail-items">
              <strong>Historial de abonos</strong>
              {account.payments.map((payment) => (
                <div className="sale-detail-item" key={payment.id}>
                  <div>
                    <strong>{paymentMethodLabels[payment.payment_method] || payment.payment_method}</strong>
                    <small>
                      {new Intl.DateTimeFormat('es-VE', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(payment.paid_at))}
                      {payment.notes ? ` · ${payment.notes}` : ''}
                    </small>
                  </div>
                  <strong>{formatCurrency(payment.amount)}</strong>
                </div>
              ))}
            </div>
          )}
          <div className="sale-detail-total">
            <span>Saldo pendiente</span>
            <strong>{formatCurrency(account.amount)}</strong>
          </div>
        </div>
      </section>
    </div>
  );
}
