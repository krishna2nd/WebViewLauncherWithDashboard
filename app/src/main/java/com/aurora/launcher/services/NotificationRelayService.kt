package com.aurora.launcher.services

import android.app.Notification
import android.content.Context
import android.content.pm.PackageManager
import android.service.notification.NotificationListenerService
import android.service.notification.StatusBarNotification
import com.aurora.launcher.bridge.LauncherEvents
import org.json.JSONArray
import org.json.JSONObject

/**
 * Mirrors posted notifications into a small in-memory store for the launcher UI.
 * Only what the user granted notification access to is visible. No persistence:
 * privacy and memory both benefit.
 */
class NotificationRelayService : NotificationListenerService() {

    override fun onCreate() {
        super.onCreate()
        instance = this
    }

    override fun onDestroy() {
        if (instance === this) instance = null
        super.onDestroy()
    }

    override fun onListenerConnected() {
        super.onListenerConnected()
        connected = true
        refresh()
    }

    override fun onListenerDisconnected() {
        connected = false
        super.onListenerDisconnected()
        LauncherEvents.emit("notifications:access", JSONObject().put("connected", false))
    }

    override fun onNotificationPosted(sbn: StatusBarNotification) {
        NotificationStore.put(toRecord(sbn))
        LauncherEvents.notificationsChanged()
    }

    override fun onNotificationRemoved(sbn: StatusBarNotification) {
        NotificationStore.remove(sbn.key)
        LauncherEvents.notificationsChanged()
    }

    private fun refresh() {
        val active = activeNotifications ?: emptyArray()
        NotificationStore.replaceAll(active.map { toRecord(it) })
        LauncherEvents.emit("notifications:access", JSONObject().put("connected", true))
        LauncherEvents.notificationsChanged()
    }

    private fun toRecord(sbn: StatusBarNotification): NotificationStore.Record {
        val extras = sbn.notification.extras
        val title = extras.getCharSequence(Notification.EXTRA_TITLE)?.toString().orEmpty()
        val text = (extras.getCharSequence(Notification.EXTRA_TEXT)
            ?: extras.getCharSequence(Notification.EXTRA_BIG_TEXT))?.toString().orEmpty()
        return NotificationStore.Record(
            key = sbn.key,
            packageName = sbn.packageName,
            appLabel = labelFor(sbn.packageName),
            title = title,
            text = text,
            time = sbn.postTime,
            ongoing = sbn.isOngoing,
            category = sbn.notification.category,
        )
    }

    private fun labelFor(pkg: String): String = try {
        val pm = packageManager
        pm.getApplicationLabel(pm.getApplicationInfo(pkg, 0)).toString()
    } catch (e: PackageManager.NameNotFoundException) {
        pkg
    }

    companion object {
        @Volatile
        var connected: Boolean = false
            private set

        @Volatile
        private var instance: NotificationRelayService? = null

        fun clearAll(context: Context) {
            try {
                instance?.cancelAllNotifications()
            } catch (e: SecurityException) {
                // Access was revoked between the check and the call.
            }
            NotificationStore.clear()
            LauncherEvents.notificationsChanged()
        }

        fun dismiss(key: String) {
            try {
                instance?.cancelNotification(key)
            } catch (e: SecurityException) {
                // The store still drops it so the UI stays consistent.
            }
            NotificationStore.remove(key)
            LauncherEvents.notificationsChanged()
        }
    }
}

/** Bounded, thread-safe notification cache (max 30 entries). */
object NotificationStore {
    data class Record(
        val key: String,
        val packageName: String,
        val appLabel: String,
        val title: String,
        val text: String,
        val time: Long,
        val ongoing: Boolean,
        val category: String?,
    )

    private const val MAX = 30
    private val items = LinkedHashMap<String, Record>()
    private val lock = Any()

    fun put(record: Record) = synchronized(lock) {
        items.remove(record.key)
        items[record.key] = record
        while (items.size > MAX) {
            val oldest = items.keys.firstOrNull() ?: break
            items.remove(oldest)
        }
    }

    fun remove(key: String) = synchronized(lock) { items.remove(key); Unit }

    fun clear() = synchronized(lock) { items.clear() }

    fun replaceAll(records: List<Record>) = synchronized(lock) {
        items.clear()
        records.takeLast(MAX).forEach { items[it.key] = it }
    }

    fun snapshot(): List<Record> = synchronized(lock) { items.values.toList() }

    fun toJson(): JSONArray {
        val array = JSONArray()
        snapshot().sortedByDescending { it.time }.forEach { r ->
            array.put(JSONObject()
                .put("key", r.key)
                .put("packageName", r.packageName)
                .put("appLabel", r.appLabel)
                .put("title", r.title)
                .put("text", r.text)
                .put("time", r.time)
                .put("ongoing", r.ongoing)
                .put("category", r.category ?: JSONObject.NULL))
        }
        return array
    }
}
