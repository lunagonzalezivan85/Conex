<?php

namespace App\Services;

use Config\Database;

/**
 * Servicio de correo SMTP para CONEX (migrado desde CFSI/Contamos).
 * Lee configuración SMTP desde `cfg_configuracion` (con respaldo en Config\Email / .env).
 * Usa cliente SMTP sobre stream_socket_client compatible con certificados SSL de site4now.
 * Todo envío queda registrado en `not_correo_log` y nunca interrumpe flujos de negocio.
 */
class MailService
{
    private $db;
    private static array $cfgCache = [];

    public function __construct()
    {
        $this->db = Database::connect();
    }

    private function getCfg(string $clave, string $default = ''): string
    {
        if (!array_key_exists($clave, self::$cfgCache)) {
            try {
                if ($this->db->tableExists('cfg_configuracion')) {
                    $row = $this->db->table('cfg_configuracion')
                        ->select('valor')
                        ->where('clave', $clave)
                        ->get()->getRowArray();
                    if ($row !== null && isset($row['valor']) && trim((string)$row['valor']) !== '') {
                        self::$cfgCache[$clave] = trim((string)$row['valor']);
                    }
                }
            } catch (\Throwable $e) {
                // ignorar error de lectura
            }
        }
        return self::$cfgCache[$clave] ?? $default;
    }

    public function smtp(): array
    {
        $e = config('Email');
        return [
            'host'     => $this->getCfg('smtp_host', (string)($e->SMTPHost ?: env('email.SMTPHost', ''))),
            'port'     => (int)$this->getCfg('smtp_port', (string)($e->SMTPPort ?: env('email.SMTPPort', 465))),
            'crypto'   => $this->getCfg('smtp_crypto', (string)($e->SMTPCrypto ?: env('email.SMTPCrypto', 'ssl'))),
            'user'     => $this->getCfg('smtp_user', (string)($e->SMTPUser ?: env('email.SMTPUser', ''))),
            'pass'     => $this->getCfg('smtp_pass', (string)($e->SMTPPass ?: env('email.SMTPPass', ''))),
            'from'     => $this->getCfg('smtp_from', (string)($e->fromEmail ?: env('email.fromEmail', ''))),
            'fromName' => $this->getCfg('smtp_from_name', (string)($e->fromName ?: 'CONEX')),
        ];
    }

    public function configurado(): bool
    {
        $s = $this->smtp();
        return $s['host'] !== '' && $s['user'] !== '' && $s['pass'] !== '';
    }

    /**
     * Envío base HTML. Devuelve ['ok' => bool, 'error' => string].
     */
    public function enviar(
        string $to,
        string $asunto,
        string $html,
        string $tipo = 'MANUAL',
        ?int $userId = null,
        string $from = '',
        string $fromName = ''
    ): array {
        $to = trim($to);
        if ($to === '' || !filter_var($to, FILTER_VALIDATE_EMAIL)) {
            return $this->registrar($tipo, $userId, $to, $asunto, false, 'Destinatario inválido o vacío');
        }
        if (!$this->configurado()) {
            return $this->registrar($tipo, $userId, $to, $asunto, false, 'SMTP sin configurar');
        }

        $s = $this->smtp();
        if ($from !== '')     $s['from']     = $from;
        if ($fromName !== '') $s['fromName'] = $fromName;
        if ($s['from'] === '') $s['from']    = $s['user'];
        if ($s['fromName'] === '') $s['fromName'] = 'CONEX';

        try {
            $err = $this->smtpEnviar($s, $to, $asunto, $html);
            if ($err === '') {
                return $this->registrar($tipo, $userId, $to, $asunto, true, '');
            }
            return $this->registrar($tipo, $userId, $to, $asunto, false, mb_substr($err, 0, 250));
        } catch (\Throwable $e) {
            return $this->registrar($tipo, $userId, $to, $asunto, false, mb_substr($e->getMessage(), 0, 250));
        }
    }

    /**
     * Correo de verificación de cuenta (código 6 dígitos para app + enlace directo para web).
     */
    public function enviarVerificacion(array $user, string $codigo, string $token): array
    {
        $nombre = trim(($user['nombre'] ?? '') . ' ' . ($user['apellido'] ?? '')) ?: 'Usuario';
        $verifyUrl = rtrim(base_url('verificar/' . $token), '/');
        $html = $this->plantillaHtml(
            'Verifica tu correo electrónico',
            "Hola <strong>" . esc($nombre) . "</strong>,",
            'Gracias por registrarte en <strong>CONEX</strong>. Para confirmar que este correo te pertenece, ingresa el siguiente código en la app o haz clic en el botón de verificación:',
            $codigo,
            'Verificar mi correo',
            $verifyUrl,
            'Este código y enlace expiran en 30 minutos. Si no creaste esta cuenta, puedes ignorar este correo.'
        );

        return $this->enviar(
            (string)($user['email'] ?? ''),
            'Verifica tu correo en CONEX — Código: ' . $codigo,
            $html,
            'VERIFICACION',
            isset($user['id']) ? (int)$user['id'] : null
        );
    }

