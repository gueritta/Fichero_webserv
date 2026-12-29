package com.lj.ficherostudio

import android.annotation.SuppressLint
import android.app.AlertDialog
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothGatt
import android.bluetooth.BluetoothGattCallback
import android.bluetooth.BluetoothGattCharacteristic
import android.bluetooth.BluetoothGattDescriptor
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanCallback
import android.bluetooth.le.ScanResult
import android.bluetooth.le.ScanSettings
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import android.webkit.JavascriptInterface
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID
import java.util.concurrent.ConcurrentLinkedQueue

/**
 * Pont BLE natif (BluetoothGatt) exposé au JS sous `window.AndroidBle`.
 *
 * Compense l'absence de `navigator.bluetooth` dans les WebView Android :
 * même protocole que `webBleTransport.ts` (service ff00, ff01 notify, ff02 write,
 * ff03 credit/MTU).
 *
 * `pick()` lance un SCAN BLE (BluetoothLeScanner — pas `startDiscovery()` qui ne
 * voit pas les noms BLE), puis affiche une boîte de dialogue listant les appareils
 * trouvés (FICHERO_6181_BLE en tête). L'utilisateur choisit → connectGatt.
 */
class BleBridge(private val ctx: Context) {

    private val main = Handler(Looper.getMainLooper())
    private val adapter: BluetoothAdapter? =
        (ctx.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager)?.adapter

    private var gatt: BluetoothGatt? = null
    private var writeChar: BluetoothGattCharacteristic? = null
    private var notify1: BluetoothGattCharacteristic? = null
    private var notify3: BluetoothGattCharacteristic? = null

    private val queue = ConcurrentLinkedQueue<ByteArray>()
    private val descQueue = ArrayDeque<BluetoothGattDescriptor>()
    private var descIndex = 0
    private var descCount = 0
    @Volatile private var writing = false
    @Volatile private var connected = false
    @Volatile private var ready = false
    @Volatile private var lastError: String? = null
    @Volatile private var pickedName: String? = null

    /** résultats du scan : adresse -> (nom, rssi) */
    private val found = LinkedHashMap<String, Pair<String, Int>>()
    private var scanning = false

    // ---- appels JS ----------------------------------------------------

    @JavascriptInterface
    fun isAvailable(): Boolean = true

    /** Compteurs de diagnostic, lisibles depuis le JS (`AndroidBle.diag()`). */
    private var cccOk = 0
    private var notifFf01 = 0
    private var notifFf03 = 0
    private var mtuSeen = -1
    private var attMtu = -1
    @Volatile private var pendingRetry: ByteArray? = null
    private var writeRetries = 0

    @JavascriptInterface
    fun diag(): String = JSONObject()
        .put("connected", connected)
        .put("ready", ready)
        .put("ccc", cccOk)
        .put("n01", notifFf01)
        .put("n03", notifFf03)
        .put("mtu", mtuSeen)
        .put("attMtu", attMtu)
        .put("err", lastError ?: "")
        .put("dev", pickedName ?: "")
        .toString()

    @JavascriptInterface
    fun isConnected(): Boolean = connected

    @JavascriptInterface
    fun isReady(): Boolean = ready

    @JavascriptInterface
    fun deviceName(): String? = pickedName

    @JavascriptInterface
    fun error(): String? = lastError

    /**
     * Démarre un scan BLE et ouvre le sélecteur d'appareil (appareils détectés + appairés).
     * Renvoie true tout de suite ; le JS attend ensuite isReady() ou error().
     */
    @JavascriptInterface
    fun pick(): Boolean = pickWithMode(true)

    @JavascriptInterface
    fun pickWithMode(acceptAll: Boolean): Boolean {
        lastError = null
        ready = false
        connected = false
        filterPrintersOnly = !acceptAll
        val a = adapter
        if (a == null || !a.isEnabled) { lastError = "Bluetooth off"; return false }
        val scanner = try { a.bluetoothLeScanner } catch (e: SecurityException) {
            lastError = "Bluetooth permission denied — allow Nearby Devices."
            return false
        }
        if (scanner == null) { lastError = "BLE scanner unavailable"; return false }

        synchronized(found) { found.clear() }
        scanning = true
        main.post {
            try {
                // Cancel any leftover scan before starting a new one
                try { scanner.stopScan(scanCb) } catch (_: Exception) {}
                scanner.startScan(null, ScanSettings.Builder()
                    .setScanMode(ScanSettings.SCAN_MODE_LOW_LATENCY).build(), scanCb)
                // après 4.5 s, on affiche la liste complète (détectés + appairés)
                main.postDelayed({
                    if (scanning) { stopScan(); showChooser() }
                }, 4500)
            } catch (se: SecurityException) {
                scanning = false
                lastError = "Bluetooth permission denied — allow Nearby Devices."
            } catch (e: Exception) {
                scanning = false
                lastError = e.message ?: "BLE scan failed"
            }
        }
        return true
    }

