import React, { useEffect, useState } from 'react';
import {
  IonModal, IonContent, IonIcon, IonSpinner,
} from '@ionic/react';
import {
  closeOutline, locationOutline, cashOutline, briefcaseOutline,
  shieldCheckmark, chatbubbleEllipsesOutline, navigateOutline,
  sparklesOutline, constructOutline, checkmarkCircleOutline,
} from 'ionicons/icons';
import { serviciosApi } from '../services/api';
import { toSentenceCase, toUpperName } from '../utils/text';

interface ServicioDetalleModalProps {
  servicio: any | null;
  isOpen: boolean;
  onClose: () => void;
  onContactar: (servicio: any) => void;
}

const formatTarifa = (precioDesde?: any, precioTipo?: string) => {
  if (!precioDesde || Number(precioDesde) <= 0) return 'Tarifa a convenir';
  const amount = `C$ ${Number(precioDesde).toLocaleString('es-NI', { maximumFractionDigits: 0 })}`;
  if (precioTipo === 'por_hora' || precioTipo === 'hora') return `Desde ${amount} / hora`;
  if (precioTipo === 'por_servicio') return `Desde ${amount} / trabajo`;
  return `Desde ${amount}`;
};

const getInitials = (name?: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

export const ServicioDetalleModal: React.FC<ServicioDetalleModalProps> = ({
  servicio,
  isOpen,
  onClose,
  onContactar,
}) => {
  const [detalle, setDetalle] = useState<any | null>(null);
  const [loading, setLoading] = useState(false);
  const [imgErr, setImgErr] = useState(false);

  useEffect(() => {
    setImgErr(false);
    if (!isOpen || !servicio?.id) {
      setDetalle(null);
      return;
    }
    let alive = true;
    setLoading(true);
    serviciosApi
      .show(Number(servicio.id))
      .then(res => {
        if (alive && res?.data) setDetalle(res.data);
      })
      .catch(() => {
        // fallback al objeto resumen pasado desde la lista
      })
      .finally(() => {
        if (alive) setLoading(false);
      });
    return () => {
      alive = false;
    };
  }, [isOpen, servicio?.id]);

  const data = detalle || servicio;
  if (!data) return null;

  const nombre = toUpperName(data.nombre_publico) || 'Prestador CONEX';
  const oficio = toSentenceCase(data.oficio) || 'Servicios independientes';
  const ubicacion = (() => {
    const c = (data.ciudad || '').trim();
    const z = (data.zona || '').trim();
    if (c && z && c.toLowerCase() !== z.toLowerCase()) return `${toSentenceCase(c)} · ${toSentenceCase(z)}`;
    return toSentenceCase(c || z) || 'Nicaragua';
  })();
  const descripcion = (data.descripcion || '').trim();
  const sobreMi = (data.sobre_mi || '').trim();
  const habilidades: any[] = Array.isArray(data.habilidades) ? data.habilidades : [];
  const experiencias: any[] = Array.isArray(data.experiencias) ? data.experiencias : [];
  const otrosServicios: any[] = Array.isArray(data.otros_servicios) ? data.otros_servicios : [];

  return (
    <IonModal
      isOpen={isOpen}
      onDidDismiss={onClose}
      initialBreakpoint={0.88}
      breakpoints={[0, 0.88, 1]}
      className="filtros-modal cx-srv-detail-modal"
    >
      <div className="cx-srv-modal-shell">
        <div className="fm-head cx-sticky-modal-head">
          <button type="button" className="fm-close" onClick={onClose} aria-label="Cerrar detalle">
            <IonIcon icon={closeOutline} />
          </button>
          <span className="fm-title">Detalle del Servicio</span>
          <span style={{ width: 34 }} />
        </div>

        <IonContent className="cx-srv-modal-content">
          <div className="cx-srv-body">
            {/* Cabecera del prestador */}
            <div className="cx-srv-hero">
              <div className="cx-srv-avatar">
                {data.avatar_url && !imgErr ? (
                  <img
                    src={data.avatar_url}
                    alt={nombre}
                    onError={() => setImgErr(true)}
                  />
                ) : (
                  <span>{getInitials(nombre)}</span>
                )}
              </div>

              <div className="cx-srv-hero-info">
                <h2 className="cx-srv-name">{nombre}</h2>
                <div className="cx-srv-oficio">
                  <IonIcon icon={constructOutline} />
                  <span>{oficio}</span>
                </div>
                <div className="cx-srv-badges">
                  {Number(data.disponible) === 1 && (
                    <span className="cx-srv-pill disp">
                      <IonIcon icon={navigateOutline} /> Disponible ahora
                    </span>
                  )}
                  {Number(data.verificado) === 1 && (
                    <span className="cx-srv-pill verif">
                      <IonIcon icon={shieldCheckmark} /> Verificado
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Datos clave del servicio */}
            <div className="cx-srv-meta-grid">
              <div className="cx-srv-meta-box">
                <IonIcon icon={cashOutline} />
                <div>
                  <small>Tarifa</small>
                  <strong>{formatTarifa(data.precio_desde, data.precio_tipo)}</strong>
                </div>
              </div>
              <div className="cx-srv-meta-box">
                <IonIcon icon={locationOutline} />
                <div>
                  <small>Cobertura</small>
                  <strong>{ubicacion}</strong>
                </div>
              </div>
              <div className="cx-srv-meta-box">
                <IonIcon icon={briefcaseOutline} />
                <div>
                  <small>Experiencia</small>
                  <strong>{data.experiencia_label || 'Experiencia comprobada'}</strong>
                </div>
              </div>
            </div>

            {loading && !detalle && (
              <div style={{ display: 'flex', justifyContent: 'center', padding: '14px 0' }}>
                <IonSpinner name="crescent" />
              </div>
            )}

            {/* Descripción de lo que brinda */}
            <div className="cx-srv-section">
              <h4>¿Qué servicio brinda?</h4>
              <p className="cx-srv-desc">
                {descripcion
                  ? descripcion
                  : sobreMi
                  ? sobreMi
                  : `Prestador especializado en ${oficio.toLowerCase()} en ${ubicacion}. Contáctalo directamente por el chat de CONEX para detallar tu necesidad y acordar cotización.`}
              </p>
            </div>

            {sobreMi && descripcion && sobreMi !== descripcion && (
              <div className="cx-srv-section">
                <h4>Sobre el prestador</h4>
                <p className="cx-srv-desc">{sobreMi}</p>
              </div>
            )}

            {/* Habilidades */}
            {habilidades.length > 0 && (
              <div className="cx-srv-section">
                <h4>
                  <IonIcon icon={sparklesOutline} /> Habilidades ({habilidades.length})
                </h4>
                <div className="cx-srv-chips">
                  {habilidades.slice(0, 12).map((h: any) => (
                    <span key={h.id || h.nombre} className="cx-srv-chip">
                      {h.nombre}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Experiencia previa */}
            {experiencias.length > 0 && (
              <div className="cx-srv-section">
                <h4>Experiencia reciente</h4>
                <div className="cx-srv-exp-list">
                  {experiencias.slice(0, 3).map((e: any, idx: number) => (
                    <div key={idx} className="cx-srv-exp-item">
                      <IonIcon icon={checkmarkCircleOutline} />
                      <div>
                        <strong>{e.cargo}</strong>
                        <span>{e.empresa}</span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Otros servicios */}
            {otrosServicios.length > 0 && (
              <div className="cx-srv-section">
                <h4>Otros servicios que ofrece</h4>
                <div className="cx-srv-chips">
                  {otrosServicios.map((os: any) => (
                    <span key={os.id} className="cx-srv-chip alt">
                      {toSentenceCase(os.oficio)}
                    </span>
                  ))}
                </div>
              </div>
            )}
            {/* Botón CTA principal dentro del contenido visible (nunca queda cortado en sheet modal) */}
            <div style={{ paddingTop: 6, paddingBottom: 24 }}>
              <button
                type="button"
                className="cx-srv-contact-cta"
                onClick={() => {
                  onClose();
                  onContactar(data);
                }}
              >
                <IonIcon icon={chatbubbleEllipsesOutline} />
                Contactar a {nombre.split(' ')[0]}
              </button>
            </div>
          </div>
        </IonContent>
      </div>
    </IonModal>
  );
};
