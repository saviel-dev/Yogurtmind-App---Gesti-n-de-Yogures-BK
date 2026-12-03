import { useEffect, useState } from 'react';
import { Check, X } from 'lucide-react';
import { getSupabaseClient } from '../lib/supabase.js';

const passwordRules = [
  { label: 'Al menos 8 caracteres', test: (value) => value.length >= 8 },
  { label: 'Una letra mayúscula', test: (value) => /[A-Z]/.test(value) },
  { label: 'Una letra minúscula', test: (value) => /[a-z]/.test(value) },
  { label: 'Un número', test: (value) => /\d/.test(value) },
  { label: 'Un símbolo (por ejemplo: !@#$%)', test: (value) => /[^A-Za-z0-9]/.test(value) },
];

export default function PasswordChangeModal({ onClose, notify }) {
  const [newPassword, setNewPassword] = useState('');
  const [confirmation, setConfirmation] = useState('');
  const [showNewPassword, setShowNewPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [updating, setUpdating] = useState(false);
  const [submitError, setSubmitError] = useState('');
  const rulesPassed = passwordRules.every((rule) => rule.test(newPassword));
  const passwordsMatch = Boolean(confirmation) && newPassword === confirmation;
  const canContinue = rulesPassed && passwordsMatch;

  useEffect(() => {
    function handleKeyDown(event) {
      if (event.key === 'Escape' && !updating) onClose();
    }
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [onClose, updating]);

  function handleSubmit(event) {
    event.preventDefault();
    if (!rulesPassed || !passwordsMatch) {
      notify('Verifica que la clave sea segura y ambas claves coincidan.', 'error');
      return;
    }
    setConfirming(true);
  }

  async function handleConfirm() {
    if (!rulesPassed || !passwordsMatch) {
      notify('Verifica que la clave tenga al menos 8 caracteres, cumpla los requisitos y ambas claves coincidan.', 'error');
      setConfirming(false);
      return;
    }

    setUpdating(true);
    setSubmitError('');
    try {
      const { error } = await getSupabaseClient().auth.updateUser({ password: newPassword });
      if (error) throw error;
      notify('La clave se actualizó correctamente.', 'success');
      onClose();
    } catch (error) {
      console.error('No se pudo actualizar la clave:', error);
      setSubmitError(error.message || 'No se pudo actualizar la clave. Inténtalo nuevamente.');
    } finally {
      setUpdating(false);
    }
  }

  return (
    <div className="modal-backdrop" onMouseDown={(event) => { if (event.target === event.currentTarget && !updating) onClose(); }}>
      <section className="modal panel settings-password-modal" role="dialog" aria-modal="true" aria-labelledby="password-modal-title">
        <header className="modal-heading">
          <div>
            <h2 id="password-modal-title">{confirming ? 'Confirmar solicitud' : 'Cambiar clave'}</h2>
            <p>{confirming ? '¿Estás seguro de realizar esta acción?' : 'Crea una clave nueva y segura.'}</p>
          </div>
          <button className="icon-button" type="button" aria-label="Cerrar modal" onClick={onClose} disabled={updating}>
            <X size={16} aria-hidden="true" />
          </button>
        </header>

        {confirming ? (
          <div className="modal-content">
            <p className="settings-security-notice">
              Se actualizará la clave de tu cuenta autenticada de forma segura.
            </p>
            {submitError && <p className="form-error" role="alert">{submitError}</p>}
            <div className="modal-actions">
              <button className="button action-button action-button-deselect" type="button" onClick={() => setConfirming(false)} disabled={updating}>
                Volver
              </button>
              <button className="button action-button action-button-warning" type="button" onClick={handleConfirm} disabled={updating}>
                {updating ? 'Actualizando…' : 'Confirmar cambio'}
              </button>
            </div>
          </div>
        ) : (
          <form className="modal-content" onSubmit={handleSubmit}>
            <p className="settings-security-notice">
              Cambia la clave de tu cuenta actual. Debes cumplir todos los requisitos y confirmar ambas claves.
            </p>
            <label className="field">
              <span>Nueva clave</span>
              <div className="password-field">
                <input
                  type={showNewPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={newPassword}
                  onChange={(event) => setNewPassword(event.target.value)}
                />
                <button
                  className="password-toggle"
                  type="button"
                  aria-label={showNewPassword ? 'Ocultar nueva clave' : 'Mostrar nueva clave'}
                  aria-pressed={showNewPassword}
                  onClick={() => setShowNewPassword((visible) => !visible)}
                >
                  {showNewPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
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
              <div className="password-field">
                <input
                  type={showConfirmation ? 'text' : 'password'}
                  autoComplete="new-password"
                  minLength={8}
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                />
                <button
                  className="password-toggle"
                  type="button"
                  aria-label={showConfirmation ? 'Ocultar confirmación de clave' : 'Mostrar confirmación de clave'}
                  aria-pressed={showConfirmation}
                  onClick={() => setShowConfirmation((visible) => !visible)}
                >
                  {showConfirmation ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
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
