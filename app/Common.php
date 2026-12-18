<?php

/**
 * The goal of this file is to allow developers a location
 * where they can overwrite core procedural functions and
 * replace them with their own. This file is loaded during
 * the bootstrap process and is called during the framework's
 * execution.
 *
 * This can be looked at as a `master helper` file that is
 * loaded early on, and may also contain additional functions
 * that you'd like to use throughout your entire application
 *
 * @see: https://codeigniter.com/user_guide/extending/common.html
 */

/**
 * Normaliza un nombre propio para mostrar: "ivan rafael luna" -> "Ivan Rafael Luna".
 * Respeta mayusculas internas (p.ej. "McDonald") y maneja tildes/UTF-8.
 */
if (! function_exists('cxNombre')) {
    function cxNombre(?string $nombre): string
    {
        $nombre = trim((string)$nombre);
        if ($nombre === '') {
            return '';
        }
        // Title-case por token: respeta mayusculas internas (p.ej. "McDonald")
        $tokens = preg_split('/\s+/u', $nombre, -1, PREG_SPLIT_NO_EMPTY);
        $tokens = array_map(static function ($t) {
            if ($t === mb_strtolower($t) || $t === mb_strtoupper($t)) {
                return mb_convert_case(mb_strtolower($t), MB_CASE_TITLE, 'UTF-8');
            }
            return $t;
        }, $tokens);
        return implode(' ', $tokens);
    }
}

/**
 * Inserta una notificacion para un usuario (si la tabla existe) y dispara Push FCM instantáneo.
 * Paridad web con la API: el panel web y la app leen la misma not_notificacion.
 */
if (! function_exists('cxNotificar')) {
    function cxNotificar(int $userId, string $tipo, string $titulo, string $mensaje, string $url = ''): void
    {
        if ($userId <= 0) {
            return;
        }
        $db = \Config\Database::connect();
        if (! $db->tableExists('not_notificacion')) {
            return;
        }
        $db->table('not_notificacion')->insert([
            'user_id'    => $userId,
            'tipo'       => $tipo,
            'titulo'     => $titulo,
            'mensaje'    => $mensaje,
            'url'        => $url,
            'leida'      => 0,
            'created_at' => date('Y-m-d H:i:s'),
        ]);

        // Enviar Push instantáneo vía Firebase Cloud Messaging (HTTP v1) si está configurado
        try {
            if (class_exists(\App\Services\FcmPushService::class)) {
                (new \App\Services\FcmPushService())->sendToUser($userId, $titulo, $mensaje, $url, $tipo);
            }
        } catch (\Throwable $e) {
            // Nunca interrumpir el flujo principal si falla el push
        }
    }
}

/** Cantidad de notificaciones sin leer del usuario (para la campana del panel). */
if (! function_exists('cxNotificacionesNoLeidas')) {
    function cxNotificacionesNoLeidas(?int $userId): int
    {
        if (!$userId) {
            return 0;
        }
        $db = \Config\Database::connect();
        if (! $db->tableExists('not_notificacion')) {
            return 0;
        }
        return (int)$db->table('not_notificacion')
            ->where('user_id', $userId)
            ->where('leida', 0)
            ->countAllResults();
    }
}

/**
 * Requisitos OBLIGATORIOS auto-verificables que el candidato no cumple
 * para una vacante. Devuelve nombres de requisitos faltantes.
 * Requisitos no verificables por datos (licencia, antecedentes, INSS,
 * referencias, cedula fisica) no se marcan — requieren revision manual.
 */
