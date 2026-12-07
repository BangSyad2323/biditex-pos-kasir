<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            // 'out' = Pengeluaran (Kas Keluar), 'in' = Suntik Modal / Tambah Dana (Kas Masuk)
            $table->enum('type', ['in', 'out'])->default('out')->after('tenant_id');
        });
    }

    public function down(): void
    {
        Schema::table('expenses', function (Blueprint $table) {
            $table->dropColumn('type');
        });
    }
};