    /**
     * Correo para restaurar contraseña (código 6 dígitos para app + enlace web).
     */
    public function enviarRecuperacion(array $user, string $codigo, string $token): array
    {
        $nombre = trim(($user['nombre'] ?? '') . ' ' . ($user['apellido'] ?? '')) ?: 'Usuario';
        $resetUrl = rtrim(base_url('restaurar/' . $token), '/');
        $html = $this->plantillaHtml(
            'Restaurar contraseña',
            "Hola <strong>" . esc($nombre) . "</strong>,",
            'Recibimos una solicitud para restablecer la contraseña de tu cuenta en <strong>CONEX</strong>. Usa el siguiente código en la aplicación móvil o presiona el botón para cambiarla en la web:',
            $codigo,
            'Restaurar mi contraseña',
            $resetUrl,
            'Este código expira en 30 minutos y es de un solo uso. Si tú no solicitaste este cambio, ignora este mensaje: tu contraseña actual seguirá segura.'
        );

        return $this->enviar(
            (string)($user['email'] ?? ''),
            'Código para restaurar tu contraseña en CONEX: ' . $codigo,
            $html,
            'RECUPERACION',
            isset($user['id']) ? (int)$user['id'] : null
        );
    }

    private function plantillaHtml(
        string $titulo,
        string $saludo,
        string $cuerpo,
        string $codigo,
        string $ctaTexto,
        string $ctaUrl,
        string $pie
    ): string {
        $year = date('Y');
        $ctaUrlEsc = htmlspecialchars($ctaUrl, ENT_QUOTES, 'UTF-8');
        $codigoEsc = htmlspecialchars($codigo, ENT_QUOTES, 'UTF-8');
        return <<<HTML
<!DOCTYPE html>
<html lang="es">
<head><meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1.0"></head>
<body style="margin:0;padding:0;background:#F3F5F9;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Arial,sans-serif;color:#1B2A4A;">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#F3F5F9;padding:28px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:540px;background:#FFFFFF;border-radius:18px;overflow:hidden;border:1px solid #E5E9F0;">
          <tr>
            <td style="background:#1B2A4A;padding:24px 28px;text-align:center;">
              <div style="font-size:28px;font-weight:900;letter-spacing:1px;color:#FFFFFF;">
                CON<span style="color:#F97316;">E</span><span style="color:#0FC6C2;">X</span>
              </div>
              <div style="font-size:11px;letter-spacing:1.4px;color:#CBD5E1;margin-top:4px;text-transform:uppercase;">
                Conectando talento con oportunidades
              </div>
            </td>
          </tr>
          <tr>
            <td style="padding:28px;">
              <h1 style="margin:0 0 12px;font-size:20px;font-weight:800;color:#1B2A4A;">{$titulo}</h1>
              <p style="margin:0 0 12px;font-size:14px;line-height:1.6;color:#334155;">{$saludo}</p>
              <p style="margin:0 0 20px;font-size:14px;line-height:1.6;color:#334155;">{$cuerpo}</p>

              <div style="background:#F8FAFC;border:1.5px dashed #0FC6C2;border-radius:14px;padding:18px;text-align:center;margin:0 0 22px;">
                <div style="font-size:11px;font-weight:700;text-transform:uppercase;letter-spacing:1px;color:#64748B;margin-bottom:6px;">
                  Tu código de seguridad
                </div>
                <div style="font-size:32px;font-weight:900;letter-spacing:8px;color:#1B2A4A;font-family:'Courier New',monospace;">
                  {$codigoEsc}
                </div>
              </div>

              <div style="text-align:center;margin:0 0 22px;">
                <a href="{$ctaUrlEsc}" style="display:inline-block;background:#F97316;color:#FFFFFF;text-decoration:none;font-size:14px;font-weight:700;padding:13px 26px;border-radius:12px;">
                  {$ctaTexto}
                </a>
              </div>

              <p style="margin:0 0 10px;font-size:12px;line-height:1.5;color:#64748B;">
                Si el botón no funciona, copia y pega este enlace en tu navegador:<br>
                <a href="{$ctaUrlEsc}" style="color:#0A8F8C;word-break:break-all;">{$ctaUrlEsc}</a>
              </p>
              <hr style="border:none;border-top:1px solid #E2E8F0;margin:18px 0;">
              <p style="margin:0;font-size:12px;line-height:1.5;color:#94A3B8;">{$pie}</p>
            </td>
          </tr>
          <tr>
            <td style="background:#F8FAFC;padding:14px 28px;text-align:center;font-size:11px;color:#94A3B8;">
              © {$year} CONEX Nicaragua · Correo automático, por favor no responder.
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>
HTML;
    }

