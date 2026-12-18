import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Capacitor } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { LocalNotifications } from '@capacitor/local-notifications';
import { PushNotifications } from '@capacitor/push-notifications';
import { Haptics, ImpactStyle } from '@capacitor/haptics';
import { useAuth } from './AuthContext';
import { notificacionesApi } from '../services/api';

export interface AppNotificacion {
  id: number;
  tipo: string;
  titulo: string;
  mensaje: string;
  url?: string;
  leida: number;
  created_at: string;
}

interface NotificationsContextState {
  notifs: AppNotificacion[];
  unreadCount: number;
  loading: boolean;
  refresh: () => Promise<void>;
  markAllRead: () => Promise<void>;
}

const CHANNEL_ID = 'conex_alerts_channel';
const POLL_INTERVAL_MS = 20000;

const NotificationsContext = createContext<NotificationsContextState>({
  notifs: [],
  unreadCount: 0,
  loading: false,
  refresh: async () => {},
  markAllRead: async () => {},
});

export const useNotifications = () => useContext(NotificationsContext);

/** Mapea cualquier URL (app o web legacy) a la ruta interna de la app. */
export function resolveNotifRoute(url?: string): string | null {
  if (!url) return null;
  const clean = url.trim();
  if (!clean) return null;
  if (clean.startsWith('/app/')) return clean;
  if (clean.startsWith('app/')) return `/${clean}`;
  if (clean.startsWith('chat/')) {
    const id = clean.split('/')[1];
    return id ? `/app/chat?contacto_id=${id}` : '/app/solicitudes';
  }
  if (clean.startsWith('candidato/postulaciones')) return '/app/solicitudes';
  if (clean.startsWith('empresa/postulantes')) return '/app/mis-vacantes';
  if (clean.startsWith('candidato/solicitudes')) return '/app/solicitudes';
  return null;
}

/** Tono limpio de respaldo para navegador web (en Android usa el tono del sistema vía NotificationChannel). */
function playWebFallbackTone() {
  try {
    const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(880, now);
    osc.frequency.exponentialRampToValueAtTime(1174.66, now + 0.12);
    gain.gain.setValueAtTime(0.001, now);
    gain.gain.exponentialRampToValueAtTime(0.18, now + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.3);
  } catch {
    // ignorar si el navegador bloquea autoplay sin gesto
  }
}

