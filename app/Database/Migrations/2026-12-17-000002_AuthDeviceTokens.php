<?php

namespace App\Database\Migrations;

use CodeIgniter\Database\Migration;

class AuthDeviceTokens extends Migration
{
    public function up()
    {
        if (!$this->db->tableExists('auth_device_token')) {
            $this->forge->addField([
                'id' => [
                    'type'           => 'INT',
                    'unsigned'       => true,
                    'auto_increment' => true,
                ],
                'user_id' => [
                    'type'     => 'INT',
                    'unsigned' => true,
                ],
                'token' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 512,
                ],
                'platform' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 20,
                    'default'    => 'android',
                ],
                'device_name' => [
                    'type'       => 'VARCHAR',
                    'constraint' => 120,
                    'null'       => true,
                ],
                'created_at' => [
                    'type' => 'DATETIME',
                    'null' => true,
                ],
                'updated_at' => [
                    'type' => 'DATETIME',
                    'null' => true,
                ],
            ]);
            $this->forge->addKey('id', true);
            $this->forge->addKey('user_id');
            $this->forge->addUniqueKey('token');
            $this->forge->createTable('auth_device_token', true);
        }
    }

    public function down()
    {
        $this->forge->dropTable('auth_device_token', true);
    }
}
