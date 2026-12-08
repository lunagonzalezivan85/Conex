import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  IonContent, IonPage, IonHeader, IonToolbar, IonTitle,
  IonButton, IonIcon, IonBadge, IonSpinner, IonItem, IonLabel,
  IonNote, IonModal, IonInput, IonTextarea,
  IonRefresher, IonRefresherContent, RefresherEventDetail, useIonRouter,
} from '@ionic/react';
import {
  briefcaseOutline, addOutline, locationOutline, timeOutline,
  peopleOutline, cashOutline, closeOutline, checkmarkCircleOutline,
  chatbubbleEllipsesOutline, alertCircleOutline, trashOutline,
  chevronForward, eyeOutline, logoWhatsapp, documentTextOutline,
  callOutline, checkmarkOutline, gridOutline, laptopOutline,
  pencilOutline, lockClosedOutline, chevronDownOutline, chevronUpOutline,
  warningOutline,
} from 'ionicons/icons';
import { empresaApi, vacantesApi, ApiError, getToken } from '../services/api';
import { useAuth } from '../context/AuthContext';
import '../theme/app.css';
import { useCxToast, useCxAlert } from '../utils/cxFeedback';
import { toSentenceCase, toUpperName } from '../utils/text';
import CxAutocomplete from '../components/CxAutocomplete';

const cleanPhone = (tel?: string | null) => {
  if (!tel) return '';
  const digits = tel.replace(/\D/g, '');
  return digits.length === 8 ? `505${digits}` : digits;
};

/** 6000 → "6,000" mientras escribe */
const formatMiles = (v: string) => {
  const digits = v.replace(/\D/g, '').slice(0, 9);
  return digits ? Number(digits).toLocaleString('en-US') : '';
};

const monedaSimbolo = (m?: string) => (m === 'USD' ? '$' : 'C$');

