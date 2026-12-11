package com.aurora.launcher.receivers

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import com.aurora.launcher.bridge.LauncherEvents
import com.aurora.launcher.util.AppsRepository
import org.json.JSONObject

class PackageChangeReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val packageName = intent.data?.schemeSpecificPart
        AppsRepository(context.applicationContext).trim()
        LauncherEvents.emit(
            "packages:changed",
            JSONObject()
                .put("action", intent.action ?: "")
                .put("packageName", packageName ?: JSONObject.NULL),
        )
    }
}
