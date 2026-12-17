<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class EmailAuthTokens extends Migration
{
    public function up()
    {
        if (!$this->db->fieldExists('email_verificado_at', 'auth_user')) {
            $this->forge->addColumn('auth_user', [
                'email_verificado_at' => [
                    'type'  => 'DATETIME',
                    'null'  => true,
                    'after' => 'email',
                ],
            ]);
        }

        $this->forge->addField([
            'id'         => ['type' => 'INT', 'constraint' => 11, 'unsigned' => true, 'auto_increment' => true],
            'user_id'    => ['type' => 'INT', 'constraint' => 11, 'unsigned' => true],
            'tipo'       => ['type' => 'ENUM', 'constraint' => ['verificar', 'recuperar'], 'default' => 'recuperar'],
            'token_hash' => ['type' => 'VARCHAR', 'constraint' => 64],
            'codigo'     => ['type' => 'VARCHAR', 'constraint' => 10],
            'expires_at' => ['type' => 'DATETIME'],
            'used_at'    => ['type' => 'DATETIME', 'null' => true],
            'created_at' => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addKey(['user_id', 'tipo']);
        $this->forge->addKey('token_hash');
        $this->forge->createTable('auth_email_token', true);

        $this->forge->addField([
            'id'           => ['type' => 'INT', 'constraint' => 11, 'unsigned' => true, 'auto_increment' => true],
            'user_id'      => ['type' => 'INT', 'constraint' => 11, 'unsigned' => true, 'null' => true],
            'tipo'         => ['type' => 'VARCHAR', 'constraint' => 30, 'default' => 'MANUAL'],
            'destinatario' => ['type' => 'VARCHAR', 'constraint' => 150],
            'asunto'       => ['type' => 'VARCHAR', 'constraint' => 200],
            'estado'       => ['type' => 'VARCHAR', 'constraint' => 16, 'default' => 'OK'],
            'detalle'      => ['type' => 'VARCHAR', 'constraint' => 255, 'null' => true],
            'created_at'   => ['type' => 'DATETIME', 'null' => true],
        ]);
        $this->forge->addKey('id', true);
        $this->forge->addKey('created_at');
        $this->forge->createTable('not_correo_log', true);
    }

    public function down()
    {
        $this->forge->dropTable('not_correo_log', true);
        $this->forge->dropTable('auth_email_token', true);
        if ($this->db->fieldExists('email_verificado_at', 'auth_user')) {
            $this->forge->dropColumn('auth_user', 'email_verificado_at');
        }
    }
}
