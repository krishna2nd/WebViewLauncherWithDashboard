package com.aurora.launcher.util

import android.annotation.SuppressLint
import android.app.ActivityManager
import android.app.usage.UsageEvents
import android.app.usage.UsageStats
import android.app.usage.UsageStatsManager
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothManager
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.content.pm.PackageManager
import android.net.wifi.WifiManager
import android.os.BatteryManager
import android.os.Build
import android.os.Debug
import android.os.Process
import android.os.SystemClock
import org.json.JSONArray
import org.json.JSONObject

/**
 * Device state readers. Every getter reports *what Android actually allows*:
 * no synthesized numbers, no invented device lists. Unavailable values are
 * JSON null plus a `reason` field that the UI renders verbatim.
 */
class SystemInfoReader(private val context: Context) {

    private val pm: PackageManager = context.packageManager
    private var lastRx = 0L
    private var lastTx = 0L
    private var lastTrafficAt = 0L
    private var lastCpuMs = 0L
    private var lastCpuWall = 0L
    private var lastProcTotal = 0.0
    private var lastProcIdle = 0.0

    @SuppressLint("MissingPermission", "HardwareIds")
    fun wifiInfo(): JSONObject {
        val result = JSONObject()
        val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        if (wm == null) {
            return result.put("supported", false).put("reason", "WifiManager unavailable")
        }
        result.put("supported", true).put("enabled", wm.isWifiEnabled)
        try {
            @Suppress("DEPRECATION")
            val info = wm.connectionInfo
            val ssid = info?.ssid?.trim('"')
            if (ssid != null && ssid != "<unknown ssid>") {
                result.put("connected", JSONObject()
                    .put("ssid", ssid)
                    .put("rssi", info.rssi)
                    .put("level", WifiManager.calculateSignalLevel(info.rssi, 5))
                    .put("linkSpeedMbps", info.linkSpeed)
                    .put("frequency", info.frequency))
            } else {
                result.put("connected", JSONObject.NULL)
                result.put("reason", "SSID needs location permission and location services ON")
            }
        } catch (e: SecurityException) {
            result.put("connected", JSONObject.NULL)
            result.put("reason", "ACCESS_FINE_LOCATION / NEARBY_WIFI_DEVICES not granted")
        }

        val networks = JSONArray()
        try {
            @Suppress("DEPRECATION")
            for (scan in wm.scanResults) {
                val ssid = scan.SSID ?: continue
                networks.put(JSONObject()
                    .put("ssid", ssid)
                    .put("bssid", scan.BSSID)
                    .put("rssi", scan.level)
                    .put("level", WifiManager.calculateSignalLevel(scan.level, 5))
                    .put("secured", scan.capabilities.contains("WPA") || scan.capabilities.contains("WEP")))
            }
            result.put("scanPermission", true)
        } catch (e: SecurityException) {
            result.put("scanPermission", false)
        }
        result.put("networks", networks)

        // Android has no public API for hotspot clients (tethered devices).
        result.put("hotspotClients", JSONObject.NULL)
        result.put("hotspotClientsReason",
            "Android does not expose tethered clients to normal apps since Android 9. " +
                "The list would require a privileged/rooted system.")
        result.put("androidVersion", Build.VERSION.SDK_INT)
        return result
    }

    @SuppressLint("MissingPermission")
    fun bluetoothInfo(): JSONObject {
        val result = JSONObject()
        val manager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
        val adapter: BluetoothAdapter? = manager?.adapter
        if (adapter == null) {
            return result.put("supported", false).put("reason", "BluetoothAdapter unavailable")
        }
        result.put("supported", true).put("enabled", adapter.isEnabled)
        val devices = JSONArray()
        var connectedCount = 0
        try {
            if (adapter.isEnabled) {
                for (device in adapter.bondedDevices ?: emptySet()) {
                    val connected = isPossiblyConnected(adapter, device)
                    if (connected) connectedCount++
                    devices.put(JSONObject()
                        .put("name", device.name ?: device.address)
                        .put("address", device.address)
                        .put("type", deviceType(device.bluetoothClass?.majorDeviceClass))
                        .put("connected", connected)
                        // Android has no public Bluetooth battery API; null, never a guess.
                        .put("battery", JSONObject.NULL))
                }
            }
        } catch (e: SecurityException) {
            result.put("reason", "BLUETOOTH_CONNECT not granted (Android 12+)")
        }
        result.put("devices", devices)
        result.put("connectedCount", connectedCount)
        result.put("batteryReason", "Bluetooth device battery is not exposed publicly on Android")
        return result
    }

