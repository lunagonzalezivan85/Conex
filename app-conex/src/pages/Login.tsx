import React, { useState, useEffect } from 'react';
import {
  IonContent, IonPage, IonInput, IonButton, IonIcon,
  IonText, IonSpinner, IonItem, useIonRouter,
} from '@ionic/react';
import {
  personOutline, lockClosedOutline, briefcaseOutline,
  businessOutline, logInOutline, chevronForwardOutline,
  chevronBackOutline, eyeOutline, eyeOffOutline,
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
  const [recPaso, setRecPaso] = useState<1 | 2>(1);
  const [recCodigo, setRecCodigo] = useState('');
  const [recNewPass, setRecNewPass] = useState('');
  const [recConfirmPass, setRecConfirmPass] = useState('');
  const [recMsg, setRecMsg] = useState('');
  const [recSuccess, setRecSuccess] = useState('');
  const [usuario, setUsuario] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showRecPass, setShowRecPass] = useState(false);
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
    setRecSuccess('');
    const id = recIdentificador.trim();
    if (!id) {
      setError('Ingresa tu usuario, correo o teléfono');
      return;
    }
    setBusy(true);
    try {
      const res = await authApi.recuperar(id);
      setRecMsg(res?.message || 'Te enviamos un código de 6 dígitos a tu correo.');
      setRecPaso(2);
    } catch (err) {
      const e2 = err as ApiError;
      setError(e2.status === 429 ? 'Demasiados intentos. Espera un momento.' : (e2.error || 'No se pudo enviar la solicitud.'));
    } finally {
      setBusy(false);
    }
  };

  const submitRestaurar = async (e: React.FormEvent) => {
    e.preventDefault();
    if (busy) return;
    setError('');
    const cod = recCodigo.replace(/\D/g, '').trim();
    if (cod.length !== 6) {
      setError('Ingresa el código de 6 dígitos que enviamos a tu correo');
      return;
    }
    if (recNewPass.length < 6) {
      setError('La nueva contraseña debe tener al menos 6 caracteres');
      return;
    }
    if (recNewPass !== recConfirmPass) {
      setError('Las contraseñas no coinciden');
      return;
    }
    setBusy(true);
    try {
      const res = await authApi.restaurarPassword({
        identificador: recIdentificador.trim(),
        codigo: cod,
        password: recNewPass,
      });
      setRecSuccess(res?.message || '¡Contraseña actualizada! Ya puedes iniciar sesión.');
      setRecCodigo('');
      setRecNewPass('');
      setRecConfirmPass('');
      setRecPaso(1);
    } catch (err) {
      const e2 = err as ApiError;
      setError(e2.status === 429 ? 'Demasiados intentos. Espera un momento.' : (e2.error || 'Código inválido o expirado.'));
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
                      setRecSuccess('');
                      setRecPaso(1);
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

                <h1 className="auth-title">Restaurar contraseña</h1>
                <p className="auth-sub" style={{ marginBottom: 18 }}>
                  {recSuccess
                    ? 'Tu contraseña se actualizó correctamente'
                    : recPaso === 1
                    ? 'Ingresa tu correo o usuario y te enviaremos un código de 6 dígitos'
                    : 'Ingresa el código recibido en tu correo y define tu nueva contraseña'}
                </p>

                {recSuccess ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <div style={{
                      background: 'rgba(16,185,129,.12)', border: '1px solid rgba(16,185,129,.35)',
                      borderRadius: 12, padding: '14px 16px', fontSize: 14, color: 'var(--ion-text-color)', lineHeight: 1.5,
                    }}>
                      {recSuccess}
                    </div>
                    <IonButton
                      expand="block"
                      className="auth-btn"
                      onClick={() => {
                        setUsuario(recIdentificador.trim());
                        setPassword('');
                        setRecSuccess('');
                        setRecMsg('');
                        setVista('login');
                      }}
                    >
                      Ir a iniciar sesión
                    </IonButton>
                  </div>
                ) : recPaso === 1 ? (
                  <form onSubmit={submitRecuperar} className="auth-form">
                    <IonItem className="auth-item" lines="none">
                      <IonIcon icon={personOutline} slot="start" />
                      <IonInput
                        placeholder="Correo electrónico o usuario"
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
                      {busy ? <IonSpinner name="crescent" /> : 'Enviar código por correo'}
                    </IonButton>
                  </form>
                ) : (
                  <form onSubmit={submitRestaurar} className="auth-form">
                    {recMsg && (
                      <div style={{
                        background: 'rgba(15,198,194,.1)', border: '1px solid rgba(15,198,194,.35)',
                        borderRadius: 12, padding: '10px 12px', fontSize: 12.5, color: 'var(--ion-text-color)', marginBottom: 10,
                      }}>
                        {recMsg}
                      </div>
                    )}

                    <IonItem className="auth-item" lines="none">
                      <IonInput
                        type="text"
                        inputmode="numeric"
                        maxlength={6}
                        placeholder="Código de 6 dígitos"
                        value={recCodigo}
                        onIonInput={e => setRecCodigo((e.detail.value ?? '').replace(/\D/g, '').slice(0, 6))}
                        required
                      />
                    </IonItem>

                    <IonItem className="auth-item" lines="none">
                      <IonIcon icon={lockClosedOutline} slot="start" />
                      <IonInput
                        type={showRecPass ? 'text' : 'password'}
                        placeholder="Nueva contraseña (mín. 6 caracteres)"
                        value={recNewPass}
                        onIonInput={e => setRecNewPass(e.detail.value ?? '')}
                        required
                      />
                      <button
                        type="button"
                        slot="end"
                        aria-label={showRecPass ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                        onClick={() => setShowRecPass(v => !v)}
                        style={{
                          background: 'none', border: 'none', padding: 8, cursor: 'pointer',
                          color: 'var(--cx-muted, #64748B)', display: 'flex', alignItems: 'center',
                        }}
                      >
                        <IonIcon icon={showRecPass ? eyeOffOutline : eyeOutline} style={{ fontSize: 20 }} />
                      </button>
                    </IonItem>

                    <IonItem className="auth-item" lines="none">
                      <IonIcon icon={lockClosedOutline} slot="start" />
                      <IonInput
                        type="password"
                        placeholder="Confirmar nueva contraseña"
                        value={recConfirmPass}
                        onIonInput={e => setRecConfirmPass(e.detail.value ?? '')}
                        required
                      />
                    </IonItem>

                    {error && (
                      <IonText color="danger" className="auth-error">
                        <small>{error}</small>
                      </IonText>
                    )}

                    <IonButton expand="block" type="submit" disabled={busy} className="auth-btn">
                      {busy ? <IonSpinner name="crescent" /> : 'Guardar nueva contraseña'}
                    </IonButton>

                    <div style={{ textAlign: 'center', marginTop: 8 }}>
                      <IonButton
                        fill="clear"
                        size="small"
                        onClick={() => { setError(''); setRecPaso(1); }}
                        style={{ fontSize: 12.5, textTransform: 'none' }}
                      >
                        ¿No llegó el correo? Enviar otro código
                      </IonButton>
                    </div>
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
                      type={showPassword ? 'text' : 'password'}
                      placeholder="Contraseña o PIN"
                      value={password}
                      onIonInput={e => setPassword(e.detail.value ?? '')}
                      autocomplete="current-password"
                      required
                    />
                    <button
                      type="button"
                      slot="end"
                      aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
                      onClick={() => setShowPassword(v => !v)}
                      style={{
                        background: 'none', border: 'none', padding: 8, cursor: 'pointer',
                        color: 'var(--cx-muted, #64748B)', display: 'flex', alignItems: 'center',
                      }}
                    >
                      <IonIcon icon={showPassword ? eyeOffOutline : eyeOutline} style={{ fontSize: 20 }} />
                    </button>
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
