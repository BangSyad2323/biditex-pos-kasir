<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Models\Order;
use App\Models\OrderItem;
use App\Models\Expense;

class ReportController extends Controller
{
    /**
     * Dashboard financial analytics & real cash balance report (Owner only)
     */
    public function dashboard(Request $request)
    {
        $user      = $request->user();
        $tenantId  = $user->tenant_id;
        $settings  = $user->tenant?->setting;
        $startDate = $request->input('start_date');
        $endDate   = $request->input('end_date');

        // Query Base Order
        $baseQuery = Order::where('tenant_id', $tenantId);

        // Query Base Expense (Mutasi Kas: Pengeluaran & Suntik Modal)
        $expenseQuery = Expense::where('tenant_id', $tenantId);

        // Apply date filtering
        if ($startDate && $startDate !== 'all') {
            $baseQuery->whereDate('created_at', '>=', $startDate);
            $expenseQuery->whereDate('created_at', '>=', $startDate);
        }
        if ($endDate && $endDate !== 'all') {
            $baseQuery->whereDate('created_at', '<=', $endDate);
            $expenseQuery->whereDate('created_at', '<=', $endDate);
        }

        $orders = (clone $baseQuery)->get();

        // 1. Omzet Penjualan Murni (Hanya yang bernilai uang masuk: total_amount > 0)
        $payingOrders     = $orders->where('total_amount', '>', 0);
        $salesRevenue     = (float) $payingOrders->sum('subtotal');
        $serviceCharges   = (float) $payingOrders->sum('service_fee') + (float) $payingOrders->sum('packaging_fee');
        $totalGrossIncome = (float) $orders->sum('total_amount');

        // Total estimasi kotor OFD dari input kasir pada periode terpilih (untuk audit)
        $ofdGrossTotal    = (float) $orders->sum('ofd_gross_amount');

        // 2. Suntik Modal / Tambah Dana (type = 'in')
        $totalCapitalInjection = (float) (clone $expenseQuery)->where('type', 'in')->sum('amount');

        // 3. Total Pengeluaran / Kas Keluar (type = 'out')
        $totalExpenses = (float) (clone $expenseQuery)->where('type', 'out')->sum('amount');

        $periodNetCash = ($totalGrossIncome + $totalCapitalInjection) - $totalExpenses;

        // 4B. Saldo Kas Riil Keseluruhan (TIDAK terpengaruh filter tanggal)
        $allTimeGrossIncome      = (float) Order::where('tenant_id', $tenantId)->sum('total_amount');
        $allTimeCapitalInjection = (float) Expense::where('tenant_id', $tenantId)->where('type', 'in')->sum('amount');
        $allTimeExpenses         = (float) Expense::where('tenant_id', $tenantId)->where('type', 'out')->sum('amount');

        $realCashBalance = ($allTimeGrossIncome + $allTimeCapitalInjection) - $allTimeExpenses;

        // Hitung hanya transaksi pesanan pelanggan asli (kecualikan baris jurnal rekap closing OFD-*)
        $customerOrders = $orders->filter(function ($ord) {
            return !str_starts_with((string) $ord->invoice_number, 'OFD-');
        });

        $totalOrders = $customerOrders->count();
        $payingOrdersCount = $payingOrders->count();

        // Top Selling Products (Semua order tetap dihitung porsinya, termasuk OFD)
        $topProductsQuery = OrderItem::whereHas('order', function ($q) use ($tenantId, $startDate, $endDate) {
            $q->where('tenant_id', $tenantId);
            if ($startDate && $startDate !== 'all') {
                $q->whereDate('created_at', '>=', $startDate);
            }
            if ($endDate && $endDate !== 'all') {
                $q->whereDate('created_at', '<=', $endDate);
            }
        });

        $topProducts = $topProductsQuery->select(
                'name',
                DB::raw('SUM(quantity) as quantity'),
                DB::raw('SUM(subtotal) as revenue')
            )
            ->groupBy('name')
            ->orderByDesc('quantity')
            ->limit(5)
            ->get();

        // 5. Breakdown Metode Pembayaran (Cash, QRIS, & Online Platform bersih)
        $cashTotal   = (float) (clone $baseQuery)->where('payment_method', 'cash')->sum('total_amount');
        $qrisTotal   = (float) (clone $baseQuery)->where('payment_method', 'qris')->sum('total_amount');
        $onlineTotal = (float) (clone $baseQuery)->where(function ($q) {
            $q->where('payment_method', 'online_platform')
              ->orWhere('order_type', 'online');
        })->sum('total_amount');

        // 6. Breakdown Distribusi Pesanan (Dine-In, Takeaway, Online kasir)
        $dineInCount   = (clone $baseQuery)->where('order_type', 'dine_in')->count();
        $takeawayCount = (clone $baseQuery)->where('order_type', 'takeaway')->count();
        // Hitung order online dari kasir (yang punya ofd_gross_amount > 0)
        $onlineCount   = (clone $baseQuery)->where('order_type', 'online')->where('ofd_gross_amount', '>', 0)->count();

        // 7. Pengecekan Peringatan OFD HARI INI (Apakah ada order online kasir yang belum diinput pendapatan bersihnya?)
        

         // 7. Pengecekan Peringatan & Sisa OFD HARI INI per Channel
       // 7. Pengecekan Peringatan & Sisa OFD HARI INI per Channel (Mendukung input bertahap/susulan)
        $today = Carbon::today();
        $todayOnlineOrders = Order::where('tenant_id', $tenantId)
            ->whereDate('created_at', $today)
            ->where('order_type', 'online')
            ->get();

        // Kelompokkan order kasir hari ini berdasarkan channel
        $posByChannel = $todayOnlineOrders
            ->where('ofd_gross_amount', '>', 0)
            ->groupBy(fn($o) => trim((string) ($o->online_channel ?: 'Online')));

        // Kelompokkan rekap closing owner hari ini berdasarkan channel
        $ownerByChannel = $todayOnlineOrders
            ->where('total_amount', '>', 0)
            ->groupBy(fn($o) => trim((string) ($o->online_channel ?: 'Online')));

        $unreconciledChannels = [];
        $unreconciledCount    = 0;
        $unreconciledGross    = 0;

        foreach ($posByChannel as $channelName => $posOrders) {
            $ownerClosings = $ownerByChannel->get($channelName);

            // Ambil waktu rekap closing terakhir untuk channel ini hari ini (jika pernah diinput)
            $lastClosingAt = $ownerClosings?->max('created_at');

            // Ambil hanya order kasir yang masuk SETELAH closing terakhir
            $pendingPosOrders = $lastClosingAt
                ? $posOrders->filter(fn($o) => $o->created_at > $lastClosingAt)
                : $posOrders;

            if ($pendingPosOrders->isNotEmpty()) {
                $chCount = $pendingPosOrders->count();
                $chGross = (float) $pendingPosOrders->sum('ofd_gross_amount');

                $unreconciledChannels[] = [
                    'channel' => $channelName,
                    'count'   => $chCount,
                    'gross'   => $chGross,
                ];

                $unreconciledCount += $chCount;
                $unreconciledGross += $chGross;
            }
        }

        $todayPosOnlineCount = $todayOnlineOrders->where('ofd_gross_amount', '>', 0)->count();
        $todayPosOnlineGross = (float) $todayOnlineOrders->where('ofd_gross_amount', '>', 0)->sum('ofd_gross_amount');
        $todayOwnerOfdNet    = (float) $todayOnlineOrders->where('total_amount', '>', 0)->sum('total_amount');

        $isOfdEnabled       = (bool) ($settings?->is_online_integration_enabled ?? false);
        $hasUnreconciledOfd = $isOfdEnabled && count($unreconciledChannels) > 0;

        // Paginated orders list
        $perPage         = (int) $request->input('per_page', 10);
        $paginatedOrders = (clone $baseQuery)->with('items')->orderBy('created_at', 'desc')->paginate($perPage);

        return response()->json([
            'summary' => [
                'sales_revenue'           => $salesRevenue,
                'service_charges'         => $serviceCharges,
                'total_gross_income'      => $totalGrossIncome,
                'ofd_gross_total'         => $ofdGrossTotal,
                'total_capital_injection' => $totalCapitalInjection,
                'total_expenses'          => $totalExpenses,
                'period_net_cash'         => $periodNetCash,
                'real_cash_balance'       => $realCashBalance,
                'net_profit'              => $realCashBalance,
                'profit_margin'           => $totalGrossIncome > 0 ? round(($realCashBalance / $totalGrossIncome) * 100) : 0,
                'total_orders'            => $totalOrders,
                'average_order_value'     => $payingOrdersCount > 0 ? round($totalGrossIncome / $payingOrdersCount) : 0,
                'start_date'              => $startDate,
                'end_date'                => $endDate,
            ],
            'ofd_reconciliation' => [
                'is_ofd_enabled'        => $isOfdEnabled,
                'has_unreconciled_ofd'  => $hasUnreconciledOfd,
                'today_pos_count'       => $todayPosOnlineCount,
                'today_pos_gross'       => $todayPosOnlineGross,
                'today_owner_net'       => $todayOwnerOfdNet,
                'unreconciled_count'    => $unreconciledCount,
                'unreconciled_gross'    => $unreconciledGross,
                'unreconciled_channels' => $unreconciledChannels,
            ],
            'top_products' => $topProducts,
            'payment_breakdown' => [
                'cash'   => $cashTotal,
                'qris'   => $qrisTotal,
                'online' => $onlineTotal,
            ],
            'order_type_breakdown' => [
                'dine_in'  => $dineInCount,
                'takeaway' => $takeawayCount,
                'online'   => $onlineCount,
            ],
            'recent_orders' => $paginatedOrders->items(),
            'pagination' => [
                'current_page' => $paginatedOrders->currentPage(),
                'last_page'    => $paginatedOrders->lastPage(),
                'per_page'     => $paginatedOrders->perPage(),
                'total'        => $paginatedOrders->total(),
                'from'         => $paginatedOrders->firstItem(),
                'to'           => $paginatedOrders->lastItem(),
            ],
        ]);
    }

