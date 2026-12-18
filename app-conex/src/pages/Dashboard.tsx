import React, { useEffect, useState } from 'react';
import {
  IonContent, IonPage, IonHeader, IonToolbar,
  IonRefresher, IonRefresherContent, IonCard, IonCardContent,
  IonIcon, IonBadge, IonSpinner, IonItem, IonLabel,
  IonNote, RefresherEventDetail,
  useIonRouter,
} from '@ionic/react';
import {
  briefcaseOutline, peopleOutline,
  locationOutline, timeOutline, chevronForward,
  searchOutline, notificationsOutline, star, cashOutline,
  personOutline, shieldCheckmark, chatbubbleEllipsesOutline,
} from 'ionicons/icons';
import { useAuth } from '../context/AuthContext';
import { useNotifications } from '../context/NotificationsContext';
import { empresaApi, serviciosApi, vacantesApi } from '../services/api';
import { catIcon } from '../utils/categoriaIcons';
import { ChatContactModal } from '../components/ChatContactModal';
import { ServicioDetalleModal } from '../components/ServicioDetalleModal';
import '../theme/app.css';
import { useCxToast, useCxAlert } from '../utils/cxFeedback';
import { toSentenceCase, toUpperName } from '../utils/text';

const Dashboard: React.FC = () => {
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const router = useIonRouter();
  const [presentToast] = useCxToast();
  const [presentAlert] = useCxAlert();
  const [loading, setLoading] = useState(true);
  const [vacantes, setVacantes] = useState<any[]>([]);
  const [misVacantes, setMisVacantes] = useState<any[]>([]);
  const [empMetricas, setEmpMetricas] = useState<{
    vacantes_activas: number;
    vacantes_totales: number;
    limite_vacantes: number;
    postulantes_totales: number;
    postulantes_nuevos: number;
    postulantes_revisados: number;
    plan_nombre: string;
    dias_restantes: number | null;
  } | null>(null);
  const [query, setQuery] = useState('');
  const [categorias, setCategorias] = useState<any[]>([]);
  const [prestadores, setPrestadores] = useState<any[]>([]);
  const [prestadorChat, setPrestadorChat] = useState<any | null>(null);
  const [servicioDetalle, setServicioDetalle] = useState<any | null>(null);
  const [brokenAvatars, setBrokenAvatars] = useState<Record<string, boolean>>({});

  const load = async () => {
    try {
      if (user?.role === 'empresa') {
        const [res, s, f, vPub, empPerf] = await Promise.all([
          empresaApi.vacantes({ per_page: 5 }).catch(() => ({ data: [] })),
          serviciosApi.list({ per_page: 8 }).catch(() => null),
          vacantesApi.filtros().catch(() => null),
          vacantesApi.list({ per_page: 6 }).catch(() => ({ data: [] })),
          empresaApi.perfil().catch(() => null),
        ]);
        setMisVacantes(res.data || []);
        setVacantes(vPub.data || []);
        if (s) setPrestadores(s.data || []);
        setCategorias(f?.categorias || f?.data?.categorias || []);
        if (empPerf?.data?.metricas) {
          setEmpMetricas(empPerf.data.metricas);
        }
      } else {
        const [v, f, s] = await Promise.all([
          vacantesApi.list({ per_page: 8 }),
          vacantesApi.filtros().catch(() => null),
          serviciosApi.list({ per_page: 8 }).catch(() => null),
        ]);
        setVacantes(v.data || []);
        setCategorias(f?.categorias || f?.data?.categorias || []);
        if (s) setPrestadores(s.data || []);
      }
    } catch {
      presentToast({ message: 'No se pudo actualizar el inicio', duration: 2200, color: 'warning' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (user) load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const onRefresh = async (e: CustomEvent<RefresherEventDetail>) => {
    await load();
    e.detail.complete();
  };

  const onSearch = (e: React.FormEvent) => {
    e.preventDefault();
    router.push(`/app/buscar?q=${encodeURIComponent(query.trim())}`);
  };

  // Contactar al prestador: abre la ventana de chat estilo Messenger
  const contactarPrestador = (s: any) => {
    const params = new URLSearchParams({
      servicio_id: String(s.id),
      nombre: s.nombre_publico || '',
      oficio: s.oficio || '',
      precio: s.precio_desde ? String(s.precio_desde) : '',
      avatar: s.avatar_url || '',
      telefono: s.telefono || '',
    });
    router.push(`/app/chat?${params.toString()}`);
  };

  const isEmpresa = user?.role === 'empresa';
  const firstName = isEmpresa
    ? (user?.empresa?.razon_social || user?.nombre || 'Empresa')
    : (user?.nombre?.split(' ')[0] || 'Usuario');
  const avatarSrc = user?.avatar_url || user?.avatar || null;
  const perfilPct = user?.role === 'candidato'
    ? Math.min(100, Math.max(0, Number(user?.candidato?.porcentaje_perfil ?? 0)))
    : 100;

  // Separar oportunidades principales y anuncios rapidos
  const oportunidades = vacantes.slice(0, 4);
  const anuncios = vacantes.slice(4).length > 0 ? vacantes.slice(4, 7) : vacantes.slice(0, 2);

  const formatSalario = (v: any) => {
    const symbol = v.moneda === 'NIO' || v.moneda === 'C$' ? 'C$' : v.moneda === 'USD' ? '$' : (v.moneda || 'C$');
    const fmt = (n: any) => Number(n).toLocaleString('es-NI', { maximumFractionDigits: 0 });
    if (v.salario_min && v.salario_max) {
      return `${symbol}${fmt(v.salario_min)} – ${symbol}${fmt(v.salario_max)}`;
    }
    if (v.salario_max) return `${symbol}${fmt(v.salario_max)}`;
    if (v.salario_min) return `${symbol}${fmt(v.salario_min)}`;
    return 'Salario a convenir';
  };

  const timeAgo = (dateStr?: string) => {
    if (!dateStr) return 'Reciente';
    const diff = Math.max(1, Math.floor((Date.now() - new Date(dateStr.replace(' ', 'T')).getTime()) / 3600000));
    if (isNaN(diff)) return 'Reciente';
    if (diff < 24) return `${diff} h`;
    return `${Math.floor(diff / 24)} d`;
  };

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar className="cx-home-toolbar">
          <div className="cx-header-row">
            <div className="cx-brand-block">
              <div className="cx-wordmark" aria-label="CONEX">
                <span className="cx-w-navy">CON</span>
                <span className="cx-w-orange">E</span>
                <span className="cx-w-turq">X</span>
              </div>
              <span className="cx-brand-sub">CONECTANDO TALENTO CON OPORTUNIDADES</span>
            </div>

            <div className="cx-header-actions">
              <button
                type="button"
                className="cx-icon-btn"
                aria-label="Notificaciones"
                onClick={() => router.push('/app/notificaciones')}
                style={{ position: 'relative' }}
              >
                <IonIcon icon={notificationsOutline} />
                {unreadCount > 0 && (
                  <span
                    style={{
                      position: 'absolute',
                      top: 4,
                      right: 4,
                      background: '#EF4444',
                      color: '#ffffff',
                      borderRadius: 10,
                      fontSize: 10,
                      fontWeight: 800,
                      minWidth: 16,
                      height: 16,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      padding: '0 3px',
                      boxShadow: '0 0 0 2px #fff',
                    }}
                  >
                    {unreadCount > 9 ? '9+' : unreadCount}
                  </span>
                )}
              </button>
              <button
                type="button"
                className="cx-avatar-btn"
                aria-label="Ir a mi perfil"
                onClick={() => router.push('/app/perfil')}
              >
                {avatarSrc ? (
                  <img src={avatarSrc} alt={firstName} />
                ) : (
                  <IonIcon icon={personOutline} />
                )}
              </button>
            </div>
          </div>
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <IonRefresher slot="fixed" onIonRefresh={onRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        <div className="dash-wrap cx-home-wrap">
          {/* Saludo principal */}
          <div className="cx-greeting">
            <h1 className="cx-greeting-title">Hola, {firstName}</h1>
            <p className="cx-greeting-sub">
              {isEmpresa
                ? 'Panel de reclutamiento y gestión de talento.'
                : 'Encuentra el talento o la oportunidad que necesitas.'}
            </p>
          </div>

          {/* Banner sutil de completitud si el perfil está incompleto */}
          {!isEmpresa && user?.role === 'candidato' && perfilPct < 80 && (
            <button
              type="button"
              className="cx-profile-nudge"
              onClick={() => router.push('/app/perfil')}
            >
              <div className="cx-nudge-info">
                <strong>Tu perfil está al {perfilPct}%</strong>
                <span>Complétalo para aparecer en trabajadores destacados</span>
              </div>
              <div className="cx-nudge-track">
                <div className="cx-nudge-fill" style={{ width: `${perfilPct}%` }} />
              </div>
              <IonIcon icon={chevronForward} />
            </button>
          )}

          {/* Barra de búsqueda limpia */}
          <form className="cx-search-bar" onSubmit={onSearch}>
            <IonIcon icon={searchOutline} className="cx-search-icon" />
            <input
              type="search"
              placeholder={isEmpresa ? 'Buscar candidatos, oficios o talentos...' : 'Buscar trabajos, personas o profesiones...'}
              value={query}
              onChange={e => setQuery(e.target.value)}
              aria-label="Buscar trabajos, personas o profesiones"
            />
          </form>

          {/* Tarjeta de Control para Empresas vs CTA de Candidatos */}
          {isEmpresa ? (
            <div
              style={{
                background: '#1B2A4A',
                color: '#fff',
                borderRadius: 18,
                padding: '16px 18px',
                marginBottom: 18,
                boxShadow: '0 8px 24px rgba(27, 42, 74, 0.28)',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
                <span style={{ fontSize: 12, fontWeight: 700, color: '#0FC6C2', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  {empMetricas?.plan_nombre || 'Panel Empresarial'}
                </span>
                <span style={{ fontSize: 12, background: 'rgba(255,255,255,0.15)', padding: '2px 8px', borderRadius: 10 }}>
                  {empMetricas?.dias_restantes !== null && empMetricas?.dias_restantes !== undefined
                    ? `${empMetricas.dias_restantes} ${empMetricas.dias_restantes === 1 ? 'día restante' : 'días restantes'}`
                    : 'Cuenta activa'}
                </span>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginBottom: 14 }}>
                <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: '10px 12px' }}>
                  <div style={{ fontSize: 11, opacity: 0.8 }}>Vacantes Activas</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#FB923C' }}>
                    {empMetricas ? empMetricas.vacantes_activas : misVacantes.length} / {empMetricas?.limite_vacantes ?? 5}{' '}
                    <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.7 }}>activas</span>
                  </div>
                </div>
                <div style={{ background: 'rgba(255,255,255,0.08)', borderRadius: 12, padding: '10px 12px' }}>
                  <div style={{ fontSize: 11, opacity: 0.8 }}>Postulantes Recibidos</div>
                  <div style={{ fontSize: 18, fontWeight: 800, color: '#0FC6C2' }}>
                    {empMetricas ? empMetricas.postulantes_totales : misVacantes.reduce((acc, v) => acc + Number(v.total_postulantes || 0), 0)}{' '}
                    <span style={{ fontSize: 11, fontWeight: 400, opacity: 0.7 }}>
                      {empMetricas && empMetricas.postulantes_nuevos > 0
                        ? `(${empMetricas.postulantes_nuevos} nuevos)`
                        : 'en total'}
                    </span>
                  </div>
                </div>
              </div>

              <button
                type="button"
                onClick={() => router.push('/app/mis-vacantes?crear=1')}
                style={{
                  width: '100%',
                  background: '#F97316',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 12,
                  padding: '12px 14px',
                  fontWeight: 700,
                  fontSize: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: 'pointer',
                  boxShadow: '0 4px 14px rgba(249, 115, 22, 0.35)',
                }}
              >
                <IonIcon icon={briefcaseOutline} />
                + Publicar o Administrar Vacantes
              </button>
            </div>
          ) : (
            <div className="cx-dual-cta">
              <button
                type="button"
                className="cx-cta-box cx-cta-navy"
                onClick={() => router.push('/app/buscar')}
              >
                <div className="cx-cta-icon">
                  <IonIcon icon={briefcaseOutline} />
                </div>
                <div className="cx-cta-text">
                  <strong>Busco trabajo</strong>
                  <span>Encuentra tu próxima oportunidad</span>
                </div>
                <IonIcon icon={chevronForward} className="cx-cta-arrow" />
              </button>

              <button
                type="button"
                className="cx-cta-box cx-cta-orange"
                onClick={() => router.push('/app/contactos')}
              >
                <div className="cx-cta-icon">
                  <IonIcon icon={peopleOutline} />
                </div>
                <div className="cx-cta-text">
                  <strong>Buscar servicios</strong>
                  <span>Técnicos y profesionales verificados</span>
                </div>
                <IonIcon icon={chevronForward} className="cx-cta-arrow" />
              </button>
            </div>
          )}

          {loading ? (
            <div className="dash-loading"><IonSpinner name="crescent" /></div>
          ) : (
            <>
              {/* Si es empresa, sección destacada de sus vacantes */}
              {isEmpresa && (
                <section className="cx-section">
                  <div className="section-head">
                    <h3 className="dash-section">Mis vacantes y postulantes</h3>
                    <button
                      type="button"
                      className="cx-link-all"
                      onClick={() => router.push('/app/mis-vacantes')}
                    >
                      Gestionar todas <IonIcon icon={chevronForward} />
                    </button>
                  </div>
                  {misVacantes.length === 0 ? (
                    <div
                      style={{
                        background: 'var(--ion-card-background)',
                        borderRadius: 14,
                        padding: '20px 16px',
                        border: '1.5px dashed var(--cx-border)',
                        textAlign: 'center',
                      }}
                    >
                      <IonIcon icon={briefcaseOutline} style={{ fontSize: 32, color: 'var(--cx-muted)', marginBottom: 6 }} />
                      <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--cx-muted)' }}>
                        Aún no has publicado vacantes. Tienes 5 vacantes gratis en tu mes de prueba.
                      </p>
                      <button
                        type="button"
                        onClick={() => router.push('/app/mis-vacantes?crear=1')}
                        style={{
                          background: '#1B2A4A',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 10,
                          padding: '8px 16px',
                          fontSize: 13,
                          fontWeight: 700,
                          cursor: 'pointer',
                        }}
                      >
                        + Publicar primera vacante
                      </button>
                    </div>
                  ) : (
                    misVacantes.slice(0, 4).map(v => (
                      <IonItem key={v.id} className="vac-item" routerLink="/app/mis-vacantes" detail>
                        <IonLabel>
                          <h3>{toSentenceCase(v.titulo)}</h3>
                          <p><IonIcon icon={locationOutline} /> {v.ciudad || 'Sin ubicación'} · {v.modalidad}</p>
                          <IonNote style={{ color: 'var(--cx-turq-text)', fontWeight: 600 }}>
                            <IonIcon icon={peopleOutline} /> {v.total_postulantes ?? 0} candidatos postulados
                          </IonNote>
                        </IonLabel>
                        <IonBadge color={v.estado === 'publicada' ? 'success' : 'medium'} slot="end">
                          {v.estado}
                        </IonBadge>
                      </IonItem>
                    ))
                  )}
                </section>
              )}

              {/* 1. Trabajadores / Talentos destacados (Carrusel horizontal) */}
              <section className="cx-section">
                <div className="section-head">
                  <h3 className="dash-section">
                    {isEmpresa ? 'Talentos y Profesionales disponibles' : 'Trabajadores destacados'}
                  </h3>
                  <button
                    type="button"
                    className="cx-link-all"
                    onClick={() => router.push(isEmpresa ? '/app/talentos?modo=servicios' : '/app/contactos')}
                  >
                    Ver todos <IonIcon icon={chevronForward} />
                  </button>
                </div>

                {prestadores.length === 0 ? (
                  <p className="dash-empty">Aún no hay trabajadores registrados en el directorio.</p>
                ) : (
                  <div className="cx-workers-carousel">
                    {prestadores.map((s: any) => (
                      <div
                        key={s.id}
                        className="cx-worker-card-wrap"
                        style={{ position: 'relative' }}
                      >
                        <button
                          type="button"
                          className="cx-worker-card"
                          onClick={() => setServicioDetalle(s)}
                        >
                          <div className="cx-worker-photo">
                            {s.avatar_url && !brokenAvatars[String(s.id)] ? (
                              <img
                                src={s.avatar_url}
                                alt={s.nombre_publico}
                                onError={() => setBrokenAvatars(prev => ({ ...prev, [String(s.id)]: true }))}
                              />
                            ) : (
                              <div className="cx-worker-fallback">
                                {(s.nombre_publico || s.oficio || 'T')[0].toUpperCase()}
                              </div>
                            )}
                          </div>
                          <div className="cx-worker-body">
                            {Number(s.disponible) === 1 ? (
                              <span className="cx-disp-pill on">
                                <span className="cx-disp-dot" />
                                Disponible ahora
                              </span>
                            ) : (
                              <span className="cx-disp-pill ready">
                                Servicio activo
                              </span>
                            )}

                            <div className="cx-worker-title-row">
                              <div className="cx-worker-name">{toUpperName(s.nombre_publico)}</div>
                              <IonIcon icon={chevronForward} className="cx-worker-chev" />
                            </div>
                            <div className="cx-worker-role">{toSentenceCase(s.oficio)}</div>

                            {Number(s.verificado) === 1 ? (
                              <div className="cx-worker-rating">
                                <IonIcon icon={shieldCheckmark} className="cx-star-icon" />
                                <strong>Verificado</strong>
                              </div>
                            ) : (
                              <div className="cx-worker-rating">
                                <IonIcon icon={star} className="cx-star-icon" />
                                <span>{s.precio_desde ? `Desde C$${Number(s.precio_desde).toLocaleString('es-NI')}` : 'Tarifa a convenir'}</span>
                              </div>
                            )}

                            <div className="cx-worker-meta">
                              <IonIcon icon={locationOutline} />
                              <span>{s.ciudad || s.zona || 'Managua'}</span>
                            </div>
                            <div className="cx-worker-meta">
                              <IonIcon icon={briefcaseOutline} />
                              <span>{s.experiencia_label || 'Experiencia verificada'}</span>
                            </div>
                          </div>
                        </button>
                        <button
                          type="button"
                          className="cx-worker-chat-btn"
                          title={`Chatear con ${s.nombre_publico}`}
                          onClick={(e) => { e.stopPropagation(); contactarPrestador(s); }}
                          aria-label="Abrir chat tipo Messenger"
                        >
                          <IonIcon icon={chatbubbleEllipsesOutline} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>

              {/* 2. Oportunidades laborales (solo para candidatos) */}
              {!isEmpresa && (
                <section className="cx-section">
                  <div className="section-head">
                    <h3 className="dash-section">Oportunidades laborales</h3>
                    <button
                      type="button"
                      className="cx-link-all"
                      onClick={() => router.push('/app/buscar')}
                    >
                      Ver todos <IonIcon icon={chevronForward} />
                    </button>
                  </div>

                  {oportunidades.length === 0 ? (
                    <p className="dash-empty">No hay vacantes publicadas en este momento.</p>
                  ) : (
                    <div className="cx-jobs-stack">
                      {oportunidades.map((v: any, idx: number) => {
                        const isUrgente = Number(v.destacada) === 1 || idx === 0;
                        return (
                          <IonCard
                            key={v.id}
                            className="cx-opp-card"
                            routerLink={`/app/vacante/${v.slug}`}
                          >
                            <IonCardContent className="cx-opp-content">
                              <div className="cx-opp-left">
                                <div className="cx-opp-logo">
                                  {v.empresa_logo_url ? (
                                    <img src={v.empresa_logo_url} alt={v.empresa_nombre} loading="lazy" />
                                  ) : (
                                    <div className="cx-opp-logo-fallback">
                                      {(v.empresa_nombre || 'C')[0]}
                                    </div>
                                  )}
                                </div>
                                {v.poster_url ? (
                                  <img src={v.poster_url} alt={v.titulo} className="cx-opp-thumb" loading="lazy" />
                                ) : (
                                  <div className="cx-opp-thumb cx-opp-thumb-fallback">
                                    <IonIcon icon={catIcon(v.categoria_nombre || v.titulo || '')} />
                                  </div>
                                )}
                              </div>

                              <div className="cx-opp-main">
                                <div className="cx-opp-top">
                                  <span className="cx-opp-company">{toUpperName(v.empresa_nombre) || 'Empresa verificada'}</span>
                                  <span className={`cx-opp-badge ${isUrgente ? 'urgente' : 'nuevo'}`}>
                                    {isUrgente ? 'URGENTE' : 'NUEVO'}
                                  </span>
                                </div>

                                <h4 className="cx-opp-title">{v.titulo}</h4>

                                <div className="cx-opp-details">
                                  <div className="cx-opp-detail-line">
                                    <IonIcon icon={locationOutline} />
                                    <span>{v.ciudad || 'Managua'}</span>
                                  </div>
                                  <div className="cx-opp-detail-line">
                                    <IonIcon icon={cashOutline} />
                                    <span>{formatSalario(v)}</span>
                                  </div>
                                  <div className="cx-opp-detail-line">
                                    <IonIcon icon={timeOutline} />
                                    <span>
                                      {v.tipo_contrato_nombre
                                        || (v.modalidad === 'presencial' ? 'Tiempo completo' : v.modalidad)}
                                    </span>
                                  </div>
                                </div>
                              </div>

                              <IonIcon icon={chevronForward} className="cx-opp-chev" />
                            </IonCardContent>
                          </IonCard>
                        );
                      })}
                    </div>
                  )}
                </section>
              )}

              {/* 3. Grupos de trabajo / Especialidades */}
              {categorias.length > 0 && (
                <section className="cx-section">
                  <div className="section-head">
                    <h3 className="dash-section">
                      {isEmpresa ? 'Especialidades de Personal' : 'Grupos de trabajo'}
                    </h3>
                    <button
                      type="button"
                      className="cx-link-all"
                      onClick={() => router.push(isEmpresa ? '/app/talentos?modo=servicios' : '/app/categorias')}
                    >
                      Ver todos <IonIcon icon={chevronForward} />
                    </button>
                  </div>

                  <div className="cx-groups-grid">
                    {categorias.slice(0, 4).map((c: any) => {
                      const count = (Number(c.total_miembros || 0) + Number(c.total_vacantes || 0)) || 12;
                      return (
                        <button
                          key={c.id}
                          type="button"
                          className="cx-group-card"
                          onClick={() => {
                            if (isEmpresa) {
                              router.push(`/app/talentos?modo=servicios&cat=${c.id}&cat_nombre=${encodeURIComponent(c.nombre)}`);
                            } else {
                              router.push(`/app/contactos?modo=servicios&cat=${c.id}&cat_nombre=${encodeURIComponent(c.nombre)}`);
                            }
                          }}
                        >
                          <div className="cx-group-icon">
                            <IonIcon icon={catIcon(c.nombre)} />
                          </div>
                          <div className="cx-group-info">
                            <strong>{c.nombre}</strong>
                            <span>{isEmpresa ? `${count} disponibles` : `${count} miembros`}</span>
                          </div>
                          <IonIcon icon={chevronForward} className="cx-group-chev" />
                        </button>
                      );
                    })}
                  </div>
                </section>
              )}

              {/* 4. Tablón de anuncios (solo para candidatos) */}
              {!isEmpresa && anuncios.length > 0 && (
                <section className="cx-section">
                  <div className="section-head">
                    <h3 className="dash-section">Tablón de anuncios</h3>
                    <button
                      type="button"
                      className="cx-link-all"
                      onClick={() => router.push('/app/buscar')}
                    >
                      Ver todos <IonIcon icon={chevronForward} />
                    </button>
                  </div>

                  <div className="cx-board-list">
                    {anuncios.map((a: any) => (
                      <button
                        key={`board-${a.id}`}
                        type="button"
                        className="cx-board-card"
                        onClick={() => router.push(`/app/vacante/${a.slug}`)}
                      >
                        <div className="cx-board-img">
                          {a.poster_url || a.empresa_logo_url ? (
                            <img src={a.poster_url || a.empresa_logo_url} alt={a.titulo} loading="lazy" />
                          ) : (
                            <div className="cx-board-img-fallback">
                              <IonIcon icon={briefcaseOutline} />
                            </div>
                          )}
                        </div>
                        <div className="cx-board-info">
                          <strong>{a.titulo}</strong>
                          <span>
                            {toUpperName(a.empresa_nombre) || 'Anuncio verificado'} · {timeAgo(a.fecha_publicacion || a.created_at)}
                          </span>
                        </div>
                        <IonIcon icon={chevronForward} className="cx-group-chev" />
                      </button>
                    ))}
                  </div>
                </section>
              )}
            </>
          )}
        </div>
      </IonContent>

      {/* Sheet Modal de Detalle de Servicio antes de contactar */}
      <ServicioDetalleModal
        servicio={servicioDetalle}
        isOpen={!!servicioDetalle}
        onClose={() => setServicioDetalle(null)}
        onContactar={contactarPrestador}
      />

      {/* Sheet Modal de Chat tipo Messenger para contactar al trabajador */}
      <ChatContactModal
        prestador={prestadorChat}
        isOpen={!!prestadorChat}
        onClose={() => setPrestadorChat(null)}
      />
    </IonPage>
  );
};

export default Dashboard;