    /**
     * SMTP directo sobre stream_socket_client (compatible con site4now).
     */
    private function smtpEnviar(array $s, string $to, string $asunto, string $html): string
    {
        $esquema = $s['crypto'] === 'ssl' ? 'ssl://' : '';
        $ctx     = stream_context_create(['ssl' => ['verify_peer' => false, 'verify_peer_name' => false]]);
        $fp      = @stream_socket_client(
            $esquema . $s['host'] . ':' . ($s['port'] ?: 465),
            $errno,
            $errstr,
            15,
            STREAM_CLIENT_CONNECT,
            $ctx
        );
        if (!$fp) {
            return "No conecta a {$s['host']}: {$errstr} ({$errno})";
        }
        stream_set_timeout($fp, 15);

        $leer = function () use ($fp): string {
            $r = '';
            while (($l = fgets($fp)) !== false) {
                $r .= $l;
                if (strlen($l) > 3 && $l[3] === ' ') {
                    break;
                }
            }
            return $r;
        };
        $cmd = function (string $c) use ($fp, $leer): string {
            fwrite($fp, $c . "\r\n");
            return $leer();
        };

        try {
            $leer();
            $cmd('EHLO ' . $s['host']);

            if ($s['crypto'] === 'tls') {
                $cmd('STARTTLS');
                stream_socket_enable_crypto($fp, true, STREAM_CRYPTO_METHOD_TLS_CLIENT);
                $cmd('EHLO ' . $s['host']);
            }

            $r = $cmd('AUTH LOGIN');
            if (strpos($r, '334') !== 0) {
                return 'AUTH LOGIN rechazado: ' . trim($r);
            }
            $cmd(base64_encode($s['user']));
            $r = $cmd(base64_encode($s['pass']));
            if (strpos($r, '235') !== 0) {
                return 'SMTP auth falló: ' . trim($r);
            }

            // Envelope = buzón autenticado (site4now rechaza MAIL FROM != user)
            $r = $cmd('MAIL FROM:<' . $s['user'] . '>');
            if (strpos($r, '250') !== 0) {
                return 'MAIL FROM rechazado: ' . trim($r);
            }
            $r = $cmd('RCPT TO:<' . $to . '>');
            if (strpos($r, '250') !== 0 && strpos($r, '251') !== 0) {
                return 'RCPT TO rechazado: ' . trim($r);
            }
            $r = $cmd('DATA');
            if (strpos($r, '354') !== 0) {
                return 'DATA rechazado: ' . trim($r);
            }

            $mime  = 'From: =?UTF-8?B?' . base64_encode($s['fromName']) . '?= <' . $s['from'] . ">\r\n";
            $mime .= 'To: <' . $to . ">\r\n";
            $mime .= 'Subject: =?UTF-8?B?' . base64_encode($asunto) . "?=\r\n";
            $mime .= "MIME-Version: 1.0\r\n";
            $mime .= "Content-Type: text/html; charset=UTF-8\r\n";
            $mime .= "Content-Transfer-Encoding: base64\r\n\r\n";
            $mime .= chunk_split(base64_encode($html)) . ".\r\n";
            $r = $cmd($mime);
            $cmd('QUIT');
            fclose($fp);

            return strpos($r, '250') === 0 ? '' : 'Servidor no aceptó el mensaje: ' . trim($r);
        } catch (\Throwable $e) {
            @fclose($fp);
            return 'SMTP error: ' . $e->getMessage();
        }
    }

    private function registrar(string $tipo, ?int $userId, string $to, string $asunto, bool $ok, string $detalle = ''): array
    {
        try {
            if ($this->db->tableExists('not_correo_log')) {
                $this->db->table('not_correo_log')->insert([
                    'user_id'      => $userId,
                    'tipo'         => mb_substr($tipo, 0, 30),
                    'destinatario' => mb_substr($to, 0, 150),
                    'asunto'       => mb_substr($asunto, 0, 200),
                    'estado'       => $ok ? 'OK' : 'ERROR',
                    'detalle'      => $detalle !== '' ? mb_substr($detalle, 0, 255) : null,
                    'created_at'   => date('Y-m-d H:i:s'),
                ]);
            }
        } catch (\Throwable $ignored) {
            // La bitácora nunca tumba el flujo
        }
        return ['ok' => $ok, 'error' => $detalle];
    }
}
