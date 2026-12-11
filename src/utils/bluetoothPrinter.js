// src/utils/bluetoothPrinter.js

// src/utils/bluetoothPrinter.js

const PRINTER_SERVICES = [
  "000018f0-0000-1000-8000-00805f9b34fb", // Standar BLE Thermal Printer (Smartcom, Eppos, Panda, VSC)
  "e7810a71-73ae-499d-8c15-faa9aef0c3f2", // Generic / Star BLE
  "49535343-fe7d-4ae5-8fa9-9fafd205e455", // Microchip / ISSC BLE
  "0000ff00-0000-1000-8000-00805f9b34fb", // Chinese Thermal Printer
];

const STORAGE_KEY_ID = "kasirku_bt_printer_id";
const STORAGE_KEY_NAME = "kasirku_bt_printer_name";

let cachedCharacteristic = null;
let cachedDevice = null;

// ... (biarkan konstanta ESC, GS, CMD, encodeText, wrapText, formatLine, separator, formatRp tetap sama) ...

export function isBluetoothPrinterConnected() {
  return Boolean(cachedDevice?.gatt?.connected && cachedCharacteristic);
}

export function getConnectedPrinterName() {
  return cachedDevice?.gatt?.connected ? cachedDevice.name || "Printer Thermal" : null;
}

export function getSavedPrinterName() {
  return localStorage.getItem(STORAGE_KEY_NAME) || null;
}

/**
 * Helper internal: sambungkan GATT & temukan characteristic tulis dari objek device
 */
async function setupDeviceGatt(device) {
  const server = await device.gatt.connect();
  const services = await server.getPrimaryServices();

  let writeChar = null;
  for (const service of services) {
    const chars = await service.getCharacteristics();
    for (const char of chars) {
      if (char.properties.write || char.properties.writeWithoutResponse) {
        writeChar = char;
        break;
      }
    }
    if (writeChar) break;
  }

  if (!writeChar) {
    throw new Error("Karakteristik cetak tidak ditemukan pada printer Bluetooth ini.");
  }

  cachedDevice = device;
  cachedCharacteristic = writeChar;

  // Simpan identitas printer terakhir agar mudah reconnect setelah refresh
  if (device.id) localStorage.setItem(STORAGE_KEY_ID, device.id);
  localStorage.setItem(STORAGE_KEY_NAME, device.name || "Printer Thermal");

  return { deviceName: device.name || "Printer Thermal" };
}

/**
 * Coba sambung ulang otomatis ke printer terakhir tanpa memunculkan popup (Silent Reconnect)
 */
export async function tryReconnectBluetoothPrinter() {
  if (!navigator.bluetooth) return null;

  if (cachedDevice?.gatt?.connected && cachedCharacteristic) {
    return { deviceName: cachedDevice.name || "Printer Thermal" };
  }

  // getDevices() mengembalikan daftar perangkat yang pernah diizinkan pada origin HTTPS ini
  if (typeof navigator.bluetooth.getDevices === "function") {
    try {
      const devices = await navigator.bluetooth.getDevices();
      const savedId = localStorage.getItem(STORAGE_KEY_ID);
      const savedName = localStorage.getItem(STORAGE_KEY_NAME);

      const targetDevice =
        devices.find((d) => savedId && d.id === savedId) ||
        devices.find((d) => savedName && d.name === savedName) ||
        devices[0];

      if (targetDevice) {
        return await setupDeviceGatt(targetDevice);
      }
    } catch (err) {
      // Abaikan jika printer sedang mati atau di luar jangkauan
      console.warn("Silent reconnect Bluetooth dilewati:", err);
    }
  }

  return null;
}

/**
 * Hubungkan perangkat Bluetooth:
 * - Coba reconnect senyap dulu (kecuali forceNewPicker = true)
 * - Jika belum pernah dipasangkan / gagal reconnect, buka popup pilih perangkat
 */
