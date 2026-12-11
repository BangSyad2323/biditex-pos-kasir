<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Hash;
use Illuminate\Validation\ValidationException;
use App\Models\User;
use App\Models\Shift;
use App\Models\Order;
use App\Models\Expense;

class AuthController extends Controller
{
    /**
     * Helper internal untuk menghitung kalkulasi live laci shift aktif
     */
    private function attachShiftLiveMetrics(?Shift $shift): ?Shift
    {
        if (! $shift) {
            return null;
        }

        $cashSales     = (float) Order::where('shift_id', $shift->id)->where('payment_method', 'cash')->sum('total_amount');
        $qrisSales     = (float) Order::where('shift_id', $shift->id)->where('payment_method', 'qris')->sum('total_amount');
        $totalSales    = (float) Order::where('shift_id', $shift->id)->sum('total_amount');
        $orderCount    = (int)   Order::where('shift_id', $shift->id)->count();
        $shiftExpenses = (float) Expense::where('shift_id', $shift->id)->where('type', 'out')->sum('amount');

        $shift->current_cash_sales      = $cashSales;
        $shift->current_qris_sales      = $qrisSales;
        $shift->current_total_sales     = $totalSales;
        $shift->current_orders_count    = $orderCount;
        $shift->current_shift_expenses  = $shiftExpenses;
        $shift->expected_cash_in_drawer = (float) $shift->starting_cash + $cashSales - $shiftExpenses;

        return $shift;
    }

    /**
     * Single Login Entry Point for Owner and Cashier.
     */
    public function login(Request $request)
    {
        $request->validate([
            'email'    => 'required|email',
            'password' => 'required|string',
        ]);

        $user = User::where('email', $request->email)->first();

        if (! $user || ! Hash::check($request->password, $user->password)) {
            throw ValidationException::withMessages([
                'email' => ['Kredensial email atau password tidak sesuai.'],
            ]);
        }

        if ($user->status !== 'active') {
            return response()->json([
                'message' => 'Akun dinonaktifkan oleh Owner. Silakan hubungi manajemen.',
            ], 403);
        }

        // Revoke older tokens for clean session (optional)
        // $user->tokens()->delete();

        // Create Sanctum Token with role ability
        $token = $user->createToken('kasirku_token', [$user->role])->plainTextToken;

        // Check active cashier shift with live calculations
        $activeShift = $this->attachShiftLiveMetrics(
            Shift::where('user_id', $user->id)
                ->where('status', 'open')
                ->first()
        );

        return response()->json([
            'message'      => 'Login berhasil',
            'token'        => $token,
            'user'         => [
                'id'     => $user->id,
                'name'   => $user->name,
                'email'  => $user->email,
                'role'   => $user->role,
                'status' => $user->status,
            ],
            'tenant'       => $user->tenant,
            'settings'     => $user->tenant?->setting,
            'active_shift' => $activeShift,
        ]);
    }

    /**
     * Get Current Authenticated User & Context
     */
    public function user(Request $request)
    {
        $user = $request->user();

        $activeShift = $this->attachShiftLiveMetrics(
            Shift::where('user_id', $user->id)
                ->where('status', 'open')
                ->first()
        );

        return response()->json([
            'user'         => $user,
            'tenant'       => $user->tenant,
            'settings'     => $user->tenant?->setting,
            'active_shift' => $activeShift,
        ]);
    }

    /**
     * Logout & Revoke Sanctum Token
     */
    public function logout(Request $request)
    {
        $request->user()->currentAccessToken()->delete();

        return response()->json([
            'message' => 'Logout berhasil. Token Sanctum dicabut.',
        ]);
    }

    /**
     * Change Authenticated User Password
     */
    public function changePassword(Request $request)
    {
        $request->validate([
            'current_password' => 'required|string',
            'new_password'     => 'required|string|min:6|confirmed|different:current_password',
        ], [
            'current_password.required' => 'Password lama wajib diisi.',
            'new_password.required'     => 'Password baru wajib diisi.',
            'new_password.min'          => 'Password baru minimal 6 karakter.',
            'new_password.confirmed'    => 'Konfirmasi password baru tidak cocok.',
            'new_password.different'    => 'Password baru tidak boleh sama dengan password lama.',
        ]);

        $user = $request->user();

        if (! Hash::check($request->current_password, $user->password)) {
            throw ValidationException::withMessages([
                'current_password' => ['Password lama yang Anda masukkan salah.'],
            ]);
        }

        $user->update([
            'password' => Hash::make($request->new_password),
        ]);

        return response()->json([
            'message' => 'Password berhasil diperbarui.',
        ]);
    }
}