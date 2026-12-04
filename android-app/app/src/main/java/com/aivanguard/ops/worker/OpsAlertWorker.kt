package com.aivanguard.ops.worker

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.os.Build
import androidx.core.app.NotificationCompat
import androidx.work.CoroutineWorker
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.WorkerParameters
import com.aivanguard.ops.MainActivity
import com.aivanguard.ops.data.OpsApiClient
import com.aivanguard.ops.data.SettingsStore
import java.util.concurrent.TimeUnit

class OpsAlertWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        val settings = SettingsStore(applicationContext)
        if (!settings.notificationsEnabled) return Result.success()

        return try {
            val api = OpsApiClient(settings)
            val events = api.fetchEvents(limit = 15)
            if (events.isEmpty()) return Result.success()

            val lastSeen = settings.lastSeenEventId
            val newest = events.first()

            if (lastSeen == null) {
                settings.lastSeenEventId = newest.id
                return Result.success()
            }

            if (newest.id != lastSeen) {
                val unseen = events.takeWhile { it.id != lastSeen }
                val highSignal = unseen.filter {
                    it.type in setOf(
                        "payment",
                        "order_created",
                        "inbound_reply",
                        "studio_submission",
                        "preview_page_viewed",
                        "booking_confirmed",
                        "fulfillment"
                    )
                }

                if (highSignal.isNotEmpty()) {
                    val top = highSignal.first()
                    showNotification(
                        applicationContext,
                        title = "AI Vanguard (${highSignal.size} new update${if (highSignal.size > 1) "s" else ""})",
                        body = top.message
                    )
                }
                settings.lastSeenEventId = newest.id
            }
            Result.success()
        } catch (_: Exception) {
            Result.retry()
        }
    }

    companion object {
        const val CHANNEL_ID = "aiv_ops_alerts"
        private const val WORK_NAME = "aiv_ops_background_poll"

        fun ensureChannel(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "AI Vanguard Business Alerts",
                    NotificationManager.IMPORTANCE_HIGH
                ).apply {
                    description = "Live GBP payments, prospect preview opens, AI bookings, and replies."
                }
                mgr.createNotificationChannel(channel)
            }
        }

        fun schedule(context: Context) {
            ensureChannel(context)
            val req = PeriodicWorkRequestBuilder<OpsAlertWorker>(15, TimeUnit.MINUTES).build()
            WorkManager.getInstance(context).enqueueUniquePeriodicWork(
                WORK_NAME,
                ExistingPeriodicWorkPolicy.KEEP,
                req
            )
        }

        fun showNotification(context: Context, title: String, body: String) {
            ensureChannel(context)
            val intent = Intent(context, MainActivity::class.java).apply {
                flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP
            }
            val pending = PendingIntent.getActivity(
                context,
                1001,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            val notif = NotificationCompat.Builder(context, CHANNEL_ID)
                .setSmallIcon(android.R.drawable.ic_dialog_info)
                .setContentTitle(title)
                .setContentText(body)
                .setStyle(NotificationCompat.BigTextStyle().bigText(body))
                .setPriority(NotificationCompat.PRIORITY_HIGH)
                .setAutoCancel(true)
                .setContentIntent(pending)
                .build()

            val mgr = context.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            mgr.notify((System.currentTimeMillis() % 100000).toInt(), notif)
        }
    }
}