    /**
     * Input manual pendapatan bersih OFD akhir hari oleh Owner
     */
    public function storeOfdIncome(Request $request)
    {
        $request->validate([
            'online_channel' => 'required|string|max:50',
            'amount'         => 'required|numeric|min:1',
            'order_count'    => 'nullable|integer|min:1',
            'notes'          => 'nullable|string|max:255',
        ]);

        $user = $request->user();

        if ($user->role !== 'owner') {
            return response()->json([
                'message' => 'Hanya Owner yang dapat menginput rekap pendapatan OFD.',
            ], 403);
        }

        $countNote = $request->order_count ? " ({$request->order_count} pesanan)" : "";
        $extraNote = $request->notes ? " - {$request->notes}" : "";

    

        $order = Order::create([
            'tenant_id'        => $user->tenant_id,
            'user_id'          => $user->id,
            'cashier_name'     => 'Owner (' . $user->name . ')',
            'shift_id'         => null,
            'invoice_number'   => 'OFD-' . now()->format('Ymd-His'),
            'queue_number'     => 0,
            'order_type'       => 'online',
            'online_channel'   => $request->online_channel,
            'customer_name'    => "Rekap Closing {$request->online_channel}{$countNote}",
            'payment_method'   => 'online_platform',
            'subtotal'         => $request->amount,
            'total_cost_price' => 0,
            'service_fee'      => 0,
            'packaging_fee'    => 0,
            'total_amount'     => $request->amount,
            'ofd_gross_amount' => 0,
            'gross_profit'     => $request->amount,
            'cash_amount'      => $request->amount,
            'change_amount'    => 0,
            'notes'            => trim("Rekap closing harian {$request->online_channel}{$countNote}{$extraNote}"),
        ]);

        return response()->json([
            'message' => 'Pendapatan bersih OFD berhasil dicatat.',
            'order'   => $order,
        ], 201);
    }

