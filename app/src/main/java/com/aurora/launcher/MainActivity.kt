package com.aurora.launcher

import android.annotation.SuppressLint
import android.content.Intent
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.SystemClock
import android.view.View
import android.util.Log
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceError
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.FrameLayout
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebViewAssetLoader
import com.aurora.launcher.bridge.LauncherBridge
import com.aurora.launcher.bridge.LauncherEvents
import org.json.JSONObject

/**
 * Thin native shell: one full-screen, hardware-accelerated WebView plus the
 * launcher intent filters. Everything visual lives in the web bundle.
 */
class MainActivity : ComponentActivity() {

    private lateinit var webView: WebView
    private lateinit var bridge: LauncherBridge
    private lateinit var assetLoader: WebViewAssetLoader

    private val permissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions(),
    ) { result ->
        result.forEach { (name, granted) -> LauncherEvents.permissionResult(name, granted) }
    }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        WindowCompat.setDecorFitsSystemWindows(window, false)
        window.addFlags(WindowManager.LayoutParams.FLAG_HARDWARE_ACCELERATED)
        hideSystemBars()
        window.statusBarColor = Color.TRANSPARENT
        window.navigationBarColor = Color.BLACK

        assetLoader = WebViewAssetLoader.Builder()
            .setDomain("appassets.androidplatform.net")
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(Color.BLACK)
            isVerticalScrollBarEnabled = false
            isHorizontalScrollBarEnabled = false
            overScrollMode = View.OVER_SCROLL_NEVER
        }

        val layout = FrameLayout(this)
        layout.addView(
            webView,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT),
        )
        setContentView(layout)

        configureWebView()
        bridge = LauncherBridge(
            context = this,
            webView = webView,
            onRequestPermissions = { perms -> runOnUiThread { permissionLauncher.launch(perms) } },
            onExitLauncher = { moveTaskToBack(true) },
        )
        webView.addJavascriptInterface(bridge, "LauncherNative")

        // Native -> JS events.
        LauncherEvents.attach { json ->
            webView.evaluateJavascript(
                "(function(){var b=window.__auroraBridge;if(b&&b.receive)b.receive(${JSONObject.quote(json)});})()",
                null,
            )
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                // The UI decides first: close a popover, leave edit mode, go to page 0.
                webView.evaluateJavascript(
                    "(function(){var h=window.__auroraHandleBack;if(h&&h())return;" +
                        "var b=window.__auroraBridge;if(b&&b.exitLauncher)b.exitLauncher();})()",
                    null,
                )
            }
        })

        ViewCompat.setOnApplyWindowInsetsListener(layout) { _, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout(),
            )
            LauncherEvents.insetsChanged(bars.top, bars.bottom, bars.left, bars.right)
            insets
        }

        webView.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun configureWebView() {
        val settings = webView.settings
        settings.javaScriptEnabled = true
        settings.domStorageEnabled = true
        settings.databaseEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.allowFileAccessFromFileURLs = false
        settings.allowUniversalAccessFromFileURLs = false
        settings.setGeolocationEnabled(false)
        settings.javaScriptCanOpenWindowsAutomatically = false
        settings.mediaPlaybackRequiresUserGesture = true
        settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
        settings.cacheMode = WebSettings.LOAD_DEFAULT
        settings.textZoom = 100
        settings.setSupportZoom(false)
        settings.builtInZoomControls = false
        settings.displayZoomControls = false
        settings.userAgentString = "${settings.userAgentString} AuroraLauncher/1.0"
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUGGABLE_WEBVIEW)

        webView.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                // Only the asset loader domain may serve local content.
                if (request.url.host == "appassets.androidplatform.net") {
                    return assetLoader.shouldInterceptRequest(request.url)
                }
                return null
            }

            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url
                if (url.host == "appassets.androidplatform.net") return false
                // Never navigate the launcher WebView away from the app bundle.
                bridge.call(
                    "openUrl",
                    JSONObject().put("url", url.toString()).toString(),
                    "external_${SystemClock.elapsedRealtime()}",
                )
                return true
            }

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                Log.e("AuroraWebView", "onReceivedError ${request.url} code=${error.errorCode} ${error.description}")
                if (request.isForMainFrame) {
                    view.postDelayed({
                        view.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
                    }, 750)
                }
            }

            override fun onReceivedHttpError(view: WebView, request: WebResourceRequest, errorResponse: WebResourceResponse) {
                Log.e("AuroraWebView", "onReceivedHttpError ${request.url} status=${errorResponse.statusCode}")
            }

            override fun onRenderProcessGone(view: WebView, detail: RenderProcessGoneDetail): Boolean {
                // Recover instead of crashing the launcher process.
                (view.parent as? ViewGroup)?.removeView(view)
                view.destroy()
                recreate()
                return true
            }
        }

        webView.webChromeClient = object : WebChromeClient() {
            override fun onPermissionRequest(request: android.webkit.PermissionRequest) {
                request.deny() // The launcher UI never needs camera/mic.
            }
        }
    }

    private fun hideSystemBars() {
        WindowCompat.setDecorFitsSystemWindows(window, false)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            hide(WindowInsetsCompat.Type.systemBars())
            systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
        }
    }

    private fun emitVisibility(visible: Boolean) {
        webView.evaluateJavascript(
            "(function(){window.__auroraVisibility=${if (visible) "true" else "false"};" +
                "document.dispatchEvent(new Event('aurora-visibility'));})()",
            null,
        )
    }

    override fun onResume() {
        super.onResume()
        hideSystemBars()
        emitVisibility(true)
        LauncherEvents.wifiChanged()
        LauncherEvents.bluetoothChanged()
        LauncherEvents.notificationsChanged()
    }

    override fun onPause() {
        emitVisibility(false)
        super.onPause()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        // HOME pressed again: the web UI resets to page 0 / closes overlays.
        webView.evaluateJavascript("window.__auroraHomePressed&&window.__auroraHomePressed()", null)
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= TRIM_MEMORY_RUNNING_LOW) {
            bridge.shutdown()
            webView.evaluateJavascript(
                "(function(){var b=window.__auroraBridge;if(b&&b.receive)" +
                    "b.receive('{\"type\":\"memory:trim\",\"data\":{\"level\":$level}}');})()",
                null,
            )
        }
    }

    override fun onDestroy() {
        LauncherEvents.attach(null)
        if (::webView.isInitialized) {
            webView.removeJavascriptInterface("LauncherNative")
            webView.destroy()
        }
        super.onDestroy()
    }

    companion object {
        private const val TRIM_MEMORY_RUNNING_LOW = 10
    }
}
