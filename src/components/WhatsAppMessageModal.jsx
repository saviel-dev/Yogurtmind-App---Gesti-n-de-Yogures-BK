import { useEffect, useState } from 'react';
import { Send, X } from 'lucide-react';
import { getCustomerName, VENEZUELA_WHATSAPP_PATTERN } from '../data.js';

export default function WhatsAppMessageModal({ account, onClose }) {
  const [message, setMessage] = useState('');

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  if (!account) return null;
  const customer = account.customer || getCustomerName(account.description);
  const whatsapp = String(account.whatsapp || '').trim();
  const validWhatsApp = VENEZUELA_WHATSAPP_PATTERN.test(whatsapp);
  const text = message.trim();
  const canSend = validWhatsApp && Boolean(text);
  const phone = whatsapp.replace(/\D/g, '');
  const url = canSend ? `https://wa.me/${phone}?text=${encodeURIComponent(text)}` : undefined;

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal panel" role="dialog" aria-modal="true" aria-labelledby="whatsapp-modal-title">
        <header className="modal-heading">
          <div>
            <h2 id="whatsapp-modal-title">Mensaje por WhatsApp</h2>
            <p>Redacta el mensaje para {customer}.</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar modal" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        <div className="modal-content">
          <label className="field">
            <span>Nombre</span>
            <input value={customer} readOnly />
          </label>
          <label className="field">
            <span>Teléfono</span>
            <input type="tel" value={whatsapp} readOnly />
          </label>
          <label className="field">
            <span>Mensaje</span>
            <textarea
              autoFocus
              value={message}
              onChange={(event) => setMessage(event.target.value)}
              placeholder="Escribe el mensaje que quieres enviar..."
            />
          </label>
          <div className="modal-actions">
            <button className="button action-button action-button-deselect" type="button" onClick={onClose}>
              <X size={15} aria-hidden="true" />
              Cancelar
            </button>
            <a
              className={`button action-button action-button-create whatsapp-send-link${canSend ? '' : ' whatsapp-send-disabled'}`}
              href={url}
              target="_blank"
              rel="noopener noreferrer"
              aria-disabled={!canSend}
              tabIndex={canSend ? undefined : -1}
              onClick={onClose}
            >
              <Send size={15} aria-hidden="true" />
              Enviar por WhatsApp
            </a>
          </div>
        </div>
      </section>
    </div>
  );
}
