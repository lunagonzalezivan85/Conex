<?php

namespace App\Controllers;

use App\Models\UserModel;
use App\Models\CandidatoModel;
use App\Models\EmpresaModel;
use App\Services\EmailTokenService;
use App\Services\MailService;

class AuthController extends BaseController
{
    public function login(): string
    {
        return view('layouts/publico', [
            'content' => view('auth/login'),
            'css' => ['auth.css'],
            'js' => ['auth.js'],
        ]);
    }

    public function attemptLogin()
    {
        $rules = [
            'usuario' => 'required',
            'password' => 'required',
        ];

        if (!$this->validate($rules)) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }

        $userModel = new UserModel();
        $usuario = trim((string)($this->request->getPost('usuario') ?? ''));
        $password = (string)($this->request->getPost('password') ?? '');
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
            return redirect()->back()->withInput()->with('error', 'Credenciales invalidas.');
        }

        if ($user['estado'] !== 'activo') {
            return redirect()->back()->withInput()->with('error', 'Tu cuenta esta ' . $user['estado'] . '. Contacta al administrador.');
        }

        $userModel->update($user['id'], ['last_login' => date('Y-m-d H:i:s')]);

        // Enviar correo de verificación (no bloqueante)
        try {
            $emailReal = trim((string)($userData['email'] ?? ''));
            if ($emailReal !== '' && !str_ends_with($emailReal, '@conex.local')) {
                $mail = new MailService();
                if ($mail->configurado()) {
                    $tok = (new EmailTokenService())->emitir((int)$userId, 'verificar', 30);
                    $mail->enviarVerificacion(array_merge($userData, ['id' => $userId]), $tok['codigo'], $tok['token']);
                }
            }
        } catch (\Throwable $e) {
            // No bloquear el registro si falla SMTP
        }

        $this->session->set([
            'user_id' => $user['id'],
            'nombre' => $user['nombre'],
            'apellido' => $user['apellido'],
            'email' => $user['email'],
            'role_id' => $user['role_id'],
            'isLoggedIn' => true,
        ]);

        $roleSlug = $userModel->getRoleSlug($user['role_id']);

        return match ($roleSlug) {
            'admin' => redirect()->to('admin'),
            'asesor' => redirect()->to('agente'),
            'empresa' => redirect()->to('empresa'),
            'candidato' => redirect()->to('candidato'),
            default => redirect()->to(''),
        };
    }

    public function registro(): string
    {
        return view('layouts/publico', [
            'content' => view('auth/registro'),
            'css' => ['auth.css'],
            'js' => ['auth.js'],
        ]);
    }

    public function attemptRegistro()
    {
        $tipoCuenta = $this->request->getPost('tipo_cuenta');

        $rules = [
            'nombre' => 'required|min_length[2]|max_length[100]',
            'apellido' => 'required|min_length[2]|max_length[100]',
            'usuario' => 'required|min_length[3]|max_length[100]|is_unique[auth_user.usuario]',
            'email' => 'required|valid_email|is_unique[auth_user.email]',
            'telefono' => 'required|min_length[8]|max_length[20]',
            'password' => 'required|min_length[10]|regex_match[/^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{10,}$/]',
            'password_confirm' => 'required|matches[password]',
            'tipo_cuenta' => 'required|in_list[candidato,empresa]',
        ];

        if ($tipoCuenta === 'empresa') {
            $rules['razon_social'] = 'required|min_length[3]|max_length[150]';
        }

        if (!$this->validate($rules)) {
            return redirect()->back()->withInput()->with('errors', $this->validator->getErrors());
        }

        $userModel = new UserModel();
        $candidatoModel = new CandidatoModel();
        $empresaModel = new EmpresaModel();

        $roleSlug = $tipoCuenta === 'candidato' ? 'candidato' : 'empresa';
        $roleId = $userModel->getRoleIdBySlug($roleSlug);

        $userData = [
            'role_id' => $roleId,
            'nombre' => $this->request->getPost('nombre'),
            'apellido' => $this->request->getPost('apellido'),
            'usuario' => $this->request->getPost('usuario'),
            'email' => $this->request->getPost('email'),
            'telefono' => $this->request->getPost('telefono'),
            'password' => (string) $this->request->getPost('password'),
            'estado' => 'activo',
            'perfil_completo' => false,
        ];

        $userId = $userModel->insert($userData, true);

        if ($tipoCuenta === 'candidato') {
            $candidatoModel->insert([
                'user_id' => $userId,
                'apellidos' => $this->request->getPost('apellido'),
                'porcentaje_perfil' => 0,
            ]);
        } else {
            $empresaModel->insert([
                'user_id' => $userId,
                'razon_social' => $this->request->getPost('razon_social'),
            ]);
        }

        // Enviar correo de verificación (no bloqueante)
        try {
            $emailReal = trim((string)($userData['email'] ?? ''));
            if ($emailReal !== '' && !str_ends_with($emailReal, '@conex.local')) {
                $mail = new MailService();
                if ($mail->configurado()) {
                    $tok = (new EmailTokenService())->emitir((int)$userId, 'verificar', 30);
                    $mail->enviarVerificacion(array_merge($userData, ['id' => $userId]), $tok['codigo'], $tok['token']);
                }
            }
        } catch (\Throwable $e) {
            // No bloquear el registro si falla SMTP
        }

        $this->session->set([
            'user_id' => $userId,
            'nombre' => $userData['nombre'],
            'apellido' => $userData['apellido'],
            'email' => $userData['email'],
            'role_id' => $roleId,
            'isLoggedIn' => true,
        ]);

        return match ($roleSlug) {
            'empresa' => redirect()->to('empresa'),
            'candidato' => redirect()->to('candidato'),
            default => redirect()->to(''),
        };
    }

    public function logout()
    {
        $this->session->destroy();
        return redirect()->to('');
    }

    public function googleRedirect()
    {
        // TODO: Implementar Google OAuth
        // Pasos documentados en docs/AUTH.md
        return redirect()->to('login')->with('error', 'Login con Google estara disponible proximamente.');
    }

    public function googleCallback()
    {
        // TODO: Implementar Google OAuth callback
        return redirect()->to('login')->with('error', 'Login con Google estara disponible proximamente.');
    }

    public function verificar($token)
    {
        $tokenSvc = new EmailTokenService();
        $row = $tokenSvc->buscarPorToken((string)$token, 'verificar');
        if (!$row) {
            return redirect()->to('login')->with('error', 'El enlace de verificación es inválido o ya expiró.');
        }

        $db = \Config\Database::connect();
        $db->table('auth_user')
            ->where('id', (int)$row['user_id'])
            ->update([
                'email_verificado_at' => date('Y-m-d H:i:s'),
                'updated_at'          => date('Y-m-d H:i:s'),
            ]);
        $tokenSvc->consumir((int)$row['id']);

        return redirect()->to('login')->with('info', '¡Tu correo electrónico fue verificado correctamente! Ya puedes iniciar sesión.');
    }

    public function recuperarForm(): string
    {
        return view('layouts/publico', [
            'content' => view('auth/recuperar'),
            'css' => ['auth.css'],
        ]);
    }

    public function enviarRecuperacion()
    {
        $identificador = trim((string)($this->request->getPost('identificador') ?? ''));
        if ($identificador === '') {
            return redirect()->back()->withInput()->with('error', 'Ingresa tu correo electrónico o usuario.');
        }

        $db = \Config\Database::connect();
        $user = $db->table('auth_user')
            ->groupStart()
            ->where('email', $identificador)
            ->orWhere('usuario', $identificador)
            ->groupEnd()
            ->where('deleted_at IS NULL', null, false)
            ->get()->getRowArray();

        if ($user && !empty($user['email']) && !str_ends_with((string)$user['email'], '@conex.local')) {
            try {
                $tokenSvc = new EmailTokenService();
                if (!$tokenSvc->envioReciente((int)$user['id'], 'recuperar', 60)) {
                    $tok = $tokenSvc->emitir((int)$user['id'], 'recuperar', 30);
                    (new MailService())->enviarRecuperacion($user, $tok['codigo'], $tok['token']);
                }
            } catch (\Throwable $e) {
                // Respuesta genérica por seguridad
            }
        }

        return redirect()->to('recuperar')->with('info', 'Si existe una cuenta con ese correo, enviamos un enlace y código de verificación para restaurar tu contraseña.');
    }

    public function restaurarForm($token)
    {
        $row = (new EmailTokenService())->buscarPorToken((string)$token, 'recuperar');
        if (!$row) {
            return redirect()->to('recuperar')->with('error', 'El enlace de recuperación es inválido o expiró. Solicita uno nuevo.');
        }

        return view('layouts/publico', [
            'content' => view('auth/restaurar', ['token' => $token]),
            'css' => ['auth.css'],
            'js' => ['auth.js'],
        ]);
    }

    public function procesarRestaurar($token)
    {
        $tokenSvc = new EmailTokenService();
        $row = $tokenSvc->buscarPorToken((string)$token, 'recuperar');
        if (!$row) {
            return redirect()->to('recuperar')->with('error', 'El enlace de recuperación es inválido o expiró.');
        }

        $password = (string)($this->request->getPost('password') ?? '');
        $confirm  = (string)($this->request->getPost('password_confirm') ?? '');

        if (strlen($password) < 6) {
            return redirect()->back()->with('error', 'La contraseña debe tener al menos 6 caracteres.');
        }
        if ($password !== $confirm) {
            return redirect()->back()->with('error', 'Las contraseñas no coinciden.');
        }

        $db = \Config\Database::connect();
        $db->table('auth_user')->where('id', (int)$row['user_id'])->update([
            'password'   => password_hash($password, PASSWORD_BCRYPT),
            'updated_at' => date('Y-m-d H:i:s'),
        ]);
        if ($db->tableExists('api_token')) {
            $db->table('api_token')->where('user_id', (int)$row['user_id'])->delete();
        }
        $tokenSvc->consumir((int)$row['id']);

        return redirect()->to('login')->with('info', '¡Contraseña actualizada! Ya puedes iniciar sesión con tu nueva clave.');
    }
}
