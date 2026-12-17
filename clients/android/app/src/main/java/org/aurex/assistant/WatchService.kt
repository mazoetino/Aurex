package org.aurex.assistant

import android.Manifest
import android.app.*
import android.content.*
import android.content.pm.PackageManager
import android.os.*

class WatchService:Service() {
    companion object {
        private const val channel="power_rules"
        private const val stop="org.aurex.STOP_RULES"
        private const val notification=9040
        private const val day=86400000L
        var live=false
            private set
        private fun data(c:Context)=c.getSharedPreferences("monitor",Context.MODE_PRIVATE)
        fun command(a:Activity,q:String):String {
            val p=data(a)
            val intent=Intent(a,WatchService::class.java)
            if(q=="stop monitor"){
                p.edit().putBoolean("enabled",false).apply()
                a.stopService(intent)
                return "Power monitor stopped. Scheduled routines are separate."
            }
            if(q=="monitor status"){
                val start=p.getLong("start",-1)
                if(start<0)return "No session yet. Type start monitor."
                val last=p.getLong("last",start)
                val span=last-start
                val gap=p.getLong("gap",0)
                val restarts=p.getInt("restarts",0)
                val state=if(live)"Running" else "Stopped"
                val verdict=when {
                    gap>120000L || restarts>0 -> "Interruptions detected"
                    span>=day -> "24 hours sampled within tolerance"
                    else -> "24-hour test incomplete"
                }
                return "$state · $verdict\nObserved ${span/60000} min · ${p.getInt("count",0)} checks\nLongest interval ${gap/1000}s · $restarts restarts\nOne check per minute. Sleep can delay checks. This measures the power monitor only."
            }
            if(live)return "Monitor already active. Type monitor status."
            if(Build.VERSION.SDK_INT>=33 && a.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
                a.requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS),732)
                return "Allow notifications, then submit start monitor again."
            }
            val manager=a.getSystemService(NotificationManager::class.java)
            manager.createNotificationChannel(NotificationChannel(channel,"Power automation",NotificationManager.IMPORTANCE_LOW))
            if(!manager.areNotificationsEnabled() || manager.getNotificationChannel(channel)?.importance==NotificationManager.IMPORTANCE_NONE)
                return "Enable power automation notifications first."
            return try {
                a.startForegroundService(intent.setAction("start"))
                "Starting power monitor. Check monitor status. Stop anytime from the notification."
            }catch(_:RuntimeException){ "Could not start. Keep AUREX visible and retry." }
        }
    }
    private val handler=Handler(Looper.getMainLooper())
    private val receiver=object:BroadcastReceiver(){
        override fun onReceive(context:Context,intent:Intent){
            if(!live || !data(context).getBoolean("enabled",false))return
            when(intent.action){
                Intent.ACTION_POWER_CONNECTED -> Automation.event(context,true)
                Intent.ACTION_POWER_DISCONNECTED -> Automation.event(context,false)
            }
            tick()
        }
    }
    private val pulse=object:Runnable {
        override fun run(){
            tick()
            handler.postDelayed(this,60000L)
        }
    }
    private fun tick(){
        val p=data(this)
        val now=SystemClock.elapsedRealtime()
        val delta=now-p.getLong("last",now)
        p.edit().putLong("last",now).putLong("gap",maxOf(delta,p.getLong("gap",0)))
            .putInt("count",p.getInt("count",0)+1).apply()
    }
    override fun onBind(intent:Intent?) : IBinder?=null
    override fun onStartCommand(intent:Intent?,flags:Int,startId:Int):Int {
        val p=data(this)
        if(intent?.action==stop || (intent==null && !p.getBoolean("enabled",false))){
            p.edit().putBoolean("enabled",false).apply()
            stopSelf()
            return START_NOT_STICKY
        }
        if(live)return START_STICKY
        val action=PendingIntent.getService(this,1,Intent(this,WatchService::class.java).setAction(stop),PendingIntent.FLAG_IMMUTABLE)
        val tap=PendingIntent.getActivity(this,2,Intent(this,MainActivity::class.java),PendingIntent.FLAG_IMMUTABLE)
        val notice=Notification.Builder(this,channel).setSmallIcon(android.R.drawable.ic_popup_reminder)
            .setContentTitle("AUREX power monitor").setContentText("Watching charger changes · Tap to open")
            .setContentIntent(tap).setOngoing(true)
            .addAction(Notification.Action.Builder(android.graphics.drawable.Icon.createWithResource(this,android.R.drawable.ic_delete),"Stop",action).build()).build()
        try {
            startForeground(notification,notice)
            val filter=IntentFilter(Intent.ACTION_POWER_CONNECTED).apply { addAction(Intent.ACTION_POWER_DISCONNECTED) }
            if(Build.VERSION.SDK_INT>=33)registerReceiver(receiver,filter,RECEIVER_NOT_EXPORTED)
            else registerReceiver(receiver,filter)
        }catch(_:RuntimeException){stopSelf();return START_NOT_STICKY}
        if(intent==null) p.edit().putInt("restarts",p.getInt("restarts",0)+1).apply()
        else p.edit().clear().putBoolean("enabled",true).putLong("start",SystemClock.elapsedRealtime()).apply()
        live=true
        pulse.run()
        return START_STICKY
    }
    override fun onDestroy(){
        handler.removeCallbacks(pulse)
        if(live)unregisterReceiver(receiver)
        live=false
        super.onDestroy()
    }
}