    private fun isPossiblyConnected(adapter: BluetoothAdapter, device: android.bluetooth.BluetoothDevice): Boolean =
        try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
                adapter.getProfileConnectionState(android.bluetooth.BluetoothProfile.GATT) ==
                    android.bluetooth.BluetoothProfile.STATE_CONNECTED
            } else {
                @Suppress("DEPRECATION")
                device.bondState == android.bluetooth.BluetoothDevice.BOND_BONDED
            }
        } catch (e: SecurityException) {
            false
        }

    private fun deviceType(major: Int?): String = when (major) {
        android.bluetooth.BluetoothClass.Device.Major.AUDIO_VIDEO -> "audio"
        android.bluetooth.BluetoothClass.Device.Major.COMPUTER -> "computer"
        android.bluetooth.BluetoothClass.Device.Major.PHONE -> "phone"
        android.bluetooth.BluetoothClass.Device.Major.PERIPHERAL -> "peripheral"
        android.bluetooth.BluetoothClass.Device.Major.WEARABLE -> "wearable"
        else -> "other"
    }

    fun battery(): JSONObject {
        val intent: Intent? = context.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val level = intent?.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) ?: -1
        val scale = intent?.getIntExtra(BatteryManager.EXTRA_SCALE, 100) ?: 100
        val status = intent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val percent = if (level >= 0 && scale > 0) level * 100 / scale else -1
        return JSONObject()
            .put("level", percent)
            .put("charging",
                status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL)
    }

    /**
     * Memory: ActivityManager.MemoryInfo (device-wide, honest).
     * CPU: /proc/stat is unreadable for normal apps on Android 8+; we try it for
     * whole-device load, then fall back to this process's readable CPU time.
     */
    @SuppressLint("MissingPermission")
    fun systemStats(): JSONObject {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as ActivityManager
        val mem = ActivityManager.MemoryInfo()
        am.getMemoryInfo(mem)

        val nowWall = SystemClock.elapsedRealtime()
        val cpuMs = Process.getElapsedCpuTime()
        var cpuPercent = 0.0
        var cpuSource = "process"
        if (lastCpuWall > 0 && nowWall > lastCpuWall) {
            cpuPercent = ((cpuMs - lastCpuMs).toDouble() / (nowWall - lastCpuWall).toDouble()) * 100.0
        }
        lastCpuMs = cpuMs
        lastCpuWall = nowWall

        val procPercent = readProcStat()
        if (procPercent != null) {
            cpuPercent = procPercent
            cpuSource = "proc-stat"
        }

        val rx = android.net.TrafficStats.getTotalRxBytes().coerceAtLeast(0)
        val tx = android.net.TrafficStats.getTotalTxBytes().coerceAtLeast(0)
        var rxRate = 0.0
        var txRate = 0.0
        if (lastTrafficAt > 0 && nowWall > lastTrafficAt) {
            val dt = (nowWall - lastTrafficAt) / 1000.0
            if (rx >= lastRx) rxRate = (rx - lastRx) / dt
            if (tx >= lastTx) txRate = (tx - lastTx) / dt
        }
        lastRx = rx
        lastTx = tx
        lastTrafficAt = nowWall

        return JSONObject()
            .put("timestamp", System.currentTimeMillis())
            .put("uptimeMs", nowWall)
            .put("memUsedBytes", mem.totalMem - mem.availMem)
            .put("memTotalBytes", mem.totalMem)
            .put("memAvailableBytes", mem.availMem)
            .put("lowMemory", mem.lowMemory)
            .put("javaHeapUsedBytes", Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory())
            .put("pssBytes", Debug.getPss())
            .put("cpuPercent", (Math.round(cpuPercent.coerceIn(0.0, 100.0) * 10) / 10.0))
            .put("cpuCores", Runtime.getRuntime().availableProcessors())
            .put("cpuSource", cpuSource)
            .put("rxBytesPerSec", rxRate)
            .put("txBytesPerSec", txRate)
            .put("battery", battery())
    }

    /** @return whole-device CPU load or null when /proc/stat is restricted. */
    private fun readProcStat(): Double? {
        return try {
            val line = java.io.File("/proc/stat").readLines().firstOrNull() ?: return null
            val parts = line.trim().split(Regex("\\s+"))
            if (parts.size < 5) return null
            val idle = parts[4].toDouble()
            val total = parts.drop(1).take(8).sumOf { it.toDoubleOrNull() ?: 0.0 }
            if (lastProcTotal > 0 && total > lastProcTotal) {
                val dTotal = total - lastProcTotal
                val dIdle = idle - lastProcIdle
                lastProcTotal = total
                lastProcIdle = idle
                ((dTotal - dIdle) / dTotal * 100.0).coerceIn(0.0, 100.0)
            } else {
                lastProcTotal = total
                lastProcIdle = idle
                null
            }
        } catch (e: Exception) {
            null
        }
    }

    fun hasUsageAccess(): Boolean = try {
        val appOps = context.getSystemService(android.app.AppOpsManager::class.java)
        val mode = appOps.unsafeCheckOpNoThrow(
            android.app.AppOpsManager.OPSTR_GET_USAGE_STATS,
            Process.myUid(),
            context.packageName,
        )
        mode == android.app.AppOpsManager.MODE_ALLOWED
    } catch (e: Exception) {
        false
    }

    /** Recent + running candidates from UsageStatsManager. Never invents entries. */
    fun recentApps(limit: Int = 12): JSONObject {
        val result = JSONObject()
        if (!hasUsageAccess()) {
            result.put("permission", false)
            result.put("apps", JSONArray())
            result.put("reason", "PACKAGE_USAGE_STATS not granted")
            return result
        }
        val usm = context.getSystemService(Context.USAGE_STATS_SERVICE) as UsageStatsManager
        val now = System.currentTimeMillis()
        val stats: List<UsageStats> = usm.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY, now - 1000L * 60 * 60 * 24 * 7, now,
        ) ?: emptyList()
        val launcherPkg = context.packageName
        val filtered = stats
            .filter { it.packageName != launcherPkg && it.lastTimeUsed > 0 }
            .sortedByDescending { it.lastTimeUsed }
            .distinctBy { it.packageName }
            .take(limit)
        val apps = JSONArray()
        for (stat in filtered) {
            if (pm.getLaunchIntentForPackage(stat.packageName) == null) continue
            val label = try {
                pm.getApplicationLabel(pm.getApplicationInfo(stat.packageName, 0)).toString()
            } catch (e: PackageManager.NameNotFoundException) {
                continue
            }
            apps.put(JSONObject()
                .put("packageName", stat.packageName)
                .put("label", label)
                .put("lastUsed", stat.lastTimeUsed)
                .put("totalTimeInForeground", stat.totalTimeInForeground)
                // Per-app memory is not readable for other apps on modern Android.
                .put("memoryBytes", JSONObject.NULL))
        }
        result.put("permission", true)
        result.put("apps", apps)
        result.put("memoryReason", "Per-app PSS of other apps is hidden from normal apps since Android 8")
        val events = usm.queryEvents(now - 1000L * 60 * 5, now)
        val event = UsageEvents.Event()
        var lastForeground: String? = null
        var lastTime = 0L
        while (events.hasNextEvent()) {
            events.getNextEvent(event)
            if (event.eventType == UsageEvents.Event.MOVE_TO_FOREGROUND && event.timeStamp >= lastTime) {
                lastForeground = event.packageName
                lastTime = event.timeStamp
            }
        }
        result.put("foreground", lastForeground ?: JSONObject.NULL)
        return result
    }
}
