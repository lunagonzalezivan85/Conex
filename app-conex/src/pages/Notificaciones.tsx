import React, { useEffect, useState } from 'react';
import {
  IonContent, IonPage, IonHeader, IonToolbar, IonTitle, IonIcon,
  IonButton, IonSpinner, IonRefresher, IonRefresherContent,
  RefresherEventDetail, useIonRouter,
} from '@ionic/react';
import {
  notificationsOutline, chatbubbleEllipsesOutline, briefcaseOutline,
  checkmarkDoneOutline, chevronForward, arrowBackOutline,
} from 'ionicons/icons';
import {
  useNotifications,
  resolveNotifRoute,
  AppNotificacion,
} from '../context/NotificationsContext';
import '../theme/app.css';
import { useCxToast } from '../utils/cxFeedback';

const TIPO_ICON: Record<string, string> = {
  mensaje: chatbubbleEllipsesOutline,
  postulacion: briefcaseOutline,
};

const TIPO_COLOR: Record<string, string> = {
  mensaje: '#0FC6C2',
  postulacion: '#F97316',
};

const Notificaciones: React.FC = () => {
  const router = useIonRouter();
  const [presentToast] = useCxToast();
  const { notifs, unreadCount, loading, refresh, markAllRead } = useNotifications();
  const [marking, setMarking] = useState(false);

  useEffect(() => {
    refresh();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const doRefresh = async (e: CustomEvent<RefresherEventDetail>) => {
    await refresh();
    e.detail.complete();
  };

  const marcarLeidas = async () => {
    if (marking || unreadCount === 0) return;
    setMarking(true);
    try {
      await markAllRead();
      presentToast({ message: 'Notificaciones marcadas como leídas', duration: 2000, color: 'success' });
    } catch {
      presentToast({ message: 'No se pudieron marcar como leídas', duration: 2500, color: 'danger' });
    } finally {
      setMarking(false);
    }
  };

  const abrir = (n: AppNotificacion) => {
    const destino = resolveNotifRoute(n.url);
    if (destino) {
      router.push(destino);
    }
  };

  const volver = () => {
    if (router.canGoBack()) {
      router.goBack();
    } else {
      router.push('/app/dashboard', 'back', 'replace');
    }
  };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar>
          <IonButton slot="start" fill="clear" onClick={volver} aria-label="Volver">
            <IonIcon icon={arrowBackOutline} />
          </IonButton>
          <IonTitle>Notificaciones</IonTitle>
          {unreadCount > 0 && (
            <IonButton
              slot="end"
              fill="clear"
              onClick={marcarLeidas}
              disabled={marking}
              aria-label="Marcar todas como leídas"
            >
              {marking ? (
                <IonSpinner name="crescent" style={{ width: 18, height: 18 }} />
              ) : (
                <IonIcon icon={checkmarkDoneOutline} />
              )}
            </IonButton>
          )}
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        <IonRefresher slot="fixed" onIonRefresh={doRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        {loading && notifs.length === 0 ? (
          <div style={{ display: 'flex', justifyContent: 'center', paddingTop: 80 }}>
            <IonSpinner name="crescent" />
          </div>
        ) : notifs.length === 0 ? (
          <div style={{ textAlign: 'center', paddingTop: 80, color: 'var(--cx-muted, #6B7280)' }}>
            <IonIcon icon={notificationsOutline} style={{ fontSize: 44, opacity: 0.35 }} />
            <p style={{ marginTop: 12, fontSize: 14 }}>No tienes notificaciones todavía.</p>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {notifs.map(n => {
              const noLeida = Number(n.leida) === 0;
              const destino = resolveNotifRoute(n.url);
              const color = TIPO_COLOR[n.tipo] || '#1B2A4A';
              return (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => abrir(n)}
                  disabled={!destino}
                  style={{
                    display: 'flex',
                    gap: 12,
                    alignItems: 'flex-start',
                    textAlign: 'left',
                    width: '100%',
                    padding: '14px 16px',
                    borderRadius: 16,
                    border: '1px solid var(--cx-border, #E5E9F0)',
                    background: noLeida ? 'rgba(15,198,194,.08)' : 'var(--ion-card-background, #fff)',
                    cursor: destino ? 'pointer' : 'default',
                  }}
                >
                  <span
                    style={{
                      flexShrink: 0,
                      width: 38,
                      height: 38,
                      borderRadius: 12,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      background: `${color}1a`,
                      color,
                    }}
                  >
                    <IonIcon icon={TIPO_ICON[n.tipo] || notificationsOutline} style={{ fontSize: 19 }} />
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                      <span
                        style={{
                          fontSize: 14,
                          fontWeight: noLeida ? 700 : 600,
                          color: 'var(--ion-text-color, #1B2A4A)',
                          flex: 1,
                        }}
                      >
                        {n.titulo}
                      </span>
                      {noLeida && (
                        <span
                          style={{
                            width: 8,
                            height: 8,
                            borderRadius: '50%',
                            background: '#0FC6C2',
                            flexShrink: 0,
                          }}
                        />
                      )}
                    </span>
                    <span
                      style={{
                        display: 'block',
                        fontSize: 13,
                        color: 'var(--cx-muted, #4B5563)',
                        marginTop: 2,
                        lineHeight: 1.45,
                      }}
                    >
                      {n.mensaje}
                    </span>
                    <span style={{ display: 'block', fontSize: 12, color: '#9CA3AF', marginTop: 4 }}>
                      {n.created_at ? n.created_at.replace('T', ' ').slice(0, 16) : ''}
                    </span>
                  </span>
                  {destino && (
                    <IonIcon icon={chevronForward} style={{ color: '#9CA3AF', alignSelf: 'center', flexShrink: 0 }} />
                  )}
                </button>
              );
            })}
          </div>
        )}
      </IonContent>
    </IonPage>
  );
};

export default Notificaciones;
