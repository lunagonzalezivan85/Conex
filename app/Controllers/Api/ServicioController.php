<?php

namespace App\Controllers\Api;

class ServicioController extends BaseApiController
{
    /**
     * GET /api/servicios
     * Directorio publico de prestadores: personas que ofrecen
     * servicios activos, con su oficio, zona y precio.
     * Params: q (busca en oficio), page, per_page (max 30).
     */
    public function index()
    {
        $db = \Config\Database::connect();

        $q    = trim((string)($this->request->getGet('q') ?? ''));
        $catParam = trim((string)($this->request->getGet('categoria') ?? $this->request->getGet('categoria_id') ?? $this->request->getGet('cat') ?? ''));
        $page = max(1, (int)($this->request->getGet('page') ?? 1));
        $per  = min(30, max(1, (int)($this->request->getGet('per_page') ?? 15)));

        $builder = $db->table('srv_servicio')
            ->select('srv_servicio.id, srv_servicio.oficio, srv_servicio.descripcion,
                srv_servicio.precio_desde, srv_servicio.precio_tipo,
                srv_servicio.ciudad, srv_servicio.zona, srv_servicio.contactos, srv_servicio.destacado,
                auth_user.nombre, auth_user.avatar, cand_candidato.apellidos,
                cand_candidato.id AS candidato_id,
                cand_candidato.prestador_verificado,
                cand_candidato.disponible_ahora, cand_candidato.disponible_desde,
                cand_candidato.latitud, cand_candidato.longitud,
                cat_nivel_experiencia.nombre AS nivel_experiencia_nombre,
                cat_nivel_experiencia.anios_minimos')
            ->join('cand_candidato', 'cand_candidato.id = srv_servicio.candidato_id')
            ->join('auth_user', 'auth_user.id = cand_candidato.user_id')
            ->join('cat_nivel_experiencia', 'cat_nivel_experiencia.id = cand_candidato.nivel_experiencia_id', 'left')
            ->where('srv_servicio.estado', 'activo')
            ->where('srv_servicio.deleted_at IS NULL')
            ->where('cand_candidato.deleted_at IS NULL')
            ->where('cand_candidato.ofrece_servicios', 1)
            // Excluir fichas sinteticas auto-creadas por postulaciones o sin oficio valido
            ->where("LOWER(TRIM(srv_servicio.oficio)) NOT IN ('perfil profesional', 'ninguno', 'sin oficio', '')", null, false)
            ->where("COALESCE(srv_servicio.descripcion, '') NOT LIKE 'Servicios y postulaci%'", null, false)
            // Evitar duplicados genericos 'Servicio general' si el mismo candidato ya tiene un oficio especifico
            ->where("NOT (LOWER(TRIM(srv_servicio.oficio)) = 'servicio general' AND EXISTS (SELECT 1 FROM srv_servicio s2 WHERE s2.candidato_id = srv_servicio.candidato_id AND s2.estado = 'activo' AND s2.deleted_at IS NULL AND LOWER(TRIM(s2.oficio)) NOT IN ('servicio general', 'perfil profesional', 'ninguno', '')))", null, false)
            // Mismo filtro antifraude del sitio publico
            ->where('(SELECT COUNT(*) FROM srv_reporte r WHERE r.servicio_id = srv_servicio.id) <', 3);

        if ($q !== '') {
            $builder->like('srv_servicio.oficio', $q);
        }

        if ($catParam !== '') {
            $catRow = null;
            if (is_numeric($catParam)) {
                $catRow = $db->table('cat_categoria')->where('id', (int)$catParam)->get()->getRowArray();
            } else {
                $catRow = $db->table('cat_categoria')->where('slug', $catParam)->orWhere('nombre', $catParam)->get()->getRowArray();
            }

            $catId = $catRow ? (int)$catRow['id'] : (is_numeric($catParam) ? (int)$catParam : 0);
            $catNombre = $catRow ? $catRow['nombre'] : $catParam;

            // Palabras clave asociadas por categoria para oficios tipicos
            $mapKeywords = [
                1  => ['program', 'desarroll', 'tecnolog', 'sistem', 'web', 'comput', 'software', 'informatic', 'it', 'frontend', 'backend', 'fullstack'],
                2  => ['hotel', 'turism', 'cocin', 'chef', 'meser', 'camarer', 'barista', 'bartender', 'hosped', 'guia turistic'],
                3  => ['seguridad', 'vigilan', 'guarda', 'custodi', 'sereno', 'portero'],
                4  => ['admin', 'finanz', 'contad', 'auditor', 'cajer', 'asistent', 'secretari', 'factur'],
                5  => ['ventas', 'marketing', 'comercial', 'vended', 'promot', 'mercadeo', 'kiosko', 'publicidad'],
                6  => ['salud', 'enferm', 'medic', 'farmac', 'terapia', 'cuidador', 'odontolog', 'clinica'],
                7  => ['educac', 'profesor', 'docent', 'tutor', 'maestr', 'pedagog', 'capacitad'],
                8  => ['construc', 'obra', 'albañil', 'albanil', 'pintor', 'electric', 'fontaner', 'plomer', 'carpinter', 'soldad', 'maestro de obra', 'ingeniero civil', 'arquitect'],
                9  => ['transport', 'logistic', 'conduct', 'chofer', 'motoriz', 'delivery', 'repartid', 'bodeg', 'almacen', 'flete'],
                10 => ['diseñ', 'disen', 'creativid', 'grafic', 'editor', 'fotograf', 'video', 'ilustrad'],
                11 => ['recursos humanos', 'rrhh', 'talento', 'reclut'],
                12 => ['agric', 'ganader', 'jardin', 'campo', 'finca', 'agronom', 'veterinari'],
                13 => ['legal', 'juridic', 'abogad', 'notario'],
                14 => ['ingenier', 'mecanic', 'electromecanic', 'mantenimient', 'industrial'],
                15 => ['atencion al cliente', 'servicio al cliente', 'call center', 'recepcionista', 'atencion'],
            ];

            $keywords = $mapKeywords[$catId] ?? [];
            if (!empty($catNombre)) {
                $words = preg_split('/\s+/', mb_strtolower($catNombre));
                foreach ($words as $w) {
                    $cleanW = trim($w, " \t\n\r\0\x0B,.-");
                    if (mb_strlen($cleanW) >= 4 && !in_array($cleanW, ['para', 'sobre', 'este', 'esta'])) {
                        $keywords[] = $cleanW;
                    }
                }
            }
            $keywords = array_unique(array_filter($keywords));

            $builder->groupStart();
            if ($catId > 0 && $db->tableExists('cand_puesto_deseado')) {
                $builder->where("cand_candidato.id IN (SELECT candidato_id FROM cand_puesto_deseado WHERE categoria_id = {$catId})");
            }
            foreach ($keywords as $kw) {
                $builder->orLike('srv_servicio.oficio', $kw);
                $builder->orLike('srv_servicio.descripcion', $kw);
                $builder->orLike('cand_candidato.profesion', $kw);
            }
            $builder->groupEnd();
        }

        $total = $builder->countAllResults(false);
        $items = $builder
            ->orderBy('srv_servicio.destacado', 'DESC')
            ->orderBy('cand_candidato.disponible_ahora', 'DESC')
            ->orderBy('srv_servicio.contactos', 'DESC')
            ->orderBy('srv_servicio.id', 'DESC')
            ->limit($per, ($page - 1) * $per)
            ->get()->getResultArray();

        // Calcular anios de experiencia reales si tiene registros en cand_experiencia
        $candIds = array_unique(array_filter(array_column($items, 'candidato_id')));
        $expPorCand = [];
        if (!empty($candIds)) {
            $exps = $db->table('cand_experiencia')
                ->select('candidato_id, fecha_inicio, fecha_fin')
                ->whereIn('candidato_id', $candIds)
                ->get()->getResultArray();
            foreach ($exps as $e) {
                if (!empty($e['fecha_inicio'])) {
                    $ini = strtotime($e['fecha_inicio']);
                    $fin = !empty($e['fecha_fin']) ? strtotime($e['fecha_fin']) : time();
                    if ($fin > $ini) {
                        $cid = (int)$e['candidato_id'];
                        $expPorCand[$cid] = ($expPorCand[$cid] ?? 0) + (($fin - $ini) / (365 * 24 * 3600));
                    }
                }
            }
        }

        foreach ($items as &$s) {
            // "Ivan G." como en la web publica de prestadores
            $s['nombre_publico'] = trim($s['nombre'])
                . ($s['apellidos'] ? ' ' . strtoupper(substr($s['apellidos'], 0, 1)) . '.' : '');
            $s['avatar_url'] = !empty($s['avatar']) ? base_url('uploads/' . $s['avatar']) : null;

            // Pin en el mapa solo si marco 'disponible' y es reciente (<4h)
            $fresh = !empty($s['disponible_ahora'])
                && !empty($s['disponible_desde'])
                && strtotime($s['disponible_desde']) >= time() - 4 * 3600;
            $s['disponible'] = $fresh ? 1 : 0;
            $s['lat'] = $fresh && $s['latitud'] !== null ? (float) $s['latitud'] : null;
            $s['lng'] = $fresh && $s['longitud'] !== null ? (float) $s['longitud'] : null;
            $s['verificado'] = (int)($s['prestador_verificado'] ?? 0);

            $cid = (int)($s['candidato_id'] ?? 0);
            $aniosCalc = isset($expPorCand[$cid]) ? (int)max(1, round($expPorCand[$cid])) : (int)($s['anios_minimos'] ?? 0);
            $s['anios_experiencia'] = $aniosCalc;
            if ($aniosCalc > 0) {
                $s['experiencia_label'] = $aniosCalc . ($aniosCalc === 1 ? ' año de experiencia' : ' años de experiencia');
            } elseif (!empty($s['nivel_experiencia_nombre'])) {
                $s['experiencia_label'] = $s['nivel_experiencia_nombre'];
            } else {
                $s['experiencia_label'] = 'Experiencia comprobada';
            }

            unset($s['apellidos'], $s['avatar'], $s['disponible_ahora'],
                $s['disponible_desde'], $s['latitud'], $s['longitud'],
                $s['candidato_id'], $s['prestador_verificado'], $s['anios_minimos']);
        }

        return $this->ok([
            'data' => $items,
            'meta' => [
                'total'        => $total,
                'current_page' => $page,
                'per_page'     => $per,
                'last_page'    => max(1, (int)ceil($total / $per)),
            ],
        ]);
    }

    /**
     * GET /api/servicios/:id
     * Ficha completa de un servicio/prestador (oficio, descripcion, tarifa,
     * habilidades, experiencia laboral, sobre_mi y otros servicios activos).
     */
    public function show($id = null)
    {
        $db = \Config\Database::connect();
        $row = $db->table('srv_servicio')
            ->select('srv_servicio.id, srv_servicio.oficio, srv_servicio.descripcion,
                srv_servicio.precio_desde, srv_servicio.precio_tipo,
                srv_servicio.ciudad, srv_servicio.zona, srv_servicio.contactos, srv_servicio.destacado,
                auth_user.nombre, auth_user.avatar,
                cand_candidato.id AS candidato_id, cand_candidato.apellidos,
                cand_candidato.profesion, cand_candidato.sobre_mi,
                cand_candidato.ciudad AS cand_ciudad, cand_candidato.zona_servicio,
                cand_candidato.disponibilidad,
                cand_candidato.prestador_verificado,
                cand_candidato.disponible_ahora, cand_candidato.disponible_desde,
                cat_nivel_experiencia.nombre AS nivel_experiencia_nombre,
                cat_nivel_experiencia.anios_minimos')
            ->join('cand_candidato', 'cand_candidato.id = srv_servicio.candidato_id')
            ->join('auth_user', 'auth_user.id = cand_candidato.user_id')
            ->join('cat_nivel_experiencia', 'cat_nivel_experiencia.id = cand_candidato.nivel_experiencia_id', 'left')
            ->where('srv_servicio.id', (int)$id)
            ->where('srv_servicio.deleted_at IS NULL')
            ->where('cand_candidato.deleted_at IS NULL')
            ->get()->getRowArray();

        if (!$row) {
            return $this->fail('Servicio no encontrado', 404);
        }

        $cid = (int)$row['candidato_id'];

        $habilidades = $db->table('cand_habilidad')
            ->select('cat_habilidad.id, cat_habilidad.nombre, cand_habilidad.nivel')
            ->join('cat_habilidad', 'cat_habilidad.id = cand_habilidad.habilidad_id')
            ->where('cand_habilidad.candidato_id', $cid)
            ->where('cat_habilidad.estado', 'activo')
            ->orderBy('cat_habilidad.nombre', 'ASC')
            ->limit(25)
            ->get()->getResultArray();

        $experiencias = $db->table('cand_experiencia')
            ->select('cargo, empresa, fecha_inicio, fecha_fin, actual, descripcion')
            ->where('candidato_id', $cid)
            ->orderBy('actual', 'DESC')
            ->orderBy('fecha_inicio', 'DESC')
            ->limit(6)
            ->get()->getResultArray();

        $anios = 0.0;
        foreach ($experiencias as $e) {
            if (!empty($e['fecha_inicio'])) {
                $ini = strtotime($e['fecha_inicio']);
                $fin = !empty($e['fecha_fin']) ? strtotime($e['fecha_fin']) : time();
                if ($fin > $ini) {
                    $anios += ($fin - $ini) / (365 * 24 * 3600);
                }
            }
        }
        $aniosCalc = $anios > 0 ? (int)max(1, round($anios)) : (int)($row['anios_minimos'] ?? 0);
        if ($aniosCalc > 0) {
            $expLabel = $aniosCalc . ($aniosCalc === 1 ? ' año de experiencia' : ' años de experiencia');
        } elseif (!empty($row['nivel_experiencia_nombre'])) {
            $expLabel = $row['nivel_experiencia_nombre'];
        } else {
            $expLabel = 'Experiencia comprobada';
        }

        $otrosServicios = $db->table('srv_servicio')
            ->select('id, oficio, descripcion, precio_desde, precio_tipo, ciudad, zona')
            ->where('candidato_id', $cid)
            ->where('id !=', (int)$row['id'])
            ->where('estado', 'activo')
            ->where('deleted_at IS NULL')
            ->where("LOWER(TRIM(oficio)) NOT IN ('perfil profesional', 'ninguno', 'sin oficio', '')", null, false)
            ->where("COALESCE(descripcion, '') NOT LIKE 'Servicios y postulaci%'", null, false)
            ->limit(5)
            ->get()->getResultArray();

        $fresh = !empty($row['disponible_ahora'])
            && !empty($row['disponible_desde'])
            && strtotime($row['disponible_desde']) >= time() - 4 * 3600;

        $nombrePublico = trim($row['nombre'])
            . ($row['apellidos'] ? ' ' . strtoupper(substr($row['apellidos'], 0, 1)) . '.' : '');

        return $this->ok([
            'data' => [
                'id'                => (int)$row['id'],
                'oficio'            => $row['oficio'],
                'descripcion'       => $row['descripcion'],
                'precio_desde'      => $row['precio_desde'],
                'precio_tipo'       => $row['precio_tipo'],
                'ciudad'            => $row['ciudad'] ?: $row['cand_ciudad'],
                'zona'              => $row['zona'] ?: $row['zona_servicio'],
                'contactos'         => (int)($row['contactos'] ?? 0),
                'nombre_publico'    => $nombrePublico,
                'avatar_url'        => !empty($row['avatar']) ? base_url('uploads/' . $row['avatar']) : null,
                'profesion'         => $row['profesion'],
                'sobre_mi'          => $row['sobre_mi'],
                'disponibilidad'    => $row['disponibilidad'],
                'disponible'        => $fresh ? 1 : 0,
                'verificado'        => (int)($row['prestador_verificado'] ?? 0),
                'anios_experiencia' => $aniosCalc,
                'experiencia_label' => $expLabel,
                'habilidades'       => $habilidades,
                'experiencias'      => $experiencias,
                'otros_servicios'   => $otrosServicios,
            ],
        ]);
    }

    /**
     * POST /api/servicios/:id/contacto
     * Solicitud de contacto al prestador (misma logica que la web):
     * el telefono del cliente solo se revela si el prestador acepta.
     * Body: { nombre, telefono, mensaje?, precio_propuesto? }
     */
    public function contactar($id = null)
    {
        if ($res = $this->validateApi([
            'nombre'           => 'required|min_length[2]|max_length[120]',
            'telefono'         => 'required|min_length[7]|max_length[30]',
            'mensaje'          => 'permit_empty|max_length[500]',
            'precio_propuesto' => 'permit_empty|numeric',
        ])) {
            return $res;
        }

        $data = $this->body();
        if (!preg_match('/^[0-9+\-\s()]{7,30}$/', $data['telefono'])) {
            return $this->fail('Telefono invalido', 422);
        }

        $db = \Config\Database::connect();
        $servicio = $db->table('srv_servicio')
            ->where('id', (int)$id)->where('estado', 'activo')
            ->where('deleted_at IS NULL')->get()->getRowArray();
        if (!$servicio) {
            return $this->fail('Servicio no disponible', 404);
        }

        $ipHash = hash('sha256', $this->request->getIPAddress() . config('App')->baseURL);

        // Anti-scraping: max 10 solicitudes por dia por IP
        $hoy = $db->table('srv_contacto')
            ->where('ip_hash', $ipHash)
            ->where('created_at >=', date('Y-m-d 00:00:00'))
            ->countAllResults();
        if ($hoy >= 10) {
            return $this->fail('Limite de solicitudes alcanzado por hoy. Intenta manana.', 429);
        }

        // Anti-spam: no duplicar pendiente sobre el mismo servicio
        $pendiente = $db->table('srv_contacto')
            ->where('servicio_id', (int)$id)
            ->where('ip_hash', $ipHash)
            ->where('estado', 'pendiente')
            ->countAllResults();
        if ($pendiente > 0) {
            return $this->fail('Ya tienes una solicitud pendiente con este prestador.', 409);
        }

        $authUser = $this->authUser();
        $precioPropuesto = !empty($data['precio_propuesto']) ? (float)$data['precio_propuesto'] : null;
        $mensajeTexto = trim($data['mensaje'] ?? '');

        $insertData = [
            'servicio_id' => (int)$id,
            'user_id'     => $authUser['id'] ?? null,
            'nombre'      => trim($data['nombre']),
            'telefono'    => trim($data['telefono']),
            'mensaje'     => $mensajeTexto,
            'ip_hash'     => $ipHash,
            'estado'      => 'pendiente',
        ];

        // Si la tabla soporta precio_propuesto
        if ($precioPropuesto !== null && $db->fieldExists('precio_propuesto', 'srv_contacto')) {
            $insertData['precio_propuesto'] = $precioPropuesto;
        }

        $db->table('srv_contacto')->insert($insertData);
        $contactoId = $db->insertID();

        // Si hay mensaje inicial y existe srv_contacto_mensaje, registrar el primer mensaje del hilo
        if (!empty($mensajeTexto) && $db->tableExists('srv_contacto_mensaje')) {
            $db->table('srv_contacto_mensaje')->insert([
                'contacto_id'      => (int)$contactoId,
                'emisor_tipo'      => 'cliente',
                'emisor_nombre'    => trim($data['nombre']),
                'mensaje'          => $mensajeTexto,
                'precio_propuesto' => $precioPropuesto,
                'created_at'       => date('Y-m-d H:i:s'),
            ]);
        }

        $db->table('srv_servicio')
            ->where('id', (int)$id)
            ->set('contactos', 'contactos+1', false)
            ->update();

        // Notificar al prestador sobre la nueva solicitud de servicio
        try {
            $candRow = $db->table('cand_candidato')
                ->select('user_id')
                ->where('id', (int)$servicio['candidato_id'])
                ->get()->getRowArray();
            if (!empty($candRow['user_id']) && $db->tableExists('not_notificacion')) {
                $clienteNombre = trim($data['nombre']);
                $oficioSrv = $servicio['oficio'] ?: 'tu servicio';
                $db->table('not_notificacion')->insert([
                    'user_id'    => (int)$candRow['user_id'],
                    'tipo'       => 'mensaje',
                    'titulo'     => 'Nueva solicitud de servicio',
                    'mensaje'    => "{$clienteNombre} te ha contactado por {$oficioSrv}.",
                    'url'        => '/app/chat?contacto_id=' . $contactoId,
                    'leida'      => 0,
                    'created_at' => date('Y-m-d H:i:s'),
                ]);
            }
        } catch (\Throwable $th) {
            // No bloquear el contacto si falla la notificacion
        }

        return $this->ok([
            'message'     => 'Solicitud enviada. El prestador vera tus datos si la acepta.',
            'contacto_id' => $contactoId,
        ], 201);
    }
}
