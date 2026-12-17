package org.aurex.assistant

import android.app.job.*
import android.content.*
import android.os.*
import java.io.File
import java.util.Date
import java.text.DateFormat
import java.util.UUID

object Routines {
    private val slots=8101..8108
    private fun prefs(c:Context)=c.getSharedPreferences("routines",Context.MODE_PRIVATE)
    private fun scheduler(c:Context)=c.getSystemService(JobScheduler::class.java)
    fun command(c:Context,q:String):String {
        val data=prefs(c)
        if(q.equals("routines",true)) return slots.filter { data.contains("task$it") }.joinToString("\n\n") {
            val state=if(scheduler(c).getPendingJob(it)==null) "Stopped" else "Scheduled"
            "#$it · $state · every ${data.getLong("interval$it",0)} min\n${data.getString("task$it","")}\n${data.getString("last$it","No results yet")}"
        }.ifEmpty { "No routines. Try every 60 minutes battery" }
        if(q.startsWith("stop routine ",true)){
            val id=q.substringAfterLast(' ').removePrefix("#").toIntOrNull()
            if(id==null || id !in slots || !data.contains("task$id")) return "Type routines to find the number."
            data.edit().remove("token$id").remove("task$id").remove("last$id").remove("interval$id").apply()
            scheduler(c).cancel(id)
            return "Routine and saved result removed."
        }
        val match=Regex("every ([0-9]{1,4}) minutes (battery|briefing|ask .+)",RegexOption.IGNORE_CASE).matchEntire(q)
            ?: return "Try every 60 minutes briefing or every 120 minutes ask Suggest a stretch"
        val minutes=match.groupValues[1].toLong()
        val task=match.groupValues[2]
        if(minutes !in 15L..1440L) return "Choose 15 to 1440 minutes."
        if(task.startsWith("ask ",true)){
            if(!File(c.noBackupFilesDir,"qwen-05b-q8.task").isFile) return "Download the model first."
            if(task.toByteArray().size>320) return "Use a shorter question."
        }
        val id=slots.firstOrNull { !data.contains("task$it") } ?: return "Stop a routine first."
        val token=UUID.randomUUID().toString()
        val job=JobInfo.Builder(id,ComponentName(c,RoutineJob::class.java))
            .setPersisted(true).setPeriodic(minutes*60000L)
            .setRequiresBatteryNotLow(task.startsWith("ask ",true))
            .setExtras(PersistableBundle().apply { putString("token",token) }).build()
        // The worker may run in a fresh process as soon as Android accepts this job.
        if(!data.edit().putString("token$id",token).putString("task$id",task)
                .putLong("interval$id",minutes).commit()) return "Could not save this routine."
        if(runCatching { scheduler(c).schedule(job) }.getOrNull()!=JobScheduler.RESULT_SUCCESS) {
            data.edit().remove("token$id").remove("task$id").remove("interval$id").apply()
            return "Android could not schedule this routine."
        }
        return "Scheduled #$id. Android may delay runs. Type routines for results or stop routine $id to remove."
    }
    fun active(c:Context,id:Int,token:String)=prefs(c).getString("token$id",null)==token
    fun task(c:Context,id:Int)=prefs(c).getString("task$id",null)
    fun save(c:Context,id:Int,answer:String){
        prefs(c).edit().putString("last$id",DateFormat.getDateTimeInstance().format(Date())+" · "+answer.take(1200)).apply()
    }
}

class RoutineJob: JobService() {
    private val running=mutableMapOf<Int,JobParameters>()
    override fun onStartJob(params:JobParameters):Boolean {
        val id=params.jobId
        val token=params.extras.getString("token") ?: return false
        if(!Routines.active(this,id,token)) return false
        val task=Routines.task(this,id) ?: return false
        running[id]=params
        LocalAgent.worker.execute {
            if(!Routines.active(this,id,token)) return@execute
            val answer=try {
                when {
                    task.equals("battery",true) -> LocalAgent.battery(this)
                    task.equals("briefing",true) -> {
                        val prefs=getSharedPreferences("phone_tools",Context.MODE_PRIVATE)
                        val due=(7101..7120).count { prefs.getLong("due$it",Long.MAX_VALUE)<=System.currentTimeMillis() }
                        "${LocalAgent.battery(this)} · $due reminders due · ${filesDir.usableSpace/1000000} MB free"
                    }
                    task.startsWith("ask ",true) -> LocalAgent.run(this,task.drop(4))
                    else -> "Unknown routine"
                }
            } catch (_:Exception) { "Run failed. Check model and memory." }
              catch (_:LinkageError) { "Runtime unavailable." }
              catch (_:OutOfMemoryError) { "Low memory." }
            Handler(Looper.getMainLooper()).post {
                if(running[id]===params){
                    running.remove(id)
                    if(Routines.active(this,id,token)) Routines.save(this,id,answer)
                    jobFinished(params,false)
                }
            }
        }
        return true
    }
    override fun onStopJob(params:JobParameters):Boolean {
        if(running[params.jobId]===params)running.remove(params.jobId)
        return true
    }
}