const getInitials = (name?: string) => {
  if (!name) return 'CX';
  const parts = name.trim().split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const MODALIDADES = [
  { v: 'presencial', t: 'Presencial' },
  { v: 'remoto', t: 'Remoto' },
  { v: 'hibrido', t: 'Híbrido' },
];

const CIUDADES = [
  'Managua', 'León', 'Granada', 'Masaya', 'Chinandega',
  'Matagalpa', 'Estelí', 'Rivas', 'Carazo', 'Chontales',
];

const CATEGORIAS_FALLBACK = [
  { id: 8, nombre: 'Construcción y Obra' },
  { id: 2, nombre: 'Hostelería y Turismo' },
  { id: 9, nombre: 'Transporte y Logística' },
  { id: 5, nombre: 'Ventas y Marketing' },
  { id: 3, nombre: 'Seguridad' },
  { id: 12, nombre: 'Agricultura y Ganadería' },
  { id: 1, nombre: 'Programación y Tecnología' },
  { id: 4, nombre: 'Administración y Finanzas' },
  { id: 6, nombre: 'Salud' },
  { id: 14, nombre: 'Ingeniería' },
  { id: 15, nombre: 'Atención al Cliente' },
  { id: 7, nombre: 'Educación' },
  { id: 10, nombre: 'Diseño y Creatividad' },
  { id: 11, nombre: 'Recursos Humanos' },
  { id: 13, nombre: 'Legal y Jurídico' },
];

const MisVacantes: React.FC = () => {
  const router = useIonRouter();
  const location = useLocation();
  const { user } = useAuth();
  const [presentToast] = useCxToast();
  const [presentAlert] = useCxAlert();

  // Guard: esta pantalla es solo para rol empresa
  const role = (user?.role || '').toLowerCase().trim();
  const isEmpresa = role === 'empresa' || (role !== 'candidato' && Boolean(user?.empresa));
  useEffect(() => {
    if (user && !isEmpresa) router.push('/app/dashboard', 'root', 'replace');
  }, [user, isEmpresa, router]);

  const [loading, setLoading] = useState(true);
  const [vacantes, setVacantes] = useState<any[]>([]);
  const [categorias, setCategorias] = useState<any[]>(CATEGORIAS_FALLBACK);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  // Modal Crear Vacante
  const [showCrear, setShowCrear] = useState(false);
  const [busyCrear, setBusyCrear] = useState(false);
  const [errorCrear, setErrorCrear] = useState('');

  const [titulo, setTitulo] = useState('');
  const [categoriaId, setCategoriaId] = useState<number | string>('');
  const [modalidad, setModalidad] = useState('presencial');
  const [ciudad, setCiudad] = useState('Managua');
  const [salarioMin, setSalarioMin] = useState('');
  const [salarioMax, setSalarioMax] = useState('');
  const [moneda, setMoneda] = useState<'NIO' | 'USD'>('NIO');
  const [aniosExp, setAniosExp] = useState('0');
  const [numVacantes, setNumVacantes] = useState('1');
  const [fechaCierre, setFechaCierre] = useState('');
  const [descripcion, setDescripcion] = useState('');
  const [funciones, setFunciones] = useState('');
  const [reqCatalog, setReqCatalog] = useState<any[]>([]);
  const [habCatalog, setHabCatalog] = useState<any[]>([]);
  const [reqSel, setReqSel] = useState<Record<number, 'obligatorio' | 'deseable'>>({});
  const [habSel, setHabSel] = useState<Record<number, 'obligatorio' | 'deseable'>>({});
  const [showReqAvanzado, setShowReqAvanzado] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [loadingEdit, setLoadingEdit] = useState(false);

  // Modal Ver Postulantes
  const [vacanteSel, setVacanteSel] = useState<any | null>(null);
  const [postulantes, setPostulantes] = useState<any[]>([]);
  const [loadingPost, setLoadingPost] = useState(false);
  const [postulanteSel, setPostulanteSel] = useState<any | null>(null);
  const [actingChatPost, setActingChatPost] = useState(false);

  const cargar = async () => {
    try {
      const [res, f] = await Promise.all([
        empresaApi.vacantes({ per_page: 20 }),
        vacantesApi.filtros().catch(() => null),
      ]);
      setVacantes(res?.data || []);
      const cats = f?.categorias || f?.data?.categorias || [];
      if (cats && cats.length > 0) {
        setCategorias(cats);
      }
      setReqCatalog(f?.requisitos || f?.data?.requisitos || []);
      setHabCatalog(f?.habilidades || f?.data?.habilidades || []);
    } catch {
      presentToast({ message: 'No se pudieron cargar tus vacantes', duration: 2000, color: 'warning' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (isEmpresa) cargar();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isEmpresa]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    if (params.get('crear') === '1') {
      setShowCrear(true);
    }
  }, [location.search]);

  const onRefresh = async (e: CustomEvent<RefresherEventDetail>) => {
    await cargar();
    e.detail.complete();
  };

  const resetForm = () => {
    setTitulo('');
    setCategoriaId('');
    setModalidad('presencial');
    setCiudad('Managua');
    setSalarioMin('');
    setSalarioMax('');
    setMoneda('NIO');
    setAniosExp('0');
    setNumVacantes('1');
    setFechaCierre('');
    setDescripcion('');
    setFunciones('');
    setReqSel({});
    setHabSel({});
    setShowReqAvanzado(false);
    setEditingId(null);
    setErrorCrear('');
  };

  const abrirEditar = async (v: any) => {
    setLoadingEdit(true);
    try {
      const res = await empresaApi.vacante(v.id);
      const d = res?.data || v;
      setTitulo(d.titulo || '');
      setCategoriaId(d.categoria_id || '');
      setModalidad(d.modalidad || 'presencial');
      setCiudad(d.ciudad || 'Managua');
      setSalarioMin(d.salario_min ? Number(d.salario_min).toLocaleString() : '');
      setSalarioMax(d.salario_max ? Number(d.salario_max).toLocaleString() : '');
      setMoneda(d.moneda === 'USD' ? 'USD' : 'NIO');
      setAniosExp(String(d.anios_experiencia ?? '0'));
      setNumVacantes(String(d.vacantes_disponibles ?? '1'));
      setFechaCierre(d.fecha_cierre ? String(d.fecha_cierre).slice(0, 10) : '');
      setDescripcion(d.descripcion || '');
      setFunciones(d.funciones || '');
      const rSel: Record<number, 'obligatorio' | 'deseable'> = {};
      (d.requisitos || []).forEach((r: any) => { if (r.requisito_id) rSel[r.requisito_id] = r.tipo === 'deseable' ? 'deseable' : 'obligatorio'; });
      setReqSel(rSel);
      const hSel: Record<number, 'obligatorio' | 'deseable'> = {};
      (d.habilidades || []).forEach((h: any) => { if (h.habilidad_id) hSel[h.habilidad_id] = h.tipo === 'deseable' ? 'deseable' : 'obligatorio'; });
      setHabSel(hSel);
      setEditingId(v.id);
      setShowCrear(true);
    } catch {
      presentToast({ message: 'No se pudo cargar la vacante para editar', duration: 2500, color: 'danger' });
    } finally {
      setLoadingEdit(false);
    }
  };

  const handleCrearVacante = async (e?: React.FormEvent) => {
    if (e && e.preventDefault) e.preventDefault();
    if (busyCrear) return;
    setErrorCrear('');

    if (!editingId && vacantes.length >= 5) {
      setErrorCrear('Has alcanzado el límite de 5 vacantes de tu mes de prueba gratuito. Consulta planes para ampliar.');
      return;
    }
    const t = titulo.trim();
    if (!t || t.length < 3) {
      setErrorCrear('Ingresa un título de al menos 3 caracteres');
      return;
    }
    if (!categoriaId) {
      setErrorCrear('Selecciona una categoría para la vacante');
      return;
    }
    const d = descripcion.trim();
    if (!d || d.length < 10) {
      setErrorCrear('Ingresa una descripción clara de al menos 10 caracteres');
      return;
    }

    const sMin = salarioMin.trim() !== '' ? Number(salarioMin.replace(/,/g, '')) : null;
    const sMax = salarioMax.trim() !== '' ? Number(salarioMax.replace(/,/g, '')) : null;

    if (sMin !== null && isNaN(sMin)) {
      setErrorCrear('El salario mínimo debe ser un número válido');
      return;
    }
    if (sMax !== null && isNaN(sMax)) {
      setErrorCrear('El salario máximo debe ser un número válido');
      return;
    }
    if (sMin !== null && sMax !== null && sMax < sMin) {
      setErrorCrear('El salario máximo no puede ser menor al salario mínimo');
      return;
    }

    setBusyCrear(true);
    try {
      const payload = {
        titulo: toSentenceCase(t),
        categoria_id: Number(categoriaId),
        modalidad,
        ciudad,
        salario_min: sMin,
        salario_max: sMax,
        moneda,
        anios_experiencia: Number(aniosExp) || 0,
        vacantes_disponibles: Number(numVacantes) || 1,
        fecha_cierre: fechaCierre || null,
        descripcion: d,
        funciones: funciones.trim() || null,
        estado: 'publicada',
        requisitos: Object.entries(reqSel).map(([id, tipo]) => ({ requisito_id: Number(id), tipo })),
        habilidades: Object.entries(habSel).map(([id, tipo]) => ({ habilidad_id: Number(id), tipo })),
      };
      if (editingId) {
        await empresaApi.actualizarVacante(editingId, payload);
      } else {
        await empresaApi.crearVacante(payload);
      }

      presentToast({ message: editingId ? '¡Vacante actualizada!' : '¡Vacante publicada con éxito!', duration: 2500, color: 'success' });
      setShowCrear(false);
      resetForm();
      cargar();
    } catch (err) {
      const e = err as ApiError;
      let msg = e.error || 'No se pudo publicar la vacante';
      if (e.errors && typeof e.errors === 'object') {
        const errorList = Object.values(e.errors);
        if (errorList.length > 0) {
          msg = String(errorList[0]);
        }
      }
      setErrorCrear(msg);
      presentToast({ message: msg, duration: 4000, color: 'danger' });
    } finally {
      setBusyCrear(false);
    }
  };

  const confirmarEliminar = (v: any) => {
    presentAlert({
      header: 'Eliminar Vacante',
      subHeader: v.titulo,
      message: '¿Estás seguro de que deseas eliminar esta vacante? Se removerá de las búsquedas y liberará 1 cupo en tu plan.',
      buttons: [
        { text: 'Cancelar', role: 'cancel' },
        {
          text: 'Eliminar',
          role: 'destructive',
          handler: async () => {
            setDeletingId(v.id);
            try {
              await empresaApi.eliminarVacante(v.id);
              presentToast({ message: 'Vacante eliminada correctamente', duration: 2500, color: 'success' });
              await cargar();
            } catch (err: any) {
              presentToast({ message: err?.error || 'No se pudo eliminar la vacante', duration: 3000, color: 'danger' });
            } finally {
              setDeletingId(null);
            }
          },
        },
      ],
    });
  };

  const abrirPostulantes = async (v: any) => {
    setVacanteSel(v);
    setLoadingPost(true);
    try {
      const res = await empresaApi.postulaciones(v.id);
      setPostulantes(res?.data || []);
    } catch {
      // Evitar mensaje de error al cargar postulaciones
      setPostulantes([]);
    } finally {
      setLoadingPost(false);
    }
  };

  const cambiarEstado = async (postulacionId: number, nuevoEstado: string) => {
    try {
      await empresaApi.cambiarEstadoPostulacion(postulacionId, nuevoEstado);
      setPostulantes(prev =>
        prev.map(p => (p.id === postulacionId ? { ...p, estado: nuevoEstado } : p))
      );
      if (postulanteSel && postulanteSel.id === postulacionId) {
        setPostulanteSel((prev: any) => (prev ? { ...prev, estado: nuevoEstado } : null));
      }
      const labels: Record<string, string> = {
        contratado: 'Contratado',
        en_revision: 'En revisión',
        rechazada: 'Descartado',
      };
      presentToast({
        message: `Postulante marcado como ${labels[nuevoEstado] || nuevoEstado}`,
        duration: 2200,
        color: nuevoEstado === 'contratado' ? 'success' : nuevoEstado === 'rechazada' ? 'medium' : 'primary',
      });
    } catch {
      presentToast({ message: 'No se pudo cambiar el estado', duration: 2000, color: 'danger' });
    }
  };

  const abrirChatPostulante = async (p: any) => {
    if (p.contacto_id) {
      setPostulanteSel(null);
      setVacanteSel(null);
      const cNombre = `${p.nombre || ''} ${p.apellido || ''}`.trim() || 'Candidato';
      const cOficio = p.profesion || vacanteSel?.titulo || 'Candidato';
      const cAvatar = p.avatar ? (p.avatar.startsWith('http') ? p.avatar : `/uploads/${p.avatar}`) : '';
      const cTel = p.cand_telefono || p.telefono || p.auth_telefono || '';
      router.push(
        `/app/chat?contacto_id=${p.contacto_id}&nombre=${encodeURIComponent(cNombre)}&oficio=${encodeURIComponent(cOficio)}&avatar=${encodeURIComponent(cAvatar)}&telefono=${encodeURIComponent(cTel)}`
      );
      return;
    }
    setActingChatPost(true);
    try {
      const res = await empresaApi.iniciarChatPostulante(p.id);
      setPostulanteSel(null);
      setVacanteSel(null);
      router.push(
        `/app/chat?contacto_id=${res.contacto_id}&nombre=${encodeURIComponent(res.nombre)}&oficio=${encodeURIComponent(res.oficio || '')}&avatar=${encodeURIComponent(res.avatar_url || '')}&telefono=${encodeURIComponent(res.telefono || '')}`
      );
    } catch {
      presentToast({ message: 'No se pudo abrir el chat con el postulante', duration: 2500, color: 'danger' });
    } finally {
      setActingChatPost(false);
    }
  };

  return (
    <IonPage>
      <IonHeader>
        <IonToolbar className="cx-home-toolbar">
          <IonTitle style={{ fontWeight: 800, fontSize: 18, color: 'var(--ion-text-color)' }}>
            Mis Vacantes
          </IonTitle>
        </IonToolbar>
      </IonHeader>

      <IonContent className="ion-padding">
        <IonRefresher slot="fixed" onIonRefresh={onRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        {/* Banner de cuota Free Trial */}
        <div
          style={{
            background: '#1B2A4A',
            color: '#fff',
            padding: '14px 16px',
            borderRadius: 16,
            marginBottom: 18,
            boxShadow: '0 6px 18px rgba(27, 42, 74, 0.25)',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
            <span style={{ fontSize: 12, fontWeight: 700, color: '#0FC6C2', textTransform: 'uppercase' }}>
              Mes de Prueba Gratis (USD)
            </span>
            <IonBadge color={vacantes.length >= 5 ? 'warning' : 'success'}>
              {vacantes.length} / 5 vacantes usadas
            </IonBadge>
          </div>
          <div style={{ fontSize: 13, opacity: 0.9 }}>
            Tienes hasta <strong>5 vacantes simultáneas</strong> incluidas durante tus 30 días de prueba.
          </div>
        </div>

        {/* Botón Acción Crear */}
        <div style={{ marginBottom: 18 }}>
          <IonButton
            expand="block"
            className="auth-btn"
            disabled={vacantes.length >= 5}
            onClick={() => setShowCrear(true)}
          >
            <IonIcon icon={addOutline} slot="start" />
            {vacantes.length >= 5 ? 'Límite de prueba alcanzado (5/5)' : 'Publicar Nueva Vacante'}
          </IonButton>
        </div>

        {/* Listado de Vacantes */}
        {loading ? (
          <div style={{ textAlign: 'center', padding: 40 }}>
            <IonSpinner name="crescent" />
            <p style={{ color: 'var(--cx-muted)', fontSize: 13 }}>Cargando vacantes...</p>
          </div>
        ) : vacantes.length === 0 ? (
          <div
            style={{
              textAlign: 'center',
              padding: '40px 20px',
              background: 'var(--cx-surface)',
              borderRadius: 16,
              border: '1.5px dashed var(--cx-border)',
            }}
          >
            <IonIcon icon={briefcaseOutline} style={{ fontSize: 48, color: 'var(--cx-muted)', marginBottom: 10 }} />
            <h3 style={{ fontSize: 17, fontWeight: 700, color: 'var(--ion-text-color)', margin: '0 0 6px' }}>
              No has publicado vacantes aún
            </h3>
            <p style={{ fontSize: 13, color: 'var(--cx-muted)', margin: '0 0 16px' }}>
              Comienza publicando tu primera oferta de trabajo para recibir postulaciones de candidatos verificados.
            </p>
            <IonButton size="small" onClick={() => setShowCrear(true)}>
              Crear mi primera vacante gratis
            </IonButton>
          </div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {vacantes.map(v => (
              <div
                key={v.id}
                style={{
                  background: 'var(--ion-card-background)',
                  borderRadius: 16,
                  padding: 16,
                  border: '1px solid var(--cx-border)',
                  boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                  <h3 style={{ fontSize: 16, fontWeight: 700, color: 'var(--ion-text-color)', margin: 0 }}>
                    {v.titulo}
                  </h3>
                  <IonBadge color={v.estado === 'publicada' ? 'success' : 'medium'}>
                    {v.estado}
                  </IonBadge>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, fontSize: 12, color: 'var(--cx-muted)', marginBottom: 12 }}>
                  <span><IonIcon icon={locationOutline} /> {v.ciudad} ({v.modalidad})</span>
                  {v.salario_max && (
                    <span><IonIcon icon={cashOutline} /> {monedaSimbolo(v.moneda)}{Number(v.salario_min || 0).toLocaleString()} - {monedaSimbolo(v.moneda)}{Number(v.salario_max).toLocaleString()} {v.moneda || 'NIO'}</span>
                  )}
                  <span><IonIcon icon={timeOutline} /> {v.vacantes_disponibles} plaza(s)</span>
                  <span><IonIcon icon={timeOutline} /> Publicada {new Date(v.fecha_publicacion || v.created_at).toLocaleDateString('es-NI', { day: 'numeric', month: 'short' })}</span>
                  {v.fecha_cierre && (
                    <span style={{ color: '#F97316' }}><IonIcon icon={timeOutline} /> Cierra {new Date(v.fecha_cierre).toLocaleDateString('es-NI', { day: 'numeric', month: 'short' })}</span>
                  )}
                </div>

                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', paddingTop: 10, borderTop: '1px solid #F1F5F9' }}>
                  <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--cx-turq-text)' }}>
                    {v.total_postulantes ?? 0} candidatos postulados
                  </span>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <button
                      type="button"
                      onClick={() => abrirPostulantes(v)}
                      aria-label="Ver postulantes"
                      title="Ver postulantes"
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        border: '1.5px solid currentColor',
                        background: 'rgba(15,198,194,.12)',
                        color: 'var(--cx-turq-text)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <IonIcon icon={peopleOutline} style={{ fontSize: 22 }} />
                    </button>
                    <button
                      type="button"
                      onClick={() => abrirEditar(v)}
                      disabled={loadingEdit}
                      aria-label="Editar vacante"
                      title="Editar vacante"
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        border: '1.5px solid currentColor',
                        background: 'rgba(27,42,74,.08)',
                        color: 'var(--cx-navy)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      {loadingEdit ? <IonSpinner name="crescent" style={{ width: 18, height: 18 }} /> : <IonIcon icon={pencilOutline} style={{ fontSize: 20 }} />}
                    </button>
                    <button
                      type="button"
                      onClick={() => router.push(`/app/vacante/${v.slug || v.id}`)}
                      aria-label="Vista previa de la vacante"
                      title="Vista previa de la vacante"
                      style={{
                        width: 44,
                        height: 44,
                        borderRadius: '50%',
                        border: '1.5px solid currentColor',
                        background: 'rgba(27,42,74,.08)',
                        color: 'var(--cx-navy)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        cursor: 'pointer',
                        flexShrink: 0,
                      }}
                    >
                      <IonIcon icon={eyeOutline} style={{ fontSize: 22 }} />
                    </button>
                    <IonButton
                      size="small"
                      fill="clear"
                      color="danger"
                      disabled={deletingId === v.id}
                      onClick={() => confirmarEliminar(v)}
                      title="Eliminar vacante"
                      style={{ textTransform: 'none', '--padding-start': '6px', '--padding-end': '6px' }}
                    >
                      {deletingId === v.id ? (
                        <IonSpinner name="crescent" style={{ width: 16, height: 16 }} />
                      ) : (
                        <IonIcon icon={trashOutline} slot="icon-only" />
                      )}
                    </IonButton>
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Modal Crear Vacante */}
        <IonModal isOpen={showCrear} onDidDismiss={() => { setShowCrear(false); resetForm(); }}>
          <IonHeader>
            <IonToolbar>
              <IonTitle style={{ fontSize: 17, fontWeight: 700 }}>{editingId ? 'Editar Vacante' : 'Nueva Vacante de Empleo'}</IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setShowCrear(false)}>
                <IonIcon icon={closeOutline} />
              </IonButton>
            </IonToolbar>
          </IonHeader>

          <IonContent className="ion-padding">
            <form onSubmit={handleCrearVacante}>
              <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--ion-text-color)', display: 'block', marginBottom: 4 }}>
                Título del puesto o vacante *
              </label>
              <IonItem className="auth-item" lines="none">
                <IonInput
                  placeholder="Ej. Técnico de Refrigeración"
                  value={titulo}
                  onIonInput={e => setTitulo(e.detail.value ?? '')}
                  required
                />
              </IonItem>

              <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--ion-text-color)', display: 'block', marginBottom: 4 }}>
                Categoría / Rubro *
              </label>
              <CxAutocomplete
                value={categoriaId}
                onChange={v => setCategoriaId(v)}
                options={categorias.map(c => ({ value: c.id, label: c.nombre }))}
                placeholder="Buscar categoría…"
                icon={gridOutline}
                strict
              />

              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10 }}>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--ion-text-color)', display: 'block', marginBottom: 4 }}>
                    Modalidad *
                  </label>
                  <CxAutocomplete
                    value={modalidad}
                    onChange={v => setModalidad(String(v))}
                    options={MODALIDADES.map(m => ({ value: m.v, label: m.t }))}
                    placeholder="Buscar modalidad…"
                    icon={laptopOutline}
                    strict
                  />
                </div>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--ion-text-color)', display: 'block', marginBottom: 4 }}>
                    Ciudad / Ubicación *
                  </label>
                  <CxAutocomplete
                    value={ciudad}
                    onChange={v => setCiudad(String(v))}
                    options={CIUDADES}
                    placeholder="Buscar ciudad…"
                    icon={locationOutline}
                    strict
                  />
                </div>
              </div>

              <div>
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--cx-muted)', display: 'block', marginBottom: 4 }}>
                  Moneda del salario
                </label>
                <div className="cx-moneda-pills" role="radiogroup" aria-label="Moneda del salario">
                  {([
                    { v: 'NIO' as const, s: 'C$', t: 'Córdobas' },
                    { v: 'USD' as const, s: '$', t: 'Dólares' },
                  ]).map(m => (
                    <button
                      key={m.v}
                      type="button"
                      role="radio"
                      aria-checked={moneda === m.v}
                      className={`cx-moneda-pill ${moneda === m.v ? 'on' : ''}`}
                      onClick={() => setMoneda(m.v)}
                    >
                      <strong>{m.s}</strong> {m.t} ({m.v})
                    </button>
                  ))}
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10, marginTop: 4 }}>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--cx-muted)', display: 'block', marginBottom: 4 }}>
                    Salario Mín ({monedaSimbolo(moneda)})
                  </label>
                  <IonItem className="auth-item" lines="none">
                    <IonInput
                      type="text"
                      inputmode="numeric"
                      placeholder={moneda === 'USD' ? 'Ej. 400' : 'Ej. 12,000'}
                      value={salarioMin}
                      onIonInput={e => setSalarioMin(formatMiles(e.detail.value ?? ''))}
                    />
                  </IonItem>
                </div>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--cx-muted)', display: 'block', marginBottom: 4 }}>
                    Salario Máx ({monedaSimbolo(moneda)})
                  </label>
                  <IonItem className="auth-item" lines="none">
                    <IonInput
                      type="text"
                      inputmode="numeric"
                      placeholder={moneda === 'USD' ? 'Ej. 650' : 'Ej. 18,000'}
                      value={salarioMax}
                      onIonInput={e => setSalarioMax(formatMiles(e.detail.value ?? ''))}
                    />
                  </IonItem>
                </div>
              </div>
              <small style={{ color: 'var(--cx-muted)', fontSize: 11, display: 'block', marginTop: -4, marginBottom: 8 }}>
                Opcional. Valores expresados en {moneda === 'USD' ? 'dólares (USD)' : 'córdobas (NIO)'}.
              </small>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: 10, marginTop: 4, marginBottom: 8 }}>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--cx-muted)', display: 'block', marginBottom: 4 }}>
                    Años de experiencia
                  </label>
                  <IonItem className="auth-item" lines="none">
                    <IonInput
                      type="number"
                      placeholder="0 (Sin experiencia)"
                      value={aniosExp}
                      onIonInput={e => setAniosExp(e.detail.value ?? '0')}
                    />
                  </IonItem>
                </div>
                <div>
                  <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--cx-muted)', display: 'block', marginBottom: 4 }}>
                    Plazas vacantes
                  </label>
                  <IonItem className="auth-item" lines="none">
                    <IonInput
                      type="number"
                      placeholder="1"
                      value={numVacantes}
                      onIonInput={e => setNumVacantes(e.detail.value ?? '1')}
                    />
                  </IonItem>
                </div>
              </div>

              <div style={{ marginBottom: 12 }}>
                <label style={{ fontSize: 13, fontWeight: 600, color: 'var(--cx-muted)', display: 'block', marginBottom: 4 }}>
                  Fecha límite para postularse <small style={{ fontWeight: 500 }}>(opcional)</small>
                </label>
                <IonItem className="auth-item" lines="none">
                  <IonInput
                    type="date"
                    value={fechaCierre}
                    min={new Date().toISOString().slice(0, 10)}
                    onIonInput={e => setFechaCierre(e.detail.value ?? '')}
                  />
                </IonItem>
              </div>

              {(reqCatalog.length > 0 || habCatalog.length > 0) && (
                <button
                  type="button"
                  onClick={() => setShowReqAvanzado(s => !s)}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                    padding: '10px 12px', marginBottom: 8, borderRadius: 12,
                    border: '1px solid var(--cx-border)', background: 'var(--cx-surface)',
                    color: 'var(--ion-text-color)', fontSize: 13, fontWeight: 700, cursor: 'pointer',
                  }}
                >
                  <span>Requisitos y habilidades <small style={{ fontWeight: 500, color: 'var(--cx-muted)' }}>(opcional)</small></span>
                  <IonIcon icon={showReqAvanzado ? chevronUpOutline : chevronDownOutline} style={{ fontSize: 18, color: 'var(--cx-muted)' }} />
                </button>
              )}
              {showReqAvanzado && reqCatalog.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--ion-text-color)', display: 'block', marginBottom: 4 }}>
                    Requisitos de la vacante
                  </label>
                  <small style={{ color: 'var(--cx-muted)', fontSize: 11, display: 'block', marginBottom: 6 }}>
                    Toca Obligatorio o Deseable. El sistema valida los obligatorios en cada postulante.
                  </small>
                  <div style={{ maxHeight: 200, overflowY: 'auto', border: '1px solid var(--cx-border)', borderRadius: 12 }}>
                    {reqCatalog.map((r: any) => {
                      const sel = reqSel[r.id];
                      return (
                        <div key={r.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '7px 10px', borderBottom: '1px solid var(--cx-border)' }}>
                          <span style={{ fontSize: 12, fontWeight: sel ? 700 : 500, color: 'var(--ion-text-color)', flex: 1 }}>{r.nombre}</span>
                          {(['obligatorio', 'deseable'] as const).map(tp => (
                            <button type="button" key={tp}
                              onClick={() => setReqSel(prev => { const n = { ...prev }; if (n[r.id] === tp) delete n[r.id]; else n[r.id] = tp; return n; })}
                              style={{
                                fontSize: 10, fontWeight: 700, padding: '4px 8px', borderRadius: 999, cursor: 'pointer',
                                border: `1px solid ${sel === tp ? (tp === 'obligatorio' ? '#F97316' : '#0FC6C2') : 'var(--cx-border)'}`,
                                background: sel === tp ? (tp === 'obligatorio' ? 'rgba(249,115,22,.14)' : 'rgba(15,198,194,.14)') : 'transparent',
                                color: sel === tp ? (tp === 'obligatorio' ? '#F97316' : '#0A8F8C') : 'var(--cx-muted)',
                              }}>
                              {tp === 'obligatorio' ? 'Oblig.' : 'Deseable'}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {showReqAvanzado && habCatalog.length > 0 && (
                <div style={{ marginBottom: 12 }}>
                  <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--ion-text-color)', display: 'block', marginBottom: 4 }}>
                    Habilidades requeridas
                  </label>
                  <div style={{ maxHeight: 160, overflowY: 'auto', border: '1px solid var(--cx-border)', borderRadius: 12 }}>
                    {habCatalog.map((h: any) => {
                      const sel = habSel[h.id];
                      return (
                        <div key={h.id} style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, padding: '7px 10px', borderBottom: '1px solid var(--cx-border)' }}>
                          <span style={{ fontSize: 12, fontWeight: sel ? 700 : 500, color: 'var(--ion-text-color)', flex: 1 }}>{h.nombre}</span>
                          {(['obligatorio', 'deseable'] as const).map(tp => (
                            <button type="button" key={tp}
                              onClick={() => setHabSel(prev => { const n = { ...prev }; if (n[h.id] === tp) delete n[h.id]; else n[h.id] = tp; return n; })}
                              style={{
                                fontSize: 10, fontWeight: 700, padding: '4px 8px', borderRadius: 999, cursor: 'pointer',
                                border: `1px solid ${sel === tp ? (tp === 'obligatorio' ? '#F97316' : '#0FC6C2') : 'var(--cx-border)'}`,
                                background: sel === tp ? (tp === 'obligatorio' ? 'rgba(249,115,22,.14)' : 'rgba(15,198,194,.14)') : 'transparent',
                                color: sel === tp ? (tp === 'obligatorio' ? '#F97316' : '#0A8F8C') : 'var(--cx-muted)',
                              }}>
                              {tp === 'obligatorio' ? 'Oblig.' : 'Deseable'}
                            </button>
                          ))}
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '8px 0 4px' }}>
                <label style={{ fontSize: 13, fontWeight: 700, color: 'var(--ion-text-color)' }}>
                  Descripción de la vacante y requisitos *
                </label>
                <small style={{ color: descripcion.trim().length >= 10 ? '#0F766E' : '#94A3B8', fontSize: 11 }}>
                  {descripcion.trim().length} / 10 mín.
                </small>
              </div>
              <IonItem className="auth-item" lines="none">
                <IonTextarea
                  rows={4}
                  placeholder="Describe las responsabilidades del puesto, horario y requisitos principales..."
                  value={descripcion}
                  onIonInput={e => setDescripcion(e.detail.value ?? '')}
                  required
                />
              </IonItem>

              {errorCrear && (
                <div
                  style={{
                    color: '#DC2626',
                    backgroundColor: '#FEF2F2',
                    border: '1px solid var(--cx-border)',
                    borderRadius: 10,
                    padding: '10px 12px',
                    fontSize: 13,
                    margin: '12px 0 4px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <IonIcon icon={alertCircleOutline} style={{ fontSize: 18, flexShrink: 0 }} />
                  <span>{errorCrear}</span>
                </div>
              )}

              <IonButton
                expand="block"
                type="submit"
                disabled={busyCrear}
                className="auth-btn"
                style={{ marginTop: 16 }}
              >
                {busyCrear ? <IonSpinner name="crescent" /> : (editingId ? 'Guardar Cambios' : 'Publicar Vacante')}
              </IonButton>
            </form>
          </IonContent>
        </IonModal>

        {/* Modal Lista de Postulantes */}
        <IonModal isOpen={!!vacanteSel} onDidDismiss={() => setVacanteSel(null)}>
          <IonHeader>
            <IonToolbar>
              <IonTitle style={{ fontSize: 16, fontWeight: 700 }}>
                Postulantes: {vacanteSel?.titulo}
              </IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setVacanteSel(null)}>
                <IonIcon icon={closeOutline} />
              </IonButton>
            </IonToolbar>
          </IonHeader>

          <IonContent className="ion-padding cx-postulantes-content">
            {loadingPost ? (
              <div style={{ textAlign: 'center', padding: 40 }}><IonSpinner name="crescent" /></div>
            ) : postulantes.length === 0 ? (
              <div style={{ textAlign: 'center', padding: 40, color: 'var(--cx-muted)' }}>
                <IonIcon icon={peopleOutline} style={{ fontSize: 48, color: 'var(--cx-muted)' }} />
                <h4 style={{ fontWeight: 700, margin: '14px 0 6px', color: 'var(--ion-text-color)' }}>Aún no hay candidatos postulados</h4>
                <p style={{ fontSize: 13, lineHeight: 1.5 }}>
                  Cuando los candidatos se postulen a esta vacante, aparecerán listados aquí para que revises sus perfiles y coordines por chat.
                </p>
              </div>
            ) : (
              <div className="cx-cand-list-wrapper">
                <div className="cx-cand-list-counter">
                  <span>{postulantes.length} {postulantes.length === 1 ? 'postulante registrado' : 'postulantes registrados'}</span>
                  <span className="cx-cand-list-hint">Toca un candidato para ver su perfil y opciones de reclutamiento</span>
                </div>

                <div className="cx-cand-list">
                  {postulantes.map(p => {
                    if (p.locked) {
                      return (
                        <div key={p.id} className="cx-cand-item" style={{ opacity: 0.75 }}>
                          <div className="cx-cand-item-avatar-wrap">
                            <div className="cx-cand-item-avatar-fallback" style={{ background: 'var(--cx-border)' }}>
                              <IonIcon icon={lockClosedOutline} style={{ fontSize: 20, color: 'var(--cx-muted)' }} />
                            </div>
                          </div>
                          <div className="cx-cand-item-info">
                            <div className="cx-cand-item-top">
                              <strong className="cx-cand-item-name" style={{ filter: 'blur(4px)' }}>Candidato</strong>
                              <span className="cx-cand-badge" style={{ background: 'rgba(249,115,22,.15)', color: '#F97316' }}>Plan Plus</span>
                            </div>
                            <div className="cx-cand-item-sub">
                              {toSentenceCase(p.profesion) || 'Postulante'} · {p.ciudad || 'Nicaragua'}
                            </div>
                            <div style={{ fontSize: 11, color: 'var(--cx-muted)', marginTop: 3 }}>
                              Contrata un plan para ver su perfil completo y contactarlo
                            </div>
                          </div>
                          <div className="cx-cand-item-arrow">
                            <IonIcon icon={lockClosedOutline} style={{ color: '#F97316' }} />
                          </div>
                        </div>
                      );
                    }
                    const fullName = toUpperName(`${p.nombre || ''} ${p.apellido || ''}`.trim()) || 'Candidato';
                    const initials = getInitials(fullName);
                    const avatarUrl = p.avatar ? (p.avatar.startsWith('http') ? p.avatar : `/uploads/${p.avatar}`) : null;

                    return (
                      <div
                        key={p.id}
                        className="cx-cand-item"
                        onClick={() => setPostulanteSel(p)}
                      >
                        {/* Avatar */}
                        <div className="cx-cand-item-avatar-wrap">
                          {avatarUrl ? (
                            <img src={avatarUrl} alt={fullName} className="cx-cand-item-avatar-img" />
                          ) : (
                            <div className="cx-cand-item-avatar-fallback">
                              {initials}
                            </div>
                          )}
                          {(p.estado === 'enviada' || !p.estado) && <span className="cx-cand-new-dot" />}
                        </div>

                        {/* Info Principal */}
                        <div className="cx-cand-item-info">
                          <div className="cx-cand-item-top">
                            <strong className="cx-cand-item-name">{fullName}</strong>
                            <span className={`cx-cand-badge badge-${p.estado || 'enviada'}`}>
                              {p.estado === 'en_revision' ? 'En revisión' : p.estado === 'contratado' ? 'Contratado' : p.estado === 'rechazada' ? 'Descartado' : 'Nueva'}
                            </span>
                            {Number(p.contactado) > 0 && (
                              <span className="cx-cand-badge badge-contactado">
                                Contactado
                              </span>
                            )}
                            {p.requisitos_faltantes && p.requisitos_faltantes.length > 0 && (
                              <button
                                type="button"
                                className="cx-cand-warn-btn"
                                aria-label="Ver advertencias del candidato"
                                title="No cumple algunos requisitos"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  presentAlert({
                                    header: 'No cumple requisitos',
                                    subHeader: fullName,
                                    message: p.requisitos_faltantes.map((r: string) => `• ${r}`).join('\n'),
                                    buttons: ['Entendido'],
                                  });
                                }}
                              >
                                <IonIcon icon={warningOutline} />
                              </button>
                            )}
                          </div>

                          <div className="cx-cand-item-sub">
                            {toSentenceCase(p.profesion) || 'Sin profesión indicada'} · {p.ciudad || 'Ubicación no especificada'}
                          </div>

                          <div className="cx-cand-item-meta">
                            <span><IonIcon icon={timeOutline} style={{ verticalAlign: -2, marginRight: 3 }} />{p.created_at ? p.created_at.slice(0, 10) : 'Reciente'}</span>
                            {p.anios_experiencia > 0 && <span><IonIcon icon={briefcaseOutline} style={{ verticalAlign: -2, marginRight: 3 }} />{p.anios_experiencia} años exp.</span>}
                            {p.salario_deseado && <span><IonIcon icon={cashOutline} style={{ verticalAlign: -2, marginRight: 3 }} />C$ {Number(p.salario_deseado).toLocaleString()}</span>}
                          </div>
                        </div>

                        {/* Chevron */}
                        <div className="cx-cand-item-arrow">
                          <IonIcon icon={chevronForward} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </IonContent>
        </IonModal>

        {/* Sheet Modal: Detalle y Acciones Tinder-style */}
        <IonModal
          isOpen={!!postulanteSel}
          onDidDismiss={() => setPostulanteSel(null)}
          initialBreakpoint={0.85}
          breakpoints={[0, 0.6, 0.85, 1]}
          className="cx-sheet-modal"
        >
          <IonHeader>
            <div className="cx-sheet-handle-bar">
              <span className="cx-sheet-handle" />
            </div>
            <IonToolbar>
              <IonTitle style={{ fontSize: 16, fontWeight: 700, textAlign: 'center' }}>
                Perfil del Postulante
              </IonTitle>
              <IonButton slot="end" fill="clear" onClick={() => setPostulanteSel(null)}>
                <IonIcon icon={closeOutline} />
              </IonButton>
            </IonToolbar>
          </IonHeader>

          <IonContent className="ion-padding cx-sheet-content">
            {postulanteSel && (
              <div className="cx-sheet-body">
                {/* Header del Perfil */}
                <div className="cx-cand-sheet-header">
                  <div className="cx-cand-sheet-avatar">
                    {postulanteSel.avatar ? (
                      <img
                        src={postulanteSel.avatar.startsWith('http') ? postulanteSel.avatar : `/uploads/${postulanteSel.avatar}`}
                        alt={postulanteSel.nombre}
                      />
                    ) : (
                      <div className="cx-cand-sheet-avatar-fallback">
                        {getInitials(`${postulanteSel.nombre || ''} ${postulanteSel.apellido || ''}`)}
                      </div>
                    )}
                  </div>
                  <h3 className="cx-cand-sheet-name">
                    {postulanteSel.nombre} {postulanteSel.apellido}
                  </h3>
                  <div className="cx-cand-sheet-profession">
                    {toSentenceCase(postulanteSel.profesion) || 'Profesional'}
                  </div>
                  <div className="cx-cand-sheet-location">
                    <IonIcon icon={locationOutline} /> {postulanteSel.ciudad || 'Ubicación no especificada'}
                  </div>

                  <div style={{ marginTop: 8 }}>
                    <span className={`cx-cand-badge badge-${postulanteSel.estado || 'enviada'}`}>
                      {postulanteSel.estado === 'en_revision' ? 'En revisión' : postulanteSel.estado === 'contratado' ? 'Contratado' : postulanteSel.estado === 'rechazada' ? 'Descartado' : 'Postulación Nueva'}
                    </span>
                    {Number(postulanteSel.contactado) > 0 && (
                      <span className="cx-cand-badge badge-contactado" style={{ marginLeft: 6 }}>
                        Contactado
                      </span>
                    )}
                  </div>
                </div>

                {/* BOTONES TINDER-STYLE */}
                <div className="tinder-actions-container">
                  <div className="tinder-actions-label">Acciones de Reclutamiento</div>
                  <div className="tinder-actions-row">
                    {/* Botón Rojo: Descartar / Rechazar */}
                    <div className="tinder-btn-wrapper">
                      <button
                        type="button"
                        className={`tinder-action-btn btn-reject ${postulanteSel.estado === 'rechazada' ? 'is-active' : ''}`}
                        title="Descartar candidato"
                        onClick={() => cambiarEstado(postulanteSel.id, 'rechazada')}
                      >
                        <IonIcon icon={closeOutline} />
                      </button>
                      <span className="tinder-btn-caption">Descartar</span>
                    </div>

                    {/* Botón Azul: En Revisión */}
                    <div className="tinder-btn-wrapper">
                      <button
                        type="button"
                        className={`tinder-action-btn btn-review ${postulanteSel.estado === 'en_revision' ? 'is-active' : ''}`}
                        title="Poner en revisión"
                        onClick={() => cambiarEstado(postulanteSel.id, 'en_revision')}
                      >
                        <IonIcon icon={eyeOutline} />
                      </button>
                      <span className="tinder-btn-caption">Revisión</span>
                    </div>

                    {/* Botón Indigo: Iniciar / Abrir Chat Directo */}
                    <div className="tinder-btn-wrapper">
                      <button
                        type="button"
                        className="tinder-action-btn btn-chat"
                        title="Abrir chat directo con candidato"
                        disabled={actingChatPost}
                        onClick={() => abrirChatPostulante(postulanteSel)}
                      >
                        {actingChatPost ? <IonSpinner name="crescent" style={{ width: 22, height: 22 }} /> : <IonIcon icon={chatbubbleEllipsesOutline} />}
                      </button>
                      <span className="tinder-btn-caption">Mensaje</span>
                    </div>

                    {/* Botón Verde: Contratar / Aceptar */}
                    <div className="tinder-btn-wrapper">
                      <button
                        type="button"
                        className={`tinder-action-btn btn-hire ${postulanteSel.estado === 'contratado' ? 'is-active' : ''}`}
                        title="Marcar como contratado"
                        onClick={() => cambiarEstado(postulanteSel.id, 'contratado')}
                      >
                        <IonIcon icon={checkmarkOutline} />
                      </button>
                      <span className="tinder-btn-caption">Contratar</span>
                    </div>
                  </div>
                </div>

                {/* Secciones de Información del Postulante */}
                {postulanteSel.mensaje && (
                  <div className="cx-cand-card">
                    <div className="cx-cand-card-title">
                      <IonIcon icon={chatbubbleEllipsesOutline} /> Carta de Presentación
                    </div>
                    <p className="cx-cand-card-text">"{postulanteSel.mensaje}"</p>
                  </div>
                )}

                {postulanteSel.sobre_mi && (
                  <div className="cx-cand-card">
                    <div className="cx-cand-card-title">
                      <IonIcon icon={briefcaseOutline} /> Perfil y Experiencia
                    </div>
                    <p className="cx-cand-card-text">{postulanteSel.sobre_mi}</p>
                  </div>
                )}

                <div className="cx-cand-card">
                  <div className="cx-cand-card-title">
                    <IonIcon icon={peopleOutline} /> Datos de Contacto
                  </div>
                  <div className="cx-cand-info-grid">
                    {(postulanteSel.cand_telefono || postulanteSel.telefono || postulanteSel.auth_telefono) && (
                      <div className="cx-cand-info-item">
                        <span className="cx-cand-info-lbl">Teléfono / WhatsApp</span>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
                          <strong style={{ fontSize: 14 }}>
                            {postulanteSel.cand_telefono || postulanteSel.telefono || postulanteSel.auth_telefono}
                          </strong>
                          <a
                            href={`https://wa.me/${cleanPhone(postulanteSel.cand_telefono || postulanteSel.telefono || postulanteSel.auth_telefono)}?text=${encodeURIComponent(`Hola ${postulanteSel.nombre}, te contactamos de la empresa sobre tu postulación a la vacante ${vacanteSel?.titulo || ''}`)}`}
                            target="_blank"
                            rel="noreferrer"
                            className="cx-cand-wa-pill"
                          >
                            <IonIcon icon={logoWhatsapp} /> WA
                          </a>
                        </div>
                      </div>
                    )}

                    {postulanteSel.email && (
                      <div className="cx-cand-info-item">
                        <span className="cx-cand-info-lbl">Correo Electrónico</span>
                        <strong style={{ fontSize: 13, wordBreak: 'break-all' }}>{postulanteSel.email}</strong>
                      </div>
                    )}

                    {postulanteSel.salario_deseado && (
                      <div className="cx-cand-info-item">
                        <span className="cx-cand-info-lbl">Salario pretendido</span>
                        <strong>C$ {Number(postulanteSel.salario_deseado).toLocaleString()}</strong>
                      </div>
                    )}

                    {postulanteSel.anios_experiencia !== undefined && (
                      <div className="cx-cand-info-item">
                        <span className="cx-cand-info-lbl">Experiencia laboral</span>
                        <strong>{postulanteSel.anios_experiencia} años</strong>
                      </div>
                    )}
                  </div>
                </div>

                {postulanteSel.cv_url && (
                  <div className="cx-cand-card">
                    <button
                      type="button"
                      className="cx-cand-cv-btn"
                      onClick={async () => {
                        const t = await getToken();
                        const url = postulanteSel.cv_url + (t ? `?token=${encodeURIComponent(t)}` : '');
                        window.open(url, '_blank');
                      }}
                    >
                      <IonIcon icon={documentTextOutline} /> Ver Curriculum Vitae (CV)
                    </button>
                  </div>
                )}
              </div>
            )}
          </IonContent>
        </IonModal>
      </IonContent>
    </IonPage>
  );
};

export default MisVacantes;
