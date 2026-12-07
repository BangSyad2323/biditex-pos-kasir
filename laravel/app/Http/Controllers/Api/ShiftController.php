<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Carbon\Carbon;
use App\Models\Shift;
use App\Models\Order;
use App\Models\Expense;

class ShiftController extends Controller
{
    /**
     * Get active shift for current cashier/owner
     */
   public function active(Request $request)
    {
        $user = $request->user();

        $shift = Shift::where('user_id', $user->id)
            ->where('status', 'open')
            ->first();

        if (! $shift) {
            return response()->json(['active_shift' => null]);
        }

        // Live shift calculations
        $cashSales = (float) Order::where('shift_id', $shift->id)
            ->where('payment_method', 'cash')
            ->sum('total_amount');

        $totalSales = (float) Order::where('shift_id', $shift->id)
            ->sum('total_amount');

        $orderCount = Order::where('shift_id', $shift->id)->count();

        // Hitung pengeluaran kas selama shift berlangsung tanpa filter user_id (agar semua kas keluar toko ikut memotong laci)
       // Di dalam method active() dan close() pada ShiftController.php:
$shiftExpenses = (float) Expense::where('shift_id', $shift->id)
    ->where('type', 'out')
    ->sum('amount');

        $shift->current_cash_sales = $cashSales;
        $shift->current_total_sales = $totalSales;
        $shift->current_orders_count = $orderCount;
        $shift->current_shift_expenses = $shiftExpenses;
        $shift->expected_cash_in_drawer = (float) ($shift->starting_cash + $cashSales - $shiftExpenses);

        return response()->json(['active_shift' => $shift]);
    }
    /**
     * Open Shift: Input Modal Awal Laci Kasir
     */
    public function open(Request $request)
    {
        $request->validate([
            'starting_cash' => 'required|numeric|min:0',
        ]);

        $user = $request->user();

        $existing = Shift::where('user_id', $user->id)
            ->where('status', 'open')
            ->first();

        if ($existing) {
            return response()->json([
                'message' => 'Anda masih memiliki shift aktif yang belum ditutup.',
            ], 422);
        }

        $shift = Shift::create([
            'tenant_id'     => $user->tenant_id,
            'user_id'       => $user->id,
            'user_name'     => $user->name,
            'starting_cash' => $request->starting_cash,
            'started_at'    => Carbon::now(),
            'status'        => 'open',
        ]);

        return response()->json([
            'message' => 'Shift kasir berhasil dibuka. Selamat bertugas!',
            'shift'   => $shift,
        ], 201);
    }

    /**
     * Close Shift: Input uang fisik laci di akhir shift + Otomatis sesuaikan Saldo Riil
     */
    /**
     * Close Shift: Input uang fisik laci di akhir shift + Otomatis sesuaikan Saldo Riil
     */
    public function close(Request $request)
    {
        $request->validate([
            'actual_ending_cash' => 'required|numeric|min:0',
            'notes'              => 'nullable|string',
        ]);

        $user = $request->user();

        $shift = Shift::where('user_id', $user->id)
            ->where('status', 'open')
            ->first();

        if (! $shift) {
            return response()->json([
                'message' => 'Tidak ditemukan shift aktif untuk kasir ini.',
            ], 404);
        }

        return DB::transaction(function () use ($request, $user, $shift) {
            $endedAt = Carbon::now();

            $cashSales = (float) Order::where('shift_id', $shift->id)
                ->where('payment_method', 'cash')
                ->sum('total_amount');

            // Pengeluaran yang diambil dari laci selama shift buka (tanpa filter user_id)
            // Di dalam method active() dan close() pada ShiftController.php:
$shiftExpenses = (float) Expense::where('shift_id', $shift->id)
    ->where('type', 'out')
    ->sum('amount');

            $startingCash = (float) $shift->starting_cash;
            $expectedEnding = $startingCash + $cashSales - $shiftExpenses;
            $actualEnding = (float) $request->actual_ending_cash;
            $difference = $actualEnding - $expectedEnding;

            $differenceStatus = 'balanced';
            if ($difference > 0) $differenceStatus = 'surplus';
            if ($difference < 0) $differenceStatus = 'shortage';

            $shift->update([
                'ended_at'             => $endedAt,
                'expected_ending_cash' => $expectedEnding,
                'actual_ending_cash'   => $actualEnding,
                'difference'           => $difference,
                'difference_status'    => $differenceStatus,
                'notes'                => $request->notes,
                'status'               => 'closed',
            ]);

            // Otomatis sesuaikan Saldo Kas Riil di tabel expenses jika ada selisih
            if ($difference != 0) {
                $isSurplus = $difference > 0;
                $noteText = $request->notes ? " | Catatan: {$request->notes}" : "";

                Expense::create([
                    'tenant_id'   => $user->tenant_id,
                    'user_id'     => $user->id,
                    'type'        => $isSurplus ? 'in' : 'out',
                    'category'    => $isSurplus ? 'Selisih Laci Kasir (Lebih)' : 'Selisih Laci Kasir (Kurang)',
                    'amount'      => abs($difference),
                    'description' => "Penyesuaian tutup shift #{$shift->id} ({$shift->user_name}){$noteText}",
                ]);
            }

            return response()->json([
                'message' => 'Shift kasir berhasil ditutup dan saldo kas telah disesuaikan.',
                'recap'   => [
                    'shift_id'             => $shift->id,
                    'cashier_name'         => $shift->user_name,
                    'started_at'           => $shift->started_at,
                    'ended_at'             => $shift->ended_at,
                    'starting_cash'        => $startingCash,
                    'cash_sales'           => $cashSales,
                    'shift_expenses'       => $shiftExpenses,
                    'expected_ending_cash' => $expectedEnding,
                    'actual_ending_cash'   => $actualEnding,
                    'difference'           => $difference,
                    'difference_status'    => $differenceStatus,
                    'notes'                => $shift->notes,
                ],
            ]);
        });
    }

    /**
     * History Shifts (Kasir sees own, Owner sees all)
     */
    public function history(Request $request)
    {
        $user = $request->user();
        $query = Shift::where('tenant_id', $user->tenant_id);

        if (! $user->isOwner()) {
            $query->where('user_id', $user->id);
        }

        $shifts = $query->orderBy('started_at', 'desc')->paginate(20);

        return response()->json($shifts);
    }
}