<?php

namespace App\Controllers\Api;

use App\Libraries\ApiAuth;
use App\Libraries\AccountPurgeService;
use App\Models\ApiTokenModel;
use App\Models\CandidatoModel;
use App\Models\EmpresaModel;
use App\Models\UserModel;
use App\Services\EmailTokenService;
use App\Services\MailService;

class AuthController extends BaseApiController
{
    /**
     * POST /api/login
     * Body: { usuario, password, device_name? }
     * El campo "usuario" acepta username o email (igual que la web).
     */
    public function login()
    {
        $rules = [
            'usuario'  => 'required',
            'password' => 'required',
        ];
        if ($res = $this->validateApi($rules)) {
            return $res;
        }

        $data = $this->body();
        $userModel = new UserModel();

        $usuario = trim((string)($data['usuario'] ?? ''));
        $password = (string)($data['password'] ?? '');
        $cedulaNorm = strtoupper(preg_replace('/[^0-9A-Za-z]/', '', $usuario));
        $telefonoNorm = preg_replace('/\D/', '', $usuario);

        $builder = $userModel->groupStart()
            ->where('usuario', $usuario)
            ->orWhere('email', $usuario);
        if (!empty($cedulaNorm)) {
            $builder->orWhere('usuario', $cedulaNorm);
        }
        if (strlen($telefonoNorm) >= 8) {
            $tel8 = substr($telefonoNorm, -8);
            $builder->orWhere('telefono', $telefonoNorm)
                    ->orWhere("REPLACE(REPLACE(REPLACE(REPLACE(REPLACE(telefono,' ',''),'-',''),'+',''),'(',''),')','') LIKE", '%' . $tel8 . '%');
        }
        $user = null;
        foreach ($builder->groupEnd()->findAll(5) as $cand) {
            if (password_verify($password, $cand['password']) || password_verify(trim($password), $cand['password'])) {
                $user = $cand;
                break;
            }
        }
        $passValid = (bool) $user;

        if (!$user || !$passValid) {
            return $this->fail('Credenciales invalidas', 401);
        }

        if ($user['estado'] !== 'activo') {
            return $this->fail('Tu cuenta esta ' . $user['estado'] . '. Contacta al administrador.', 403);
        }

        $userModel->update($user['id'], ['last_login' => date('Y-m-d H:i:s')]);

        $tokenModel = new ApiTokenModel();
        $tokenData = $tokenModel->createToken(
            $user['id'],
            $data['device_name'] ?? 'mobile',
            $this->request->getIPAddress(),
            $this->request->getUserAgent()->getAgentString()
        );

        $roleSlug = $userModel->getRoleSlug($user['role_id']);

        return $this->ok([
            'token'      => $tokenData['token'],
            'token_type' => 'Bearer',
            'expires_at' => $tokenData['expires_at'],
            'user'       => $this->userPayload($user, $roleSlug),
        ]);
    }