export async function connectBluetoothPrinter(forceNewPicker = false) {
  if (!navigator.bluetooth) {
    throw new Error(
      "Browser ini tidak mendukung Bluetooth langsung. Gunakan Google Chrome di Android atau Desktop.",
    );
  }

  if (!forceNewPicker) {
    const reconnected = await tryReconnectBluetoothPrinter();
    if (reconnected) return reconnected;
  }

  const device = await navigator.bluetooth.requestDevice({
    acceptAllDevices: true,
    optionalServices: PRINTER_SERVICES,
  });

  return await setupDeviceGatt(device);
}
async function sendRawBytes(bytes) {
  if (!cachedCharacteristic || !cachedDevice?.gatt?.connected) {
    await connectBluetoothPrinter();
  }

  const data = new Uint8Array(bytes);
  const chunkSize = 100;

  for (let i = 0; i < data.length; i += chunkSize) {
    const chunk = data.slice(i, i + chunkSize);
    if (cachedCharacteristic.properties.writeWithoutResponse) {
      await cachedCharacteristic.writeValueWithoutResponse(chunk);
    } else {
      await cachedCharacteristic.writeValue(chunk);
    }
    await new Promise((r) => setTimeout(r, 25));
  }
}

/**
 * Susun byte Struk Pelanggan
 */
