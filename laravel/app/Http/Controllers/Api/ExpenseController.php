<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use App\Models\Expense;
use App\Models\Shift;

class ExpenseController extends Controller
{
    /**
     * Ambil daftar mutasi kas (Pengeluaran & Suntik Modal) per tenant dalam satu tabel
     */
    public function index(Request $request)
    {
        $tenantId = $request->user()->tenant_id;

        $query = Expense::where('tenant_id', $tenantId)
            ->with(['user' => function ($query) {
                $query->select('id', 'name');
            }]);

        // Opsional: filter berdasarkan periode tanggal jika dikirim frontend
        if ($request->filled('start_date') && $request->start_date !== 'all') {
            $query->whereDate('created_at', '>=', $request->start_date);
        }
        if ($request->filled('end_date') && $request->end_date !== 'all') {
            $query->whereDate('created_at', '<=', $request->end_date);
        }

        // Opsional: filter berdasarkan tipe ('in' / 'out') jika dibutuhkan
        if ($request->filled('type') && in_array($request->type, ['in', 'out'])) {
            $query->where('type', $request->type);
        }

        $perPage = (int) $request->input('per_page', 15);
        $expenses = $query->orderBy('created_at', 'desc')->paginate($perPage);

        return response()->json($expenses);
    }

    /**
     * Simpan mutasi kas baru: 'out' (Pengeluaran) atau 'in' (Suntik Modal)
     */
    public function store(Request $request)
    {
        $request->validate([
            'type'        => 'nullable|in:in,out', // Default 'out' jika tidak dikirim (aman untuk PosScreen)
            'amount'      => 'required|numeric|min:1',
            'category'    => 'required|string|max:50',
            'description' => 'nullable|string',
        ]);

        $user = $request->user();
        $type = $request->input('type', 'out');

        // Keamanan ekstra: hanya Owner yang boleh mencatat Suntik Modal ('in')
        if ($type === 'in' && $user->role !== 'owner') {
            return response()->json([
                'message' => 'Hanya Owner yang dapat menambahkan suntik modal.',
            ], 403);
        }

        // Cari shift aktif user jika ada (untuk pencatatan laci kasir)
        $activeShift = Shift::where('tenant_id', $user->tenant_id)
            ->where('user_id', $user->id)
            ->where('status', 'open')
            ->first();

        $expense = Expense::create([
            'tenant_id'   => $user->tenant_id,
            'type'        => $type,
            'shift_id'    => $activeShift ? $activeShift->id : null,
            'user_id'     => $user->id,
            'amount'      => $request->amount,
            'category'    => $request->category,
            'description' => $request->description,
        ]);

        $message = $type === 'in'
            ? 'Suntik modal berhasil ditambahkan ke saldo kas.'
            : 'Pengeluaran berhasil dicatat.';

        return response()->json([
            'message' => $message,
            'data'    => $expense->load('user:id,name'),
        ], 201);
    }

    /**
     * Hapus data mutasi kas / pengeluaran (Khusus Owner)
     */
    public function destroy(Request $request, $id)
    {
        if ($request->user()->role !== 'owner') {
            return response()->json([
                'message' => 'Anda tidak memiliki akses untuk menghapus data kas ini.',
            ], 403);
        }

        $expense = Expense::where('tenant_id', $request->user()->tenant_id)->findOrFail($id);
        $expense->delete();

        return response()->json([
            'message' => 'Data catatan kas berhasil dihapus.',
        ]);
    }
}