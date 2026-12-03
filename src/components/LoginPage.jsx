import { useState, useEffect } from 'react';
import { DEMO_EMAIL, DEMO_PASSWORD } from '../data.js';

export default function LoginPage({ onLogin, notify, businessName, businessDescription, logoData }) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [remember, setRemember] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password) {
      setError('Por favor ingresa tu correo y tu clave para continuar.');
      return;
    }

    setLoading(true);
    await new Promise((resolve) => window.setTimeout(resolve, 420));
    setLoading(false);

    if (normalizedEmail !== DEMO_EMAIL || password !== DEMO_PASSWORD) {
      setError(`Correo o clave incorrectos. Usa ${DEMO_EMAIL} y ${DEMO_PASSWORD}.`);
      return;
    }

    onLogin(normalizedEmail, remember);
  }

  function fillDemo() {
    setEmail(DEMO_EMAIL);
    setPassword(DEMO_PASSWORD);
    setRemember(true);
    setError('');
    notify('Credenciales demo cargadas. Pulsa "Ingresar".', 'info');
  }

  return (
    <main className={`login-page ${mounted ? 'login-page-enter' : ''}`}>
      <div className="login-glow login-glow-top" />
      <div className="login-glow login-glow-bottom" />
      <div className="login-wrap">
        <img className="brand-logo brand-logo-large" src={logoData || '/images/logo.png'} alt={businessName} />
        <strong className="login-business-name">{businessName}</strong>
        <header className="login-heading">
          <h1>Iniciar sesión</h1>
          <p>{businessDescription || 'Accede a tu espacio de gestión comercial'}</p>
        </header>

        <section className="panel login-panel">
          {error && <div className="form-error" role="alert">{error}</div>}
          <form onSubmit={handleSubmit}>
            <label className="field">
              <span>Correo electrónico</span>
              <input
                type="email"
                autoComplete="email"
                placeholder="correo@gmail.com"
                value={email}
                onChange={(event) => { setEmail(event.target.value); setError(''); }}
                required
              />
            </label>
            <label className="field">
              <span>Clave</span>
              <div className="password-field">
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(event) => { setPassword(event.target.value); setError(''); }}
                  required
                />
                <button
                  className="password-toggle"
                  type="button"
                  aria-label={showPassword ? 'Ocultar clave' : 'Mostrar clave'}
                  aria-pressed={showPassword}
                  onClick={() => setShowPassword((visible) => !visible)}
                >
                  {showPassword ? 'Ocultar' : 'Mostrar'}
                </button>
              </div>
            </label>

            <label className="check-label">
              <input type="checkbox" checked={remember} onChange={(event) => setRemember(event.target.checked)} />
              <span>Recordar sesión por 30 días</span>
            </label>
            <button className="button button-primary login-submit" type="submit" disabled={loading}>
              {loading ? 'Verificando…' : 'Ingresar'} <span aria-hidden="true">{loading ? '◌' : '→'}</span>
            </button>
          </form>
        </section>

        <footer className="login-footer">
          <span><i className="online-dot" /> Sistema operativo · v2.4</span>
          <button type="button" className="text-button" onClick={fillDemo}>Autocompletar acceso demo</button>
        </footer>
      </div>
    </main>
  );
}
