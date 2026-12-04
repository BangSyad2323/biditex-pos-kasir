<?php

namespace Database\Seeders;

use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Models\Tenant;
use App\Models\User;
use App\Models\Product;

class TransactionDummySeeder extends Seeder
{
    public function run(): void
    {
        $tenant = Tenant::first();
        if (!$tenant) {
            $this->command->error('Tenant belum ada. Jalankan DatabaseSeeder utama dulu.');
            return;
        }

        // Ambil user kasir atau owner sebagai operator
        $cashier = User::where('tenant_id', $tenant->id)->where('role', 'cashier')->first()
            ?? User::where('tenant_id', $tenant->id)->first();

        // Ambil 3 produk dari database sesuai tabelmu (ID 1, 2, 3)
        $products = Product::where('tenant_id', $tenant->id)->get();
        if ($products->isEmpty()) {
            $this->command->error('Tabel products masih kosong!');
            return;
        }

        $startDate = Carbon::create(2026, 10, 1);
        $endDate   = Carbon::create(2026, 12, 2); // Sampai kemarin (2 Des 2026)

        $expenseTemplates = [
            ['category' => 'Bahan Baku', 'desc' => 'Belanja ayam segar, cabai rawit, bawang, & minyak goreng', 'min' => 45000, 'max' => 95000],
            ['category' => 'Bahan Baku', 'desc' => 'Stok beras, indomie, teh tubruk, & es batu kristal', 'min' => 30000, 'max' => 70000],
            ['category' => 'Operasional', 'desc' => 'Isi ulang gas LPG 3kg, plastik kresek, & kertas struk', 'min' => 25000, 'max' => 50000],
            ['category' => 'Komisi OFD / Platform', 'desc' => 'Potongan promo & komisi aplikasi ShopeeFood / GoFood', 'min' => 15000, 'max' => 40000],
        ];

        $currentDate = $startDate->copy();

        while ($currentDate->lte($endDate)) {
            $openTime  = $currentDate->copy()->setTime(9, 30, 0);
            $closeTime = $currentDate->copy()->setTime(21, 30, 0);

            // 1. Buat Shift Harian (Status: closed)
            $startingCash = 150000;
            $shiftId = DB::table('shifts')->insertGetId([
                'tenant_id'     => $tenant->id,
                'user_id'       => $cashier->id,
                'user_name'     => $cashier->name,
                'starting_cash' => $startingCash,
                'status'        => 'closed',
                'started_at'    => $openTime,
                'ended_at'      => $closeTime,
                'created_at'    => $openTime,
                'updated_at'    => $closeTime,
            ]);

            $dailyCashSales    = 0;
            $dailyCashExpenses = 0;

            // 2. Generate 5 s/d 12 transaksi acak per hari
            $ordersCount = rand(5, 12);

            for ($i = 1; $i <= $ordersCount; $i++) {
                $orderTime = $currentDate->copy()
                    ->setTime(rand(10, 20), rand(0, 59), rand(0, 59));

                // Tentukan tipe pesanan secara acak
                $randType = rand(1, 10);
                if ($randType <= 5) {
                    $orderType     = 'dine_in';
                    $onlineChannel = null;
                    $onlineOrderId = null;
                    $paymentMethod = rand(1, 10) <= 7 ? 'cash' : 'qris';
                    $packagingFee  = 0;
                    $tableNumber   = (string) rand(1, 8);
                    $customerName  = 'Pelanggan Meja ' . $tableNumber;
                } elseif ($randType <= 8) {
                    $orderType     = 'takeaway';
                    $onlineChannel = null;
                    $onlineOrderId = null;
                    $paymentMethod = rand(1, 10) <= 6 ? 'cash' : 'qris';
                    $packagingFee  = 2000;
                    $tableNumber   = null;
                    $customerName  = 'Bungkus #' . $i;
                } else {
                    $orderType     = 'online';
                    $onlineChannel = rand(0, 1) ? 'ShopeeFood' : 'GoFood';
                    $onlineOrderId = ($onlineChannel === 'ShopeeFood' ? '#SPF-' : '#GF-') . rand(1000, 9999);
                    $paymentMethod = 'online_platform';
                    $packagingFee  = 0;
                    $tableNumber   = null;
                    $customerName  = 'Driver ' . $onlineChannel;
                }

                // Pilih 1 sampai 3 jenis menu dari produk yang ada
                $pickedProducts = $products->random(rand(1, min(3, $products->count())));
                $subtotal       = 0;
                $totalCost      = 0;
                $itemsPayload   = [];

                foreach ($pickedProducts as $prod) {
                    $qty          = rand(1, 3);
                    $price        = (float) $prod->price;
                    $costPrice    = (float) ($prod->cost_price ?? round($price * 0.6));
                    $itemSubtotal = $price * $qty;
                    $itemCost     = $costPrice * $qty;

                    $subtotal  += $itemSubtotal;
                    $totalCost += $itemCost;

                    $itemsPayload[] = [
                        'product_id'    => $prod->id,
                        'name'          => $prod->name,
                        'portion'       => 'Standard',
                        'price'         => $price,
                        'cost_price'    => $costPrice,
                        'quantity'      => $qty,
                        'subtotal'      => $itemSubtotal,
                        'subtotal_cost' => $itemCost,
                        'notes'         => $prod->id == 1 && rand(0, 1) ? 'Level pedas sedang' : null,
                        'created_at'    => $orderTime,
                        'updated_at'    => $orderTime,
                    ];
                }

                $totalAmount = $subtotal + $packagingFee;
                $grossProfit = $totalAmount - $totalCost;

                if ($paymentMethod === 'cash') {
                    $dailyCashSales += $totalAmount;
                }

                $invoiceNumber = 'TRX-' . $currentDate->format('Ymd') . '-' . str_pad($i, 4, '0', STR_PAD_LEFT);

                $orderId = DB::table('orders')->insertGetId([
                    'tenant_id'        => $tenant->id,
                    'shift_id'         => $shiftId,
                    'user_id'          => $cashier->id,
                    'cashier_name'     => $cashier->name,
                    'invoice_number'   => $invoiceNumber,
                    'queue_number'     => $i,
                    'order_type'       => $orderType,
                    'online_channel'   => $onlineChannel,
                    'online_order_id'  => $onlineOrderId,
                    'customer_name'    => $customerName,
                    'table_number'     => $tableNumber,
                    'subtotal'         => $subtotal,
                    'total_cost_price' => $totalCost,
                    'service_fee'      => 0,
                    'packaging_fee'    => $packagingFee,
                    'total_amount'     => $totalAmount,
                    'gross_profit'     => $grossProfit,
                    'payment_method'   => $paymentMethod,
                    'cash_amount'      => $totalAmount,
                    'change_amount'    => 0,
                    'created_at'       => $orderTime,
                    'updated_at'       => $orderTime,
                ]);

                // Masukkan order_items
                foreach ($itemsPayload as &$item) {
                    $item['order_id'] = $orderId;
                }
                DB::table('order_items')->insert($itemsPayload);
            }

            // 3. Generate 1 s/d 2 catatan pengeluaran per hari
            $expCount = rand(1, 2);
            for ($e = 0; $e < $expCount; $e++) {
                $tpl       = $expenseTemplates[array_rand($expenseTemplates)];
                $expAmount = round(rand($tpl['min'], $tpl['max']) / 5000) * 5000; // Kelipatan 5.000
                $expTime   = $currentDate->copy()->setTime(rand(8, 17), rand(0, 59), 0);

                $dailyCashExpenses += $expAmount;

                DB::table('expenses')->insert([
                    'tenant_id'   => $tenant->id,
                    'shift_id'    => $shiftId,
                    'user_id'     => $cashier->id,
                    'amount'      => $expAmount,
                    'category'    => $tpl['category'],
                    'description' => $tpl['desc'],
                    'created_at'  => $expTime,
                    'updated_at'  => $expTime,
                ]);
            }

            // 4. Update rekap closing shift agar halaman Audit Shift Laci juga terisi rapi
            $expectedCash = max(0, $startingCash + $dailyCashSales - $dailyCashExpenses);
            DB::table('shifts')->where('id', $shiftId)->update([
                'expected_ending_cash' => $expectedCash,
                'actual_ending_cash'   => $expectedCash,
                'difference'           => 0,
                'difference_status'    => 'balanced',
            ]);

            $currentDate->addDay();
        }

        $this->command->info('Data dummy transaksi 1 Okt 2026 - 2 Des 2026 berhasil dibuat!');
    }
}