    /**
     * POST /api/auth/google
     * Body: { id_token: string, device_name?: string }
     * Valida el token con Google OAuth2 y autentica/registra al usuario.
     */
    public function googleLogin()
    {
        $rules = [
            'id_token' => 'required',
        ];
        if ($res = $this->validateApi($rules)) {
            return $res;
        }

        $data = $this->body();
        $idToken = trim($data['id_token']);

        // Validar token con el endpoint oficial de Google OAuth2
        $googleUser = $this->verifyGoogleToken($idToken);
        if (!$googleUser) {
            return $this->fail('Token de Google no valido o expirado', 401);
        }

        $email = strtolower(trim($googleUser['email'] ?? ''));
        if (empty($email) || empty($googleUser['email_verified'])) {
            return $this->fail('El correo de Google no esta verificado', 400);
        }

        $userModel = new UserModel();
        $user = $userModel->where('email', $email)->first();

        if ($user) {
            // Usuario existente
            if ($user['estado'] !== 'activo') {
                return $this->fail('Tu cuenta esta ' . $user['estado'] . '. Contacta al administrador.', 403);
            }

            // Actualizar last_login y avatar si no tiene
            $updateData = ['last_login' => date('Y-m-d H:i:s')];
            if (empty($user['avatar']) && !empty($googleUser['picture'])) {
                $updateData['avatar'] = $googleUser['picture'];
            }
            $userModel->update($user['id'], $updateData);
            $user = $userModel->find($user['id']);
            $roleSlug = $userModel->getRoleSlug($user['role_id']);
        } else {
            // Nuevo usuario registrado via Google -> Rol candidato
            $roleId = $userModel->getRoleIdBySlug('candidato');
            if (!$roleId) {
                return $this->fail('Error en configuracion del sistema', 500);
            }

            // Generar un nombre de usuario unico a partir del correo o nombre
            $baseUser = explode('@', $email)[0];
            $baseUser = preg_replace('/[^a-zA-Z0-9_]/', '', $baseUser) ?: 'user';
            $uniqueUser = $baseUser;
            $counter = 1;
            while ($userModel->where('usuario', $uniqueUser)->first()) {
                $uniqueUser = $baseUser . $counter++;
            }

            $nombre = $googleUser['given_name'] ?? ($googleUser['name'] ?? 'Usuario');
            $apellido = $googleUser['family_name'] ?? '';
            $avatar = $googleUser['picture'] ?? null;

            // Password aleatorio seguro de 32 caracteres (acceso via Google)
            $randomPassword = bin2hex(random_bytes(16));

            $userId = $userModel->insert([
                'role_id'         => $roleId,
                'nombre'          => $nombre,
                'apellido'        => $apellido,
                'usuario'         => $uniqueUser,
                'email'           => $email,
                'telefono'        => null,
                'password'        => $randomPassword,
                'avatar'          => $avatar,
                'estado'          => 'activo',
                'perfil_completo' => false,
                'last_login'      => date('Y-m-d H:i:s'),
            ], true);

            if (!$userId) {
                return $this->fail('No se pudo registrar la cuenta con Google', 500, $userModel->errors());
            }

            // Crear registro en tabla candidatos
            (new CandidatoModel())->insert([
                'user_id'   => $userId,
                'apellidos' => $apellido,
            ]);

            $user = $userModel->find($userId);
            $roleSlug = 'candidato';
        }

        // Generar token de sesion API
        $tokenModel = new ApiTokenModel();
        $tokenData = $tokenModel->createToken(
            $user['id'],
            $data['device_name'] ?? 'google-auth',
            $this->request->getIPAddress(),
            $this->request->getUserAgent()->getAgentString()
        );

        return $this->ok([
            'token'      => $tokenData['token'],
            'token_type' => 'Bearer',
            'expires_at' => $tokenData['expires_at'],
            'user'       => $this->userPayload($user, $roleSlug),
        ]);
    }

    /**
     * Valida el token con Google OAuth2 TokenInfo API.
     */
    private function verifyGoogleToken(string $idToken): ?array
    {
        $url = 'https://oauth2.googleapis.com/tokeninfo?id_token=' . urlencode($idToken);

        $ch = curl_init();
        curl_setopt($ch, CURLOPT_URL, $url);
        curl_setopt($ch, CURLOPT_RETURNTRANSFER, true);
        curl_setopt($ch, CURLOPT_TIMEOUT, 10);
        curl_setopt($ch, CURLOPT_SSL_VERIFYPEER, true);

        $response = curl_exec($ch);
        $httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
        curl_close($ch);

        if ($httpCode !== 200 || !$response) {
            return null;
        }

        $data = json_decode($response, true);
        if (!is_array($data) || empty($data['sub'])) {
            return null;
        }

        // Validar emisor y expiracion
        $iss = $data['iss'] ?? '';
        if ($iss !== 'accounts.google.com' && $iss !== 'https://accounts.google.com') {
            return null;
        }

        if (isset($data['exp']) && (int)$data['exp'] < time()) {
            return null;
        }

        // Convertir boolean string si viene como texto
        if (isset($data['email_verified'])) {
            $data['email_verified'] = ($data['email_verified'] === true || $data['email_verified'] === 'true');
        }

        return $data;
    }

