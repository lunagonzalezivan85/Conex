<?php

namespace App\Services;

use Config\Database;

/**
 * Gestión de tokens y códigos OTP de 6 dígitos para verificación de correo
 * y restauración de contraseña (expiración 30 min, un solo uso).
 */
class EmailTokenService
{
    private $db;

    public function __construct()
    {
        $this->db = Database::connect();
    }

    /**
     * Genera un nuevo token + código de 6 dígitos (invalida pendientes previos del mismo tipo).
     * Devuelve ['token' => string, 'codigo' => string, 'expires_at' => string].
     */
    public function emitir(int $userId, string $tipo, int $ttlMinutos = 30): array
    {
        $now = date('Y-m-d H:i:s');
        $expiresAt = date('Y-m-d H:i:s', time() + $ttlMinutos * 60);

        // Invalidar tokens anteriores no usados del mismo tipo
        $this->db->table('auth_email_token')
            ->where('user_id', $userId)
            ->where('tipo', $tipo)
            ->where('used_at IS NULL', null, false)
            ->update(['used_at' => $now]);

        $tokenPlain = bin2hex(random_bytes(32));
        $tokenHash  = hash('sha256', $tokenPlain);
        $codigo     = str_pad((string) random_int(0, 999999), 6, '0', STR_PAD_LEFT);

        $this->db->table('auth_email_token')->insert([
            'user_id'    => $userId,
            'tipo'       => $tipo,
            'token_hash' => $tokenHash,
            'codigo'     => $codigo,
            'expires_at' => $expiresAt,
            'used_at'    => null,
            'created_at' => $now,
        ]);

        return [
            'token'      => $tokenPlain,
            'codigo'     => $codigo,
            'expires_at' => $expiresAt,
        ];
    }

    /** ¿Ya se envió un token en los últimos $segundos? (anti-spam) */
    public function envioReciente(int $userId, string $tipo, int $segundos = 60): bool
    {
        $limite = date('Y-m-d H:i:s', time() - $segundos);
        return $this->db->table('auth_email_token')
            ->where('user_id', $userId)
            ->where('tipo', $tipo)
            ->where('created_at >=', $limite)
            ->countAllResults() > 0;
    }

    /** Busca token válido por token plano (enlace web). */
    public function buscarPorToken(string $tokenPlain, string $tipo): ?array
    {
        $hash = hash('sha256', trim($tokenPlain));
        $row = $this->db->table('auth_email_token')
            ->where('token_hash', $hash)
            ->where('tipo', $tipo)
            ->where('used_at IS NULL', null, false)
            ->where('expires_at >=', date('Y-m-d H:i:s'))
            ->orderBy('id', 'DESC')
            ->get()->getRowArray();
        return $row ?: null;
    }

    /** Busca token válido por user_id + código de 6 dígitos (app móvil). */
    public function buscarPorCodigo(int $userId, string $codigo, string $tipo): ?array
    {
        $cod = preg_replace('/\D/', '', trim($codigo));
        if (strlen($cod) !== 6) {
            return null;
        }
        $row = $this->db->table('auth_email_token')
            ->where('user_id', $userId)
            ->where('tipo', $tipo)
            ->where('codigo', $cod)
            ->where('used_at IS NULL', null, false)
            ->where('expires_at >=', date('Y-m-d H:i:s'))
            ->orderBy('id', 'DESC')
            ->get()->getRowArray();
        return $row ?: null;
    }

    /** Marca un token como consumido. */
    public function consumir(int $tokenId): void
    {
        $this->db->table('auth_email_token')
            ->where('id', $tokenId)
            ->update(['used_at' => date('Y-m-d H:i:s')]);
    }
}
