package org.aurex.assistant

import android.Manifest
import android.app.*
import android.app.job.*
import android.content.*
import android.content.pm.PackageManager
import android.os.*
import android.provider.Settings
import org.json.JSONArray
import java.text.DateFormat
import java.util.Date

private const val CHANNEL = "local_reminders"
private fun Context.store() = getSharedPreferences("phone_tools", Context.MODE_PRIVATE)
private fun Context.jobs() = getSystemService(JobScheduler::class.java)
private fun Context.notifications() = getSystemService(NotificationManager::class.java)
private fun stamp(ms:Long) = DateFormat.getDateTimeInstance(DateFormat.SHORT,DateFormat.SHORT).format(Date(ms))

class ReminderJob : JobService() {
    override fun onStartJob(params:JobParameters):Boolean {
        val id = params.jobId
        if (!store().contains("note$id")) return false
        // Leave the text behind the device credential gate, even on unlocked notification shades.
        val tap = PendingIntent.getActivity(this,0,Intent(this,MainActivity::class.java)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP),PendingIntent.FLAG_IMMUTABLE)
        val alert = Notification.Builder(this,CHANNEL)
            .setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("AUREX reminder")
            .setContentText("Private reminder due.")
            .setVisibility(Notification.VISIBILITY_PRIVATE)
            .setContentIntent(tap).setAutoCancel(true).build()
        if (Build.VERSION.SDK_INT < 33 || checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED) {
            try { notifications().notify(id,alert) } catch (_:SecurityException) { /* still in list */ }
        }
        return false
    }
    override fun onStopJob(params:JobParameters) = true
}

class PhoneTools(private val host: Activity) {
    private val prefs = host.store()
    private val ids = 7101..7120
    fun battery():String {
        val level = host.getSystemService(BatteryManager::class.java).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        return if(level in 0..100) "Battery $level%" else "Battery level unavailable"
    }
    fun time() = stamp(System.currentTimeMillis())

