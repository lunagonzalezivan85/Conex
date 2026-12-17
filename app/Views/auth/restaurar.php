<div class="auth-wrapper">
    <video class="auth-video" autoplay muted loop playsinline>
        <source src="<?= base_url('video/v-01.mp4') ?>" type="video/mp4">
    </video>
    <div class="auth-overlay"></div>
    <div class="auth-card login-wrapper">
        <div class="auth-title">
            <h1>Nueva contraseña</h1>
            <p>Define una nueva clave para recuperar acceso a tu cuenta CONEX</p>
        </div>

        <?php if (session()->getFlashdata('error')): ?>
            <div class="alert alert-danger"><?= esc(session()->getFlashdata('error')) ?></div>
        <?php endif; ?>

        <div class="card">
            <form action="<?= base_url('restaurar/' . esc($token)) ?>" method="post">
                <?= csrf_field() ?>
                <div class="form-group">
                    <label class="form-label">Nueva contraseña (mínimo 6 caracteres)</label>
                    <input type="password" name="password" class="form-control" minlength="6" placeholder="Ingresa tu nueva contraseña" required autofocus>
                </div>
                <div class="form-group">
                    <label class="form-label">Confirmar contraseña</label>
                    <input type="password" name="password_confirm" class="form-control" minlength="6" placeholder="Repite tu nueva contraseña" required>
                </div>
                <button type="submit" class="btn btn-primary btn-block btn-lg">Guardar nueva contraseña</button>
            </form>
        </div>

        <p class="auth-footer"><a href="<?= base_url('login') ?>">← Volver a iniciar sesión</a></p>
    </div>
</div>
