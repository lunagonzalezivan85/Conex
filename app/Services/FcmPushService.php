<?php

namespace App\Services;

/**
 * Servicio de envío de Notificaciones Push vía Firebase Cloud Messaging (FCM HTTP v1).
 * Usa autenticación OAuth2 Service Account (JWT RS256) en PHP puro (sin dependencias externas).
 *
 * Ubicación esperada de la clave privada de cuenta de servicio:
 *   writable/firebase-service-account.json
 * (También se puede sobreescribir mediante cfg_configuracion.fcm_service_account_path o env FIREBASE_CREDENTIALS).
 */
class FcmPushService
{
    private const ANDROID_CHANNEL_ID = 'conex_alerts_channel';
    private const OAUTH_TOKEN_URL    = 'https://oauth2.googleapis.com/token';
    private const FCM_SCOPE          = 'https://www.googleapis.com/auth/firebase.messaging';

    private ?array $credentials = null;

    public function __construct()
    {
        $this->credentials = $this->loadCredentials();
    }

    public function isConfigured(): bool
    {
        return !empty($this->credentials['project_id'])
            && !empty($this->credentials['client_email'])
            && !empty($this->credentials['private_key']);
    }

    /**
     * Envía una notificación push a todos los dispositivos registrados del usuario.
     * Nunca lanza excepción hacia el caller para no interrumpir flujos de negocio.
     */
    public function sendToUser(int $userId, string $titulo, string $mensaje, string $url = '', string $tipo = 'sistema'): array
    {
        $summary = ['sent' => 0, 'failed' => 0, 'skipped' => false, 'reason' => null];

        if ($userId <= 0) {
            $summary['skipped'] = true;
            $summary['reason'] = 'invalid_user';
            return $summary;
        }

        if (!$this->isConfigured()) {
            $summary['skipped'] = true;
            $summary['reason'] = 'missing_service_account';
            return $summary;
        }

        try {
            $db = \Config\Database::connect();
            if (!$db->tableExists('auth_device_token')) {
                $summary['skipped'] = true;
                $summary['reason'] = 'missing_table';
                return $summary;
            }

            $rows = $db->table('auth_device_token')
                ->select('id, token, platform')
                ->where('user_id', $userId)
                ->get()->getResultArray();

            if (empty($rows)) {
                $summary['skipped'] = true;
                $summary['reason'] = 'no_tokens';
                return $summary;
            }

            $accessToken = $this->getAccessToken();
            if (!$accessToken) {
                $summary['skipped'] = true;
                $summary['reason'] = 'oauth_failed';
                return $summary;
            }

            $projectId = $this->credentials['project_id'];
            $endpoint  = "https://fcm.googleapis.com/v1/projects/{$projectId}/messages:send";

            foreach ($rows as $row) {
                $deviceToken = trim((string)$row['token']);
                if ($deviceToken === '') {
                    continue;
                }

                $payload = [
                    'message' => [
                        'token' => $deviceToken,
                        'notification' => [
                            'title' => $titulo !== '' ? $titulo : 'CONEX',
                            'body'  => $mensaje !== '' ? $mensaje : 'Tienes una nueva notificación',
                        ],
                        'data' => [
                            'url'   => $url !== '' ? $url : '/app/notificaciones',
                            'tipo'  => $tipo,
                            'title' => $titulo !== '' ? $titulo : 'CONEX',
                            'body'  => $mensaje !== '' ? $mensaje : 'Tienes una nueva notificación',
                        ],
                        'android' => [
                            'priority' => 'HIGH',
                            'notification' => [
                                'channel_id'           => self::ANDROID_CHANNEL_ID,
                                'sound'                => 'default',
                                'default_sound'        => true,
                                'default_vibrate_timings' => true,
                                'notification_priority' => 'PRIORITY_HIGH',
                                'visibility'           => 'PUBLIC',
                            ],
                        ],
                        'apns' => [
                            'headers' => ['apns-priority' => '10'],
                            'payload' => [
                                'aps' => [
                                    'sound' => 'default',
                                    'badge' => 1,
                                ],
                            ],
                        ],
                    ],
                ];

                $res = $this->httpPostJson($endpoint, $payload, [
                    'Authorization: Bearer ' . $accessToken,
                ]);

                if ($res['http_code'] >= 200 && $res['http_code'] < 300) {
                    $summary['sent']++;
                } else {
                    $summary['failed']++;
                    $bodyStr = (string)$res['body'];
                    log_message('warning', "FCM push failed user={$userId} http={$res['http_code']} body=" . substr($bodyStr, 0, 300));
                    // Limpiar tokens caducados o desinstalados
                    if (
                        $res['http_code'] === 404
                        || stripos($bodyStr, 'UNREGISTERED') !== false
                        || stripos($bodyStr, 'INVALID_ARGUMENT') !== false
                        || stripos($bodyStr, 'registration-token-not-registered') !== false
                    ) {
                        $db->table('auth_device_token')->where('id', (int)$row['id'])->delete();
                    }
                }
            }
        } catch (\Throwable $e) {
            log_message('error', 'FcmPushService::sendToUser error: ' . $e->getMessage());
            $summary['reason'] = $e->getMessage();
        }

        return $summary;
    }

