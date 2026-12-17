package org.aurex.assistant

import android.app.Activity
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.*
import java.io.File

// Lab-only APK with a different application ID and no personal workspace.
class MainActivity : Activity() {
    private var phase = 0
    private val started = android.os.SystemClock.elapsedRealtime()
    private fun report(value:String) {
        Log.i("AurexProbe", "${android.os.SystemClock.elapsedRealtime()-started}ms $value")
    }
    override fun onCreate(savedInstanceState:Bundle?) {
        super.onCreate(savedInstanceState)
        val screen=PhonePanel(this) {}
        setContentView(screen)
        screen.open()
        val column=screen.getChildAt(0) as LinearLayout
        val fields=(0 until column.childCount).map { column.getChildAt(it) }
        val question=fields.filterIsInstance<EditText>().single()
        val ask=fields.filterIsInstance<Button>().first()
        val result=fields.filterIsInstance<TextView>().first { it.accessibilityLiveRegion==View.ACCESSIBILITY_LIVE_REGION_POLITE }
        val status=fields[fields.indexOf(question)-1] as TextView
        fields.filterIsInstance<Button>().filter { it!==ask }.forEach { it.isEnabled=false; it.isClickable=false }
        question.isFocusable=false
        ask.isClickable=false
        val file=File(noBackupFilesDir,"qwen-05b-q8.task")
        report("START ${android.os.Build.MODEL} SDK ${android.os.Build.VERSION.SDK_INT}")
        var last = ""
        fun poll(){
            if(isDestroyed || isFinishing)return
            if(!ask.isEnabled) {
                if(status.text.toString()!=last){last=status.text.toString();report(last)}
                screen.postDelayed({ poll() },500)
                return
            }
            if(!file.isFile) {
                if(phase!=0) {
                    report("DOWNLOAD_FAILED ${result.text}")
                    finish()
                    return
                }
                phase=1
                report("DOWNLOAD")
                ask.performClick()
            } else if(phase<2) {
                phase=2
                report("MODEL_READY bytes=${file.length()}")
                question.setText("What is six times seven? Answer with only the number.")
                ask.performClick()
            } else {
                val response=result.text.toString()
                report("ANSWER ${response.take(90)}")
                screen.clearSession()
                report("CLEARED ${question.text.isEmpty() && result.text.isEmpty()}")
                screen.open()
                ask.isEnabled=false
                status.text="Synthetic test complete"
                finish()
                return
            }
            screen.postDelayed({poll()},500)
        }
        screen.post { poll() }
    }
    @Deprecated("Lab runs finish after the synthetic question")
    override fun onBackPressed() { report("BACK") }
}