    /**
     * POST /api/register
     * Body: { tipo_cuenta: candidato|empresa, nombre, apellido, usuario,
     *         email, telefono, password, password_confirm, razon_social? }
     * Si llega `cedula` → flujo de la app (wizard): cedula=usuario, PIN=password.
     */
    public function register()
    {
        $data = $this->body();
        $tipoCuenta = $data['tipo_cuenta'] ?? (!empty($data['razon_social']) ? 'empresa' : 'candidato');

        // Flujo express app para candidato con cedula
        if (!empty($data['cedula']) && $tipoCuenta === 'candidato') {
            return $this->registerApp($data);
        }

        $userModel = new UserModel();

        if ($tipoCuenta === 'empresa') {
            $rules = [
                'razon_social'     => 'required|min_length[3]|max_length[150]',
                'nombre'           => 'required|min_length[2]|max_length[100]',
                'apellido'         => 'required|min_length[2]|max_length[100]',
                'email'            => 'required|valid_email|is_unique[auth_user.email]',
                'telefono'         => 'required|min_length[8]|max_length[20]',
                'password'         => 'required|min_length[6]|max_length[100]',
                'ruc'              => 'permit_empty|max_length[50]',
                'rubro'            => 'permit_empty|max_length[100]',
                'ciudad'           => 'permit_empty|max_length[100]',
            ];
            if ($res = $this->validateApi($rules)) {
                return $res;
            }

            $roleId = $userModel->getRoleIdBySlug('empresa');
            if (!$roleId) {
                return $this->fail('Tipo de cuenta no valido', 422);
            }

            // Generar usuario base si no viene especificado
            $baseUsuario = strtolower(preg_replace('/[^a-zA-Z0-9]/', '', explode('@', $data['email'])[0]));
            if (empty($baseUsuario) || strlen($baseUsuario) < 3) {
                $baseUsuario = 'empresa' . rand(100, 999);
            }
            $usuario = $data['usuario'] ?? ($baseUsuario . rand(10, 99));

            // Asegurar unicidad de usuario
            while ($userModel->where('usuario', $usuario)->first()) {
                $usuario = $baseUsuario . rand(100, 9999);
            }

            $userId = $userModel->insert([
                'role_id'         => $roleId,
                'nombre'          => $data['nombre'],
                'apellido'        => $data['apellido'],
                'usuario'         => $usuario,
                'email'           => $data['email'],
                'telefono'        => $data['telefono'],
                'password'        => $data['password'],
                'estado'          => 'activo',
                'perfil_completo' => false,
            ], true);

            if (!$userId) {
                return $this->fail('No se pudo crear la cuenta de empresa', 500, $userModel->errors());
            }

            $empresaModel = new EmpresaModel();
            $empresaId = $empresaModel->insert([
                'user_id'      => $userId,
                'razon_social' => $data['razon_social'],
                'ruc'          => !empty($data['ruc']) ? trim($data['ruc']) : null,
                'rubro'        => !empty($data['rubro']) ? trim($data['rubro']) : null,
                'ciudad'       => !empty($data['ciudad']) ? trim($data['ciudad']) : null,
                'telefono'     => $data['telefono'],
                'verificada'   => 0,
            ], true);

            // Activacion de 1 mes de prueba gratis (30 dias)
            $db = \Config\Database::connect();
            $db->table('crm_contrato')->insert([
                'empresa_id'       => $empresaId,
                'plan_id'          => 1, // Plan gratis / prueba
                'codigo'           => 'TRIAL-' . $empresaId . '-' . date('Ymd'),
                'tipo_facturacion' => 'mensual',
                'fecha_inicio'     => date('Y-m-d'),
                'fecha_fin'        => date('Y-m-d', strtotime('+30 days')),
                'estado'           => 'activo',
                'auto_renovar'     => 0,
                'created_at'       => date('Y-m-d H:i:s'),
                'updated_at'       => date('Y-m-d H:i:s'),
            ]);

            // Asignacion automatica de lead en CRM
            $asesor = $userModel->where('role_id', 2)->where('estado', 'activo')->first();
            $asesorId = $asesor ? (int)$asesor['id'] : 5;

            $db->table('crm_lead')->insert([
                'empresa_id'        => $empresaId,
                'tipo'              => 'registro_app',
                'nombre_contacto'   => trim($data['nombre'] . ' ' . $data['apellido']),
                'email_contacto'    => $data['email'],
                'telefono_contacto' => $data['telefono'],
                'empresa_nombre'    => $data['razon_social'],
                'rubro'             => $data['rubro'] ?? null,
                'origen'            => 'app_mobile',
                'plan_interes_id'   => 1,
                'estado'            => 'prospecto',
                'asesor_id'         => $asesorId,
                'notas'             => 'Registrado desde la app móvil CONEX. 1 mes de prueba gratis activado (5 vacantes, 8 candidatos en USD).',
                'created_at'        => date('Y-m-d H:i:s'),
                'updated_at'        => date('Y-m-d H:i:s'),
            ]);

            // Login automatico: emitir token
            $tokenModel = new ApiTokenModel();
            $tokenData = $tokenModel->createToken(
                $userId,
                $data['device_name'] ?? 'conex-app',
                $this->request->getIPAddress(),
                $this->request->getUserAgent()->getAgentString()
            );

            $user = $userModel->find($userId);
            unset($user['password']);

            // Enviar correo de verificación de cuenta (no bloqueante)
            $this->enviarVerificacionSilenciosa($user);

            return $this->ok([
                'message'    => 'Cuenta de empresa creada con 1 mes de prueba gratis activado.',
                'token'      => $tokenData['token'],
                'token_type' => 'Bearer',
                'expires_at' => $tokenData['expires_at'],
                'user'       => $this->userPayload($user, 'empresa'),
            ], 201);
        }

        // Flujo estandar web para candidato
        $rules = [
            'tipo_cuenta'      => 'required|in_list[candidato,empresa]',
            'nombre'           => 'required|min_length[2]|max_length[100]',
            'apellido'         => 'required|min_length[2]|max_length[100]',
            'usuario'          => 'required|min_length[3]|max_length[100]|is_unique[auth_user.usuario]',
            'email'            => 'required|valid_email|is_unique[auth_user.email]',
            'telefono'         => 'required|min_length[8]|max_length[20]',
            'password'         => 'required|min_length[6]',
            'password_confirm' => 'required|matches[password]',
        ];

        if ($res = $this->validateApi($rules)) {
            return $res;
        }

        $roleId = $userModel->getRoleIdBySlug($tipoCuenta);
        if (!$roleId) {
            return $this->fail('Tipo de cuenta no valido', 422);
        }

        $userId = $userModel->insert([
            'role_id'         => $roleId,
            'nombre'          => $data['nombre'],
            'apellido'        => $data['apellido'],
            'usuario'         => $data['usuario'],
            'email'           => $data['email'],
            'telefono'        => $data['telefono'],
            'password'        => $data['password'],
            'estado'          => 'activo',
            'perfil_completo' => false,
        ], true);

        if (!$userId) {
            return $this->fail('No se pudo crear la cuenta', 500, $userModel->errors());
        }

        (new CandidatoModel())->insert([
            'user_id'   => $userId,
            'apellidos' => $data['apellido'],
        ]);

        $tokenModel = new ApiTokenModel();
        $tokenData = $tokenModel->createToken(
            $userId,
            $data['device_name'] ?? 'mobile',
            $this->request->getIPAddress(),
            $this->request->getUserAgent()->getAgentString()
        );

        $user = $userModel->find($userId);
        unset($user['password']);

        return $this->ok([
            'token'      => $tokenData['token'],
            'token_type' => 'Bearer',
            'expires_at' => $tokenData['expires_at'],
            'user'       => $this->userPayload($user, $tipoCuenta),
        ], 201);
    }

