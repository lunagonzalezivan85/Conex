<div class="page-header">
    <div>
        <h1>Postulantes</h1>
        <p>Candidatos que se han postulado a tus vacantes.</p>
    </div>
</div>

<?php if (!empty($postulaciones)): ?>
<div class="postulantes-list">
    <?php foreach ($postulaciones as $p): ?>
    <?php if (!empty($p['locked'])): ?>
    <div class="dash-card postulante-card" style="opacity:.8;cursor:default;">
        <div class="postulante-avatar-wrap">
            <div class="postulante-avatar postulante-avatar-locked">
                <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            </div>
        </div>
        <div class="postulante-info">
            <div class="postulante-top">
                <h3 class="postulante-name" style="filter:blur(4px);">Candidato</h3>
                <span class="tag" style="background:rgba(249,115,22,.15);color:#f97316;font-weight:700;">Plan Plus</span>
            </div>
            <div class="postulante-sub"><?= esc($p['profesion'] ?: 'Postulante') ?> · <?= esc($p['ciudad'] ?? 'Nicaragua') ?></div>
            <div class="postulante-hint">Contrata un plan para ver su perfil completo y contactarlo</div>
        </div>
        <div class="postulante-score"></div>
        <div class="postulante-actions">
            <a href="<?= base_url('empresa/planes') ?>" class="postulante-ver-link" style="color:#f97316;font-weight:700;">
                Ver planes
            </a>
        </div>
    </div>
    <?php continue; endif; ?>
    <?php
        $ini = mb_strtoupper(mb_substr(trim((string)($p['nombre'] ?? 'C')), 0, 1) . mb_substr(trim((string)($p['apellido'] ?? '')), 0, 1));
        $estadoColors = [
            'enviada' => ['bg' => '#fee2e2', 'color' => '#991b1b'],
            'en_revision' => ['bg' => '#eff6ff', 'color' => '#1d4ed8'],
            'entrevista' => ['bg' => '#f3e8ff', 'color' => '#7e22ce'],
            'oferta' => ['bg' => '#fff7ed', 'color' => '#c2410c'],
            'contratado' => ['bg' => '#ecfdf5', 'color' => '#047857'],
            'rechazada' => ['bg' => '#f1f5f9', 'color' => '#64748b'],
        ];
        $ec = $estadoColors[$p['estado'] ?? 'enviada'] ?? $estadoColors['enviada'];
        $estadoLabel = ['enviada' => 'Nueva', 'en_revision' => 'En revisión', 'entrevista' => 'Entrevista', 'oferta' => 'Oferta', 'contratado' => 'Contratado', 'rechazada' => 'Descartado'];
    ?>
    <div class="dash-card postulante-card" onclick="window.location.href='<?= base_url('empresa/postulante/ver/' . $p['id']) ?>'">
        <div class="postulante-avatar-wrap">
            <div class="postulante-avatar"><?= esc($ini) ?></div>
            <?php if (($p['estado'] ?? 'enviada') === 'enviada'): ?><span class="postulante-new-dot"></span><?php endif; ?>
        </div>
        <div class="postulante-info">
            <div class="postulante-top">
                <h3 class="postulante-name"><?= esc(cxNombre(trim(($p['nombre'] ?? '') . ' ' . ($p['apellido'] ?? '')))) ?></h3>
                <span class="tag" style="background:<?= $ec['bg'] ?>;color:<?= $ec['color'] ?>;"><?= esc($estadoLabel[$p['estado'] ?? 'enviada'] ?? $p['estado']) ?></span>
                <?php if (!empty($p['requisitos_faltantes'])): ?>
                <button type="button" class="postulante-warn" aria-label="Ver advertencias del candidato"
                        title="No cumple: <?= esc(implode(' · ', $p['requisitos_faltantes'])) ?>"
                        onclick="event.stopPropagation();">
                    <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="2"><path d="M10.29 3.86L1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/><line x1="12" y1="9" x2="12" y2="13"/><line x1="12" y1="17" x2="12.01" y2="17"/></svg>
                </button>
                <?php endif; ?>
            </div>
            <div class="postulante-sub"><?= esc($p['profesion'] ?: 'Candidato') ?> · <?= esc($p['ciudad'] ?? 'Nicaragua') ?></div>
            <div class="postulante-meta2">
                <span><?= esc($p['vacante_titulo'] ?? '') ?></span>
                <span><?= isset($p['created_at']) ? date('d M Y', strtotime($p['created_at'])) : '' ?></span>
                <?php if (!empty($p['puntaje_match'])): ?>
                <span class="tag tag-match">Match: <?= number_format($p['puntaje_match'], 0) ?>%</span>
                <?php endif; ?>
            </div>
        </div>
        <div class="postulante-score">
            <?php if (!empty($p['proceso']) && $p['puntaje_total'] > 0): ?>
                <div class="score-circle score-circle-<?= min(5, max(1, ceil($p['puntaje_total'] / 20))) ?>">
                    <span class="score-num"><?= $p['puntaje_total'] ?></span>
                    <span class="score-den">/100</span>
                </div>
                <?php
                    $recLabels = [1 => 'No recomendado', 2 => 'Recomendado', 3 => 'Altamente recomendado'];
                    $recColors = [1 => '#ef4444', 2 => '#f97316', 3 => '#16a34a'];
                    $rec = $p['recomendacion'] ?? null;
                ?>
                <?php if ($rec !== null && isset($recLabels[$rec])): ?>
                <span class="postulante-rec" style="background:<?= $recColors[$rec] ?>1a;color:<?= $recColors[$rec] ?>;"><?= esc($recLabels[$rec]) ?></span>
                <?php endif; ?>
                <?php if (!empty($p['fecha_entrevista_empresa'])): ?>
                <span class="postulante-fecha">
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:12px;height:12px;vertical-align:middle;"><rect x="3" y="4" width="18" height="18" rx="2"/><line x1="16" y1="2" x2="16" y2="6"/><line x1="8" y1="2" x2="8" y2="6"/><line x1="3" y1="10" x2="21" y2="10"/></svg>
                    <?= date('d M Y, H:i', strtotime($p['fecha_entrevista_empresa'])) ?>
                </span>
                <?php endif; ?>
            <?php else: ?>
                <span class="postulante-sin-eval">Sin evaluar</span>
            <?php endif; ?>
        </div>
        <div class="postulante-actions">
            <div style="display:flex;gap:10px;align-items:center;">
                <form action="<?= base_url('empresa/chat/iniciar/' . (int)$p['id']) ?>" method="post" style="margin:0;" onclick="event.stopPropagation();">
                    <?= csrf_field() ?>
                    <button type="submit" class="postulante-msg-btn" aria-label="Enviar mensaje a <?= esc($p['nombre']) ?>" title="Enviar mensaje">
                        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2"><path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z"/></svg>
                    </button>
                </form>
                <span class="postulante-ver-link">Ver perfil
                    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" style="width:14px;height:14px;vertical-align:middle;"><polyline points="9 18 15 12 9 6"/></svg>
                </span>
            </div>
        </div>
    </div>
    <?php endforeach; ?>
</div>
<?php else: ?>
<div class="dash-card">
    <div class="empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/></svg>
        <h3>No tienes postulantes</h3>
        <p>Cuando los candidatos se postulen a tus vacantes, apareceran aqui.</p>
        <a href="<?= base_url('empresa/vacante/crear') ?>" class="btn btn-primary">Publicar vacante</a>
    </div>
</div>
<?php endif; ?>
