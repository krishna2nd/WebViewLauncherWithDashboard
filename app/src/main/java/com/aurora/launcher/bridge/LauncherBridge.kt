package com.aurora.launcher.bridge

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.webkit.JavascriptInterface
import android.webkit.WebView
import android.widget.Toast
import com.aurora.launcher.services.NotificationRelayService
import com.aurora.launcher.services.NotificationStore
import com.aurora.launcher.util.AppsRepository
import com.aurora.launcher.util.HttpFetcher
import com.aurora.launcher.util.SystemInfoReader
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import org.json.JSONArray
import org.json.JSONObject

/**
 * The only JS-visible surface. Every call is `call(method, payload, callbackId)`;
 * the typed wrapper in web/src/bridge/NativeBridge.ts owns the method names/types.
 *
 * Threading: @JavascriptInterface runs on a WebView worker thread, never the UI
 * thread. Slow work (package scan, HTTP, usage stats) runs on [io]; UI-bound work
 * is posted to the WebView. Results come back as
 * `window.__auroraBridge.resolve(id, json)` / `.reject(id, code, message)`.
 */
class LauncherBridge(
    private val context: Context,
    private val webView: WebView,
    private val onRequestPermissions: (Array<String>) -> Unit,
    private val onExitLauncher: () -> Unit,
) {
    private val apps = AppsRepository(context)
    private val system = SystemInfoReader(context)
    private val http = HttpFetcher()
    private val io: ExecutorService = Executors.newFixedThreadPool(2)
    private val prefs = context.getSharedPreferences("aurora_launcher", Context.MODE_PRIVATE)

    // ----- documented convenience methods (thin wrappers over [call]) -----

    @JavascriptInterface fun getInstalledApps(requestId: String) = call("getInstalledApps", "{}", requestId)
    @JavascriptInterface fun getAppIcon(packageName: String, requestId: String) =
        call("getAppIcon", JSONObject().put("packageName", packageName).toString(), requestId)
    @JavascriptInterface fun launchApp(packageName: String) =
        callBlocking("launchApp", JSONObject().put("packageName", packageName).toString())
    @JavascriptInterface fun uninstallApp(packageName: String) =
        callBlocking("uninstallApp", JSONObject().put("packageName", packageName).toString())
    @JavascriptInterface fun openAppInfo(packageName: String) =
        callBlocking("openAppInfo", JSONObject().put("packageName", packageName).toString())
    @JavascriptInterface fun getWifiInfo(): String = ok(system.wifiInfo())
    @JavascriptInterface fun getBluetoothDevices(): String = ok(system.bluetoothInfo())
    @JavascriptInterface fun getNotifications(): String =
        ok(JSONObject()
            .put("access", NotificationRelayService.connected)
            .put("items", NotificationStore.toJson()))
    @JavascriptInterface fun getRecentApps(requestId: String) = call("getRecentApps", "{}", requestId)
    @JavascriptInterface fun getSystemStats(): String = ok(system.systemStats())
    @JavascriptInterface fun openSettings(type: String): String =
        callBlocking("openSettings", JSONObject().put("type", type).toString())
    @JavascriptInterface fun httpFetch(url: String, optionsJson: String, requestId: String) =
        call("httpFetch", JSONObject().put("url", url).put("options", JSONObject(optionsJson)).toString(), requestId)
    @JavascriptInterface fun storageGet(key: String): String {
        val value = prefs.getString(key, null)
        return ok(JSONObject().put("value", value ?: JSONObject.NULL))
    }
    @JavascriptInterface fun storageSet(key: String, value: String) {
        prefs.edit().putString(key, value).apply()
    }

    // ----- generic dispatcher -----

    @JavascriptInterface
    fun call(method: String, payloadJson: String, callbackId: String) {
        val payload = try {
            if (payloadJson.isBlank()) JSONObject() else JSONObject(payloadJson)
        } catch (e: Exception) {
            reject(callbackId, "BAD_PAYLOAD", "Invalid JSON payload")
            return
        }
        try {
            when (method) {
                "ping" -> resolve(callbackId, JSONObject().put("pong", System.currentTimeMillis()))
                "getInstalledApps" -> io.execute {
                    runCatching { apps.appsJson(withIcons = false) }
                        .onSuccess { json -> resolve(callbackId, JSONArray(json)) }
                        .onFailure { reject(callbackId, "APPS_FAILED", it.message ?: "package scan failed") }
                }
                "getAppIcon" -> io.execute {
                    val pkg = payload.optString("packageName")
                    runCatching { apps.iconDataUrl(pkg) }
                        .onSuccess { url -> resolve(callbackId, JSONObject().put("icon", url ?: JSONObject.NULL)) }
                        .onFailure { reject(callbackId, "ICON_FAILED", it.message ?: "icon load failed") }
                }
                "getRecentApps" -> io.execute {
                    runCatching { system.recentApps() }
                        .onSuccess { resolve(callbackId, it) }
                        .onFailure { reject(callbackId, "RECENTS_FAILED", it.message ?: "usage stats failed") }
                }
                "getSystemStats" -> resolve(callbackId, system.systemStats())
                "getWifiInfo" -> resolve(callbackId, system.wifiInfo())
                "getBluetoothDevices" -> resolve(callbackId, system.bluetoothInfo())
                "getNotifications" -> resolve(callbackId, JSONObject()
                    .put("access", NotificationRelayService.connected)
                    .put("items", NotificationStore.toJson()))
                "clearNotifications" -> {
                    NotificationRelayService.clearAll(context)
                    resolve(callbackId, JSONObject().put("cleared", true))
                }
                "dismissNotification" -> {
                    NotificationRelayService.dismiss(payload.optString("key"))
                    resolve(callbackId, JSONObject().put("dismissed", true))
                }
                "launchApp" -> {
                    val pkg = payload.optString("packageName")
                    val intent = apps.launchIntent(pkg)
                    if (intent == null) reject(callbackId, "NOT_FOUND", "No launch intent for $pkg")
                    else resolveOnUi(callbackId) { context.startActivity(intent); JSONObject().put("launched", true) }
                }
                "uninstallApp" -> resolveOnUi(callbackId) {
                    context.startActivity(apps.uninstallIntent(payload.optString("packageName")))
                    JSONObject().put("requested", true)
                }
                "openAppInfo" -> resolveOnUi(callbackId) {
                    context.startActivity(apps.appInfoIntent(payload.optString("packageName")))
                    JSONObject().put("opened", true)
                }
                "openSettings" -> {
                    val type = payload.optString("type")
                    resolveOnUi(callbackId) {
                        context.startActivity(settingsIntent(type).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        JSONObject().put("opened", true)
                    }
                }
                "openUrl" -> {
                    val url = payload.optString("url")
                    resolveOnUi(callbackId) {
                        openExternal(Uri.parse(url))
                        JSONObject().put("opened", true)
                    }
                }
                "httpFetch" -> io.execute {
                    val options = payload.optJSONObject("options") ?: JSONObject()
                    val headers = mutableMapOf<String, String>()
                    options.optJSONObject("headers")?.let { headerObject ->
                        headerObject.keys().forEach { key -> headers[key] = headerObject.optString(key) }
                    }
                    runCatching {
                        http.asJson(http.fetch(
                            method = options.optString("method", "GET"),
                            url = payload.optString("url"),
                            headers = headers,
                            body = if (options.has("body")) options.optString("body") else null,
                            timeoutMs = options.optInt("timeoutMs", 10_000),
                        ))
                    }.onSuccess { resolve(callbackId, it) }
                        .onFailure { reject(callbackId, "HTTP_FAILED", it.message ?: "fetch failed") }
                }
                "storageGet" -> resolve(callbackId, JSONObject()
                    .put("value", prefs.getString(payload.optString("key"), null) ?: JSONObject.NULL))
                "storageSet" -> {
                    prefs.edit().putString(payload.optString("key"), payload.optString("value")).apply()
                    resolve(callbackId, JSONObject().put("saved", true))
                }
                "storageRemove" -> {
                    prefs.edit().remove(payload.optString("key")).apply()
                    resolve(callbackId, JSONObject().put("removed", true))
                }
                "requestPermissions" -> {
                    val list = payload.optJSONArray("permissions") ?: JSONArray()
                    val arr = Array(list.length()) { list.optString(it) }
                    resolve(callbackId, JSONObject().put("requested", arr.size))
                    onRequestPermissions(arr)
                }
                "getPermissions" -> resolve(callbackId, permissionSnapshot())
                "exitLauncher" -> {
                    resolve(callbackId, JSONObject().put("closed", true))
                    onExitLauncher()
                }
                "toast" -> {
                    val message = payload.optString("message").take(200)
                    Toast.makeText(context, message, Toast.LENGTH_SHORT).show()
                    resolve(callbackId, JSONObject().put("shown", true))
                }
                else -> reject(callbackId, "UNKNOWN_METHOD", "Unknown bridge method: $method")
            }
        } catch (e: SecurityException) {
            reject(callbackId, "SECURITY", e.message ?: "permission denied")
        } catch (e: Exception) {
            reject(callbackId, "INTERNAL", e.message ?: "bridge failure")
        }
    }

    private fun callBlocking(method: String, payload: String): String {
        val id = "sync_${System.nanoTime()}"
        call(method, payload, id)
        return ok(JSONObject().put("accepted", true))
    }

    private fun settingsIntent(type: String): Intent = when (type) {
        "wifi" -> Intent(Settings.ACTION_WIFI_SETTINGS)
        "bluetooth" -> Intent(Settings.ACTION_BLUETOOTH_SETTINGS)
        "notifications" -> Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")
        "usage" -> Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)
        "display" -> Intent(Settings.ACTION_DISPLAY_SETTINGS)
        "sound" -> Intent(Settings.ACTION_SOUND_SETTINGS)
        "location" -> Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)
        "permissions" -> Intent(context, com.aurora.launcher.PermissionsActivity::class.java)
        "app" -> Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
            .setData(Uri.parse("package:${context.packageName}"))
        else -> Intent(Settings.ACTION_SETTINGS)
    }

    private fun openExternal(uri: Uri) {
        // Headlines and widget links open in a Custom Tab (or the system browser).
        val customTab = Intent("android.support.customtabs.action.CustomTabsService")
        val browser = try {
            context.packageManager.queryIntentActivities(customTab, 0).firstOrNull()?.activityInfo?.packageName
        } catch (e: Exception) {
            null
        }
        val intent = if (browser != null) {
            Intent(Intent.ACTION_VIEW, uri)
                .putExtra("android.support.customtabs.extra.SESSION", null as android.os.IBinder?)
                .setPackage(browser)
        } else {
            Intent(Intent.ACTION_VIEW, uri)
        }
        context.startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
    }

    @SuppressLint("MissingPermission")
    private fun permissionSnapshot(): JSONObject {
        fun granted(permission: String) =
            context.checkSelfPermission(permission) == android.content.pm.PackageManager.PERMISSION_GRANTED
        return JSONObject()
            .put("notifications", NotificationRelayService.connected)
            .put("usage", system.hasUsageAccess())
            .put("fineLocation", granted(android.Manifest.permission.ACCESS_FINE_LOCATION))
            .put("bluetoothConnect",
                android.os.Build.VERSION.SDK_INT < 31 || granted(android.Manifest.permission.BLUETOOTH_CONNECT))
            .put("nearbyWifi",
                android.os.Build.VERSION.SDK_INT < 33 || granted(android.Manifest.permission.NEARBY_WIFI_DEVICES))
            .put("sdk", android.os.Build.VERSION.SDK_INT)
    }

    private fun resolveOnUi(callbackId: String, block: () -> JSONObject) {
        webView.post {
            runCatching(block)
                .onSuccess { resolve(callbackId, it) }
                .onFailure { reject(callbackId, "UI_FAILED", it.message ?: "action failed") }
        }
    }

    private fun ok(data: Any): String = JSONObject().put("ok", true).put("data", data).toString()

    private fun resolve(callbackId: String, data: Any) {
        if (callbackId.isBlank() || callbackId.startsWith("sync_")) return
        val payload = JSONObject().put("ok", true).put("data", data).toString()
        val script = "(function(){var b=window.__auroraBridge;if(b&&b.resolve)b.resolve(${JSONObject.quote(callbackId)},${JSONObject.quote(payload)});})()"
        webView.post { webView.evaluateJavascript(script, null) }
    }

    private fun reject(callbackId: String, code: String, message: String) {
        if (callbackId.isBlank() || callbackId.startsWith("sync_")) return
        val payload = JSONObject().put("code", code).put("message", message).toString()
        val script = "(function(){var b=window.__auroraBridge;if(b&&b.reject)b.reject(${JSONObject.quote(callbackId)},${JSONObject.quote(payload)});})()"
        webView.post { webView.evaluateJavascript(script, null) }
    }

    fun shutdown() {
        io.shutdownNow()
        apps.trim()
    }
}