    private fun schedule(q:String):String {
        val delay = PocketAgent.delay(q)
        if(delay==0L) return "Invalid reminder. Maximum 7 days."
        val id = ids.firstOrNull { !prefs.contains("note$it") } ?: return "Reminder limit reached."
        val manager = host.notifications()
        manager.createNotificationChannel(NotificationChannel(CHANNEL,"Local reminders",NotificationManager.IMPORTANCE_DEFAULT))
        if(Build.VERSION.SDK_INT>=33 && host.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED) {
            host.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),731)
            return "Notification permission required. Reminder unscheduled."
        }
        if(!manager.areNotificationsEnabled() || manager.getNotificationChannel(CHANNEL)?.importance == NotificationManager.IMPORTANCE_NONE)
            return "Reminder notifications disabled."
        val due = System.currentTimeMillis()+delay
        val job = JobInfo.Builder(id,ComponentName(host,ReminderJob::class.java))
            .setMinimumLatency(delay).setOverrideDeadline(delay+60000L).setPersisted(true).build()
        prefs.edit().putString("note$id",PocketAgent.reminder(q)).putLong("due$id",due).apply()
        if(runCatching { host.jobs().schedule(job) }.getOrNull()!=JobScheduler.RESULT_SUCCESS) {
            prefs.edit().remove("note$id").remove("due$id").apply()
            return "Android could not schedule this reminder."
        }
        return "Reminder #$id set for ${stamp(due)}. Android may delay delivery."
    }
    private fun launch(action:String):String = try {
        host.startActivity(Intent(action))
        "Opened"
    } catch (_:ActivityNotFoundException) { "No compatible app installed." }
      catch (_:SecurityException) { "Android blocked this shortcut." }

    private fun launchCategory(category:String):String = try {
        host.startActivity(Intent.makeMainSelectorActivity(Intent.ACTION_MAIN,category))
        "Opened"
    } catch (_:RuntimeException) { "No compatible app available." }

    // Only direct input from the unlocked panel reaches this dispatcher.
    fun command(q:String):String? {
        Automation.command(host,q) { action -> command(action) }?.let { return it }
        val key = q.lowercase()
        return when {
            key=="help" -> "Notes · Reminders · Routines · Automation · Phone"
            key=="routines" || key.startsWith("every ") || key.startsWith("stop routine ") -> Routines.command(host,q)
            key=="volume up" || key=="volume down" -> {
                val audio=host.getSystemService(android.media.AudioManager::class.java)
                try {
                    audio.adjustStreamVolume(android.media.AudioManager.STREAM_MUSIC,if(key=="volume up") 1 else -1,android.media.AudioManager.FLAG_SHOW_UI)
                    "Media volume ${audio.getStreamVolume(android.media.AudioManager.STREAM_MUSIC)}"
                } catch (_:SecurityException) { "Android blocked volume adjustment." }
            }
            key.startsWith("timer ") -> {
                val mins=key.removePrefix("timer ").removeSuffix(" minutes").removeSuffix(" minute").toIntOrNull()
                if(mins==null || mins !in 1..1440) return "Invalid timer duration."
                try {
                    host.startActivity(Intent(android.provider.AlarmClock.ACTION_SET_TIMER)
                        .putExtra(android.provider.AlarmClock.EXTRA_LENGTH,mins*60)
                        .putExtra(android.provider.AlarmClock.EXTRA_SKIP_UI,false))
                    "Timer opened."
                }catch (_:RuntimeException){ "Timer unavailable." }
            }
            key=="open display" -> launch(Settings.ACTION_DISPLAY_SETTINGS)
            key=="open battery" -> launch(Settings.ACTION_BATTERY_SAVER_SETTINGS)
            key=="open calculator" -> launchCategory(Intent.CATEGORY_APP_CALCULATOR)
            key=="open calendar" -> launchCategory(Intent.CATEGORY_APP_CALENDAR)
            key=="open maps" -> launchCategory(Intent.CATEGORY_APP_MAPS)
            key=="open email" -> launchCategory(Intent.CATEGORY_APP_EMAIL)
            key=="time" -> time()
            key=="battery" -> battery()
            key.startsWith("calculate ") -> PocketAgent.calc(q.substringAfter(' '))
            key.startsWith("remember ") || key=="notes" || key.startsWith("forget note ") -> {
                val list=JSONArray(prefs.getString("notes","[]") ?: "[]")
                when {
                    key=="notes" -> (0 until list.length()).joinToString("\n") { "${it+1}. ${list.getString(it)}" }.ifEmpty { "No saved notes." }
                    key.startsWith("remember ") -> {
                        if(list.length()>=30) return "Note limit reached."
                        prefs.edit().putString("notes",list.put(q.substringAfter(' ').trim()).toString()).apply()
                        "Saved on this phone."
                    }
                    else -> {
                        val n=key.substringAfterLast(' ').toIntOrNull()
                        if(n==null || n !in 1..list.length()) return "Unknown note."
                        list.remove(n-1)
                        prefs.edit().putString("notes",list.toString()).apply()
                        "Note removed."
                    }
                }
            }
            key.startsWith("remind me ") -> schedule(q)
            key=="reminders" -> ids.filter { prefs.contains("note$it") }.sortedBy { prefs.getLong("due$it",0) }
                .joinToString("\n") { "#$it · ${stamp(prefs.getLong("due$it",0))}\n${prefs.getString("note$it","")}" }
                .ifEmpty { "No reminders." }
            key.startsWith("cancel reminder ") -> {
                val id=key.substringAfterLast(' ').removePrefix("#").toIntOrNull()
                if(id==null || id !in ids || !prefs.contains("note$id")) return "Unknown reminder."
                host.jobs().cancel(id)
                host.notifications().cancel(id)
                prefs.edit().remove("note$id").remove("due$id").apply()
                "Reminder removed."
            }
            key=="open camera" -> launch(android.provider.MediaStore.INTENT_ACTION_STILL_IMAGE_CAMERA)
            key=="open dialer" -> launch(Intent.ACTION_DIAL)
            key=="open wifi" -> launch(Settings.ACTION_WIFI_SETTINGS)
            key=="open bluetooth" -> launch(Settings.ACTION_BLUETOOTH_SETTINGS)
            key=="open sound" -> launch(Settings.ACTION_SOUND_SETTINGS)
            else -> null
        }
    }
}
