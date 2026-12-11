import React, { useState, useEffect } from "react";
import api from "../../services/api";
import { useAuth } from "../../context/AuthContext";
import {
  Store,
  Settings,
  Save,
  Utensils,
  Package,
  Receipt,
  Globe,
  Plus,
  Trash2,
  Tag,
  Image,
  QrCode,
  Upload,
  X,
  Lock,
  Eye,
  EyeOff,
  Printer,
} from "lucide-react";

export default function StoreSettings() {
  const { tenant, settings, refreshContext } = useAuth();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState(null);

  const [qrisFile, setQrisFile] = useState(null);
  const [qrisPreview, setQrisPreview] = useState(null);
  const [removeQris, setRemoveQris] = useState(false);

  const defaultChannels = [
    { key: "shopeefood", label: "ShopeeFood", is_active: true },
    { key: "gofood", label: "GoFood", is_active: true },
    { key: "grabfood", label: "GrabFood", is_active: true },
    { key: "maxim", label: "Maxim Foods", is_active: false },
  ];

  const [form, setForm] = useState({
    restaurant_name: "",
    branch: "",
    phone: "",
    address: "",
    receipt_footer: "",
    paper_size: "58mm",
    is_dine_in_enabled: true,
    dine_in_fee_type: "percent",
    dine_in_fee_value: 0,
    is_takeaway_enabled: true,
    takeaway_fee_type: "flat",
    takeaway_fee_value: 2000,
    is_online_integration_enabled: false,
    online_channels: defaultChannels,
    is_custom_price_enabled: false,
    show_product_images: true,
    is_receipt_enabled: true,
    is_kitchen_receipt_enabled: true,
  });

  const [pwForm, setPwForm] = useState({
    current_password: "",
    new_password: "",
    new_password_confirmation: "",
  });
  const [showPw, setShowPw] = useState({
    current: false,
    new: false,
    confirm: false,
  });
  const [pwLoading, setPwLoading] = useState(false);
  const [pwMessage, setPwMessage] = useState(null);

  const [customChannelName, setCustomChannelName] = useState("");

  useEffect(() => {
    if (tenant && settings) {
      setForm({
        restaurant_name: tenant.name || "",
        branch: tenant.branch || "",
        phone: tenant.phone || "",
        address: tenant.address || "",
        receipt_footer: tenant.receipt_footer || "",
        paper_size: settings.paper_size || "58mm",
        is_dine_in_enabled: settings.is_dine_in_enabled ?? true,
        dine_in_fee_type: settings.dine_in_fee_type || "percent",
        dine_in_fee_value: settings.dine_in_fee_value ?? 0,
        is_takeaway_enabled: settings.is_takeaway_enabled ?? true,
        takeaway_fee_type: settings.takeaway_fee_type || "flat",
        takeaway_fee_value: settings.takeaway_fee_value ?? 2000,
        is_online_integration_enabled:
          settings.is_online_integration_enabled !== undefined &&
          settings.is_online_integration_enabled !== null
            ? Boolean(settings.is_online_integration_enabled)
            : false,
        online_channels:
          settings.online_channels && settings.online_channels.length > 0
            ? settings.online_channels
            : defaultChannels,
        is_custom_price_enabled:
          settings.is_custom_price_enabled !== undefined &&
          settings.is_custom_price_enabled !== null
            ? Boolean(settings.is_custom_price_enabled)
            : false,
        show_product_images:
          settings.show_product_images !== undefined &&
          settings.show_product_images !== null
            ? Boolean(settings.show_product_images)
            : true,
        is_receipt_enabled:
          settings.is_receipt_enabled !== undefined &&
          settings.is_receipt_enabled !== null
            ? Boolean(settings.is_receipt_enabled)
            : true,
        is_kitchen_receipt_enabled:
          settings.is_kitchen_receipt_enabled !== undefined &&
          settings.is_kitchen_receipt_enabled !== null
            ? Boolean(settings.is_kitchen_receipt_enabled)
            : true,
      });
      setQrisPreview(tenant.qris_url || settings.qris_url || null);
      setQrisFile(null);
      setRemoveQris(false);
    }
  }, [tenant, settings]);

  const handleChannelToggle = (key) => {
    setForm((prev) => ({
      ...prev,
      online_channels: prev.online_channels.map((ch) =>
        ch.key === key ? { ...ch, is_active: !ch.is_active } : ch,
      ),
    }));
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    setPwMessage(null);

    if (pwForm.new_password !== pwForm.new_password_confirmation) {
      setPwMessage({
        type: "error",
        text: "Konfirmasi password baru tidak cocok.",
      });
      return;
    }

    try {
      setPwLoading(true);
      const res = await api.put("/auth/change-password", pwForm);
      setPwMessage({
        type: "success",
        text: res.data?.message || "Password berhasil diperbarui!",
      });
      setPwForm({
        current_password: "",
        new_password: "",
        new_password_confirmation: "",
      });
    } catch (err) {
      const firstValidationError = err.response?.data?.errors
        ? Object.values(err.response.data.errors).flat()[0]
        : null;
      setPwMessage({
        type: "error",
        text:
          firstValidationError ||
          err.response?.data?.message ||
          "Gagal memperbarui password.",
      });
    } finally {
      setPwLoading(false);
    }
  };
  const handleAddCustomChannel = (e) => {
    e.preventDefault();
    if (!customChannelName.trim()) return;
    const newKey = `custom_${Date.now()}`;
    const newChannel = {
      key: newKey,
      label: customChannelName.trim(),
      is_active: true,
    };
    setForm((prev) => ({
      ...prev,
      online_channels: [...prev.online_channels, newChannel],
    }));
    setCustomChannelName("");
  };

  const handleDeleteCustomChannel = (key) => {
    setForm((prev) => ({
      ...prev,
      online_channels: prev.online_channels.filter((ch) => ch.key !== key),
    }));
  };

  const handleQrisChange = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validasi tipe file & ukuran maksimal 2MB
    if (!file.type.startsWith("image/")) {
      setMessage({
        type: "error",
        text: "File QRIS harus berupa gambar (JPG, PNG, atau WEBP).",
      });
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setMessage({
        type: "error",
        text: "Ukuran gambar QRIS maksimal 2 MB.",
      });
      return;
    }

    setQrisFile(file);
    setQrisPreview(URL.createObjectURL(file));
    setRemoveQris(false);
    setMessage(null);
  };

  const handleRemoveQris = () => {
    setQrisFile(null);
    setQrisPreview(null);
    setRemoveQris(true);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    try {
      setLoading(true);

      const formData = new FormData();
      // Trik wajib Laravel agar bisa membaca file upload pada route PUT
      formData.append("_method", "PUT");

      // 1. Data Profil Toko
      formData.append("restaurant_name", form.restaurant_name);
      formData.append("branch", form.branch || "");
      formData.append("phone", form.phone || "");
      formData.append("address", form.address || "");
      formData.append("receipt_footer", form.receipt_footer || "");
      formData.append("paper_size", form.paper_size || "58mm");

      // 2. Pengaturan Operasional (Boolean dikirim sebagai "1" atau "0" agar lolos validasi boolean Laravel)
      formData.append(
        "is_receipt_enabled",
        form.is_receipt_enabled ? "1" : "0",
      );
      formData.append(
        "is_kitchen_receipt_enabled",
        form.is_receipt_enabled && form.is_kitchen_receipt_enabled ? "1" : "0",
      );
      formData.append(
        "is_dine_in_enabled",
        form.is_dine_in_enabled ? "1" : "0",
      );
      formData.append("dine_in_fee_type", form.dine_in_fee_type);
      formData.append("dine_in_fee_value", form.dine_in_fee_value);

      formData.append(
        "is_takeaway_enabled",
        form.is_takeaway_enabled ? "1" : "0",
      );
      formData.append("takeaway_fee_type", form.takeaway_fee_type);
      formData.append("takeaway_fee_value", form.takeaway_fee_value);

      formData.append(
        "is_online_integration_enabled",
        form.is_online_integration_enabled ? "1" : "0",
      );
      formData.append(
        "is_custom_price_enabled",
        form.is_custom_price_enabled ? "1" : "0",
      );
      formData.append(
        "show_product_images",
        form.show_product_images ? "1" : "0",
      );

      // 3. Array Online Channels dikirim dalam format array FormData
      form.online_channels.forEach((ch, index) => {
        formData.append(`online_channels[${index}][key]`, ch.key);
        formData.append(`online_channels[${index}][label]`, ch.label);
        formData.append(
          `online_channels[${index}][is_active]`,
          ch.is_active ? "1" : "0",
        );
      });

      // 4. File Gambar QRIS & Flag Hapus QRIS
      if (qrisFile) {
        formData.append("qris_image", qrisFile);
      }
      if (removeQris) {
        formData.append("remove_qris", "1");
      }

      // Kirim via POST dengan _method=PUT
      await api.post("/settings", formData, {
        headers: {
          "Content-Type": "multipart/form-data",
        },
      });

      await refreshContext();
      setMessage({
        type: "success",
        text: "Profil dan pengaturan operasional toko berhasil diperbarui!",
      });
    } catch (err) {
      console.error(err);
      setMessage({
        type: "error",
        text: err.response?.data?.message || "Gagal memperbarui pengaturan.",
      });
    } finally {
      setLoading(false);
    }
  };
  return (
    <div className="space-y-6 max-w-4xl mx-auto">
      {message && (
        <div
          className={`p-4 rounded-xl flex items-center justify-between text-sm ${
            message.type === "success"
              ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
              : "bg-rose-50 border border-rose-200 text-rose-800"
          }`}
        >
          <span>{message.text}</span>
          <button
            onClick={() => setMessage(null)}
            className="cursor-pointer text-slate-400 hover:text-slate-700"
          >
            ×
          </button>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* 1. Profil Restoran & Footer Struk */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-600 flex items-center justify-center">
              <Store className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Kelola Profil Restoran & Struk
              </h3>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Restoran / Toko
              </label>
              <input
                type="text"
                required
                value={form.restaurant_name}
                onChange={(e) =>
                  setForm({ ...form, restaurant_name: e.target.value })
                }
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nama Cabang
              </label>
              <input
                type="text"
                value={form.branch}
                onChange={(e) => setForm({ ...form, branch: e.target.value })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Nomor Telepon / WhatsApp
              </label>
              <input
                type="text"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                Alamat Lengkap
              </label>
              <input
                type="text"
                value={form.address}
                onChange={(e) => setForm({ ...form, address: e.target.value })}
                className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <Receipt className="w-3.5 h-3.5 text-slate-400" />
              <span>Footer Struk Pelanggan (Pesan Penutup)</span>
            </label>
            <textarea
              rows={2}
              value={form.receipt_footer}
              onChange={(e) =>
                setForm({ ...form, receipt_footer: e.target.value })
              }
              placeholder="Contoh: Terima kasih atas kunjungan Anda! Selamat menikmati hidangan kami."
              className="w-full px-3.5 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500"
            />
          </div>

         

          {/* Upload Foto QRIS Toko */}
          <div className="pt-2 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1.5">
              <QrCode className="w-3.5 h-3.5 text-amber-600" />
              <span>Kode QRIS Pembayaran Toko (Opsional)</span>
            </label>
            <p className="text-[11px] text-slate-500 mb-3">
              Gambar QRIS ini akan ditampilkan di layar kasir saat pelanggan
              memilih metode bayar QRIS.
            </p>

            {qrisPreview ? (
              <div className="flex flex-col sm:flex-row items-start sm:items-center gap-4 p-3.5 bg-slate-50 border border-slate-200 rounded-xl">
                <div className="relative w-32 h-32 bg-white rounded-lg border border-slate-200 p-1.5 shrink-0 shadow-2xs">
                  <img
                    src={qrisPreview}
                    alt="Preview QRIS Toko"
                    className="w-full h-full object-contain rounded"
                  />
                </div>

                <div className="space-y-2">
                  <p className="text-xs font-semibold text-slate-800">
                    {qrisFile ? qrisFile.name : "QRIS Toko Terpasang"}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    Pastikan kode QR terlihat jelas dan tidak terpotong agar
                    mudah dipindai pembeli.
                  </p>
                  <div className="flex items-center gap-2 pt-1">
                    <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-slate-200 hover:border-amber-500 text-xs font-semibold text-slate-700 cursor-pointer transition-colors">
                      <Upload className="w-3.5 h-3.5 text-amber-600" />
                      <span>Ganti Gambar</span>
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        onChange={handleQrisChange}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="button"
                      onClick={handleRemoveQris}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-xs font-semibold text-rose-600 cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <label className="flex flex-col items-center justify-center w-full h-32 border-2 border-dashed border-slate-300 hover:border-amber-500 rounded-xl bg-slate-50 hover:bg-amber-50/40 cursor-pointer transition-all">
                <div className="flex flex-col items-center justify-center text-center px-4">
                  <div className="w-9 h-9 rounded-full bg-amber-100 text-amber-600 flex items-center justify-center mb-2">
                    <Upload className="w-4 h-4" />
                  </div>
                  <p className="text-xs font-semibold text-slate-700">
                    Klik untuk pilih foto QRIS toko
                  </p>
                  <p className="text-[11px] text-slate-400 mt-0.5">
                    Format JPG, PNG, atau WEBP (Maks. 2 MB)
                  </p>
                </div>
                <input
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleQrisChange}
                  className="hidden"
                />
              </label>
            )}
          </div>
        </div>

        {/* 2. Pengaturan Operasional Layanan POS */}
        <div className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-5">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <div className="w-8 h-8 rounded-xl bg-orange-50 text-orange-600 flex items-center justify-center">
              <Settings className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-slate-900">
                Pengaturan Operasional Layanan POS
              </h3>
            </div>
          </div>

          {/* Dine-In Settings */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Utensils className="w-4 h-4 text-amber-600" />
                <div>
                  <span className="text-xs font-bold text-slate-900">
                    Layanan Makan di Tempat (Dine-In)
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Aktifkan opsi dine-in dan atur service fee
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_dine_in_enabled}
                  onChange={(e) =>
                    setForm({ ...form, is_dine_in_enabled: e.target.checked })
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
              </label>
            </div>

            {form.is_dine_in_enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Tipe Biaya Layanan
                  </label>
                  <select
                    value={form.dine_in_fee_type}
                    onChange={(e) =>
                      setForm({ ...form, dine_in_fee_type: e.target.value })
                    }
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                  >
                    <option value="percent">
                      Persentase (%) dari Subtotal
                    </option>
                    <option value="fixed">Nominal Tetap (Rp per Nota)</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Nilai Biaya Layanan{" "}
                    {form.dine_in_fee_type === "percent" ? "(%)" : "(Rp)"}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.dine_in_fee_value}
                    onChange={(e) =>
                      setForm({ ...form, dine_in_fee_value: e.target.value })
                    }
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* Takeaway Settings */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Package className="w-4 h-4 text-orange-600" />
                <div>
                  <span className="text-xs font-bold text-slate-900">
                    Layanan Bungkus / Bawa Pulang (Takeaway)
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Biaya kantong kemasan / box take-out
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_takeaway_enabled}
                  onChange={(e) =>
                    setForm({ ...form, is_takeaway_enabled: e.target.checked })
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-orange-500"></div>
              </label>
            </div>

            {form.is_takeaway_enabled && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-3 border-t border-slate-200">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Skema Biaya Kemasan
                  </label>
                  <select
                    value={form.takeaway_fee_type}
                    onChange={(e) =>
                      setForm({ ...form, takeaway_fee_type: e.target.value })
                    }
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-orange-500"
                  >
                    <option value="flat">Flat per Nota Transaksi</option>
                    <option value="per_item">Per Porsi / Item Pesanan</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 mb-1">
                    Nominal Biaya Kemasan (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.takeaway_fee_value}
                    onChange={(e) =>
                      setForm({ ...form, takeaway_fee_value: e.target.value })
                    }
                    className="w-full px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-orange-500"
                  />
                </div>
              </div>
            )}
          </div>

          {/* 3. Integrasi Pesanan Online (OFD) Settings */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Globe className="w-4 h-4 text-blue-600" />
                <div>
                  <span className="text-xs font-bold text-slate-900">
                    Integrasi Pesanan Online (OFD)
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Aktifkan tombol pencatatan transaksi dari platform mitra
                    delivery
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_online_integration_enabled}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      is_online_integration_enabled: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
              </label>
            </div>

            {form.is_online_integration_enabled && (
              <div className="space-y-3 pt-3 border-t border-slate-200">
                <label className="block text-[11px] font-semibold text-slate-700">
                  Daftar Channel Platform Aktif di Layar POS
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {form.online_channels.map((ch) => (
                    <div
                      key={ch.key}
                      className="flex items-center justify-between p-2.5 bg-white rounded-lg border border-slate-200"
                    >
                      <span className="text-xs font-semibold text-slate-800">
                        {ch.label}
                      </span>
                      <div className="flex items-center gap-2">
                        <label className="relative inline-flex items-center cursor-pointer">
                          <input
                            type="checkbox"
                            checked={ch.is_active}
                            onChange={() => handleChannelToggle(ch.key)}
                            className="sr-only peer"
                          />
                          <div className="w-8 h-4 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-emerald-500"></div>
                        </label>
                        {ch.key.startsWith("custom_") && (
                          <button
                            type="button"
                            onClick={() => handleDeleteCustomChannel(ch.key)}
                            className="text-slate-400 hover:text-rose-600 p-0.5 cursor-pointer"
                            title="Hapus Channel Custom"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>

                {/* Input Tambah Channel Custom */}
                <div className="pt-2">
                  <div className="flex items-center gap-2">
                    <input
                      type="text"
                      placeholder="Tambah nama platform lain (contoh: Maxim, Yummy)..."
                      value={customChannelName}
                      onChange={(e) => setCustomChannelName(e.target.value)}
                      className="flex-1 px-3 py-1.5 bg-white border border-slate-200 rounded-lg text-xs text-slate-800 focus:outline-none focus:border-blue-500"
                    />
                    <button
                      type="button"
                      onClick={handleAddCustomChannel}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold flex items-center gap-1 cursor-pointer shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      <span>Tambah</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* 4. Diskon / Custom Harga Item (Harga Miring) Settings */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Tag className="w-4 h-4 text-emerald-600 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-slate-900">
                    Diskon & Harga Khusus per Item (Harga Miring)
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Izinkan kasir menyesuaikan harga satuan item (contoh: harga
                    teman / pelanggan khusus)
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={form.is_custom_price_enabled}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      is_custom_price_enabled: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>
          </div>

          {/* 5. Tampilan Gambar Produk di Layar POS */}
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Image className="w-4 h-4 text-purple-600 shrink-0" />
                <div>
                  <span className="text-xs font-bold text-slate-900">
                    Tampilkan Foto / Gambar Produk di Kasir
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Nonaktifkan untuk tampilan kartu menu ringkas yang lebih
                    cepat & muat lebih banyak di layar HP
                  </p>
                </div>
              </div>
              <label className="relative inline-flex items-center cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={form.show_product_images}
                  onChange={(e) =>
                    setForm({
                      ...form,
                      show_product_images: e.target.checked,
                    })
                  }
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-purple-600"></div>
              </label>
            </div>
          </div>
        </div>

        {/* Pengaturan Fitur Struk & Nota Dapur */}
        <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 space-y-3.5">
          {/* Toggle Utama: Aktifkan Fitur Struk */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Printer className="w-4 h-4 text-amber-600 shrink-0" />
              <div>
                <span className="text-xs font-bold text-slate-900">
                  Aktifkan Cetak Struk Transaksi
                </span>
                <p className="text-[11px] text-slate-500">
                  Nonaktifkan jika toko tidak memakai printer / struk fisik saat
                  transaksi
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0">
              <input
                type="checkbox"
                checked={form.is_receipt_enabled}
                onChange={(e) => {
                  const checked = e.target.checked;
                  setForm({
                    ...form,
                    is_receipt_enabled: checked,
                    is_kitchen_receipt_enabled: checked
                      ? form.is_kitchen_receipt_enabled
                      : false,
                  });
                }}
                className="sr-only peer"
              />
              <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-amber-500"></div>
            </label>
          </div>

          {/* Opsi Lanjutan Struk (Muncul jika Struk ON) */}
          {form.is_receipt_enabled && (
            <div className="space-y-3.5 pt-3 border-t border-slate-200">
              {/* Sub-Toggle: Nota Dapur */}
              <div className="flex items-center justify-between gap-3 bg-white p-3 rounded-xl border border-slate-200">
                <div>
                  <span className="text-xs font-bold text-slate-800">
                    Cetak Nota Dapur (Kitchen Ticket)
                  </span>
                  <p className="text-[11px] text-slate-500">
                    Cetak tiket antrean tanpa harga untuk bagian dapur setelah
                    struk pelanggan
                  </p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer shrink-0">
                  <input
                    type="checkbox"
                    checked={form.is_kitchen_receipt_enabled}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        is_kitchen_receipt_enabled: e.target.checked,
                      })
                    }
                    className="sr-only peer"
                  />
                  <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-500"></div>
                </label>
              </div>

              {/* Ukuran Kertas Printer Thermal */}
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Ukuran Kertas Printer Thermal
                </label>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {[
                    {
                      value: "58mm",
                      title: "58 mm (Standar UMKM)",
                      desc: "Printer Bluetooth mini / portabel (32 kolom)",
                    },
                    {
                      value: "80mm",
                      title: "80 mm (Kertas Lebar)",
                      desc: "Printer kasir meja / Smartcom SM802 (48 kolom)",
                    },
                  ].map((opt) => (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() =>
                        setForm({ ...form, paper_size: opt.value })
                      }
                      className={`p-3 rounded-xl border text-left transition-all cursor-pointer ${
                        form.paper_size === opt.value
                          ? "bg-amber-50/80 border-amber-500 ring-1 ring-amber-500/30"
                          : "bg-white border-slate-200 hover:bg-slate-100"
                      }`}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-900">
                          {opt.title}
                        </span>
                        <span
                          className={`w-3.5 h-3.5 rounded-full border flex items-center justify-center ${
                            form.paper_size === opt.value
                              ? "border-amber-600 bg-amber-500"
                              : "border-slate-300 bg-white"
                          }`}
                        >
                          {form.paper_size === opt.value && (
                            <span className="w-1.5 h-1.5 rounded-full bg-white" />
                          )}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        {opt.desc}
                      </p>
                    </button>
                  ))}
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Submit Button */}
        <div className="flex items-center justify-end pt-2">
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-semibold shadow-md shadow-amber-500/20 transition-all cursor-pointer disabled:opacity-50"
          >
            <Save className="w-4 h-4" />
            <span>{loading ? "Menyimpan..." : "Simpan Perubahan"}</span>
          </button>
        </div>
      </form>
      {/* 3. Keamanan Akun & Ganti Password (Form Mandiri) */}
      <form
        onSubmit={handleChangePassword}
        className="bg-white p-6 rounded-2xl border border-slate-200 shadow-xs space-y-4"
      >
        <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
          <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-slate-900">
              Keamanan Akun & Ganti Sandi
            </h3>
            <p className="text-[11px] text-slate-500">
              Perbarui kata sandi login akun Owner Anda secara berkala
            </p>
          </div>
        </div>

        {pwMessage && (
          <div
            className={`p-3.5 rounded-xl flex items-center justify-between text-xs font-medium ${
              pwMessage.type === "success"
                ? "bg-emerald-50 border border-emerald-200 text-emerald-800"
                : "bg-rose-50 border border-rose-200 text-rose-800"
            }`}
          >
            <span>{pwMessage.text}</span>
            <button
              type="button"
              onClick={() => setPwMessage(null)}
              className="cursor-pointer text-slate-400 hover:text-slate-700"
            >
              ×
            </button>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {/* Password Lama */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password Lama
            </label>
            <div className="relative">
              <input
                type={showPw.current ? "text" : "password"}
                required
                value={pwForm.current_password}
                onChange={(e) =>
                  setPwForm({ ...pwForm, current_password: e.target.value })
                }
                placeholder="Masukkan sandi saat ini"
                className="w-full pl-3.5 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() =>
                  setShowPw({ ...showPw, current: !showPw.current })
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPw.current ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Password Baru */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Password Baru
            </label>
            <div className="relative">
              <input
                type={showPw.new ? "text" : "password"}
                required
                minLength={6}
                value={pwForm.new_password}
                onChange={(e) =>
                  setPwForm({ ...pwForm, new_password: e.target.value })
                }
                placeholder="Minimal 6 karakter"
                className="w-full pl-3.5 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() => setShowPw({ ...showPw, new: !showPw.new })}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPw.new ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>

          {/* Konfirmasi Password Baru */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-1.5">
              Ulangi Password Baru
            </label>
            <div className="relative">
              <input
                type={showPw.confirm ? "text" : "password"}
                required
                minLength={6}
                value={pwForm.new_password_confirmation}
                onChange={(e) =>
                  setPwForm({
                    ...pwForm,
                    new_password_confirmation: e.target.value,
                  })
                }
                placeholder="Ketik ulang sandi baru"
                className="w-full pl-3.5 pr-9 py-2 bg-slate-50 border border-slate-200 rounded-xl text-xs text-slate-800 focus:bg-white focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={() =>
                  setShowPw({ ...showPw, confirm: !showPw.confirm })
                }
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                {showPw.confirm ? (
                  <EyeOff className="w-3.5 h-3.5" />
                ) : (
                  <Eye className="w-3.5 h-3.5" />
                )}
              </button>
            </div>
          </div>
        </div>

        <div className="flex items-center justify-end pt-2 border-t border-slate-100">
          <button
            type="submit"
            disabled={pwLoading}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-slate-900 hover:bg-black text-white text-xs font-semibold shadow-xs transition-all cursor-pointer disabled:opacity-50"
          >
            <Lock className="w-3.5 h-3.5 text-amber-400" />
            <span>{pwLoading ? "Memperbarui..." : "Perbarui Password"}</span>
          </button>
        </div>
      </form>
    </div>
  );
}