    @Volatile private var filterPrintersOnly = false

    private fun safeDeviceName(dev: BluetoothDevice): String {
        return try { (dev.name ?: "").trim() } catch (_: SecurityException) { "" }
    }

    private fun stopScan() {
        scanning = false
        try { adapter?.bluetoothLeScanner?.stopScan(scanCb) } catch (_: Exception) {}
    }

    private val scanCb = object : ScanCallback() {
        override fun onScanResult(callbackType: Int, result: ScanResult) {
            val dev = result.device
            val nm = try { (result.scanRecord?.deviceName ?: dev.name ?: "").trim() } catch (_: SecurityException) { "" }
            val rssi = result.rssi
            val key = dev.address
            synchronized(found) {
                val prev = found[key]
                val bestName = if (nm.isNotEmpty()) nm else (prev?.first ?: "")
                if (prev == null || prev.second < rssi || (prev.first.isEmpty() && bestName.isNotEmpty())) {
                    found[key] = Pair(bestName, rssi)
                }
            }
        }

        override fun onScanFailed(errorCode: Int) {
            scanning = false
            main.post { showChooser("BLE scan failed ($errorCode). Turn on the printer and retry.") }
        }
    }

    private fun isPrinterName(name: String): Boolean {
        return name.contains("FICHERO", true) ||
            name.contains("6181", true) ||
            name.contains("AiYin", true) ||
            name.contains("Luck", true) ||
            name.contains("LX", true) ||
            name.contains("M02", true)
    }

    private fun showChooser(scanErr: String? = null) {
        val snapshot: List<Map.Entry<String, Pair<String, Int>>> = synchronized(found) {
            found.entries.toList()
        }
        val merged = LinkedHashMap<String, Triple<BluetoothDevice, String, Int>>()
        for (entry in snapshot) {
            val dev = try { adapter?.getRemoteDevice(entry.key) } catch (_: Exception) { null } ?: continue
            val nm = entry.value.first
            val bonded = try { dev.bondState == BluetoothDevice.BOND_BONDED } catch (_: SecurityException) { false }
            val label = buildString {
                append(nm.ifEmpty { dev.address })
                if (bonded) append(" [paired]")
                append("  (").append(entry.value.second).append(" dBm)")
            }
            merged[entry.key] = Triple(dev, label, entry.value.second)
        }
        // Include bonded devices that didn't advertise during the scan window
        val bondedList = try { adapter?.bondedDevices?.toList() ?: emptyList() } catch (_: Exception) { emptyList() }
        for (dev in bondedList) {
            if (merged.containsKey(dev.address)) continue
            val nm = safeDeviceName(dev)
            val label = "${nm.ifEmpty { dev.address }} [paired]"
            merged[dev.address] = Triple(dev, label, -120)
        }

        var items = merged.values.toList()
        if (filterPrintersOnly) {
            val filtered = items.filter { isPrinterName(it.second) }
            if (filtered.isNotEmpty()) items = filtered
        }

        if (items.isEmpty()) {
            lastError = scanErr ?: "No BLE device found. Turn on the printer and retry."
            return
        }

        // Sort: known printers first, then paired, then strongest RSSI
        val sorted = items.sortedWith(
            compareByDescending<Triple<BluetoothDevice, String, Int>> { isPrinterName(it.second) }
                .thenByDescending { it.second.contains("[paired]") }
                .thenByDescending { it.third }
        )
        chooseFrom(sorted.map { it.first to it.second })
    }

    private fun chooseFrom(items: List<Pair<BluetoothDevice, String>>) {
        val labels = items.map { it.second }.toTypedArray()
        try {
            AlertDialog.Builder(ctx)
                .setTitle("Choose Bluetooth device")
                .setItems(labels) { _, which ->
                    val dev = items[which].first
                    connectTo(dev)
                }
                .setNegativeButton("Cancel") { _, _ -> lastError = "Selection cancelled." }
                .setOnCancelListener { lastError = "Selection cancelled." }
                .show()
        } catch (e: Exception) {
            lastError = e.message ?: "Could not open device picker"
        }
    }

    /** Déclenché quand l'utilisateur a choisi un appareil (ou connectByName). */
    fun connectTo(device: BluetoothDevice) {
        pickedName = safeDeviceName(device).ifEmpty { device.address }
        Log.i(TAG, "connectTo ${pickedName} ${device.address}")
        try { gatt?.disconnect(); gatt?.close() } catch (_: Exception) {}
        gatt = null
        writeChar = null
        notify1 = null
        notify3 = null
        queue.clear()
        descQueue.clear()
        descIndex = 0
        descCount = 0
        cccOk = 0
        notifFf01 = 0
        notifFf03 = 0
        mtuSeen = -1
        attMtu = -1
        pendingRetry = null
        writeRetries = 0
        writing = false
        ready = false
        connected = false
        attempt = 0
        lastError = null
        // Connect directly first without stripping an existing healthy bond.
        // Only fall back to autoConnect / unbond inside retryConnect() on repeated 133 errors.
        connectAttempt(device)
    }

