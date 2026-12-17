import React, { useEffect, useState } from 'react';
import { API_URL } from '../config';

const ORIGIN_BASE = API_URL.replace(/\/api\/?$/, '');

export function resolveAvatarUrl(raw?: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (/^https?:\/\//i.test(trimmed)) return trimmed;
  if (trimmed.startsWith('/uploads/')) return `${ORIGIN_BASE}${trimmed}`;
  if (trimmed.startsWith('uploads/')) return `${ORIGIN_BASE}/${trimmed}`;
  return `${ORIGIN_BASE}/uploads/${trimmed.replace(/^\/+/, '')}`;
}

interface CxAvatarProps {
  src?: string | null;
  name?: string;
  size?: number;
  className?: string;
  imgClassName?: string;
  fallbackClassName?: string;
}

const initialsOf = (name?: string) => {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CX';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
};

/**
 * Avatar aislado: reinicia su estado de carga/error al cambiar la URL y
 * usa key por URL para impedir que React reutilice la fotografía de otro
 * postulante al navegar entre perfiles.
 */
export const CxAvatar: React.FC<CxAvatarProps> = ({
  src,
  name,
  size,
  className = '',
  imgClassName = '',
  fallbackClassName = '',
}) => {
  const resolved = resolveAvatarUrl(src);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
  }, [resolved]);

  const boxStyle: React.CSSProperties = size
    ? {
        width: size,
        height: size,
        borderRadius: '50%',
        overflow: 'hidden',
        flexShrink: 0,
        position: 'relative',
      }
    : {
        width: '100%',
        height: '100%',
        borderRadius: '50%',
        overflow: 'hidden',
        position: 'relative',
      };

  return (
    <div className={className} style={boxStyle}>
      {resolved && !failed ? (
        <img
          key={resolved}
          src={resolved}
          alt={name || 'Avatar'}
          className={imgClassName}
          onError={() => setFailed(true)}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            display: 'block',
          }}
        />
      ) : (
        <div
          className={fallbackClassName}
          style={{
            width: '100%',
            height: '100%',
            borderRadius: '50%',
            background: '#1B2A4A',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontWeight: 800,
            fontSize: size ? Math.max(12, Math.round(size * 0.34)) : 16,
          }}
        >
          {initialsOf(name)}
        </div>
      )}
    </div>
  );
};
