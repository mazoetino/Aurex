package org.aurex.assistant

import android.app.*
import android.content.*
import android.media.AudioManager
import android.os.BatteryManager

object Automation {
    private val label=Regex("[a-z0-9 ]{1,24}")
    private val media=Regex("media ([0-9]{1,2}|100)%?")
    private val launches=setOf("open camera","open dialer","open wifi","open bluetooth","open sound",
        "open maps","open calendar","open calculator","open email","open display","open battery")
    private fun prefs(c:Context)=c.getSharedPreferences("sequences",Context.MODE_PRIVATE)
    private fun steps(body:String)=body.split(Regex(" +then +")).map { it.trim() }
    fun valid(body:String,background:Boolean):Boolean {
        val parts=steps(body)
        return parts.size in 1..5 && parts.withIndex().all { (i,step) ->
            media.matches(step) || step in setOf("battery","time","briefing") ||
                (!background && i==parts.lastIndex && step in launches)
        }
    }
    private fun execute(c:Context,body:String,launch:((String)->String?)?):String {
        if(!valid(body,launch==null)) return "Unsupported steps. Type automation help."
        val results=mutableListOf<String>()
        for(step in steps(body)) {
            try {
                results+=when(step) {
                    "battery" -> LocalAgent.battery(c)
                    "time" -> java.text.DateFormat.getTimeInstance().format(java.util.Date())
                    "briefing" -> {
                        val p=c.getSharedPreferences("phone_tools",Context.MODE_PRIVATE)
                        val due=(7101..7120).count { p.getLong("due$it",Long.MAX_VALUE)<=System.currentTimeMillis() }
                        "${LocalAgent.battery(c)} · $due reminders due · ${c.filesDir.usableSpace/1000000} MB free"
                    }
                    in launches -> launch?.invoke(step) ?: "Unavailable"
                    else -> {
                        val percent=media.matchEntire(step)!!.groupValues[1].toInt()
                        val audio=c.getSystemService(AudioManager::class.java)
                        val stream=AudioManager.STREAM_MUSIC
                        val max=audio.getStreamMaxVolume(stream)
                        if(audio.isVolumeFixed) return "Fixed media volume on this device."
                        audio.setStreamVolume(stream,(max*percent+50)/100,0)
                        "Media volume ${audio.getStreamVolume(stream)}/$max"
                    }
                }
            }catch(_:RuntimeException){ results+="Stopped at $step";break }
        }
        return results.joinToString("\n")
    }
    fun event(c:Context,connected:Boolean):String? {
        val key=if(connected)"charging" else "unplugged"
        val action=prefs(c).getString("on $key",null) ?: return null
        val result=execute(c,action,null)
        prefs(c).edit().putString("latest","${java.util.Date()} · $key\n$result").apply()
        return result
    }
    fun command(host:Activity,input:String,launch:(String)->String?):String? {
        val q=input.lowercase().trim()
        val p=prefs(host)
        return when {
            q=="automation help" -> """Try these commands
save focus as media 20 then briefing then open calendar
run focus
delete shortcut focus
when charging media 30 then briefing
when unplugged media 10
clear charging
clear unplugged
automations
start monitor · monitor status · stop monitor

Power rules run only while the monitor is active. They change media volume or record battery, time and briefing results. Only manual shortcuts can open apps, as their final step. Settings and latest result stay on this phone."""
            q=="automations" -> p.all.toSortedMap().entries.joinToString("\n") { "${it.key} · ${it.value}" }.ifBlank { "No actions saved. Type automation help." }
            q.startsWith("save ") && " as " in q -> {
                val name=q.substringAfter("save ").substringBefore(" as ").trim()
                val body=q.substringAfter(" as ").trim()
                if(!label.matches(name)||!valid(body,false)) return "Invalid shortcut. Type automation help."
                if(!p.contains("shortcut $name") && p.all.size>=35) return "Remove an old shortcut first."
                p.edit().putString("shortcut $name",body).apply()
                "Saved. Type run $name."
            }
            q.startsWith("run ") -> {
                val body=p.getString("shortcut "+q.drop(4),null) ?: return "Unknown shortcut. Type automations."
                execute(host,body,launch)
            }
            q.startsWith("delete shortcut ") -> {
                p.edit().remove(q.drop(7)).apply()
                "Shortcut removed."
            }
            q.startsWith("when charging ") || q.startsWith("when unplugged ") -> {
                val key=q.split(" ")[1]
                val body=q.substringAfter("when $key ").trim()
                if(!valid(body,true))return "Power rules allow media 0–100, battery, time and briefing only."
                p.edit().putString("on $key",body).apply()
                "Saved for the next $key event. "+if(WatchService.live)"Monitor active." else "Type start monitor to enable."
            }
            q=="clear charging" || q=="clear unplugged" -> {
                p.edit().remove("on "+q.drop(6)).apply()
                "Power rule removed."
            }
            q=="start monitor" || q=="stop monitor" || q=="monitor status" -> WatchService.command(host,q)
            media.matches(q) -> execute(host,q,null)
            else -> null
        }
    }
}