    private var attempt = 0
    private var currentDevice: BluetoothDevice? = null

    private fun connectAttempt(device: BluetoothDevice) {
        currentDevice = device
        try { gatt?.close() } catch (_: Exception) {}
        gatt = null
        descQueue.clear()
        descIndex = 0
        descCount = 0
        pendingRetry = null
        writeRetries = 0
        writing = false
        val auto = attempt >= 2
        Log.i(TAG, "connectGatt transport=LE autoConnect=$auto attempt=$attempt")
        try {
            gatt = device.connectGatt(ctx, auto, gattCallback, BluetoothDevice.TRANSPORT_LE)
        } catch (se: SecurityException) {
            lastError = "Bluetooth permission denied — allow Nearby Devices."
        } catch (e: Exception) {
            lastError = e.message ?: "connectGatt failed"
        }
    }

    private fun retryConnect() {
        val dev = currentDevice ?: return
        attempt++
        if (attempt > 3) {
            lastError = "Could not connect after retries (GATT 133). Keep printer awake and retry."
            return
        }
        Log.i(TAG, "retry connect, attempt $attempt")
        main.postDelayed({ connectAttempt(dev) }, 600L + attempt * 400L)
    }

    @JavascriptInterface
    fun pairedNames(): String {
        val a = adapter ?: return "[]"
        return try {
            JSONArray(a.bondedDevices.map { safeDeviceName(it).ifEmpty { it.address } }).toString()
        } catch (_: Exception) { "[]" }
    }

    @JavascriptInterface
    fun connectByName(name: String): Boolean {
        val a = adapter ?: return false
        val dev = try {
            a.bondedDevices.firstOrNull {
                safeDeviceName(it).contains(name, true) || it.address.equals(name, true)
            }
        } catch (_: SecurityException) {
            lastError = "Bluetooth permission denied — allow Nearby Devices."
            return false
        } ?: run { lastError = "device not paired"; return false }
        connectTo(dev)
        return true
    }

    @JavascriptInterface
    fun write(hex: String): Boolean {
        val bytes = hexToBytes(hex) ?: return false
        queue.add(bytes)
        pump()
        return true
    }

    @JavascriptInterface
    fun disconnect() {
        connected = false; ready = false
        writing = false
        pendingRetry = null
        writeRetries = 0
        queue.clear()
        stopScan()
        try { gatt?.disconnect(); gatt?.close() } catch (_: Exception) {}
        gatt = null
    }

    // ---- GATT ---------------------------------------------------------

    private fun pump() {
        if (writing) return
        val g = gatt ?: return
        val c = writeChar ?: return
        val next = pendingRetry ?: queue.poll() ?: return
        writing = true
        try {
            c.writeType = BluetoothGattCharacteristic.WRITE_TYPE_NO_RESPONSE
            c.value = next
            val ok = g.writeCharacteristic(c)
            if (!ok) {
                if (writeRetries < 3) {
                    writeRetries++
                    pendingRetry = next
                    writing = false
                    main.postDelayed({ pump() }, 25L)
                } else {
                    writeRetries = 0
                    pendingRetry = null
                    writing = false
                    lastError = "BLE write failed (characteristic busy or link lost)."
                }
                return
            }
            writeRetries = 0
            pendingRetry = null
            main.postDelayed({
                if (writing) {
                    writing = false
                    pump()
                }
            }, 20L)
        } catch (e: Exception) {
            writeRetries = 0
            pendingRetry = null
            writing = false
            lastError = e.message ?: "BLE write failed"
        }
    }

    private fun writeNextDescriptor(g: BluetoothGatt) {
        val d = descQueue.removeFirstOrNull()
        if (d == null) { connected = true; ready = true; return }
        d.value = BluetoothGattDescriptor.ENABLE_NOTIFICATION_VALUE
        val ok = try { g.writeDescriptor(d) } catch (_: Exception) { false }
        if (!ok) {
            descIndex++
            if (descIndex >= descCount) { connected = true; ready = true }
            else writeNextDescriptor(g)
        }
    }

