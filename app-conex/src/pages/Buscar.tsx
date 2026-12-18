import React, { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import {
  IonContent, IonPage, IonHeader, IonToolbar,
  IonButton, IonIcon, IonModal, IonRange,
  IonCard, IonCardContent, IonAvatar, IonBadge, IonSpinner,
  IonSegment, IonSegmentButton, IonLabel,
  IonInfiniteScroll, IonInfiniteScrollContent, IonRefresher,
  IonRefresherContent, useIonRouter, RefresherEventDetail,
} from '@ionic/react';
import {
  filterOutline, locationOutline, navigateOutline,
  chevronForward, businessOutline, cashOutline, closeOutline,
  mapOutline, listOutline, appsOutline, searchOutline, constructOutline,
  chatbubbleOutline, chatbubbleEllipsesOutline, callOutline, logoWhatsapp,
  warningOutline, lockClosedOutline, timeOutline,
} from 'ionicons/icons';
import { Geolocation } from '@capacitor/geolocation';
import { CAT_STYLES, catIcon } from '../utils/categoriaIcons';
import { vacantesApi, serviciosApi, empresaApi } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { ChatContactModal } from '../components/ChatContactModal';
import { ServicioDetalleModal } from '../components/ServicioDetalleModal';
import { CxAvatar } from '../components/CxAvatar';
import CxAutocomplete from '../components/CxAutocomplete';
import { CIUDADES_NICARAGUA } from '../utils/ciudades';
import '../theme/app.css';
import '../theme/buscar.css';
import { useCxToast, useCxAlert } from '../utils/cxFeedback';
import { toSentenceCase, toUpperName } from '../utils/text';

interface Filtros {
  q: string;
  categoria: string;
  modalidad: string;
  ciudad: string;
  orden: string;
  geo: boolean;
  radio: number;
}

const FILTROS_INIT: Filtros = {
  q: '', categoria: '', modalidad: '', ciudad: '',
  orden: 'reciente', geo: false, radio: 50,
};

const ORDENES: Record<string, string> = {
  reciente: 'Mas recientes',
  antigua: 'Mas antiguas',
  salario: 'Mayor salario',
  distancia: 'Mas cercanas',
};

const estadoPostLabel = (e?: string) =>
  e === 'en_revision' ? 'En revisión'
  : e === 'entrevista' ? 'Entrevista'
  : e === 'oferta' ? 'Oferta'
  : e === 'contratado' ? 'Contratado'
  : e === 'rechazada' ? 'Descartado'
  : 'Nueva';

const postInitials = (name?: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

const Buscar: React.FC = () => {
  const [filtros, setFiltros] = useState<Filtros>(FILTROS_INIT);
  const [coords, setCoords] = useState<{ lat: number; lng: number } | null>(null);
  const [vacantes, setVacantes] = useState<any[]>([]);
  const [meta, setMeta] = useState<any>({ current_page: 1, last_page: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [categorias, setCategorias] = useState<any[]>([]);
  const [geoLoading, setGeoLoading] = useState(false);
  const [vista, setVista] = useState<'lista' | 'mapa'>('lista');
  const [mapError, setMapError] = useState<string | null>(null);
  const [modo, setModo] = useState<'vacantes' | 'servicios' | 'postulantes'>('vacantes');
  const [servicios, setServicios] = useState<any[]>([]);
  const [servMeta, setServMeta] = useState<any>({ current_page: 1, last_page: 1, total: 0 });
  const [postulantes, setPostulantes] = useState<any[]>([]);
  const [filtroEstado, setFiltroEstado] = useState<string>('');
  const [postulanteModal, setPostulanteModal] = useState<any | null>(null);
  const [chatLoadingId, setChatLoadingId] = useState<number | null>(null);
  const [catNombre, setCatNombre] = useState<string>('');
  const [selectedItem, setSelectedItem] = useState<{
    tipo: 'vacante' | 'servicio';
    data: any;
  } | null>(null);
  const [prestadorChat, setPrestadorChat] = useState<any | null>(null);
  const [servicioDetalle, setServicioDetalle] = useState<any | null>(null);
  const [brokenSrvAvatars, setBrokenSrvAvatars] = useState<Record<string, boolean>>({});
  const [presentToast] = useCxToast();
  const [presentAlert] = useCxAlert();
  const { user } = useAuth();
  const router = useIonRouter();
  const debounceRef = useRef<ReturnType<typeof setTimeout>>();
  const location = useLocation();
  const mapDivRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const mapLibreRef = useRef<any>(null);

  const isEmpresa = user?.role === 'empresa';

  useEffect(() => {
    vacantesApi.filtros()
      .then(r => setCategorias(r.categorias || r.data?.categorias || []))
      .catch(() => {});
  }, []);

  // Deep-link desde el inicio o rutas de tabs: ?q=, ?categoria=, ?geo=1, ?modo=vacantes|servicios|postulantes
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const q = p.get('q');
    const cat = p.get('categoria') || p.get('cat');
    const nombre = p.get('cat_nombre');
    const m = p.get('modo');
    if (nombre) setCatNombre(nombre);

    if (m === 'servicios' || m === 'vacantes' || m === 'postulantes') {
      setModo(m as any);
    } else if (isEmpresa || location.pathname.includes('/talentos')) {
      setModo('postulantes');
    } else if (location.pathname.includes('/contactos')) {
      setModo('servicios');
    } else if (location.pathname === '/app/buscar') {
      setModo('vacantes');
    }

    if (q !== null || cat !== null) {
      setFiltros(f => ({
        ...f,
        q: q !== null ? q : f.q,
        categoria: cat !== null ? cat : f.categoria,
      }));
    }
    if (p.get('geo') === '1' && !filtros.geo) {
      activarGeo();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.search, location.pathname, isEmpresa]);

  const cargar = async (page = 1, replace = false) => {
    if (page === 1) setLoading(true);
    try {
      const params: Record<string, any> = {
        q: filtros.q,
        categoria: filtros.categoria,
        modalidad: filtros.modalidad,
        ciudad: filtros.ciudad,
        orden: filtros.orden,
        page,
        per_page: 15,
      };
      if (filtros.geo && coords) {
        params.lat = coords.lat;
        params.lng = coords.lng;
        params.radio = filtros.radio;
      }
      const res = await vacantesApi.list(params);
      setVacantes(prev => (replace || page === 1 ? res.data : [...prev, ...res.data]));
      setMeta(res.meta);
    } catch {
      presentToast({ message: 'Error cargando vacantes', duration: 2500, color: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  // Directorio de prestadores: q busca en oficio, categoria filtra por especialidad
  const cargarServicios = async (page = 1, replace = false) => {
    if (page === 1) setLoading(true);
    try {
      const res = await serviciosApi.list({
        q: filtros.q,
        categoria: filtros.categoria || undefined,
        categoria_id: filtros.categoria || undefined,
        cat: filtros.categoria || undefined,
        page,
        per_page: 15,
      });
      setServicios(prev => (replace || page === 1 ? res.data : [...prev, ...res.data]));
      setServMeta(res.meta);
    } catch {
      presentToast({ message: 'Error cargando servicios', duration: 2500, color: 'danger' });
    } finally {
      setLoading(false);
    }
  };

  // Postulantes a vacantes de la empresa
  const cargarPostulantes = async () => {
    setLoading(true);
    try {
      const res = await empresaApi.todosPostulantes({
        q: filtros.q || undefined,
        estado: filtroEstado || undefined,
      });
      setPostulantes(res.data || []);
    } catch {
      // Evitar mensaje de error intrusivo al intentar traer postulantes
      setPostulantes([]);
    } finally {
      setLoading(false);
    }
  };

  const contactarPostulante = async (p: any) => {
    if (p.contacto_id) {
      router.push(
        `/app/chat?contacto_id=${p.contacto_id}&nombre=${encodeURIComponent(p.nombre_completo || p.nombre)}&oficio=${encodeURIComponent(p.vacante_titulo || p.profesion || '')}&avatar=${encodeURIComponent(p.avatar_url || '')}&telefono=${encodeURIComponent(p.telefono || '')}`
      );
      return;
    }
    setChatLoadingId(p.id);
    try {
      const res = await empresaApi.iniciarChatPostulante(p.id);
      router.push(
        `/app/chat?contacto_id=${res.contacto_id}&nombre=${encodeURIComponent(res.nombre)}&oficio=${encodeURIComponent(res.oficio || '')}&avatar=${encodeURIComponent(res.avatar_url || '')}&telefono=${encodeURIComponent(res.telefono || '')}`
      );
    } catch {
      presentToast({ message: 'No se pudo iniciar el chat con el candidato', duration: 2500, color: 'danger' });
    } finally {
      setChatLoadingId(null);
    }
  };

  // Recarga al cambiar filtros (debounce para el texto)
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      if (modo === 'servicios') cargarServicios(1, true);
      else if (modo === 'postulantes') cargarPostulantes();
      else cargar(1, true);
    }, 400);
    return () => { if (debounceRef.current) clearTimeout(debounceRef.current); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filtros, coords, modo, filtroEstado]);

  const activarGeo = () => {
    presentAlert({
      header: 'Ubicación en CONEX',
      message: 'CONEX utiliza tu ubicación para calcular la distancia a las oportunidades laborales y mostrarte ofertas cercanas en el mapa.',
      buttons: [
        { text: 'Ahora no', role: 'cancel' },
        {
          text: 'Continuar',
          handler: async () => {
            setGeoLoading(true);
            try {
              const pos = await Geolocation.getCurrentPosition({ enableHighAccuracy: true });
              setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
              setFiltros(f => ({ ...f, geo: true, orden: f.orden === 'reciente' ? 'distancia' : f.orden }));
            } catch {
              presentToast({ message: 'No se pudo obtener tu ubicación', duration: 2500, color: 'warning' });
              setFiltros(f => ({ ...f, geo: false }));
            } finally {
              setGeoLoading(false);
            }
          },
        },
      ],
    });
  };

  const quitarGeo = () => {
    setCoords(null);
    setFiltros(f => ({ ...f, geo: false, orden: f.orden === 'distancia' ? 'reciente' : f.orden }));
  };

  const onRefresh = async (e: CustomEvent<RefresherEventDetail>) => {
    if (modo === 'servicios') await cargarServicios(1, true);
    else if (modo === 'postulantes') await cargarPostulantes();
    else await cargar(1, true);
    e.detail.complete();
  };

  const cargarMas = async (e: CustomEvent<void>) => {
    const m = modo === 'servicios' ? servMeta : meta;
    if (m.current_page < m.last_page) {
      if (modo === 'servicios') await cargarServicios(m.current_page + 1);
      else await cargar(m.current_page + 1);
    }
    (e.target as HTMLIonInfiniteScrollElement).complete();
  };

  // Contacto al prestador: abre la ventana de chat estilo Messenger
  const contactar = (s: any) => {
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

  // ---------- Mapa (Leaflet + OSM) ----------
  const ciudadFallback = (ciudad: string): [number, number] => {
    const c = ciudad.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    const map: Record<string, [number, number]> = {
      managua: [12.1149, -86.2362], leon: [12.4315, -86.878], granada: [11.9299, -85.956],
      masaya: [11.9744, -86.0942], chinandega: [12.6296, -87.1311], matagalpa: [12.9276, -85.9157],
      esteli: [13.0918, -86.3539], jinotega: [13.0893, -86.0031], ocotal: [13.632, -86.4751],
      somoto: [13.4769, -86.5814], rivas: [11.4379, -85.8266], 'san juan del sur': [11.2525, -85.8706],
      juigalpa: [12.1011, -85.3678], boaco: [12.4735, -85.6587], bluefields: [12.0137, -83.7635],
      bilwi: [14.0355, -83.3805], tipitapa: [12.1987, -86.0964], nindiri: [12.0033, -86.1209],
      matagalpa2: [12.9276, -85.9157], diriamba: [11.8589, -86.2397], jinotepe: [11.8488, -86.1991],
    };
    return map[c] ?? [12.8654, -85.2072]; // centro de Nicaragua
  };

  // Posicion [lng, lat] (orden MapLibre): coords reales o fallback por ciudad
  const vGeo = (v: any): [number, number] | null => {
    const la = parseFloat(v.latitud); const lo = parseFloat(v.longitud);
    if (!isNaN(la) && !isNaN(lo)) return [lo, la];
    if (v.ciudad) {
      const [la, lo] = ciudadFallback(v.ciudad);
      return [lo, la];
    }
    return null;
  };

  useEffect(() => {
    if (vista !== 'mapa' || !mapDivRef.current) return;
    let cancelled = false;

    const initAndRender = async () => {
      if (!mapLibreRef.current) {
        try {
          const [ml] = await Promise.all([
            import('maplibre-gl'),
            import('maplibre-gl/dist/maplibre-gl.css'),
          ]);
          mapLibreRef.current = ml.default || ml;
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn('mapa load error:', err);
          if (!cancelled) setMapError('No se pudo cargar el mapa');
          return;
        }
      }
      if (cancelled || !mapDivRef.current) return;
      const maplibregl = mapLibreRef.current;

      if (!mapRef.current) {
        try {
          const m = new maplibregl.Map({
            container: mapDivRef.current,
            style: 'https://tiles.openfreemap.org/styles/liberty', // mismo estilo que la web
            center: coords ? [coords.lng, coords.lat] : [-85.2072, 12.8654],
            zoom: coords ? 11 : 7,
            attributionControl: { compact: true },
            // cooperativeGestures NO: en movil su capa captura los toques y los pines no responden
          });
          m.addControl(new maplibregl.NavigationControl({ showCompass: false }), 'bottom-right');
          m.on('error', (ev: any) => {
            // eslint-disable-next-line no-console
            console.warn('mapa error:', ev?.error);
            setMapError('No se pudo cargar el mapa');
          });
          m.on('load', () => setMapError(null));
          mapRef.current = m;
        } catch (err) {
          // eslint-disable-next-line no-console
          console.warn('mapa init error:', err);
          setMapError('No se pudo cargar el mapa');
          return;
        }
      }
      const m = mapRef.current;
      if (!m) return;
      setTimeout(() => m.resize(), 60);
      markersRef.current.forEach(mk => mk.remove());
      markersRef.current = [];

      const onMapClick = (e: any) => {
        const orig = e.originalEvent;
        if (orig && (orig.target as HTMLElement)?.closest?.('.cx-marker-wrap')) {
          return;
        }
        setSelectedItem(null);
      };
      m.off('click', onMapClick);
      m.on('click', onMapClick);

      const pinEl = (cls: string, onSelect?: () => void) => {
        const wrap = document.createElement('div');
        wrap.className = 'cx-marker-wrap';
        const pin = document.createElement('div');
        pin.className = cls;
        wrap.appendChild(pin);

        if (onSelect) {
          const trigger = (e: Event) => {
            e.stopPropagation();
            onSelect();
          };
          wrap.addEventListener('click', trigger);
          wrap.addEventListener('touchend', trigger);
        }
        return wrap;
      };

      // Separar pines que caen en la misma posicion (misma ciudad / mismas coords)
      const seen: Record<string, number> = {};
      const jitter = (pos: [number, number]): [number, number] => {
        const key = pos.map(n => n.toFixed(4)).join(',');
        const n = seen[key] ?? 0;
        seen[key] = n + 1;
        if (n === 0) return pos;
        const ang = n * 137.5 * (Math.PI / 180); // espiral dorada
        const r = 0.004 * Math.ceil(n / 6);
        return [pos[0] + r * Math.cos(ang), pos[1] + r * Math.sin(ang)];
      };

      if (modo === 'servicios') {
        servicios.forEach(s => {
          if (s.disponible !== 1 || s.lat == null || s.lng == null) return;
          const pos = jitter([Number(s.lng), Number(s.lat)]);
          const popup = new maplibregl.Popup({ offset: 22, closeButton: true, closeOnClick: true })
            .setHTML(
              `<div class="cx-pop"><strong>${s.oficio}</strong>` +
              `<span>${s.nombre_publico} · ${s.zona || s.ciudad || ''}</span>` +
              `<button class="cx-pop-btn" data-sid="${s.id}">Ver detalle</button></div>`
            );
          popup.on('open', () => {
            popup.getElement().querySelector('.cx-pop-btn')
              ?.addEventListener('click', () => setServicioDetalle(s), { once: true });
          });
          const onSelect = () => {
            setSelectedItem({ tipo: 'servicio', data: s });
            m.flyTo({ center: pos, zoom: Math.max(m.getZoom(), 12), offset: [0, -70] });
          };
          const el = pinEl('cx-map-pin cx-map-pin-srv', onSelect);
          const mk = new maplibregl.Marker({ element: el })
            .setLngLat(pos).setPopup(popup).addTo(m);
          markersRef.current.push(mk);
        });
        const first = servicios.find(s => s.disponible === 1 && s.lat != null && s.lng != null);
        if (first && !coords) {
          m.flyTo({ center: [Number(first.lng), Number(first.lat)], zoom: 11 });
        }
      } else {
        vacantes.forEach(v => {
          const pos0 = vGeo(v);
          if (!pos0) return;
          const pos = jitter(pos0);
          const popup = new maplibregl.Popup({ offset: 22, closeButton: true, closeOnClick: true })
            .setHTML(
              `<div class="cx-pop"><strong>${v.titulo}</strong><span>${v.empresa_nombre || ''}</span>` +
              `<button class="cx-pop-btn" data-slug="${v.slug}">Ver vacante</button></div>`
            );
          popup.on('open', () => {
            popup.getElement().querySelector('.cx-pop-btn')
              ?.addEventListener('click', () => router.push(`/app/vacante/${v.slug}`), { once: true });
          });
          const onSelect = () => {
            setSelectedItem({ tipo: 'vacante', data: v });
            m.flyTo({ center: pos, zoom: Math.max(m.getZoom(), 12), offset: [0, -70] });
          };
          const el = pinEl('cx-map-pin', onSelect);
          const mk = new maplibregl.Marker({ element: el })
            .setLngLat(pos).setPopup(popup).addTo(m);
          markersRef.current.push(mk);
        });
      }
      if (coords) {
        const el = pinEl('cx-map-pin cx-map-pin-me');
        const mk = new maplibregl.Marker({ element: el })
          .setLngLat([coords.lng, coords.lat])
          .setPopup(new maplibregl.Popup({ offset: 22, closeButton: true }).setHTML('<div class="cx-pop"><strong>Tu ubicación</strong></div>'))
          .addTo(m);
        markersRef.current.push(mk);
        if (m.getZoom() < 10) m.flyTo({ center: [coords.lng, coords.lat], zoom: 11 });
      }
    };

    initAndRender();
    return () => {
      cancelled = true;
    };
  }, [vista, vacantes, servicios, coords, modo, router]);

  useEffect(() => {
    setSelectedItem(null);
  }, [modo, vista, filtros]);

  useEffect(() => () => {
    if (mapRef.current) { mapRef.current.remove(); mapRef.current = null; }
  }, []);

  const filtrosActivos = [
    filtros.categoria && categorias.find(c => String(c.id) === String(filtros.categoria))?.nombre,
    filtros.modalidad,
    filtros.ciudad,
    filtros.geo ? `A ${filtros.radio} km` : null,
    filtros.orden !== 'reciente' ? ORDENES[filtros.orden] : null,
  ].filter(Boolean);
  const numFiltros = filtrosActivos.length;

  return (
    <IonPage>
      <IonHeader translucent>
        <IonToolbar className="buscar-toolbar">
          {/* Caja de busqueda propia: sin shadow DOM de Ionic, una sola caja */}
          <div className="buscar-searchbox">
            <IonIcon icon={searchOutline} />
            <input
              type="text"
              inputMode="search"
              placeholder={
                modo === 'postulantes'
                  ? 'Buscar candidato, vacante...'
                  : modo === 'servicios'
                  ? 'Buscar servicio: electricista, plomero...'
                  : 'Buscar empleo, empresa...'
              }
              value={filtros.q}
              onChange={e => setFiltros(f => ({ ...f, q: e.target.value }))}
            />
          </div>
          {modo === 'vacantes' && (
            <div slot="end" className="buscar-filter-wrap">
              <IonButton
                className="buscar-filter-btn"
                onClick={() => setModalOpen(true)}
                aria-label="Filtros"
              >
                <IonIcon icon={filterOutline} slot="icon-only" />
              </IonButton>
              {numFiltros > 0 && <span className="filter-badge">{numFiltros}</span>}
            </div>
          )}
        </IonToolbar>
      </IonHeader>

      <IonContent>
        <IonRefresher slot="fixed" onIonRefresh={onRefresh}>
          <IonRefresherContent />
        </IonRefresher>

        {/* Toggle Vacantes / Servicios / Postulantes */}
        <div className="buscar-modo-wrap">
          {isEmpresa ? (
            <IonSegment
              className="dash-segment"
              value={modo === 'vacantes' ? 'postulantes' : modo}
              onIonChange={e => setModo(e.detail.value as any)}
            >
              <IonSegmentButton value="postulantes">
                <IonLabel>Postulantes</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="servicios">
                <IonLabel>Servicios</IonLabel>
              </IonSegmentButton>
            </IonSegment>
          ) : (
            <IonSegment
              className="dash-segment"
              value={modo === 'postulantes' ? 'vacantes' : modo}
              onIonChange={e => setModo(e.detail.value as any)}
            >
              <IonSegmentButton value="vacantes">
                <IonLabel>Vacantes</IonLabel>
              </IonSegmentButton>
              <IonSegmentButton value="servicios">
                <IonLabel>Servicios</IonLabel>
              </IonSegmentButton>
            </IonSegment>
          )}
        </div>

        {/* Fila de filtros rapidos + toggle lista/mapa */}
        <div className="buscar-chips">
          {modo !== 'postulantes' && (
            <button
              className={`filter-pill vista-toggle ${vista === 'mapa' ? 'active' : ''}`}
              onClick={() => setVista(v => (v === 'mapa' ? 'lista' : 'mapa'))}
            >
              <IonIcon icon={vista === 'mapa' ? listOutline : mapOutline} />
              {vista === 'mapa' ? 'Lista' : 'Mapa'}
            </button>
          )}
          {modo === 'vacantes' && (
            <button
              className={`filter-pill ${filtros.geo ? 'active' : ''}`}
              onClick={filtros.geo ? quitarGeo : activarGeo}
            >
              <IonIcon icon={navigateOutline} />
              {geoLoading ? 'Ubicando...' : filtros.geo ? `Cerca de ti · ${filtros.radio} km` : 'Cerca de ti'}
            </button>
          )}
          {modo === 'vacantes' && filtrosActivos.filter((f): f is string => !!f && f !== `A ${filtros.radio} km`).map((f, i) => (
            <button key={i} className="filter-pill active" onClick={() => setModalOpen(true)}>
              {f}
            </button>
          ))}
          <span className="filter-count">
            {modo === 'postulantes'
              ? `${postulantes.length} postulante${postulantes.length === 1 ? '' : 's'}`
              : modo === 'servicios'
              ? `${servMeta.total} resultados`
              : `${meta.total} resultados`}
          </span>
        </div>

        {/* Filtros de estado para postulantes */}
        {modo === 'postulantes' && (
          <div className="buscar-chips" style={{ paddingTop: 0, paddingBottom: 6 }}>
            {[
              { id: '', label: 'Todos' },
              { id: 'enviada', label: 'Nuevos' },
              { id: 'en_revision', label: 'En revisión' },
              { id: 'entrevista', label: 'Entrevista' },
              { id: 'contratado', label: 'Contratados' },
            ].map(est => (
              <button
                key={est.id}
                type="button"
                className={`filter-pill ${filtroEstado === est.id ? 'active' : ''}`}
                onClick={() => setFiltroEstado(est.id)}
              >
                {est.label}
              </button>
            ))}
          </div>
        )}

        {/* Chip de especialidad activa en servicios */}
        {modo === 'servicios' && filtros.categoria && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 16px 8px' }}>
            <span style={{ fontSize: 12, color: 'var(--cx-muted)' }}>Especialidad:</span>
            <span style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              background: '#0F766E',
              color: '#fff',
              borderRadius: 16,
              padding: '4px 10px',
              fontSize: 12,
              fontWeight: 600,
            }}>
              {catNombre || categorias.find(c => String(c.id) === String(filtros.categoria))?.nombre || `Categoría #${filtros.categoria}`}
              <IonIcon
                icon={closeOutline}
                style={{ fontSize: 16, cursor: 'pointer' }}
                onClick={() => {
                  setFiltros(f => ({ ...f, categoria: '' }));
                  setCatNombre('');
                }}
              />
            </span>
          </div>
        )}

        {/* Vista mapa (vacantes o prestadores disponibles) */}
        <div className="buscar-map" style={{ display: vista === 'mapa' ? 'block' : 'none' }}>
          <div ref={mapDivRef} style={{ width: '100%', height: '100%' }} />
          {modo === 'servicios' && vista === 'mapa' && !mapError && (
            <div className="buscar-map-hint">
              {servicios.some(s => s.disponible === 1)
                ? 'Pines turquesa = prestadores disponibles ahora'
                : 'Nadie esta disponible en el mapa ahora'}
            </div>
          )}
          {mapError && (
            <div className="buscar-map-error">
              <IonIcon icon={mapOutline} />
              <p>{mapError}</p>
              <small>Revisa tu conexion a internet</small>
            </div>
          )}

          {/* Card flotante al seleccionar un marker en el mapa */}
          {selectedItem && (
            <div className="cx-map-card-container">
              {selectedItem.tipo === 'vacante' ? (
                <div className="cx-map-card">
                  <button
                    className="cx-map-card-close"
                    onClick={() => setSelectedItem(null)}
                    aria-label="Cerrar"
                  >
                    <IonIcon icon={closeOutline} />
                  </button>
                  <div className="cx-map-card-tags">
                    {selectedItem.data.destacada && <span className="cx-card-badge badge-urgente">URGENTE</span>}
                    {selectedItem.data.tipo_contrato_nombre && (
                      <span className="cx-card-badge">{selectedItem.data.tipo_contrato_nombre}</span>
                    )}
                    <span className="cx-card-badge">{selectedItem.data.ciudad || 'Nicaragua'}</span>
                  </div>
                  <h4 className="cx-map-card-title">{selectedItem.data.titulo}</h4>
                  <p className="cx-map-card-empresa">{selectedItem.data.empresa_nombre || 'Empresa confidencial'}</p>
                  <div className="cx-map-card-footer">
                    <span className="cx-map-card-salary">
                      {selectedItem.data.salario_formateado || 'Salario a convenir'}
                    </span>
                    <button
                      className="cx-map-card-btn"
                      onClick={() => router.push(`/app/vacante/${selectedItem.data.slug}`)}
                    >
                      Ver vacante
                      <IonIcon icon={chevronForward} />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="cx-map-card">
                  <button
                    className="cx-map-card-close"
                    onClick={() => setSelectedItem(null)}
                    aria-label="Cerrar"
                  >
                    <IonIcon icon={closeOutline} />
                  </button>
                  <div className="cx-map-card-tags">
                    <span className="cx-card-badge badge-disp">● Disponible ahora</span>
                    <span className="cx-card-badge">{selectedItem.data.zona || selectedItem.data.ciudad || 'Managua'}</span>
                  </div>
                  <h4 className="cx-map-card-title">{selectedItem.data.oficio}</h4>
                  <p className="cx-map-card-empresa">
                    {toUpperName(selectedItem.data.nombre_publico)}
                    {selectedItem.data.experiencia_label ? ` · ${selectedItem.data.experiencia_label}` : ''}
                  </p>
                  <div className="cx-map-card-footer">
                    <span className="cx-map-card-salary">
                      {selectedItem.data.precio_desde
                        ? `Desde C$${Number(selectedItem.data.precio_desde).toLocaleString()}`
                        : 'Precio a convenir'}
                    </span>
                    <button
                      className="cx-chat-icon-btn"
                      title={`Chatear con ${toUpperName(selectedItem.data.nombre_publico)}`}
                      onClick={() => contactar(selectedItem.data)}
                      aria-label="Abrir chat tipo Messenger"
                    >
                      <IonIcon icon={chatbubbleEllipsesOutline} />
                    </button>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Modo postulantes: candidatos postulados a las vacantes de la empresa */}
        {modo === 'postulantes' && (
          loading ? (
            <div className="dash-loading"><IonSpinner name="crescent" /></div>
          ) : postulantes.length === 0 ? (
            <div className="buscar-empty">
              <IonIcon icon={businessOutline} />
              <p>No se encontraron postulantes con esos filtros</p>
            </div>
          ) : (
            <div className="buscar-list">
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

                  const fullName = toUpperName(p.nombre_completo) || 'Candidato';

                  return (
                    <div
                      key={p.id}
                      className="cx-cand-item"
                      onClick={() => setPostulanteModal(p)}
                    >
                      <div className="cx-cand-item-avatar-wrap">
                        <CxAvatar
                          key={`buscar-cand-${p.id}-${p.avatar_url || p.avatar || 'none'}`}
                          src={p.avatar_url || p.avatar}
                          name={fullName}
                          size={48}
                          imgClassName="cx-cand-item-avatar-img"
                          fallbackClassName="cx-cand-item-avatar-fallback"
                        />
                        {p.nueva && <span className="cx-cand-new-dot" />}
                      </div>

                      <div className="cx-cand-item-info">
                        <div className="cx-cand-item-top">
                          <strong className="cx-cand-item-name">{fullName}</strong>
                          <span className={`cx-cand-badge badge-${p.estado || 'enviada'}`}>
                            {estadoPostLabel(p.estado)}
                          </span>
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
                          {toSentenceCase(p.profesion) || 'Candidato'} · {p.ciudad || 'Nicaragua'}
                        </div>

                        <div className="cx-cand-item-meta">
                          <span><IonIcon icon={businessOutline} style={{ verticalAlign: -2, marginRight: 3 }} />{p.vacante_titulo}</span>
                        </div>
                        <div className="cx-cand-item-meta">
                          <span><IonIcon icon={timeOutline} style={{ verticalAlign: -2, marginRight: 3 }} />{p.created_at ? p.created_at.slice(0, 10) : 'Reciente'}</span>
                        </div>
                      </div>

                      <div className="cx-cand-item-arrow" style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <button
                          type="button"
                          className="cx-cand-chat-btn"
                          aria-label={p.contacto_id ? 'Abrir chat con el candidato' : 'Enviar mensaje al candidato'}
                          disabled={chatLoadingId === p.id}
                          onClick={(e) => { e.stopPropagation(); contactarPostulante(p); }}
                        >
                          {chatLoadingId === p.id ? (
                            <IonSpinner name="crescent" style={{ width: 16, height: 16 }} />
                          ) : (
                            <IonIcon icon={chatbubbleEllipsesOutline} />
                          )}
                        </button>
                        <IonIcon icon={chevronForward} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )
        )}

        {/* Modo servicios: directorio de prestadores por oficio */}
        {modo === 'servicios' && vista === 'lista' && (
          loading ? (
            <div className="dash-loading"><IonSpinner name="crescent" /></div>
          ) : servicios.length === 0 ? (
            <div className="buscar-empty">
              <IonIcon icon={constructOutline} />
              <p>No se encontraron prestadores con esa busqueda</p>
            </div>
          ) : (
            <div className="buscar-list">
              {servicios.map(s => (
                <IonCard
                  key={s.id}
                  className="job-card cx-srv-card"
                  button
                  onClick={() => setServicioDetalle(s)}
                >
                  <IonCardContent>
                    <div className="job-row">
                      <IonAvatar className="job-logo">
                        {s.avatar_url && !brokenSrvAvatars[String(s.id)]
                          ? (
                            <img
                              src={s.avatar_url}
                              alt={s.nombre_publico}
                              onError={() => setBrokenSrvAvatars(prev => ({ ...prev, [String(s.id)]: true }))}
                            />
                          )
                          : <div className="job-logo-fallback">{(s.nombre_publico || s.oficio || 'S')[0].toUpperCase()}</div>}
                      </IonAvatar>
                      <div className="job-info">
                        <div className="job-title">{toSentenceCase(s.oficio)}</div>
                        <div className="job-company">{toUpperName(s.nombre_publico)}</div>
                        {s.descripcion && (
                          <div className="cx-srv-card-desc">{s.descripcion}</div>
                        )}
                        <div className="job-meta">
                          <IonIcon icon={locationOutline} />
                          <span>{s.zona || s.ciudad || 'Nicaragua'}</span>
                          <IonBadge color="primary" className="job-badge">
                            {s.precio_desde && Number(s.precio_desde) > 0
                              ? `Desde C$${Number(s.precio_desde).toLocaleString('es-NI')}${s.precio_tipo === 'por_hora' || s.precio_tipo === 'hora' ? '/h' : ''}`
                              : 'A convenir'}
                          </IonBadge>
                        </div>
                        {Number(s.disponible) === 1 && (
                          <div className="job-meta">
                            <IonBadge className="job-badge-disp">
                              <IonIcon icon={navigateOutline} /> Disponible ahora
                            </IonBadge>
                          </div>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                        <button
                          type="button"
                          className="cx-chat-bubble-btn"
                          title={`Chatear con ${s.nombre_publico}`}
                          onClick={e => { e.stopPropagation(); contactar(s); }}
                          aria-label="Chatear con prestador"
                        >
                          <IonIcon icon={chatbubbleEllipsesOutline} />
                        </button>
                        <IonIcon icon={chevronForward} className="job-chevron" />
                      </div>
                    </div>
                  </IonCardContent>
                </IonCard>
              ))}
            </div>
          )
        )}

        {modo === 'vacantes' && vista === 'lista' && (
          loading ? (
            <div className="dash-loading"><IonSpinner name="crescent" /></div>
          ) : vacantes.length === 0 ? (
            <div className="buscar-empty">
              <IonIcon icon={businessOutline} />
              <p>No se encontraron vacantes con esos filtros</p>
              <IonButton fill="clear" size="small" onClick={() => { setFiltros(FILTROS_INIT); setCoords(null); }}>
                Limpiar filtros
              </IonButton>
            </div>
          ) : (
            <div className="buscar-list">
              {vacantes.map(v => (
                <IonCard key={v.id} className="job-card" routerLink={`/app/vacante/${v.slug}`}>
                  <IonCardContent>
                    <div className="job-row">
                      <IonAvatar className="job-logo">
                        {v.empresa_logo_url
                          ? <img src={v.empresa_logo_url} alt={v.empresa_nombre} />
                          : <div className="job-logo-fallback">{(v.empresa_nombre || 'E')[0]}</div>}
                      </IonAvatar>
                      <div className="job-info">
                        <div className="job-title">{toSentenceCase(v.titulo)}</div>
                        <div className="job-company">{toUpperName(v.empresa_nombre)}</div>
                        <div className="job-meta">
                          <IonIcon icon={locationOutline} />
                          {v.ciudad || 'Sin ubicación'} · {v.modalidad}
                          {v.distancia_km !== undefined && (
                            <IonBadge color="primary" className="job-badge">
                              {Math.round(v.distancia_km)} km
                            </IonBadge>
                          )}
                        </div>
                        {(v.salario_min || v.salario_max) && (
                          <div className="job-meta">
                            <IonIcon icon={cashOutline} />
                            {(() => {
                              const sym = v.moneda === 'USD' ? '$' : 'C$';
                              const mn = v.salario_min ? Number(v.salario_min) : 0;
                              const mx = v.salario_max ? Number(v.salario_max) : 0;
                              const fmt = (n: number) => n.toLocaleString('es-NI', { maximumFractionDigits: 0 });
                              if (mn && mx && mn !== mx) return `${sym}${fmt(mn)} – ${sym}${fmt(mx)}`;
                              if (mn) return `${sym}${fmt(mn)}`;
                              if (mx) return `${sym}${fmt(mx)}`;
                              return 'Salario a convenir';
                            })()}
                          </div>
                        )}
                      </div>
                      <IonIcon icon={chevronForward} className="job-chevron" />
                    </div>
                  </IonCardContent>
                </IonCard>
              ))}
            </div>
          )
        )}

        <IonInfiniteScroll
          onIonInfinite={cargarMas}
          disabled={
            modo === 'postulantes'
              ? true
              : modo === 'servicios'
              ? servMeta.current_page >= servMeta.last_page
              : meta.current_page >= meta.last_page
          }
        >
          <IonInfiniteScrollContent loadingSpinner="crescent" loadingText="Cargando..." />
        </IonInfiniteScroll>
      </IonContent>

      {/* Modal de filtros */}
      <IonModal isOpen={modalOpen} onDidDismiss={() => setModalOpen(false)} initialBreakpoint={0.85} breakpoints={[0, 0.85, 1]} className="filtros-modal">
        <IonContent>
          <div className="fm-head">
            <button className="fm-close" onClick={() => setModalOpen(false)} aria-label="Cerrar">
              <IonIcon icon={closeOutline} />
            </button>
            <span className="fm-title">Filtros</span>
            <button className="fm-clear" onClick={() => { setFiltros(f => ({ ...FILTROS_INIT, q: f.q })); quitarGeo(); }}>
              Limpiar
            </button>
          </div>

          {/* Ordenar */}
          <section className="fm-section">
            <h4>Ordenar por</h4>
            <div className="fm-pills">
              {Object.entries(ORDENES).map(([k, v]) => (
                <button
                  key={k}
                  className={`fm-pill ${filtros.orden === k ? 'active' : ''}`}
                  onClick={() => setFiltros(f => ({ ...f, orden: k }))}
                >
                  {v}
                </button>
              ))}
            </div>
          </section>

          {/* Ubicación */}
          <section className="fm-section">
            <h4>Ubicación</h4>
            <button
              className={`fm-geo ${filtros.geo ? 'active' : ''}`}
              onClick={filtros.geo ? quitarGeo : activarGeo}
            >
              <IonIcon icon={navigateOutline} />
              <span className="fm-geo-text">
                <strong>{geoLoading ? 'Obteniendo ubicación...' : filtros.geo ? 'Usando mi ubicación' : 'Cerca de mí'}</strong>
                <small>{filtros.geo ? `${coords?.lat.toFixed(3)}, ${coords?.lng.toFixed(3)}` : 'GPS del dispositivo'}</small>
              </span>
              <span className={`fm-geo-dot ${filtros.geo ? 'on' : ''}`} />
            </button>
            {filtros.geo && (
              <div className="fm-radio">
                <span className="fm-radio-label">Radio: <strong>{filtros.radio} km</strong></span>
                <IonRange
                  min={5} max={500} step={5}
                  value={filtros.radio}
                  onIonChange={e => setFiltros(f => ({ ...f, radio: e.detail.value as number }))}
                  className="fm-range"
                />
              </div>
            )}
            <div style={{ marginTop: 10 }}>
              <CxAutocomplete
                value={filtros.ciudad}
                onChange={v => setFiltros(f => ({ ...f, ciudad: String(v) }))}
                options={CIUDADES_NICARAGUA}
                placeholder="Seleccionar ciudad…"
                icon={locationOutline}
                strict
              />
            </div>
          </section>

          {/* Categoría: carrusel de iconos como el inicio */}
          <section className="fm-section">
            <h4>Categoría</h4>
            <div className="cat-grid fm-cats">
              <button
                type="button"
                className={`cat-btn ${filtros.categoria === '' ? 'sel' : ''}`}
                onClick={() => setFiltros(f => ({ ...f, categoria: '' }))}
              >
                <span className="cat-icon cat-c6">
                  <IonIcon icon={appsOutline} />
                </span>
                <span className="cat-label">Todas</span>
              </button>
              {categorias.map((c: any, i: number) => (
                <button
                  key={c.id}
                  type="button"
                  className={`cat-btn ${String(filtros.categoria) === String(c.id) ? 'sel' : ''}`}
                  onClick={() => setFiltros(f => ({ ...f, categoria: String(c.id) }))}
                >
                  <span className={`cat-icon ${CAT_STYLES[i % CAT_STYLES.length]}`}>
                    <IonIcon icon={catIcon(c.nombre)} />
                  </span>
                  <span className="cat-label">{c.nombre}</span>
                </button>
              ))}
            </div>
          </section>

          {/* Modalidad */}
          <section className="fm-section">
            <h4>Modalidad</h4>
            <div className="fm-pills">
              {[['', 'Todas'], ['presencial', 'Presencial'], ['remoto', 'Remoto'], ['hibrido', 'Hibrido']].map(([v, l]) => (
                <button
                  key={v}
                  className={`fm-pill ${filtros.modalidad === v ? 'active' : ''}`}
                  onClick={() => setFiltros(f => ({ ...f, modalidad: v }))}
                >
                  {l}
                </button>
              ))}
            </div>
          </section>

          <div style={{ height: 90 }} />
        </IonContent>

        {/* Footer CTA */}
        <div className="fm-footer">
          <button className="fm-apply" onClick={() => setModalOpen(false)}>
            Ver {meta.total} resultado{meta.total === 1 ? '' : 's'}
          </button>
        </div>
      </IonModal>

      {/* Sheet Modal de Detalle de Servicio (para Empresa y Candidato) */}
      <ServicioDetalleModal
        servicio={servicioDetalle}
        isOpen={!!servicioDetalle}
        onClose={() => setServicioDetalle(null)}
        onContactar={contactar}
      />

      {/* Sheet Modal de Chat tipo Messenger para contactar al prestador */}
      <ChatContactModal
        prestador={prestadorChat}
        isOpen={!!prestadorChat}
        onClose={() => setPrestadorChat(null)}
      />

      {/* Modal de Detalle de Postulante */}
      <IonModal
        isOpen={!!postulanteModal}
        onDidDismiss={() => setPostulanteModal(null)}
        initialBreakpoint={0.75}
        breakpoints={[0, 0.75, 0.95]}
      >
        {postulanteModal && (
          <IonContent className="ion-padding">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3 style={{ margin: 0, fontSize: 18, fontWeight: 800, color: 'var(--ion-text-color)' }}>Perfil del Postulante</h3>
              <button
                type="button"
                onClick={() => setPostulanteModal(null)}
                style={{ background: 'none', border: 'none', fontSize: 24, cursor: 'pointer', color: 'var(--cx-muted)' }}
                aria-label="Cerrar perfil"
              >
                <IonIcon icon={closeOutline} />
              </button>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 16 }}>
              <CxAvatar
                key={`modal-cand-${postulanteModal.id}-${postulanteModal.avatar_url || postulanteModal.avatar || 'none'}`}
                src={postulanteModal.avatar_url || postulanteModal.avatar}
                name={postulanteModal.nombre_completo}
                size={56}
              />
              <div>
                <h4 style={{ margin: '0 0 4px', fontSize: 17, fontWeight: 700, color: 'var(--ion-text-color)' }}>
                  {toUpperName(postulanteModal.nombre_completo)}
                </h4>
                <div style={{ fontSize: 13, color: 'var(--cx-turq-text)', fontWeight: 600 }}>
                  {toSentenceCase(postulanteModal.profesion) || 'Candidato'}
                </div>
                <div style={{ fontSize: 12, color: 'var(--cx-muted)' }}>
                  <IonIcon icon={locationOutline} style={{ verticalAlign: -2, marginRight: 3 }} />{postulanteModal.ciudad || 'Nicaragua'}
                </div>
              </div>
            </div>

            <div style={{ background: 'var(--cx-surface)', borderRadius: 12, padding: 12, marginBottom: 16 }}>
              <div style={{ fontSize: 12, color: 'var(--cx-muted)', marginBottom: 4 }}>Postulado a la vacante:</div>
              <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--ion-text-color)' }}>
                {toSentenceCase(postulanteModal.vacante_titulo)}
              </div>
              <div style={{ fontSize: 11, color: 'var(--cx-muted)', marginTop: 2 }}>
                Fecha: {postulanteModal.created_at?.slice(0, 10) || 'Reciente'} · Estado: {postulanteModal.estado}
              </div>
            </div>

            {postulanteModal.mensaje && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--cx-muted)', marginBottom: 4 }}>
                  Mensaje del candidato:
                </div>
                <div style={{
                  background: 'var(--ion-card-background)',
                  border: '1px solid var(--cx-border)',
                  borderRadius: 10,
                  padding: 10,
                  fontSize: 13,
                  color: 'var(--ion-text-color)',
                  fontStyle: 'italic',
                }}>
                  "{postulanteModal.mensaje}"
                </div>
              </div>
            )}

            {postulanteModal.sobre_mi && (
              <div style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--cx-muted)', marginBottom: 4 }}>
                  Sobre el candidato:
                </div>
                <div style={{ fontSize: 13, color: 'var(--ion-text-color)', lineHeight: 1.4 }}>
                  {postulanteModal.sobre_mi}
                </div>
              </div>
            )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 20 }}>
              <button
                type="button"
                onClick={() => {
                  const p = postulanteModal;
                  setPostulanteModal(null);
                  contactarPostulante(p);
                }}
                style={{
                  background: '#1B2A4A',
                  color: '#fff',
                  border: 'none',
                  borderRadius: 12,
                  padding: '13px 16px',
                  fontWeight: 700,
                  fontSize: 14,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                  cursor: 'pointer',
                }}
              >
                <IonIcon icon={chatbubbleEllipsesOutline} />
                {postulanteModal.contacto_id ? 'Abrir Chat' : 'Iniciar Conversación y Negociar'}
              </button>

              {postulanteModal.telefono ? (
                <div style={{ display: 'flex', gap: 10 }}>
                  <a
                    href={`tel:${postulanteModal.telefono}`}
                    style={{
                      flex: 1,
                      background: 'var(--cx-surface)',
                      color: 'var(--ion-text-color)',
                      borderRadius: 10,
                      padding: '10px',
                      textAlign: 'center',
                      textDecoration: 'none',
                      fontWeight: 600,
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <IonIcon icon={callOutline} /> Llamar
                  </a>
                  <a
                    href={`https://wa.me/505${postulanteModal.telefono.replace(/\D/g, '')}?text=${encodeURIComponent(`Hola ${postulanteModal.nombre_completo}, te contactamos de CONEX sobre tu postulación a ${toSentenceCase(postulanteModal.vacante_titulo)}.`)}`}
                    target="_blank"
                    rel="noreferrer"
                    style={{
                      flex: 1,
                      background: '#25D366',
                      color: '#fff',
                      borderRadius: 10,
                      padding: '10px',
                      textAlign: 'center',
                      textDecoration: 'none',
                      fontWeight: 700,
                      fontSize: 13,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: 6,
                    }}
                  >
                    <IonIcon icon={logoWhatsapp} /> WhatsApp
                  </a>
                </div>
              ) : (
                <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--cx-muted)', textAlign: 'center' }}>
                  🔒 El teléfono directo se revela al iniciar conversación o coordinar con el postulante.
                </p>
              )}
            </div>
          </IonContent>
        )}
      </IonModal>
    </IonPage>
  );
};

export default Buscar;
