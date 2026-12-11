# @JavascriptInterface methods are called through reflection by the WebView.
-keepclassmembers class com.aurora.launcher.bridge.LauncherBridge {
    public *;
}
-keep class com.aurora.launcher.bridge.** { *; }
