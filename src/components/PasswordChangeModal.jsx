import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';

const passwordRules = [
  { label: 'Al menos 12 caracteres', test: (value) => value.length >= 12 },
  { label: 'Una letra mayúscula', test: (value) => /[A-Z]/.test(value) },
  { label: 'Una letra minúscula', test: (value) => /[a-z]/.test(value) },
  { label: 'Un número', test: (value) => /\d/.test(value) },
  { label: 'Un símbolo (por ejemplo: !@#$%)', test: (value) => /[^A-Za-z0-9]/.test(value) },
];

export default function PasswordChangeModal({ onClose, notify }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [confirming, setConfirming] = useState(false);
  const rulesPassed = passwordRules.every((rule) => rule.test(newPassword));
  const passwordsMatch = Boolean(confirmation) && newPassword === confirmation;
  const canContinue = rulesPassed && passwordsMatch;

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  function handleSubmit(event) {
    event.preventDefault();
    if (!rulesPassed || !passwordsMatch) {
      notify('Verifica que la clave sea segura y ambas claves coincidan.', 'error');
      return;
    }
    setConfirming(true);
  }

  function handleConfirm() {
    notify('La clave no fue modificada: se necesita integrar autenticación segura en el servidor.', 'info');
    onClose();
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
      <section className="modal panel settings-password-modal" role="dialog" aria-modal="true" aria-labelledby="password-modal-title">
        <header className="modal-heading">
          <div>
            <h2 id="password-modal-title">{confirming ? 'Confirmar solicitud' : 'Cambiar clave'}</h2>
            <p>{confirming ? '¿Estás seguro de realizar esta acción?' : 'Crea una clave nueva y segura.'}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar modal" onClick={onClose}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        {confirming ? (
          <div className="modal-content">
            <p className="settings-security-notice">
              La clave no se cambiará en este prototipo. Para aplicarla de forma segura, primero se debe conectar un servicio de autenticación en el servidor.
            </p>
            <div className="modal-actions">
              <button className="button action-button action-button-deselect" type="button" onClick={() => setConfirming(false)}>
                Volver
              </button>
              <button className="button action-button action-button-warning" type="button" onClick={handleConfirm}>
                Confirmar solicitud
              </button>
            </div>
          </div>
        ) : (
          <form className="modal-content" onSubmit={handleSubmit}>
            <p className="settings-security-notice">
              El cambio real de clave requiere autenticación segura en el servidor; aquí solo puedes validar la nueva clave y revisar la confirmación.
            </p>
            <label className="field">
              <span>Nueva clave</span>
              <input
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(event) => setNewPassword(event.target.value)}
              />
            </label>
            <ul className="password-rules" aria-label="Requisitos de seguridad de la clave">
              {passwordRules.map((rule) => {
                const passed = rule.test(newPassword);
                return (
                  <li className={passed ? 'password-rule-passed' : ''} key={rule.label}>
                    <Check size={13} aria-hidden="true" />
                    {rule.label}
                  </li>
                );
              })}
            </ul>
            <label className="field">
              <span>Confirmar nueva clave</span>
              <input
                type="password"
                autoComplete="new-password"
                value={confirmation}
                onChange={(event) => setConfirmation(event.target.value)}
              />
              {confirmation && !passwordsMatch && <small className="form-error">Las claves no coinciden.</small>}
            </label>
            <div className="modal-actions">
              <button className="button action-button action-button-deselect" type="button" onClick={onClose}>
                Cancelar
              </button>
              <button className="button action-button action-button-warning" type="submit" disabled={!canContinue}>
                Continuar
              </button>
            </div>
          </form>
        )}
      </section>
    </div>
  );
}
