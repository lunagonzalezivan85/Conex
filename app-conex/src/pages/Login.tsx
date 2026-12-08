import React, { useState, useEffect } from 'react';
import {
  IonContent, IonPage, IonInput, IonButton, IonIcon,
  IonText, IonSpinner, IonItem, IonInputPasswordToggle, useIonRouter,
} from '@ionic/react';
import {
  personOutline, lockClosedOutline, briefcaseOutline,
  businessOutline, logInOutline, chevronForwardOutline,
  chevronBackOutline,
} from 'ionicons/icons';
import { useLocation } from 'react-router-dom';
import { Keyboard } from '@capacitor/keyboard';
import { useAuth } from '../context/AuthContext';
import { ApiError, authApi } from '../services/api';
import '../theme/auth.css';

const Login: React.FC = () => {
  const router = useIonRouter();
  const location = useLocation();
  const { user, login } = useAuth();

  const [vista, setVista] = useState<'opciones' | 'login' | 'recuperar'>('opciones');
  const [recIdentificador, setRecIdentificador] = useState('');
  const [recMsg, setRecMsg] = useState('');
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  // Redirigir al dashboard si ya hay sesión activa
  useEffect(() => {
    if (user) {
      router.push('/app/dashboard', 'root', 'replace');
    }
  }, [user, router]);

  // Si llega con ?modo=login, abrir directo el formulario
  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('modo') === 'login') {
      setVista('login');
    }
  }, [location.search]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');

    if (!usuario.trim() || !password) {
      setError('Ingresa tu usuario, cédula o email y tu contraseña');
      return;
    }

    // Des-enfocar campo activo y cerrar teclado para liberar foco en Android
    if (document.activeElement instanceof HTMLElement) {
      document.activeElement.blur();
    }
    Keyboard.hide().catch(() => {});

    setBusy(true);
    try {
      await login(usuario.trim(), password);
      router.push('/app/dashboard', 'root', 'replace');
    } catch (err) {
      const e = err as ApiError;
      if (e.status === 429) {
        setError('Demasiados intentos. Espera un momento.');
      } else if (e.status === 422 && e.errors) {
        setError(Object.values(e.errors)[0]);
      } else {
        setError(e.error || 'Credenciales inválidas. Verifica tu usuario y contraseña.');
      }
    } finally {
      setBusy(false);
    }
  };

  const submitRecuperar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    const id = recIdentificador.trim();
    if (!id) {
      setError('Ingresa tu usuario, correo o teléfono');
      return;
    }
    setBusy(true);
    try {
      const res = await authApi.recuperar(id);
      setRecMsg(res?.message || 'Si la cuenta existe, un asesor te contactará.');
    } catch (err) {
      const e2 = err as ApiError;
      setError(e2.status === 429 ? 'Demasiados intentos. Espera un momento.' : (e2.error || 'No se pudo enviar la solicitud.'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <IonPage>
      <IonContent scrollY={false}>
        <div className="auth-wrap">
          <div className="auth-card">
            {/* Logo Cx */}
            <div className="auth-logo">
              C<span>x</span>
            </div>

            {vista === 'opciones' ? (
              <>
                <h1 className="auth-title">Bienvenido a CONEX</h1>
                <p className="auth-sub" style={{ marginBottom: 20 }}>
                  Conectando talento con oportunidades
                </p>

                {/* Los 3 botones principales requeridos */}
                <div className="portal-options">
                  {/* 1. Busco Empleo */}
                  <button
                    type="button"
                    className="portal-btn portal-btn-empleo"
                    onClick={() => router.push('/registro')}
                  >
                    <div className="portal-btn-icon">
                      <IonIcon icon={briefcaseOutline} />
                    </div>
                    <div className="portal-btn-content">
                      <span className="portal-btn-title">Busco Empleo</span>
                      <span className="portal-btn-sub">
                        Crea tu perfil con tu cédula o QR en 30 segundos
                      </span>
                    </div>
                    <IonIcon icon={chevronForwardOutline} className="portal-btn-arrow" />
                  </button>

                  {/* 2. Busco Talento */}
                  <button
                    type="button"
                    className="portal-btn portal-btn-talento"
                    onClick={() => router.push('/registro-empresa')}
                  >
                    <div className="portal-btn-icon">
                      <IonIcon icon={businessOutline} />
                    </div>
                    <div className="portal-btn-content">
                      <span className="portal-btn-title">Busco Talento</span>
                      <span className="portal-btn-sub">
                        1 mes de prueba gratis • 5 vacantes • 8 candidatos (USD)
                      </span>
                    </div>
                    <IonIcon icon={chevronForwardOutline} className="portal-btn-arrow" />
                  </button>

                  {/* 3. Ya tengo una cuenta */}
                  <button
                    type="button"
                    className="portal-btn portal-btn-cuenta"
                    onClick={() => {
                      setError('');
                      setVista('login');
                    }}
                  >
                    <div className="portal-btn-icon">
                      <IonIcon icon={logInOutline} />
                    </div>
                    <div className="portal-btn-content">
                      <span className="portal-btn-title">Ya tengo una cuenta</span>
                      <span className="portal-btn-sub">
                        Inicia sesión con tu usuario, cédula o email
                      </span>
                    </div>
                    <IonIcon icon={chevronForwardOutline} className="portal-btn-arrow" />
                  </button>
                </div>
              </>
            ) : vista === 'recuperar' ? (
              <>
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setRecMsg('');
                      setVista('login');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 14,
                      color: 'var(--ion-text-color)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 4,
                    }}
                  >
                    <IonIcon icon={chevronBackOutline} style={{ fontSize: 18 }} />
                    Volver a iniciar sesión
                  </button>
                </div>

                <h1 className="auth-title">Recuperar acceso</h1>
                <p className="auth-sub" style={{ marginBottom: 20 }}>
                  Ingresa tu usuario, correo o teléfono y un asesor te ayudará a restablecer tu contraseña
                </p>

                {recMsg ? (
                  <div style={{
                    background: 'rgba(15,118,110,.1)', border: '1px solid rgba(15,118,110,.3)',
                    borderRadius: 12, padding: '14px 16px', fontSize: 14, color: 'var(--ion-text-color)', lineHeight: 1.5,
                  }}>
                    {recMsg}
                    <div style={{ marginTop: 10, fontSize: 13, color: 'var(--cx-muted)' }}>
                      También puedes escribirnos por WhatsApp para atención más rápida.
                    </div>
                  </div>
                ) : (
                  <form onSubmit={submitRecuperar} className="auth-form">
                    <IonItem className="auth-item" lines="none">
                      <IonIcon icon={personOutline} slot="start" />
                      <IonInput
                        placeholder="Usuario, correo o teléfono"
                        value={recIdentificador}
                        onIonInput={e => setRecIdentificador(e.detail.value ?? '')}
                        required
                      />
                    </IonItem>

                    {error && (
                      <IonText color="danger" className="auth-error">
                        <small>{error}</small>
                      </IonText>
                    )}

                    <IonButton expand="block" type="submit" disabled={busy} className="auth-btn">
                      {busy ? <IonSpinner name="crescent" /> : 'Solicitar restablecimiento'}
                    </IonButton>
                  </form>
                )}
              </>
            ) : (
              <>
                <div style={{ display: 'flex', alignItems: 'center', marginBottom: 10 }}>
                  <button
                    type="button"
                    onClick={() => {
                      setError('');
                      setVista('opciones');
                    }}
                    style={{
                      background: 'none',
                      border: 'none',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 4,
                      fontSize: 14,
                      color: 'var(--ion-text-color)',
                      fontWeight: 600,
                      cursor: 'pointer',
                      padding: 4,
                    }}
                  >
                    <IonIcon icon={chevronBackOutline} style={{ fontSize: 18 }} />
                    Volver a opciones
                  </button>
                </div>

                <h1 className="auth-title">Iniciar sesión</h1>
                <p className="auth-sub" style={{ marginBottom: 20 }}>
                  Ingresa tu usuario, cédula o email
                </p>

                <form onSubmit={submit} className="auth-form">
                  <IonItem className="auth-item" lines="none">
                    <IonIcon icon={personOutline} slot="start" />
                    <IonInput
                      placeholder="Usuario, cédula o email"
                      value={usuario}
                      onIonInput={e => setUsuario(e.detail.value ?? '')}
                      autocomplete="username"
                      required
                    />
                  </IonItem>

                  <IonItem className="auth-item" lines="none">
                    <IonIcon icon={lockClosedOutline} slot="start" />
                    <IonInput
                      type="password"
                      placeholder="Contraseña o PIN"
                      value={password}
                      onIonInput={e => setPassword(e.detail.value ?? '')}
                      autocomplete="current-password"
                      required
                    >
                      <IonInputPasswordToggle slot="end" />
                    </IonInput>
                  </IonItem>

                  {error && (
                    <IonText color="danger" className="auth-error">
                      <small>{error}</small>
                    </IonText>
                  )}

                  <IonButton expand="block" type="submit" disabled={busy} className="auth-btn">
                    {busy ? <IonSpinner name="crescent" /> : 'Iniciar sesión'}
                  </IonButton>

                  <div style={{ textAlign: 'center', marginTop: 14 }}>
                    <IonButton
                      fill="clear"
                      size="small"
                      onClick={() => {
                        setError('');
                        setVista('opciones');
                      }}
                      className="login-registro-link"
                      style={{ fontSize: 13, textTransform: 'none' }}
                    >
                      ¿No tienes cuenta aún? <strong>Crear cuenta</strong>
                    </IonButton>
                    <IonButton
                      fill="clear"
                      size="small"
                      onClick={() => {
                        setError('');
                        setRecMsg('');
                        setVista('recuperar');
                      }}
                      style={{ fontSize: 12, textTransform: 'none', color: 'var(--cx-muted)' }}
                    >
                      ¿Olvidaste tu contraseña?
                    </IonButton>
                  </div>
                </form>
              </>
            )}
          </div>
        </div>
      </IonContent>
    </IonPage>
  );
};

export default Login;