export const NotificationsProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { user } = useAuth();
  const [notifs, setNotifs] = useState<AppNotificacion[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);

  const initializedRef = useRef(false);
  const lastMaxIdRef = useRef<number>(0);
  const nativeReadyRef = useRef(false);

  // Configurar canal nativo con tono del sistema y registrar Push FCM en Android/iOS
  useEffect(() => {
    if (!user || !Capacitor.isNativePlatform()) return;

    let regHandle: { remove: () => Promise<void> } | null = null;
    let errHandle: { remove: () => Promise<void> } | null = null;
    let recvHandle: { remove: () => Promise<void> } | null = null;

    const setupNative = async () => {
      try {
        const perm = await LocalNotifications.checkPermissions();
        if (perm.display !== 'granted') {
          await LocalNotifications.requestPermissions();
        }
        if (Capacitor.getPlatform() === 'android') {
          await LocalNotifications.createChannel({
            id: CHANNEL_ID,
            name: 'Notificaciones CONEX',
            description: 'Alertas de postulaciones, vacantes y mensajes en CONEX',
            importance: 4, // IMPORTANCE_HIGH -> muestra heads-up y suena tono del sistema
            visibility: 1,
            vibration: true,
            lights: true,
          });
        }
        nativeReadyRef.current = true;

        // Registrar Firebase Cloud Messaging (Push instantáneo)
        const pushPerm = await PushNotifications.checkPermissions();
        let granted = pushPerm.receive === 'granted';
        if (!granted) {
          const req = await PushNotifications.requestPermissions();
          granted = req.receive === 'granted';
        }
        if (granted) {
          regHandle = await PushNotifications.addListener('registration', async token => {
            const val = (token?.value || '').trim();
            if (!val) return;
            try {
              localStorage.setItem('conex_fcm_token', val);
              await notificacionesApi.registrarDeviceToken(val, Capacitor.getPlatform());
            } catch {
              // reintentará en el próximo arranque
            }
          });

          errHandle = await PushNotifications.addListener('registrationError', () => {
            // Fallback silencioso a WorkManager local si el dispositivo no tiene Google Play Services
          });

          recvHandle = await PushNotifications.addListener('pushNotificationReceived', async notif => {
            // App en primer plano: sonar tono del sistema vía canal nativo y refrescar bandeja
            try {
              Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
              await LocalNotifications.schedule({
                notifications: [{
                  id: Math.floor(Date.now() % 100000),
                  title: notif.title || notif.data?.title || 'CONEX',
                  body: notif.body || notif.data?.body || 'Tienes una nueva notificación',
                  channelId: CHANNEL_ID,
                  extra: { url: notif.data?.url || '/app/notificaciones' },
                  smallIcon: 'ic_launcher',
                }],
              });
            } catch {
              // ignorar
            }
            // Actualizar contador y lista sin disparar doble sonido en el polling
            try {
              const res = await notificacionesApi.resumen();
              const list: AppNotificacion[] = Array.isArray(res?.notificaciones) ? res.notificaciones : [];
              const unread = typeof res?.unread_count === 'number'
                ? res.unread_count
                : list.filter(n => Number(n.leida) === 0).length;
              const maxId = list.reduce((acc, item) => Math.max(acc, Number(item.id) || 0), 0);
              lastMaxIdRef.current = Math.max(lastMaxIdRef.current, maxId);
              setNotifs(list);
              setUnreadCount(unread);
            } catch {
              // ignorar
            }
          });

          await PushNotifications.register();
        }
      } catch {
        // ignorar errores de permisos o plataformas sin Play Services
      }
    };

    setupNative();

    return () => {
      if (regHandle) regHandle.remove().catch(() => {});
      if (errHandle) errHandle.remove().catch(() => {});
      if (recvHandle) recvHandle.remove().catch(() => {});
    };
  }, [user]);

  const triggerSystemAlert = useCallback(async (newItems: AppNotificacion[]) => {
    if (newItems.length === 0) return;

    if (Capacitor.isNativePlatform()) {
      try {
        Haptics.impact({ style: ImpactStyle.Medium }).catch(() => {});
        const toSchedule = newItems.slice(0, 3).map((n, idx) => ({
          id: Number(n.id) || Math.floor(Date.now() % 100000) + idx,
          title: n.titulo || 'CONEX',
          body: n.mensaje || 'Tienes una nueva notificación',
          channelId: CHANNEL_ID,
          extra: { url: n.url || '/app/notificaciones' },
          smallIcon: 'ic_launcher',
        }));
        await LocalNotifications.schedule({ notifications: toSchedule });
      } catch {
        playWebFallbackTone();
      }
    } else {
      playWebFallbackTone();
    }
  }, []);

  const fetchNotifications = useCallback(
    async (silent = true) => {
      if (!user) return;
      if (!silent) setLoading(true);
      try {
        const res = await notificacionesApi.resumen();
        const list: AppNotificacion[] = Array.isArray(res?.notificaciones) ? res.notificaciones : [];
        const unread = typeof res?.unread_count === 'number'
          ? res.unread_count
          : list.filter(n => Number(n.leida) === 0).length;

        setNotifs(list);
        setUnreadCount(unread);

        const maxId = list.reduce((acc, item) => Math.max(acc, Number(item.id) || 0), 0);

        if (!initializedRef.current) {
          initializedRef.current = true;
          lastMaxIdRef.current = maxId;
        } else if (maxId > lastMaxIdRef.current) {
          const brandNewUnread = list.filter(
            n => Number(n.id) > lastMaxIdRef.current && Number(n.leida) === 0
          );
          lastMaxIdRef.current = maxId;
          if (brandNewUnread.length > 0) {
            triggerSystemAlert(brandNewUnread);
          }
        }
      } catch {
        // mantener ultimo estado conocido en caso de error de red temporal
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [user, triggerSystemAlert]
  );

  // Reiniciar estado al cambiar o cerrar sesión
  useEffect(() => {
    if (!user) {
      setNotifs([]);
      setUnreadCount(0);
      initializedRef.current = false;
      lastMaxIdRef.current = 0;
      return;
    }

    fetchNotifications(false);
    const interval = setInterval(() => {
      fetchNotifications(true);
    }, POLL_INTERVAL_MS);

    let stateHandle: { remove: () => Promise<void> } | null = null;
    if (Capacitor.isNativePlatform()) {
      CapApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive) {
          fetchNotifications(true);
        }
      }).then(h => {
        stateHandle = h;
      }).catch(() => {});
    }

    return () => {
      clearInterval(interval);
      if (stateHandle) stateHandle.remove().catch(() => {});
    };
  }, [user, fetchNotifications]);

  const markAllRead = useCallback(async () => {
    await notificacionesApi.marcarLeidas();
    setUnreadCount(0);
    setNotifs(prev => prev.map(n => ({ ...n, leida: 1 })));
  }, []);

  const refresh = useCallback(async () => {
    await fetchNotifications(false);
  }, [fetchNotifications]);

  return (
    <NotificationsContext.Provider value={{ notifs, unreadCount, loading, refresh, markAllRead }}>
      {children}
    </NotificationsContext.Provider>
  );
};