    /**
     * Registro desde la app (wizard de cedula).
     * Body: { cedula, nombre, apellido, telefono, pin, email?, terminos, device_name? }
     * usuario = cedula | password = PIN de 4 digitos | email opcional (placeholder si falta).
     * La persona puede no saber usar un telefono: sin correo ni contrasena segura.
     */
    private function registerApp(array $data)
    {
        // Normalizar cedula/documento (alfanumerico en mayusculas, permite letras de IDs de cualquier pais)
        if (isset($data['cedula'])) {
            $data['cedula'] = strtoupper(preg_replace('/[^0-9A-Za-z]/', '', (string) $data['cedula']));
        }

        $rules = [
            'cedula'   => 'required|min_length[5]|max_length[30]|is_unique[auth_user.usuario]',
            'nombre'   => 'required|min_length[2]|max_length[100]',
            'apellido' => 'required|min_length[2]|max_length[100]',
            'telefono' => 'required|min_length[8]|max_length[20]',
            'pin'      => 'required|numeric|exact_length[4]',
            'email'    => 'permit_empty|valid_email|is_unique[auth_user.email]',
            'terminos' => 'required',
        ];

        $validation = service('validation');
        $validation->setRules($rules);
        if (!$validation->run($data)) {
            return $this->fail('Datos invalidos', 422, $validation->getErrors());
        }

        $userModel = new UserModel();
        $roleId = $userModel->getRoleIdBySlug('candidato');
        if (!$roleId) {
            return $this->fail('Tipo de cuenta no valido', 422);
        }

        $cedula = $data['cedula'];
        $email  = trim((string) ($data['email'] ?? '')) ?: $cedula . '@conex.local';

        // UserModel hashea el password automaticamente (beforeInsert)
        $userId = $userModel->insert([
            'role_id'         => $roleId,
            'nombre'          => $data['nombre'],
            'apellido'        => $data['apellido'],
            'usuario'         => $cedula,
            'email'           => $email,
            'telefono'        => $data['telefono'],
            'password'        => (string) $data['pin'],
            'estado'          => 'activo',
            'perfil_completo' => false,
        ], true);

        if (!$userId) {
            return $this->fail('No se pudo crear la cuenta', 500, $userModel->errors());
        }

        (new CandidatoModel())->insert([
            'user_id'   => $userId,
            'apellidos' => $data['apellido'],
        ]);

        // Login automatico: emitir token
        $tokenModel = new ApiTokenModel();
        $tokenData = $tokenModel->createToken(
            $userId,
            $data['device_name'] ?? 'conex-app',
            $this->request->getIPAddress(),
            $this->request->getUserAgent()->getAgentString()
        );

        $user = $userModel->find($userId);
        unset($user['password']);

        // Enviar correo de verificación si tiene email real
        $this->enviarVerificacionSilenciosa($user);

        return $this->ok([
            'token'      => $tokenData['token'],
            'token_type' => 'Bearer',
            'expires_at' => $tokenData['expires_at'],
            'user'       => $this->userPayload($user, 'candidato'),
        ], 201);
    }

