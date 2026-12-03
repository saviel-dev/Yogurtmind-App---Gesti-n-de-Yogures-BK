import { useState, useEffect } from 'react';

export default function LoginPage({ onLogin, initialError, businessName, businessDescription, logoData }) {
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

  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    const normalizedEmail = email.trim().toLowerCase();
    if (!normalizedEmail || !password.trim()) {
      setError('Por favor ingresa tu correo y tu clave para continuar.');
      return;
    }

    setLoading(true);
    try {
      await onLogin(normalizedEmail, password, remember);
    } catch (loginError) {
      setError(loginError.message || 'No se pudo iniciar sesión. Inténtalo nuevamente.');
    } finally {
      setLoading(false);
    }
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
            <button className="button button-primary login-submit" type="submit" disabled={loading || !email.trim() || !password}>
              {loading ? 'Verificando…' : 'Ingresar'} <span aria-hidden="true">{loading ? '◌' : '→'}</span>
            </button>
          </form>
        </section>

        <footer className="login-footer">
          <span><i className="online-dot" /> Sistema operativo · v2.4</span>
        </footer>
      </div>
    </main>
  );
}