if (! function_exists('cxRequisitosFaltantes')) {
    function cxRequisitosFaltantes(int $vacanteId, int $candidatoId): array
    {
        if ($vacanteId <= 0 || $candidatoId <= 0) {
            return [];
        }
        $db = \Config\Database::connect();
        $faltan = [];

        $reqs = $db->table('vac_requisito')
            ->select('vac_requisito.*, cat_requisito.slug AS req_slug, cat_requisito.nombre AS req_nombre')
            ->join('cat_requisito', 'cat_requisito.id = vac_requisito.requisito_id', 'left')
            ->where('vac_requisito.vacante_id', $vacanteId)
            ->where('vac_requisito.tipo', 'obligatorio')
            ->get()->getResultArray();

        $habsReq = $db->tableExists('vac_habilidad') ? $db->table('vac_habilidad')
            ->select('vac_habilidad.habilidad_id, cat_habilidad.nombre AS hab_nombre')
            ->join('cat_habilidad', 'cat_habilidad.id = vac_habilidad.habilidad_id', 'left')
            ->where('vac_habilidad.vacante_id', $vacanteId)
            ->where('vac_habilidad.tipo', 'obligatorio')
            ->get()->getResultArray() : [];

        $vacante = $db->table('vac_vacante')->select('anios_experiencia, modalidad')
            ->where('id', $vacanteId)->get()->getRowArray();
        $cand = $db->table('cand_candidato')->where('id', $candidatoId)->get()->getRowArray();
        if (!$cand) {
            return [];
        }

        // Datos del candidato en una sola pasada
        $expRows = $db->table('cand_experiencia')->select('fecha_inicio, fecha_fin, actual')
            ->where('candidato_id', $candidatoId)->get()->getResultArray();
        $aniosExp = 0.0;
        foreach ($expRows as $e) {
            $ini = strtotime($e['fecha_inicio'] ?? '') ?: time();
            $fin = !empty($e['fecha_fin']) ? strtotime($e['fecha_fin']) : time();
            $aniosExp += max(0, ($fin - $ini) / 31557600);
        }
        $tieneCV = $db->tableExists('cand_cv')
            && $db->table('cand_cv')->where('candidato_id', $candidatoId)->countAllResults() > 0;
        $eduMax = (int)($db->table('cand_educacion')->selectMax('nivel_educacion_id')
            ->where('candidato_id', $candidatoId)->get()->getRowArray()['nivel_educacion_id'] ?? 0);
        $habIds = array_column(
            $db->table('cand_habilidad')->select('habilidad_id')
                ->where('candidato_id', $candidatoId)->get()->getResultArray(),
            'habilidad_id'
        );

        foreach ($reqs as $r) {
            if (!empty($r['requisito_id'])) {
                switch ($r['req_slug']) {
                    case 'cv-actualizado':
                        if (!$tieneCV) $faltan[] = $r['req_nombre'];
                        break;
                    case 'experiencia-comprobable':
                        if (empty($expRows)) $faltan[] = $r['req_nombre'];
                        break;
                    case 'titulo-academico':
                        if ($eduMax === 0) $faltan[] = $r['req_nombre'];
                        break;
                    case 'disponibilidad-inmediata':
                        if (($cand['disponibilidad'] ?? '') !== 'inmediata' && empty($cand['disponible_ahora'])) {
                            $faltan[] = $r['req_nombre'];
                        }
                        break;
                    default:
                        break; // no verificable con datos del perfil
                }
            }
            if (!empty($r['habilidad_id']) && !in_array((int)$r['habilidad_id'], $habIds, true)) {
                $faltan[] = 'Habilidad requerida';
            }
            if (!empty($r['nivel_educacion_id']) && $eduMax < (int)$r['nivel_educacion_id']) {
                $faltan[] = 'Nivel de educación requerido';
            }
        }

        foreach ($habsReq as $h) {
            if (!in_array((int)$h['habilidad_id'], $habIds, true)) {
                $faltan[] = 'Habilidad: ' . ($h['hab_nombre'] ?: 'requerida');
            }
        }

        $reqAnios = (int)($vacante['anios_experiencia'] ?? 0);
        if ($reqAnios > 0 && $aniosExp < $reqAnios) {
            $faltan[] = "Mínimo {$reqAnios} " . ($reqAnios === 1 ? 'año' : 'años') . ' de experiencia';
        }

        // Modalidad: si el candidato declaro preferencia especifica y no
        // coincide con la de la vacante, se advierte a la empresa.
        $pref = $cand['modalidad_preferida'] ?? '';
        $modVac = $vacante['modalidad'] ?? '';
        if ($pref && $modVac && $pref !== 'indiferente' && $pref !== $modVac && $modVac !== 'hibrido' && $pref !== 'hibrido') {
            $faltan[] = "Modalidad: vacante {$modVac} vs preferencia del candidato ({$pref})";
        }

        return array_values(array_unique($faltan));
    }

    /**
     * Porcentaje de cumplimiento (0-100) de un candidato contra las
     * validaciones automaticas de la vacante: requisitos obligatorios,
     * habilidades obligatorias, años de experiencia y modalidad.
     * Si la vacante no define nada verificable devuelve null (usar
     * puntaje_match como fallback).
     */
    function cxCumplimientoPostulante(int $vacanteId, int $candidatoId): ?int
    {
        if ($vacanteId <= 0 || $candidatoId <= 0) {
            return null;
        }
        $db = \Config\Database::connect();
        $reqCount = $db->table('vac_requisito')
            ->where('vacante_id', $vacanteId)->where('tipo', 'obligatorio')
            ->countAllResults();
        $habCount = $db->tableExists('vac_habilidad')
            ? $db->table('vac_habilidad')->where('vacante_id', $vacanteId)->where('tipo', 'obligatorio')->countAllResults()
            : 0;
        $vac = $db->table('vac_vacante')->select('anios_experiencia')
            ->where('id', $vacanteId)->get()->getRowArray();
        // +1: la modalidad siempre se evalua; +1: años de experiencia si la vacante exige
        $total = $reqCount + $habCount + 1 + (($vac['anios_experiencia'] ?? 0) > 0 ? 1 : 0);
        if ($total <= 1 && $reqCount === 0 && $habCount === 0 && empty($vac['anios_experiencia'])) {
            return null; // nada verificable
        }
        $faltan = cxRequisitosFaltantes($vacanteId, $candidatoId);
        $score = (int) round(100 * max(0, $total - count($faltan)) / $total);
        return max(0, min(100, $score));
    }

    /**
     * ¿La empresa tiene un plan activo con perfiles completos?
     */
    function cxEmpresaVerPerfilCompleto(int $empresaId): bool
    {
        $db = \Config\Database::connect();
        if (!$db->tableExists('crm_contrato') || !$db->tableExists('crm_plan')) {
            return false;
        }
        $plan = $db->table('crm_contrato')
            ->select('crm_plan.ver_perfil_completo')
            ->join('crm_plan', 'crm_plan.id = crm_contrato.plan_id')
            ->where('crm_contrato.empresa_id', $empresaId)
            ->where('crm_contrato.estado', 'activo')
            ->orderBy('crm_contrato.id', 'DESC')
            ->get()->getRowArray();
        return !empty($plan['ver_perfil_completo']);
    }

    /**
     * Plan gratuito: los primeros N postulantes completos; el resto llega
     * bloqueado (sin identidad ni contacto) hasta contratar plan con
     * ver_perfil_completo. Misma regla en web y API.
     */
    function cxAplicarPaywallPostulantes(array &$postulaciones, int $empresaId, int $limite = 5): void
    {
        if (cxEmpresaVerPerfilCompleto($empresaId)) {
            return;
        }
        $i = 0;
        foreach ($postulaciones as &$p) {
            $i++;
            if ($i <= $limite) {
                continue;
            }
            $p = [
                'id'                   => $p['id'],
                'vacante_id'           => $p['vacante_id'],
                'candidato_id'         => $p['candidato_id'],
                'estado'               => $p['estado'],
                'created_at'           => $p['created_at'],
                'vacante_titulo'       => $p['vacante_titulo'] ?? null,
                'profesion'            => $p['profesion'] ?? null,
                'ciudad'               => $p['ciudad'] ?? null,
                'anios_experiencia'    => $p['anios_experiencia'] ?? null,
                'puntaje_match'        => $p['puntaje_match'] ?? null,
                'requisitos_faltantes' => $p['requisitos_faltantes'] ?? [],
                'locked'               => true,
            ];
        }
        unset($p);
    }

    /**
     * Indice (1-based) de una postulacion dentro de la lista de la empresa
     * ordenada por created_at DESC — mismo orden del listado/paywall.
     */
    function cxIndicePostulacion(int $empresaId, int $postulacionId): int
    {
        $db = \Config\Database::connect();
        $ids = $db->table('post_postulacion')
            ->select('post_postulacion.id')
            ->join('vac_vacante', 'vac_vacante.id = post_postulacion.vacante_id')
            ->where('vac_vacante.empresa_id', $empresaId)
            ->where('post_postulacion.deleted_at IS NULL')
            ->orderBy('post_postulacion.created_at', 'DESC')
            ->get()->getResultArray();
        $i = 0;
        foreach ($ids as $row) {
            $i++;
            if ((int)$row['id'] === $postulacionId) {
                return $i;
            }
        }
        return 0;
    }
}
