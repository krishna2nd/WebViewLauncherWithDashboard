package com.aurora.launcher

import android.app.Application
import android.content.Context

class LauncherApp : Application() {
    override fun onCreate() {
        super.onCreate()
        appContext = applicationContext
    }

    companion object {
        lateinit var appContext: Context
            private set
    }
}
