package com.aurora.launcher.bridge

import android.os.Handler
import android.os.Looper
import org.json.JSONObject

/**
 * Single fan-in point for push events from services, receivers and the bridge.
 * MainActivity installs the sink; events are eval'd into the WebView on the UI thread.
 */
object LauncherEvents {
    private val main = Handler(Looper.getMainLooper())

    @Volatile
    private var sink: ((String) -> Unit)? = null

    fun attach(sink: ((String) -> Unit)?) {
        this.sink = sink
    }

    fun emit(type: String, data: JSONObject = JSONObject()) {
        val target = sink ?: return
        val payload = JSONObject()
            .put("type", type)
            .put("data", data)
            .toString()
        main.post { target(payload) }
    }

    fun packagesChanged() = emit("packages:changed")
    fun wifiChanged() = emit("wifi:changed")
    fun bluetoothChanged() = emit("bluetooth:changed")
    fun notificationsChanged() = emit("notifications:changed")
    fun batteryChanged(level: Int, charging: Boolean) =
        emit("battery:changed", JSONObject().put("level", level).put("charging", charging))
    fun permissionResult(name: String, granted: Boolean) =
        emit("permission:result", JSONObject().put("name", name).put("granted", granted))
    fun insetsChanged(top: Int, bottom: Int, left: Int, right: Int) =
        emit("insets:changed", JSONObject().put("top", top).put("bottom", bottom).put("left", left).put("right", right))
}