    /**
     * POST /api/logout — revoca el token actual.
     */
    public function logout()
    {
        $token = ApiAuth::token();
        if ($token) {
            (new ApiTokenModel())->delete($token['id']);
        }
        return $this->ok(['message' => 'Sesion cerrada']);
    }

    /**
     * POST /api/usuario/eliminar-cuenta — baja y borrado definitivo de cuenta del usuario actual.
     * En estricto cumplimiento de la Cláusula 6 de la Política de Privacidad de CONEX.
     */
    /**
     * Envio silencioso de correo de verificación al registrarse.
     */
    private function enviarVerificacionSilenciosa(?array $user): void
    {
        if (!$user || empty($user['id']) || empty($user['email'])) {
            return;
        }
        $email = trim((string)$user['email']);
        if ($email === '' || str_ends_with($email, '@conex.local') || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return;
        }
        try {
            $mail = new MailService();
            if ($mail->configurado()) {
                $tok = (new EmailTokenService())->emitir((int)$user['id'], 'verificar', 30);
                $mail->enviarVerificacion($user, $tok['codigo'], $tok['token']);
            }
        } catch (\Throwable $e) {
            // Nunca bloquear el registro
        }
    }

    /**
     * POST /api/auth/recuperar — solicitud publica de restablecer contrasena.
     * Envía un código de 6 dígitos + enlace directo por correo electrónico vía SMTP.
     * Si la cuenta no tiene correo válido, notifica a los asesores como respaldo.
     */
    public function recuperar()
    {
        $body = $this->body();
        $identificador = trim((string)($body['identificador'] ?? ''));
        if ($identificador === '') {
            return $this->fail('Ingresa tu usuario, correo o teléfono', 422);
        }

        $db = \Config\Database::connect();
        $soloDigitos = preg_replace('/\D/', '', $identificador);
        $ultimos8 = strlen($soloDigitos) >= 8 ? substr($soloDigitos, -8) : null;

        $builder = $db->table('auth_user')
            ->groupStart()
            ->where('usuario', $identificador)
            ->orWhere('email', $identificador);
        if ($ultimos8) {
            $builder->orLike("REPLACE(REPLACE(REPLACE(REPLACE(telefono,' ',''),'-',''),'+',''),'(','')", $ultimos8);
        }
        $user = $builder->groupEnd()->where('deleted_at', null)->get()->getRowArray();

        $correoEnviado = false;
        if ($user) {
            $email = trim((string)($user['email'] ?? ''));
            $tieneEmailReal = $email !== '' && !str_ends_with($email, '@conex.local') && filter_var($email, FILTER_VALIDATE_EMAIL);

            if ($tieneEmailReal) {
                try {
                    $tokenSvc = new EmailTokenService();
                    $mail = new MailService();
                    if ($mail->configurado()) {
                        if ($tokenSvc->envioReciente((int)$user['id'], 'recuperar', 45)) {
                            return $this->ok([
                                'message'       => 'Ya enviamos un código recientemente a tu correo. Revisa tu bandeja de entrada o spam.',
                                'email_enviado' => true,
                            ]);
                        }
                        $tok = $tokenSvc->emitir((int)$user['id'], 'recuperar', 30);
                        $res = $mail->enviarRecuperacion($user, $tok['codigo'], $tok['token']);
                        $correoEnviado = !empty($res['ok']);
                    }
                } catch (\Throwable $e) {
                    $correoEnviado = false;
                }
            }

            // Respaldo: si no tiene correo real o falló SMTP, notificar al staff
            if (!$correoEnviado && function_exists('cxNotificar')) {
                $staff = $db->table('auth_user')
                    ->select('id')
                    ->whereIn('role_id', [1, 2])
                    ->where('estado', 'activo')
                    ->where('deleted_at', null)
                    ->get()->getResultArray();
                $nombre = trim(($user['nombre'] ?? '') . ' ' . ($user['apellido'] ?? ''));
                foreach ($staff as $s) {
                    cxNotificar(
                        (int)$s['id'],
                        'sistema',
                        'Solicitud de recuperación de contraseña',
                        "{$nombre} (@{$user['usuario']}) pidió restablecer su contraseña. Contactar al {$user['telefono']} y usar Admin > Usuarios > Reset password.",
                        '/admin/usuarios'
                    );
                }
            }
        }

        return $this->ok([
            'message'       => 'Si la cuenta está registrada con un correo válido, enviamos un código de 6 dígitos para restaurar tu contraseña. Revisa tu bandeja de entrada o spam.',
            'email_enviado' => true,
        ]);
    }