    private val gattCallback = object : BluetoothGattCallback() {
        override fun onConnectionStateChange(g: BluetoothGatt, status: Int, newState: Int) {
            if (newState == BluetoothGatt.STATE_CONNECTED && status == BluetoothGatt.GATT_SUCCESS) {
                try {
                    g.discoverServices()
                } catch (_: Exception) {
                    lastError = "discoverServices failed"
                }
            } else {
                connected = false; ready = false
                pendingRetry = null
                writeRetries = 0
                writing = false
                if (status != BluetoothGatt.GATT_SUCCESS) {
                    lastError = "connect status $status"
                    Log.i(TAG, "connect failed status $status (state $newState)")
                    try { g.close() } catch (_: Exception) {}
                    retryConnect()
                }
            }
        }

        override fun onServicesDiscovered(g: BluetoothGatt, status: Int) {
            if (status != BluetoothGatt.GATT_SUCCESS) {
                lastError = "service discovery failed ($status)"
                return
            }
            val svc = g.getService(UUID.fromString(SERVICE)) ?: run {
                lastError = "This device does not expose printer service FF00."
                return
            }
            writeChar = svc.getCharacteristic(UUID.fromString(FF02))
            notify1 = svc.getCharacteristic(UUID.fromString(FF01))
            notify3 = svc.getCharacteristic(UUID.fromString(FF03))
            if (writeChar == null) {
                lastError = "Printer write characteristic FF02 not found."
                return
            }
            notify1?.let { g.setCharacteristicNotification(it, true) }
            notify3?.let { g.setCharacteristicNotification(it, true) }
            val ccc = UUID.fromString("00002902-0000-1000-8000-00805f9b34fb")
            val d1 = notify1?.descriptors?.firstOrNull { it.uuid == ccc }
            val d3 = notify3?.descriptors?.firstOrNull { it.uuid == ccc }
            descQueue.clear()
            descIndex = 0
            if (d1 != null) descQueue.add(d1)
            if (d3 != null) descQueue.add(d3)
            descCount = descQueue.size
            if (descCount == 0) { connected = true; ready = true; return }
            writeNextDescriptor(g)
        }

        override fun onDescriptorWrite(g: BluetoothGatt, d: BluetoothGattDescriptor, status: Int) {
            if (status == BluetoothGatt.GATT_SUCCESS) cccOk++
            descIndex++
            Log.i(TAG, "descriptor written idx=$descIndex/$descCount status=$status")
            if (descIndex >= descCount) {
                lastError = null
                connected = true
                ready = true
                try { g.requestMtu(185) } catch (_: Exception) {}
            } else {
                writeNextDescriptor(g)
            }
        }

        override fun onMtuChanged(g: BluetoothGatt, mtu: Int, status: Int) {
            Log.i(TAG, "onMtuChanged mtu=$mtu status=$status")
            if (status == BluetoothGatt.GATT_SUCCESS) {
                attMtu = mtu
            }
        }

        // Android 13+ (API 33+) notification callback
        @SuppressLint("NewApi")
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic, value: ByteArray) {
            handleCharacteristicChanged(c, value)
        }

        // Android 8–12 (API 26–32) notification callback
        @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
        override fun onCharacteristicChanged(g: BluetoothGatt, c: BluetoothGattCharacteristic) {
            val value = c.value ?: return
            handleCharacteristicChanged(c, value)
        }

        override fun onCharacteristicWrite(g: BluetoothGatt, c: BluetoothGattCharacteristic, status: Int) {
            writing = false
            pump()
        }
    }

    private fun handleCharacteristicChanged(c: BluetoothGattCharacteristic, value: ByteArray) {
        val u = c.uuid.toString().lowercase()
        // The full UUID ends in `34fb`; match the embedded short form (ff01/ff03).
        if (u.contains("ff01")) notifFf01++
        else if (u.contains("ff03")) {
            notifFf03++
            if (value.isNotEmpty() && value[0] == 0x02.toByte() && value.size >= 3) {
                mtuSeen = (value[1].toInt() and 0xff) or ((value[2].toInt() and 0xff) shl 8)
            }
        }
        emitNotification(c.uuid, value)
    }

    private fun emitNotification(uuid: UUID, value: ByteArray) {
        val hex = bytesToHex(value)
        val js = "window.__ficheroBleNotify && window.__ficheroBleNotify('$uuid','$hex')"
        main.post { MainActivity.emitJs(js) }
    }

    companion object {
        private const val TAG = "FicheroBle"
        private const val SERVICE = "0000ff00-0000-1000-8000-00805f9b34fb"
        private const val FF01 = "0000ff01-0000-1000-8000-00805f9b34fb"
        private const val FF02 = "0000ff02-0000-1000-8000-00805f9b34fb"
        private const val FF03 = "0000ff03-0000-1000-8000-00805f9b34fb"

        fun bytesToHex(b: ByteArray): String = b.joinToString("") { "%02x".format(it) }
        fun hexToBytes(h: String): ByteArray? = try {
            ByteArray(h.length / 2) { i -> h.substring(i * 2, i * 2 + 2).toInt(16).toByte() }
        } catch (e: Exception) { null }
    }
}
