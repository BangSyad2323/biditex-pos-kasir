<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('store_settings', function (Blueprint $table) {
            // Sakelar utama struk (default ON = true)
            if (! Schema::hasColumn('store_settings', 'is_receipt_enabled')) {
                $table->boolean('is_receipt_enabled')
                    ->default(true)
                    ->after('paper_size');
            }

            // Sakelar struk dapur (default ON = true, aktif jika is_receipt_enabled = true)
            if (! Schema::hasColumn('store_settings', 'is_kitchen_receipt_enabled')) {
                $table->boolean('is_kitchen_receipt_enabled')
                    ->default(true)
                    ->after('is_receipt_enabled');
            }
        });
    }

    public function down(): void
    {
        Schema::table('store_settings', function (Blueprint $table) {
            $columns = array_filter(
                ['is_receipt_enabled', 'is_kitchen_receipt_enabled'],
                fn ($col) => Schema::hasColumn('store_settings', $col)
            );

            if (! empty($columns)) {
                $table->dropColumn($columns);
            }
        });
    }
};