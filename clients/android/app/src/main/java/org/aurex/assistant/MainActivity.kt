package org.aurex.assistant

import android.app.Activity
import android.os.Bundle
import android.view.WindowManager
import android.widget.*
import android.text.InputType
import java.net.URI
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private var generation = 0
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48,96,48,72)
        }
        fun field(label:String) = EditText(this).apply {
            hint=label
            isSaveEnabled=false
            box.addView(this)
        }
        box.addView(TextView(this).apply { text="A U R E X"; textSize=28f })
        val host=field("Trusted AUREX HTTPS origin")
        val token=field("One-hour companion token").apply {
            inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            importantForAutofill=android.view.View.IMPORTANT_FOR_AUTOFILL_NO
        }
        val message=field("Message or task title")
        val result=TextView(this).apply { textSize=17f }
        fun action(label:String,path:String,key:String?) {
            val button=Button(this).apply { text=label }
            box.addView(button)
            button.setOnClickListener {
                val origin=runCatching { URI(host.text.toString().trim()) }.getOrNull()
                if(origin==null || origin.scheme!="https" || origin.host==null ||
                    origin.userInfo!=null || origin.port !in listOf(-1,443) ||
                    origin.rawPath !in listOf("","/") || origin.query!=null || origin.fragment!=null) {
                    result.text="Enter only the trusted HTTPS origin"
                    return@setOnClickListener
                }
                val secret=token.text.toString()
                val value=message.text.toString().trim()
                if(secret.length<32 || (key!=null && value.isEmpty())) {
                    result.text="Check your token and input"
                    return@setOnClickListener
                }
                val current=++generation
                button.isEnabled=false
                result.text="Working…"
                thread {
                    val output=runCatching {
                        val c=origin.resolve("/api/v1/"+path).toURL().openConnection() as HttpsURLConnection
                        try {
                            c.instanceFollowRedirects=false
                            c.connectTimeout=15000
                            c.readTimeout=75000
                            c.useCaches=false
                            c.setRequestProperty("Authorization","Bearer "+secret)
                            if(key!=null) {
                                c.doOutput=true
                                c.setRequestProperty("Content-Type","application/json")
                                c.outputStream.use { it.write(JSONObject().put(key,value).toString().toByteArray()) }
                            }
                            if(c.responseCode !in 200..299) "Request failed (HTTP ${c.responseCode})"
                            else {
                                val data=JSONObject(c.inputStream.bufferedReader().use { it.readText() })
                                when(key) {
                                    "message" -> data.getString("reply")
                                    "title" -> "Task queued"
                                    else -> data.getJSONArray("tasks").toString(2)
                                }
                            }
                        } finally { c.disconnect() }
                    }.getOrDefault("Connection unavailable")
                    runOnUiThread {
                        button.isEnabled=true
                        if(current==generation) result.text=output
                    }
                }
            }
        }
        action("Send single message","chat","message")
        action("Queue task","tasks","title")
        action("View tasks","tasks",null)
        box.addView(Button(this).apply {
            text="Lock"
            setOnClickListener { generation++; token.text.clear(); message.text.clear(); result.text="" }
        })
        box.addView(result)
        setContentView(ScrollView(this).apply { addView(box) })
    }
}