function buildCustomerReceiptBytes(order, tenant, paperWidth) {
  const bytes = [];
  const isOnline = order.order_type === "online";
  const displayTotal = Number(order.total_amount) || Number(order.ofd_gross_amount) || 0;

  if (isOnline && order.online_order_id) {
    bytes.push(...CMD.ALIGN_LEFT, ...CMD.BOLD_ON);
    bytes.push(...encodeText(`${order.online_order_id}\n`));
    bytes.push(...CMD.BOLD_OFF);
  }

  bytes.push(...CMD.ALIGN_CENTER, ...CMD.BOLD_ON, ...CMD.TEXT_DOUBLE_HEIGHT);
  bytes.push(...encodeText(wrapText(tenant?.name || "KasirKu Digital", paperWidth)));
  bytes.push(...CMD.TEXT_NORMAL, ...CMD.BOLD_OFF);

  if (tenant?.branch) {
    bytes.push(...encodeText(`${tenant.branch}\n`));
  }
  if (tenant?.address) {
    bytes.push(...encodeText(wrapText(tenant.address, paperWidth)));
  }
  if (tenant?.phone) {
    bytes.push(...encodeText(`Telp: ${tenant.phone}\n`));
  }

  bytes.push(...CMD.ALIGN_LEFT);
  bytes.push(...encodeText(separator(paperWidth, "=")));

  const dateObj = new Date(order.created_at || Date.now());
  const dateStr = `${dateObj.toLocaleDateString("id-ID")} ${dateObj.toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  })}`;

  bytes.push(...encodeText(formatLine("No. Nota", order.invoice_number, paperWidth)));
  bytes.push(...encodeText(formatLine("Waktu", dateStr, paperWidth)));
  bytes.push(...encodeText(formatLine("Kasir", order.cashier_name || "-", paperWidth)));
  bytes.push(
    ...encodeText(
      formatLine(isOnline ? "Driver" : "Pelanggan", order.customer_name || "Walk-In", paperWidth),
    ),
  );

  const layanan =
    order.order_type === "dine_in"
      ? `DINE-IN${order.table_number ? ` (Meja ${order.table_number})` : ""}`
      : order.order_type === "takeaway"
        ? "TAKEAWAY"
        : `ONLINE (${order.online_channel || "DELIVERY"})`;
  bytes.push(...encodeText(formatLine("Layanan", layanan, paperWidth)));
  bytes.push(...encodeText(separator(paperWidth, "-")));

  // Daftar Item (sesuai aturan DualReceipt: online tanpa harga item, dine-in/takeaway lengkap)
  (order.items || []).forEach((item) => {
    if (isOnline) {
      bytes.push(...CMD.BOLD_ON);
      bytes.push(...encodeText(formatLine(item.name, `${item.quantity}x`, paperWidth)));
      bytes.push(...CMD.BOLD_OFF);
    } else {
      bytes.push(...CMD.BOLD_ON, ...encodeText(wrapText(item.name, paperWidth)), ...CMD.BOLD_OFF);
      const qtyLine = `${item.quantity}x @ ${formatRp(item.price)}`;
      bytes.push(...encodeText(formatLine(qtyLine, formatRp(item.subtotal), paperWidth)));
    }

    if (item.portion && item.portion !== "Standard") {
      bytes.push(...encodeText(`  [${item.portion}]\n`));
    }
    if (item.notes) {
      bytes.push(...encodeText(wrapText(`  * Catatan: ${item.notes}`, paperWidth)));
    }
  });

  bytes.push(...encodeText(separator(paperWidth, "-")));

  if (!isOnline) {
    bytes.push(...encodeText(formatLine("Subtotal", formatRp(order.subtotal), paperWidth)));
    if (Number(order.service_fee) > 0) {
      bytes.push(...encodeText(formatLine("Biaya Layanan", formatRp(order.service_fee), paperWidth)));
    }
    if (Number(order.packaging_fee) > 0) {
      bytes.push(...encodeText(formatLine("Biaya Kemasan", formatRp(order.packaging_fee), paperWidth)));
    }
  }

  bytes.push(...CMD.BOLD_ON, ...CMD.TEXT_DOUBLE_HEIGHT);
  bytes.push(
    ...encodeText(
      formatLine(isOnline ? "TOTAL TAGIHAN" : "TOTAL", formatRp(displayTotal), paperWidth),
    ),
  );
  bytes.push(...CMD.TEXT_NORMAL, ...CMD.BOLD_OFF);
  bytes.push(...encodeText(separator(paperWidth, "-")));

  const metodeLabel = isOnline
    ? `${order.online_channel || "ONLINE"} (NON-TUNAI)`
    : String(order.payment_method || "").toUpperCase();
  bytes.push(...encodeText(formatLine("Metode", metodeLabel, paperWidth)));

  if (order.payment_method === "cash") {
    bytes.push(...encodeText(formatLine("Tunai", formatRp(order.cash_amount), paperWidth)));
    bytes.push(...encodeText(formatLine("Kembalian", formatRp(order.change_amount), paperWidth)));
  } else if (isOnline || order.payment_method === "online_platform") {
    bytes.push(...encodeText(formatLine("Status", "LUNAS (PLATFORM)", paperWidth)));
  } else {
    bytes.push(...encodeText(formatLine("Status", "LUNAS (QRIS)", paperWidth)));
  }

  bytes.push(...encodeText(separator(paperWidth, "=")));
  bytes.push(...CMD.ALIGN_CENTER);
  bytes.push(
    ...encodeText(
      wrapText(
        tenant?.receipt_footer || "Terima kasih atas kunjungan Anda! Selamat menikmati hidangan kami.",
        paperWidth,
      ),
    ),
  );
  bytes.push(...encodeText("KasirKu Digital System\n"));
  bytes.push(...CMD.FEED_3_LINES);

  return bytes;
}

/**
 * Susun byte Nota Dapur (Tanpa nominal harga)
 */
