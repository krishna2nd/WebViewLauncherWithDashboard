package com.aurora.launcher

import android.Manifest
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts

/**
 * Plain-language permission screen. Each card explains why the launcher needs
 * a permission and deep-links to the exact system screen. Denials are fine:
 * the web UI degrades to an "unavailable" state instead of showing fake data.
 */
class PermissionsActivity : ComponentActivity() {

    private val runtimeLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { finish() }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val scroll = ScrollView(this)
        val column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 64, 48, 64)
            setBackgroundColor(Color.parseColor("#0B1020"))
        }
        scroll.addView(column)

        column.addView(title("Permissions"))
        column.addView(bodyText(
            "Aurora asks only for access it can actually use. You can deny any item. " +
                "The launcher then shows an 'unavailable' label instead of invented data.",
        ))

        column.addView(permissionCard(
            "Notification access",
            "Shows notification titles, text and app names in the alerts popover, and lets you clear them. " +
                "Aurora does not store notification content.",
            "Open notification access",
        ) { startActivity(Intent("android.settings.ACTION_NOTIFICATION_LISTENER_SETTINGS")) })

        column.addView(permissionCard(
            "Usage access",
            "Shows recently used apps in the task manager. Android lets normal apps read usage, not kill apps. " +
                "Cards offer 'switch' and a clear explanation only.",
            "Open usage access",
        ) { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) })

        column.addView(permissionCard(
            "Location / nearby Wi-Fi",
            "Android 8+ hides Wi-Fi scan results without location. Needed for SSID, signal and network list.",
            "Grant now",
        ) {
            val perms = mutableListOf(Manifest.permission.ACCESS_FINE_LOCATION)
            if (Build.VERSION.SDK_INT >= 33) perms += Manifest.permission.NEARBY_WIFI_DEVICES
            runtimeLauncher.launch(perms.toTypedArray())
        })

        column.addView(permissionCard(
            "Nearby Bluetooth devices",
            "Lists paired Bluetooth devices and their connection state.",
            "Grant now",
        ) {
            if (Build.VERSION.SDK_INT >= 31) {
                runtimeLauncher.launch(arrayOf(Manifest.permission.BLUETOOTH_CONNECT, Manifest.permission.BLUETOOTH_SCAN))
            } else {
                runtimeLauncher.launch(arrayOf(Manifest.permission.ACCESS_FINE_LOCATION))
            }
        })

        column.addView(permissionCard(
            "App list",
            "QUERY_ALL_PACKAGES shows every launchable app. Required for a complete launcher grid.",
            "All apps are requested in the manifest",
        ) { })

        column.addView(permissionCard(
            "Battery optimisation",
            "Optional. Exempting Aurora keeps the notification relay and stat sampling responsive.",
            "Open battery settings",
        ) { startActivity(Intent(Settings.ACTION_IGNORE_BATTERY_OPTIMIZATION_SETTINGS)) })

        column.addView(Button(this).apply {
            text = "Back to launcher"
            setOnClickListener {
                startActivity(
                    Intent(this@PermissionsActivity, MainActivity::class.java)
                        .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP),
                )
                finish()
            }
        })

        setContentView(scroll)
    }

    private fun title(text: String) = TextView(this).apply {
        this.text = text
        textSize = 28f
        setTextColor(Color.WHITE)
        typeface = Typeface.DEFAULT_BOLD
        setPadding(0, 0, 0, 24)
    }

    private fun bodyText(text: String) = TextView(this).apply {
        this.text = text
        textSize = 15f
        setTextColor(Color.parseColor("#B9C2D8"))
        setPadding(0, 0, 0, 32)
    }

    private fun permissionCard(heading: String, description: String, action: String, onClick: () -> Unit) =
        LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(32, 28, 32, 28)
            setBackgroundColor(Color.parseColor("#151C33"))
            addView(TextView(this@PermissionsActivity).apply {
                text = heading
                textSize = 18f
                setTextColor(Color.WHITE)
                typeface = Typeface.DEFAULT_BOLD
                setPadding(0, 0, 0, 10)
            })
            addView(TextView(this@PermissionsActivity).apply {
                text = description
                textSize = 14f
                setTextColor(Color.parseColor("#B9C2D8"))
                setPadding(0, 0, 0, 18)
            })
            addView(Button(this@PermissionsActivity).apply {
                text = action
                setOnClickListener { onClick() }
            })
            val params = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT,
            )
            params.bottomMargin = 28
            layoutParams = params
        }
}
