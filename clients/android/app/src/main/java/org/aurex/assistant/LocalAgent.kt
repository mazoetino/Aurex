package org.aurex.assistant

import android.content.Context
import android.os.BatteryManager
import com.chaquo.python.Python
import com.chaquo.python.android.AndroidPlatform
import com.google.mediapipe.tasks.genai.llminference.LlmInference
import java.io.File
import java.text.DateFormat
import java.util.Date
import java.util.concurrent.Executors

// Only these two methods are called by the fixed, bundled Python adapter.
class ModelBridge(private val generate: (String) -> String) {
    fun infer(text:String) = generate(text)
    fun calculate(text:String) = PocketAgent.calc(text)
}

object LocalAgent {
    val worker = Executors.newSingleThreadExecutor()
    fun battery(ctx: Context):String {
        val pct=ctx.getSystemService(BatteryManager::class.java).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        return if(pct in 0..100) "Battery $pct%" else "Battery unavailable"
    }
    fun run(ctx: Context, question:String, prior:String="", previous:String="", interactive:Boolean=false):String {
        val app=ctx.applicationContext
        if(!Python.isStarted()) Python.start(AndroidPlatform(app))
        if (!question.equals("test agent", true)) {
            val notes = if (!interactive) "[]" else app.getSharedPreferences("phone_tools", Context.MODE_PRIVATE)
                .getString("notes", "[]") ?: "[]"
            val answer = Python.getInstance().getModule("phone_reasoning").callAttr(
                "direct", question, notes, previous, DateFormat.getDateTimeInstance().format(Date()), battery(app)
            ).toString()
            if (answer.isNotBlank()) return answer
        }
        val module=Python.getInstance().getModule("aurex_mobile")
        fun ask(q:String, bridge:ModelBridge) = module.callAttr("run",q,bridge,
            DateFormat.getDateTimeInstance().format(Date()),battery(app),prior).toString()
        if(question.equals("test agent",true)){
            val result=ask("What is 7 times 6?", ModelBridge { prompt ->
                if("Observation: 42" in prompt) "FINAL_ANSWER: 42" else "TOOL: calculator\nINPUT: 7 * 6"
            })
            return if(result=="42") "OpenJarvis tool check passed · 7 × 6 = 42. Simulated model." else "Agent check failed."
        }
        val model=File(app.noBackupFilesDir,"qwen-05b-q8.task")
        if (interactive && !model.isFile) return "Chat model unavailable."
        check(model.isFile)
        val options=LlmInference.LlmInferenceOptions.builder().setModelPath(model.absolutePath)
            .setPreferredBackend(LlmInference.Backend.CPU).setMaxTokens(768).build()
        val engine=LlmInference.createFromOptions(app,options)
        return try {
            ask(question,ModelBridge { input -> engine.generateResponse(input) }).ifBlank { "No response." }
        } finally { engine.close() }
    }
}