function buildKitchenReceiptBytes(order, paperWidth) {
  const bytes = [];
  const isOnline = order.order_type === "online";

  bytes.push(...CMD.ALIGN_CENTER, ...CMD.BOLD_ON);
  bytes.push(...encodeText("*** NOTA DAPUR ***\n"));
  bytes.push(...CMD.TEXT_LARGE);
  bytes.push(...encodeText(`ANTREAN #${order.queue_number || "1"}\n`));
  bytes.push(...CMD.TEXT_NORMAL, ...CMD.BOLD_OFF);
  bytes.push(...encodeText(`Nota: ${order.invoice_number}\n`));
  bytes.push(...encodeText(separator(paperWidth, "=")));

  bytes.push(...CMD.BOLD_ON, ...CMD.TEXT_DOUBLE_HEIGHT);
  const layananDapur =
    order.order_type === "dine_in"
      ? "DINE-IN"
      : order.order_type === "takeaway"
        ? "TAKEAWAY (BUNGKUS)"
        : `ONLINE (${order.online_channel || "DELIVERY"})`;
  bytes.push(...encodeText(`${layananDapur}\n`));
  bytes.push(...CMD.TEXT_NORMAL);

  if (order.table_number) {
    bytes.push(...encodeText(`MEJA: ${order.table_number}\n`));
  }
  if (isOnline && order.online_order_id) {
    bytes.push(...encodeText(`RESI: ${order.online_order_id}\n`));
  }
  bytes.push(...CMD.BOLD_OFF);
  bytes.push(
    ...encodeText(`${isOnline ? "Driver" : "Pelanggan"}: ${order.customer_name || "Walk-In"}\n`),
  );

  const timeStr = new Date(order.created_at || Date.now()).toLocaleTimeString("id-ID", {
    hour: "2-digit",
    minute: "2-digit",
  });
  bytes.push(...CMD.ALIGN_LEFT);
  bytes.push(...encodeText(separator(paperWidth, "-")));
  bytes.push(...encodeText(formatLine("Waktu Order:", timeStr, paperWidth)));
  bytes.push(...encodeText(separator(paperWidth, "-")));

  (order.items || []).forEach((item) => {
    bytes.push(...CMD.BOLD_ON, ...CMD.TEXT_DOUBLE_HEIGHT);
    bytes.push(...encodeText(formatLine(item.name, `[ ${item.quantity}x ]`, paperWidth)));
    bytes.push(...CMD.TEXT_NORMAL, ...CMD.BOLD_OFF);

    if (item.portion && item.portion !== "Standard") {
      bytes.push(...encodeText(`  Porsi: ${item.portion}\n`));
    }
    if (item.notes) {
      bytes.push(...CMD.BOLD_ON);
      bytes.push(...encodeText(wrapText(`  ! Catatan: ${item.notes}`, paperWidth)));
      bytes.push(...CMD.BOLD_OFF);
    }
  });

  if (order.notes) {
    bytes.push(...encodeText(separator(paperWidth, "-")));
    bytes.push(...CMD.BOLD_ON);
    bytes.push(...encodeText(wrapText(`Catatan Umum: ${order.notes}`, paperWidth)));
    bytes.push(...CMD.BOLD_OFF);
  }

  bytes.push(...encodeText(separator(paperWidth, "=")));
  bytes.push(...CMD.ALIGN_CENTER);
  bytes.push(...encodeText("*** TIKET DAPUR - TANPA HARGA ***\n"));
  bytes.push(...CMD.FEED_3_LINES);

  return bytes;
}

/**
 * Fungsi Utama: Cetak Struk Pelanggan / Dapur / Keduanya via Bluetooth
 * mode: 'dual' | 'customer' | 'kitchen'
 */
export async function printOrderBluetooth({
  order,
  tenant,
  settings,
  mode = "dual",
}) {
  const paperWidth = settings?.paper_size === "80mm" ? 48 : 32;
  const bytes = [...CMD.INIT];

  if (mode === "dual" || mode === "customer") {
    bytes.push(...buildCustomerReceiptBytes(order, tenant, paperWidth));
  }

  if (mode === "dual" || mode === "kitchen") {
    if (mode === "dual") {
      bytes.push(...encodeText(separator(paperWidth, "-")));
    }
    bytes.push(...buildKitchenReceiptBytes(order, paperWidth));
  }

  bytes.push(...CMD.CUT_PAPER);
  await sendRawBytes(bytes);
}