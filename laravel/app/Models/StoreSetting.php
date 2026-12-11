<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class StoreSetting extends Model
{
    use HasFactory;

    protected $fillable = [
        'tenant_id',
        'is_dine_in_enabled',
        'dine_in_fee_type',
        'dine_in_fee_value',
        'is_takeaway_enabled',
        'takeaway_fee_type',
        'takeaway_fee_value',
        'is_online_integration_enabled', // Added
        'online_channels',
        'show_product_images',
        'is_custom_price_enabled' => 'boolean',
        'paper_size',
        'is_receipt_enabled',
        'is_kitchen_receipt_enabled',          // Added
    ];

    protected $casts = [
        'is_dine_in_enabled'             => 'boolean',
        'is_takeaway_enabled'            => 'boolean',
        'is_online_integration_enabled'  => 'boolean',    // Added
        'online_channels'                => 'array',      // CRITICAL: Wajib 'array' agar tersimpan otomatis sebagai JSON di DB
        'dine_in_fee_value'              => 'decimal:2',
        'takeaway_fee_value'             => 'decimal:2',
        'show_product_images'             => 'boolean',
        'is_receipt_enabled'            => 'boolean',
        'is_kitchen_receipt_enabled'    => 'boolean',
    ];

    public function tenant(): BelongsTo
    {
        return $this->belongsTo(Tenant::class);
    }
}