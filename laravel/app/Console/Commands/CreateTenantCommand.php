<?php

namespace App\Console\Commands;

use Illuminate\Console\Command;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Category;
use App\Models\Product;

class CreateTenantCommand extends Command
{
    protected $signature = 'app:create-tenant';
    protected $description = 'Buat restoran/tenant baru lengkap dengan akun Owner, StoreSetting, serta kategori & produk default';

    public function handle()
    {
        $storeName     = $this->ask('Nama Restoran / Warung');
        $branch        = $this->ask('Nama Cabang', 'Cabang Utama');
        $phone         = $this->ask('Nomor HP / WA Toko (opsional)', '');
        $address       = $this->ask('Alamat Toko (opsional)', '');
        $ownerName     = $this->ask('Nama Owner');
        $ownerEmail    = $this->ask('Email Login Owner');
        $ownerPassword = $this->secret('Password Login Owner (akan otomatis di-hash)');
        $copyDefault   = $this->confirm('Isi kategori & produk contoh default?', true);

        if (User::where('email', $ownerEmail)->exists()) {
            $this->error("Email {$ownerEmail} sudah terdaftar!");
            return self::FAILURE;
        }

        DB::transaction(function () use (
            $storeName, $branch, $phone, $address,
            $ownerName, $ownerEmail, $ownerPassword, $copyDefault
        ) {
            // 1. Buat Tenant (Restoran)
            $tenant = Tenant::create([
                'name'           => $storeName,
                'branch'         => $branch,
                'phone'          => $phone ?: null,
                'address'        => $address ?: null,
                'receipt_footer' => 'Terima kasih atas kunjungan Anda!',
            ]);

            // 2. Buat Pengaturan Default di tabel store_settings
            DB::table('store_settings')->insert([
                'tenant_id'                     => $tenant->id,
                'is_dine_in_enabled'            => true,
                'dine_in_fee_type'              => 'percent',
                'dine_in_fee_value'             => 0,
                'is_takeaway_enabled'           => true,
                'takeaway_fee_type'             => 'flat',
                'takeaway_fee_value'            => 2000,
                'is_online_integration_enabled' => false,
                'is_custom_price_enabled'       => false,
                'created_at'                    => now(),
                'updated_at'                    => now(),
            ]);

            // 3. Buat Akun Owner (Password di-hash pakai Hash::make)
            User::create([
                'tenant_id' => $tenant->id,
                'name'      => $ownerName,
                'email'     => $ownerEmail,
                'password'  => Hash::make($ownerPassword),
                'role'      => 'owner',
                'status'    => 'active',
            ]);

            // 4. Buat Kategori & Produk Default (jika dipilih)
            if ($copyDefault) {
                $catMakanan = Category::create([
                    'tenant_id' => $tenant->id,
                    'name'      => 'Makanan Utama',
                    'icon'      => 'Utensils',
                ]);

                $catMinuman = Category::create([
                    'tenant_id' => $tenant->id,
                    'name'      => 'Minuman',
                    'icon'      => 'Coffee',
                ]);

                Product::create([
                    'tenant_id'    => $tenant->id,
                    'category_id'  => $catMakanan->id,
                    'name'         => 'Menu Contoh 1',
                    'description'  => 'Silakan ubah atau hapus menu contoh ini',
                    'price'        => 15000,
                    'cost_price'   => 9000,
                    'is_available' => true,
                ]);

                Product::create([
                    'tenant_id'    => $tenant->id,
                    'category_id'  => $catMinuman->id,
                    'name'         => 'Es Teh Manis',
                    'description'  => 'Minuman segar',
                    'price'        => 4000,
                    'cost_price'   => 1500,
                    'is_available' => true,
                ]);
            }

            $this->info("Berhasil! Restoran '{$tenant->name}' (ID: {$tenant->id}) siap dipakai login pakai {$ownerEmail}.");
        });

        return self::SUCCESS;
    }
}