    /**
     * POST /api/auth/restaurar-password — restablece la contraseña usando código de 6 dígitos o token.
     * Body: { identificador, codigo, password } o { token, password }
     */
    public function restaurarPassword()
    {
        $body = $this->body();
        $identificador = trim((string)($body['identificador'] ?? ''));
        $codigo        = trim((string)($body['codigo'] ?? ''));
        $token         = trim((string)($body['token'] ?? ''));
        $password      = (string)($body['password'] ?? '');

        if (strlen($password) < 6) {
            return $this->fail('La nueva contraseña debe tener al menos 6 caracteres.', 422);
        }

        $tokenSvc = new EmailTokenService();
        $db = \Config\Database::connect();
        $row = null;

        if ($token !== '') {
            $row = $tokenSvc->buscarPorToken($token, 'recuperar');
        } elseif ($identificador !== '' && $codigo !== '') {
            $soloDigitos = preg_replace('/\D/', '', $identificador);
            $ultimos8 = strlen($soloDigitos) >= 8 ? substr($soloDigitos, -8) : null;
            $builder = $db->table('auth_user')
                ->groupStart()
                ->where('usuario', $identificador)
                ->orWhere('email', $identificador);
            if ($ultimos8) {
                $builder->orLike("REPLACE(REPLACE(REPLACE(REPLACE(telefono,' ',''),'-',''),'+',''),'(','')", $ultimos8);
            }
            $user = $builder->groupEnd()->where('deleted_at', null)->get()->getRowArray();
            if ($user) {
                $row = $tokenSvc->buscarPorCodigo((int)$user['id'], $codigo, 'recuperar');
            }
        } else {
            return $this->fail('Ingresa tu correo/usuario y el código de 6 dígitos enviado a tu correo.', 422);
        }

        if (!$row) {
            return $this->fail('El código o enlace es inválido o ya expiró. Solicita uno nuevo.', 422);
        }

        $db->table('auth_user')->where('id', (int)$row['user_id'])->update([
            'password'   => password_hash($password, PASSWORD_BCRYPT),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        if ($db->tableExists('api_token')) {
            $db->table('api_token')->where('user_id', (int)$row['user_id'])->delete();
        }
        $tokenSvc->consumir((int)$row['id']);

        return $this->ok([
            'ok'      => true,
            'message' => '¡Contraseña actualizada correctamente! Ya puedes iniciar sesión.',
        ]);
    }

    /**
     * POST /api/auth/reenviar-verificacion — envía nuevo código de verificación al correo del usuario autenticado.
     */
    public function reenviarVerificacion()
    {
        $user = $this->authUser();
        if (empty($user['id'])) {
            return $this->fail('Token de autenticacion requerido', 401);
        }
        if (!empty($user['email_verificado_at'])) {
            return $this->ok(['ok' => true, 'email_verificado' => true, 'message' => 'Tu correo ya está verificado.']);
        }
        $email = trim((string)($user['email'] ?? ''));
        if ($email === '' || str_ends_with($email, '@conex.local') || !filter_var($email, FILTER_VALIDATE_EMAIL)) {
            return $this->fail('Primero agrega un correo electrónico válido en tus Datos personales.', 422);
        }

        $tokenSvc = new EmailTokenService();
        if ($tokenSvc->envioReciente((int)$user['id'], 'verificar', 45)) {
            return $this->fail('Ya enviamos un código hace unos segundos. Revisa tu bandeja de entrada o espera un momento.', 429);
        }

        $mail = new MailService();
        if (!$mail->configurado()) {
            return $this->fail('El servicio de correo no está disponible en este momento.', 503);
        }

        $tok = $tokenSvc->emitir((int)$user['id'], 'verificar', 30);
        $res = $mail->enviarVerificacion($user, $tok['codigo'], $tok['token']);
        if (empty($res['ok'])) {
            return $this->fail('No se pudo enviar el correo de verificación. Intenta de nuevo en unos minutos.', 500);
        }

        return $this->ok([
            'ok'      => true,
            'message' => 'Enviamos un código de 6 dígitos a ' . $email . '. Revisa tu bandeja de entrada o spam.',
        ]);
    }

    /**
     * POST /api/auth/verificar-email — valida código de 6 dígitos para verificar el correo del usuario autenticado.
     */
    public function verificarEmail()
    {
        $user = $this->authUser();
        if (empty($user['id'])) {
            return $this->fail('Token de autenticacion requerido', 401);
        }

        $body = $this->body();
        $codigo = trim((string)($body['codigo'] ?? ''));
        if ($codigo === '') {
            return $this->fail('Ingresa el código de 6 dígitos enviado a tu correo.', 422);
        }

        $tokenSvc = new EmailTokenService();
        $row = $tokenSvc->buscarPorCodigo((int)$user['id'], $codigo, 'verificar');
        if (!$row) {
            return $this->fail('Código inválido o expirado. Solicita un nuevo código.', 422);
        }

        $db = \Config\Database::connect();
        $db->table('auth_user')->where('id', (int)$user['id'])->update([
            'email_verificado_at' => date('Y-m-d H:i:s'),
            'updated_at'          => date('Y-m-d H:i:s'),
        ]);
        $tokenSvc->consumir((int)$row['id']);

        return $this->ok([
            'ok'               => true,
            'email_verificado' => true,
            'message'          => '¡Tu correo electrónico fue verificado correctamente!',
        ]);
    }

    public function eliminarCuenta()
    {
        $user = $this->authUser();
        if (empty($user['id'])) {
            return $this->fail('Token de autenticacion requerido', 401);
        }

        $userId = (int)$user['id'];
        $res = AccountPurgeService::purgeUser($userId, 'Baja y eliminación voluntaria desde la app móvil');

        if (!$res['success']) {
            return $this->fail($res['error'] ?? 'No se pudo procesar la eliminación', 500);
        }

        return $this->ok([
            'message' => 'Tu cuenta y todos tus datos personales asociados han sido eliminados de forma definitiva.',
            'summary' => $res['summary'] ?? [],
        ]);
    }

    /**
     * GET /api/me — usuario actual + perfil segun rol.
     */
    public function me()
    {
        $user = $this->authUser();
        $roleSlug = $this->roleSlug();

        $payload = $this->userPayload($user, $roleSlug);

        if ($roleSlug === 'candidato') {
            $payload['candidato'] = (new CandidatoModel())->where('user_id', $user['id'])->first();
        } elseif ($roleSlug === 'empresa') {
            $payload['empresa'] = (new EmpresaModel())->where('user_id', $user['id'])->first();
        }

        return $this->ok(['user' => $payload]);
    }

    /**
     * POST /api/admin/usuarios/{id}/reset-password
     */
    public function adminResetPassword(int $userId)
    {
        if ($res = $this->requireRole(['admin', 'asesor'])) {
            return $res;
        }

        $userModel = new UserModel();
        $targetUser = $userModel->find($userId);
        if (!$targetUser) {
            return $this->fail('Usuario no encontrado', 404);
        }

        $data = $this->body();
        $newPassword = trim((string)($data['new_password'] ?? ''));
        $autoGenerated = false;

        if ($newPassword === '') {
            $prefix = 'Conex';
            $chars = '23456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
            $randStr = substr(str_shuffle($chars), 0, 4);
            $newPassword = $prefix . date('y') . '!' . $randStr;
            $autoGenerated = true;
        } elseif (strlen($newPassword) < 4) {
            return $this->fail('La contraseña debe tener al menos 4 caracteres', 422);
        }

        $hashed = password_hash($newPassword, PASSWORD_BCRYPT);
        $db = \Config\Database::connect();
        $db->table('auth_user')->where('id', $userId)->update([
            'password'   => $hashed,
            'updated_at' => date('Y-m-d H:i:s'),
        ]);

        $db->table('api_token')->where('user_id', $userId)->delete();

        return $this->ok([
            'message'        => 'Contraseña restablecida exitosamente',
            'user_id'        => $userId,
            'usuario'        => $targetUser['usuario'],
            'new_password'   => $newPassword,
            'auto_generated' => $autoGenerated,
        ]);
    }

    /**
     * GET /api/notificaciones — lista de notificaciones del usuario y contador de no leidas.
     */
    public function notificaciones()
    {
        $user = $this->authUser();
        if (!$user) {
            return $this->fail('Token requerido', 401);
        }
        $db = \Config\Database::connect();
        if (!$db->tableExists('not_notificacion')) {
            return $this->ok(['unread_count' => 0, 'notificaciones' => []]);
        }
        $notificaciones = $db->table('not_notificacion')
            ->where('user_id', $user['id'])
            ->orderBy('created_at', 'DESC')
            ->limit(30)
            ->get()->getResultArray();

        $unread = 0;
        foreach ($notificaciones as $n) {
            if ((int)$n['leida'] === 0) $unread++;
        }

        return $this->ok([
            'unread_count'   => $unread,
            'notificaciones' => $notificaciones,
        ]);
    }

    /**
     * POST /api/notificaciones/leer — marca todas las notificaciones como leidas.
     */
    public function leerNotificaciones()
    {
        $user = $this->authUser();
        if (!$user) {
            return $this->fail('Token requerido', 401);
        }
        $db = \Config\Database::connect();
        if ($db->tableExists('not_notificacion')) {
            $db->table('not_notificacion')
                ->where('user_id', $user['id'])
                ->update(['leida' => 1]);
        }
        return $this->ok(['ok' => true]);
    }

    /**
     * POST /api/notificaciones/device-token
     * Registra o actualiza el token FCM del dispositivo del usuario autenticado.
     */
    public function registrarDeviceToken()
    {
        $user = $this->authUser();
        if (!$user) {
            return $this->fail('Token requerido', 401);
        }

        $data = $this->body();
        $token = trim((string)($data['token'] ?? ''));
        $platform = strtolower(trim((string)($data['platform'] ?? 'android')));
        if (!in_array($platform, ['android', 'ios', 'web'], true)) {
            $platform = 'android';
        }
        $deviceName = mb_substr(trim((string)($data['device_name'] ?? '')), 0, 120);

        if (strlen($token) < 20) {
            return $this->fail('Token FCM inválido', 422);
        }

        $db = \Config\Database::connect();
        if (!$db->tableExists('auth_device_token')) {
            return $this->ok(['ok' => false, 'reason' => 'table_missing']);
        }

        $now = date('Y-m-d H:i:s');
        $existing = $db->table('auth_device_token')->where('token', $token)->get()->getRowArray();
        if ($existing) {
            $db->table('auth_device_token')->where('id', (int)$existing['id'])->update([
                'user_id'     => (int)$user['id'],
                'platform'    => $platform,
                'device_name' => $deviceName ?: ($existing['device_name'] ?? null),
                'updated_at'  => $now,
            ]);
        } else {
            $db->table('auth_device_token')->insert([
                'user_id'     => (int)$user['id'],
                'token'       => $token,
                'platform'    => $platform,
                'device_name' => $deviceName ?: null,
                'created_at'  => $now,
                'updated_at'  => $now,
            ]);
        }

        return $this->ok(['ok' => true]);
    }

    /**
     * DELETE/POST /api/notificaciones/device-token
     * Desvincula el token FCM del dispositivo al cerrar sesión.
     */
    public function eliminarDeviceToken()
    {
        $user = $this->authUser();
        if (!$user) {
            return $this->fail('Token requerido', 401);
        }

        $data = $this->body();
        $token = trim((string)($data['token'] ?? ''));

        $db = \Config\Database::connect();
        if ($db->tableExists('auth_device_token')) {
            $q = $db->table('auth_device_token')->where('user_id', (int)$user['id']);
            if ($token !== '') {
                $q->where('token', $token);
            }
            $q->delete();
        }

        return $this->ok(['ok' => true]);
    }

}