    public function salesChart(Request $request)
    {
        $tenantId  = $request->user()->tenant_id;
        $period    = $request->input('period', 'daily');
        $startDate = $request->input('start_date');
        $endDate   = $request->input('end_date');

        $query = Order::where('tenant_id', $tenantId);

        if ($startDate) {
            $query->whereDate('created_at', '>=', $startDate);
        }
        if ($endDate) {
            $query->whereDate('created_at', '<=', $endDate);
        }

        switch ($period) {
            case 'monthly':
                $groupExpr = "DATE_FORMAT(created_at, '%Y-%m')";
                break;
            case 'yearly':
                $groupExpr = "YEAR(created_at)";
                break;
            case 'custom':
            case 'daily':
            default:
                $groupExpr = "DATE(created_at)";
                break;
        }

        $data = $query->selectRaw("$groupExpr as label")
              ->selectRaw('SUM(total_amount) as total')
              ->selectRaw("SUM(CASE WHEN invoice_number NOT LIKE 'OFD-%' THEN 1 ELSE 0 END) as count")
              ->groupBy('label')
              ->orderBy('label', 'ASC')
              ->get()
              ->map(function ($item) {
                  return [
                      'label' => $item->label,
                      'total' => (float) $item->total,
                      'count' => (int) $item->count,
                  ];
              })
              ->toArray();

        return response()->json(['data' => $data]);
    }
}