    /**
     * Obtiene un OAuth2 access_token válido para FCM v1 (con caché en archivo por 50 min).
     */
    public function getAccessToken(): ?string
    {
        if (!$this->isConfigured()) {
            return null;
        }

        $cacheFile = rtrim(WRITEPATH, '/\\') . DIRECTORY_SEPARATOR . 'cache' . DIRECTORY_SEPARATOR . 'fcm_oauth_token.json';
        if (is_file($cacheFile)) {
            $cached = json_decode((string)@file_get_contents($cacheFile), true);
            if (is_array($cached) && !empty($cached['access_token']) && ($cached['expires_at'] ?? 0) > time() + 60) {
                return (string)$cached['access_token'];
            }
        }

        $now = time();
        $header = $this->base64UrlEncode(json_encode(['alg' => 'RS256', 'typ' => 'JWT']));
        $claims = $this->base64UrlEncode(json_encode([
            'iss'   => $this->credentials['client_email'],
            'scope' => self::FCM_SCOPE,
            'aud'   => self::OAUTH_TOKEN_URL,
            'iat'   => $now,
            'exp'   => $now + 3600,
        ]));

        $unsigned = $header . '.' . $claims;
        $signature = '';
        $pkey = openssl_pkey_get_private($this->credentials['private_key']);
        if (!$pkey || !openssl_sign($unsigned, $signature, $pkey, OPENSSL_ALGO_SHA256)) {
            log_message('error', 'FcmPushService: No se pudo firmar el JWT RS256 para Google OAuth2.');
            return null;
        }
        $jwt = $unsigned . '.' . $this->base64UrlEncode($signature);

        $ch = curl_init(self::OAUTH_TOKEN_URL);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 8,
            CURLOPT_CONNECTTIMEOUT => 4,
            CURLOPT_HTTPHEADER     => ['Content-Type: application/x-www-form-urlencoded'],
            CURLOPT_POSTFIELDS     => http_build_query([
                'grant_type' => 'urn:ietf:params:oauth:grant-type:jwt-bearer',
                'assertion'  => $jwt,
            ]),
        ]);
        $respBody = curl_exec($ch);
        $httpCode = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $curlErr  = curl_error($ch);
        curl_close($ch);

        if ($respBody === false || $httpCode < 200 || $httpCode >= 300) {
            log_message('error', "FcmPushService OAuth error http={$httpCode} err={$curlErr} body=" . substr((string)$respBody, 0, 300));
            return null;
        }

        $decoded = json_decode((string)$respBody, true);
        if (empty($decoded['access_token'])) {
            return null;
        }

        $expiresIn = (int)($decoded['expires_in'] ?? 3600);
        @mkdir(dirname($cacheFile), 0775, true);
        @file_put_contents($cacheFile, json_encode([
            'access_token' => $decoded['access_token'],
            'expires_at'   => time() + max(300, $expiresIn - 300),
        ]));

        return (string)$decoded['access_token'];
    }

    private function loadCredentials(): ?array
    {
        // 1. Prioridad: configuración segura en BD (cfg_configuracion.fcm_service_account_json)
        try {
            if (class_exists(\Config\Database::class)) {
                $db = \Config\Database::connect();
                if ($db->tableExists('cfg_configuracion')) {
                    $row = $db->table('cfg_configuracion')
                        ->select('valor')
                        ->where('clave', 'fcm_service_account_json')
                        ->get()->getRowArray();
                    if (!empty($row['valor'])) {
                        $json = json_decode((string)$row['valor'], true);
                        if (is_array($json) && !empty($json['private_key']) && !empty($json['client_email']) && !empty($json['project_id'])) {
                            return $json;
                        }
                    }
                }
            }
        } catch (\Throwable $e) {
            // fallback a archivo local
        }

        // 2. Fallback: archivo local fuera de webroot / env FIREBASE_CREDENTIALS
        $candidates = array_filter([
            getenv('FIREBASE_CREDENTIALS') ?: null,
            rtrim(WRITEPATH, '/\\') . DIRECTORY_SEPARATOR . 'firebase-service-account.json',
            rtrim(ROOTPATH, '/\\') . DIRECTORY_SEPARATOR . 'writable' . DIRECTORY_SEPARATOR . 'firebase-service-account.json',
        ]);

        foreach ($candidates as $path) {
            if ($path && is_file($path) && is_readable($path)) {
                $json = json_decode((string)@file_get_contents($path), true);
                if (is_array($json) && !empty($json['private_key']) && !empty($json['client_email']) && !empty($json['project_id'])) {
                    return $json;
                }
            }
        }
        return null;
    }

    private function httpPostJson(string $url, array $payload, array $extraHeaders = []): array
    {
        $ch = curl_init($url);
        curl_setopt_array($ch, [
            CURLOPT_POST           => true,
            CURLOPT_RETURNTRANSFER => true,
            CURLOPT_TIMEOUT        => 6,
            CURLOPT_CONNECTTIMEOUT => 3,
            CURLOPT_HTTPHEADER     => array_merge(['Content-Type: application/json'], $extraHeaders),
            CURLOPT_POSTFIELDS     => json_encode($payload, JSON_UNESCAPED_UNICODE),
        ]);
        $body = curl_exec($ch);
        $code = (int)curl_getinfo($ch, CURLINFO_HTTP_CODE);
        $err  = curl_error($ch);
        curl_close($ch);

        return [
            'http_code' => $code,
            'body'      => $body === false ? $err : $body,
        ];
    }

    private function base64UrlEncode(string $data): string
    {
        return rtrim(strtr(base64_encode($data), '+/', '-_'), '=');
    }
}
