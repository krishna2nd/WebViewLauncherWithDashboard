package com.aurora.launcher.util

import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.AdaptiveIconDrawable
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.os.Build
import android.util.Base64
import android.util.LruCache
import java.io.ByteArrayOutputStream
import org.json.JSONArray
import org.json.JSONObject

/**
 * Package queries and icon loading. Icons are encoded as small PNG data URIs and
 * kept in a size-bounded LRU (cleared on TRIM_MEMORY events).
 */
class AppsRepository(private val context: Context) {

    private val pm: PackageManager = context.packageManager
    private val iconCache = object : LruCache<String, String>(96) {
        override fun sizeOf(key: String, value: String): Int = value.length / 1024
    }

    data class AppEntry(
        val packageName: String,
        val label: String,
        val activity: String,
        val system: Boolean,
    )

    fun launchableApps(): List<AppEntry> {
        val launcherApps = context.getSystemService(android.content.pm.LauncherApps::class.java)
        val entries = mutableListOf<AppEntry>()
        if (launcherApps != null) {
            val activities = launcherApps.getActivityList(null, android.os.Process.myUserHandle())
            for (info in activities) {
                entries += AppEntry(
                    packageName = info.applicationInfo.packageName,
                    label = info.label?.toString() ?: info.applicationInfo.packageName,
                    activity = info.componentName.className,
                    system = (info.applicationInfo.flags and android.content.pm.ApplicationInfo.FLAG_SYSTEM) != 0,
                )
            }
        }
        return entries.distinctBy { it.packageName }.sortedBy { it.label.lowercase() }
    }

    fun appsJson(withIcons: Boolean): String {
        val array = JSONArray()
        for (app in launchableApps()) {
            val item = JSONObject()
                .put("packageName", app.packageName)
                .put("label", app.label)
                .put("activity", app.activity)
                .put("system", app.system)
            if (withIcons) item.put("icon", iconDataUrl(app.packageName) ?: JSONObject.NULL)
            array.put(item)
        }
        return array.toString()
    }

    fun iconDataUrl(packageName: String): String? {
        synchronized(iconCache) { iconCache.get(packageName) }?.let { return it }
        return try {
            val drawable = pm.getApplicationIcon(packageName)
            val bitmap = drawableToBitmap(drawable, ICON_PX)
            val out = ByteArrayOutputStream()
            bitmap.compress(Bitmap.CompressFormat.PNG, 90, out)
            val url = "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            synchronized(iconCache) { iconCache.put(packageName, url) }
            url
        } catch (e: Exception) {
            null
        }
    }

    fun appInfoIntent(packageName: String): Intent =
        Intent(android.provider.Settings.ACTION_APPLICATION_DETAILS_SETTINGS)
            .setData(android.net.Uri.parse("package:$packageName"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun launchIntent(packageName: String): Intent? =
        pm.getLaunchIntentForPackage(packageName)?.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun uninstallIntent(packageName: String): Intent =
        Intent(Intent.ACTION_DELETE)
            .setData(android.net.Uri.parse("package:$packageName"))
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)

    fun trim() = iconCache.evictAll()

    private fun drawableToBitmap(drawable: Drawable, sizePx: Int): Bitmap {
        if (drawable is BitmapDrawable && drawable.bitmap != null) {
            return Bitmap.createScaledBitmap(drawable.bitmap, sizePx, sizePx, true)
        }
        val bitmap = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bitmap)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && drawable is AdaptiveIconDrawable) {
            drawable.setBounds(0, 0, sizePx, sizePx)
        } else {
            drawable.setBounds(0, 0, sizePx, sizePx)
        }
        drawable.draw(canvas)
        return bitmap
    }

    companion object {
        private const val ICON_PX = 128
    }
}
