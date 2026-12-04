package com.aivanguard.ops.data

import android.content.Context

class SettingsStore(context: Context) {
    private val prefs = context.getSharedPreferences("aivanguard_ops_prefs", Context.MODE_PRIVATE)

    var apiBaseUrl: String
        get() = prefs.getString("api_base_url", DEFAULT_API_BASE) ?: DEFAULT_API_BASE
        set(value) {
            prefs.edit().putString("api_base_url", value.trim().trimEnd('/')).apply()
        }

    var opsPasscode: String
        get() = prefs.getString("ops_passcode", "") ?: ""
        set(value) {
            prefs.edit().putString("ops_passcode", value.trim()).apply()
        }

    var notificationsEnabled: Boolean
        get() = prefs.getBoolean("notifications_enabled", true)
        set(value) {
            prefs.edit().putBoolean("notifications_enabled", value).apply()
        }

    var biometricLockEnabled: Boolean
        get() = prefs.getBoolean("biometric_lock_enabled", true)
        set(value) {
            prefs.edit().putBoolean("biometric_lock_enabled", value).apply()
        }

    var lastSeenEventId: String?
        get() = prefs.getString("last_seen_event_id", null)
        set(value) {
            prefs.edit().putString("last_seen_event_id", value).apply()
        }

    companion object {
        const val DEFAULT_API_BASE = "https://aivanguardd.com/api"
    }
}
