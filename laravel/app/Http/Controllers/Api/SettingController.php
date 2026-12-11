<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Storage;

class SettingController extends Controller
{
    public function show(Request $request)
    {
        $tenant  = $request->user()->tenant;
        $setting = $tenant->setting;

        return response()->json([
            'tenant'   => $tenant,
            'settings' => $setting,
        ]);
    }

    public function update(Request $request)
    {
        $request->validate([
            'restaurant_name'               => 'sometimes|string|max:150',
            'branch'                        => 'nullable|string|max:100',
            'phone'                         => 'nullable|string|max:30',
            'address'                       => 'nullable|string',
            'receipt_footer'                => 'nullable|string',
            'qris_image'                    => 'nullable|image|mimes:jpeg,png,jpg,webp|max:2048',
            'remove_qris'                   => 'nullable|boolean',
            'is_dine_in_enabled'            => 'sometimes|boolean',
            'dine_in_fee_type'              => 'sometimes|in:percent,fixed',
            'dine_in_fee_value'             => 'sometimes|numeric|min:0',
            'is_takeaway_enabled'           => 'sometimes|boolean',
            'takeaway_fee_type'             => 'sometimes|in:flat,per_item',
            'takeaway_fee_value'            => 'sometimes|numeric|min:0',
            'is_online_integration_enabled' => 'sometimes|boolean',
            'online_channels'               => 'nullable|array',
            'online_channels.*.key'       => 'required|string',
            'online_channels.*.label'     => 'required|string',
            'online_channels.*.is_active' => 'required|boolean',
            'is_custom_price_enabled'       => 'sometimes|boolean',
            'show_product_images'           => 'sometimes|boolean',
            'paper_size'                    => 'sometimes|in:58mm,80mm',
            'is_receipt_enabled'            => 'nullable|boolean',
            'is_kitchen_receipt_enabled'     => 'nullable|boolean',
        ]);

        $tenant  = $request->user()->tenant;
        $setting = $tenant->setting;

        // Kelola Upload / Hapus Foto QRIS di Cloudflare R2
        $qrisUrl = $tenant->qris_url;

        if ($request->boolean('remove_qris')) {
            if ($qrisUrl) {
                $oldPath = ltrim((string) parse_url($qrisUrl, PHP_URL_PATH), '/');
                if ($oldPath !== '') {
                    Storage::disk('r2')->delete($oldPath);
                }
            }
            $qrisUrl = null;
        }

        $isReceiptEnabled = $request->has('is_receipt_enabled')
            ? filter_var($request->input('is_receipt_enabled'), FILTER_VALIDATE_BOOLEAN)
            : ($setting->is_receipt_enabled ?? true);

        $isKitchenReceiptEnabled = $isReceiptEnabled
            ? ($request->has('is_kitchen_receipt_enabled')
                ? filter_var($request->input('is_kitchen_receipt_enabled'), FILTER_VALIDATE_BOOLEAN)
                : ($setting->is_kitchen_receipt_enabled ?? true))
            : false;

        if ($request->hasFile('qris_image')) {
            if ($qrisUrl) {
                $oldPath = ltrim((string) parse_url($qrisUrl, PHP_URL_PATH), '/');
                if ($oldPath !== '') {
                    Storage::disk('r2')->delete($oldPath);
                }
            }

            /** @var \Illuminate\Filesystem\FilesystemAdapter $disk */
            $disk = Storage::disk('r2');
            $path = $request->file('qris_image')->store('qris', 'r2');

            if (!$path) {
                return response()->json([
                    'message' => 'Gagal mengunggah gambar QRIS ke Cloudflare R2.',
                ], 500);
            }

            $qrisUrl = $disk->url($path);
        }

        // Update Profil Tenant
        $tenant->update([
            'name'           => $request->input('restaurant_name', $tenant->name),
            'branch'         => $request->input('branch', $tenant->branch),
            'phone'          => $request->input('phone', $tenant->phone),
            'address'        => $request->input('address', $tenant->address),
            'receipt_footer' => $request->input('receipt_footer', $tenant->receipt_footer),
            'qris_url'       => $qrisUrl,
        ]);

        // Update Pengaturan Operasional
        $setting->is_dine_in_enabled            = $request->boolean('is_dine_in_enabled');
        $setting->dine_in_fee_type              = $request->input('dine_in_fee_type', $setting->dine_in_fee_type);
        $setting->dine_in_fee_value             = $request->input('dine_in_fee_value', $setting->dine_in_fee_value);
        $setting->is_takeaway_enabled           = $request->boolean('is_takeaway_enabled');
        $setting->takeaway_fee_type             = $request->input('takeaway_fee_type', $setting->takeaway_fee_type);
        $setting->takeaway_fee_value            = $request->input('takeaway_fee_value', $setting->takeaway_fee_value);
        $setting->is_online_integration_enabled = $request->boolean('is_online_integration_enabled');
        $setting->is_custom_price_enabled       = $request->boolean('is_custom_price_enabled');
        $setting->show_product_images           = $request->boolean('show_product_images', true);
        $setting->paper_size                    = $request->input('paper_size', $setting->paper_size ?? '58mm');
        $setting->is_receipt_enabled            = $isReceiptEnabled;
        $setting->is_kitchen_receipt_enabled    = $isKitchenReceiptEnabled;

      if ($request->has('online_channels')) {
        $setting->online_channels = collect($request->input('online_channels', []))
        ->map(function ($ch) {
            return [
                'key'       => $ch['key'] ?? '',
                'label'     => $ch['label'] ?? '',
                'is_active' => filter_var($ch['is_active'] ?? false, FILTER_VALIDATE_BOOLEAN),
            ];
        })
        ->values()
        ->all();
      }

        $setting->save();

        return response()->json([
            'message'  => 'Pengaturan toko berhasil diperbarui.',
            'tenant'   => $tenant->fresh(),
            'settings' => $setting->fresh(),
        ]);
    }
}