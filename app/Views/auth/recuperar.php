<div class="auth-wrapper">
    <video class="auth-video" autoplay muted loop playsinline>
        <source src="<?= base_url('video/v-01.mp4') ?>" type="video/mp4">
    </video>
    <div class="auth-overlay"></div>
    <div class="auth-card login-wrapper">
        <div class="auth-title">
            <h1>Recuperar contraseña</h1>
            <p>Te enviaremos un enlace y código de seguridad a tu correo electrónico</p>
        </div>

        <?php if (session()->getFlashdata('error')): ?>
            <div class="alert alert-danger"><?= esc(session()->getFlashdata('error')) ?></div>
        <?php endif; ?>
        <?php if (session()->getFlashdata('info')): ?>
            <div class="alert alert-info"><?= esc(session()->getFlashdata('info')) ?></div>
        <?php endif; ?>

        <div class="card">
            <form action="<?= base_url('recuperar') ?>" method="post">
                <?= csrf_field() ?>
                <div class="form-group">
                    <label class="form-label">Correo electrónico o usuario</label>
                    <input type="text" name="identificador" class="form-control" value="<?= esc(old('identificador')) ?>" placeholder="correo@ejemplo.com o tu usuario" required autofocus>
                </div>
                <button type="submit" class="btn btn-primary btn-block btn-lg">Enviar instrucciones</button>
            </form>
        </div>

        <p class="auth-footer"><a href="<?= base_url('login') ?>">← Volver a iniciar sesión</a></p>
    </div>
</div>
