package org.aurex.assistant

import android.app.Activity
import android.hardware.biometrics.BiometricPrompt
import android.hardware.biometrics.BiometricManager.Authenticators
import android.os.Build
import android.os.CancellationSignal
import android.view.View
import android.os.Bundle
import android.view.WindowManager
import android.widget.*
import android.text.InputType
import java.net.URI
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject
import kotlin.concurrent.thread

class MainActivity : Activity() {
    private var web:Workspace?=null
    private enum class Mode { HOME, COMPANION, JARVIS, PHONE }
    private var selected=Mode.HOME
    private lateinit var phone:PhonePanel
    private lateinit var jarvis:OpenJarvisPanel
    private var pendingMedia:android.webkit.PermissionRequest?=null
    private var permissionInFlight=false
    private fun releaseWeb(){
        pendingMedia?.deny()
        pendingMedia=null
        val page=web?:return
        web=null
        (page.parent as? android.view.ViewGroup)?.removeView(page)
        page.stopLoading()
        page.destroy()
    }
    private fun requestMedia(request:android.webkit.PermissionRequest,permission:String){
        if(!unlocked || permissionInFlight || pendingMedia!=null || !hasWindowFocus()){
            request.deny()
            return
        }
        if(checkSelfPermission(permission)==android.content.pm.PackageManager.PERMISSION_GRANTED){
            request.grant(request.resources)
            return
        }
        pendingMedia=request
        permissionInFlight=true
        requestPermissions(arrayOf(permission),432)
    }
    override fun onRequestPermissionsResult(code:Int,permissions:Array<out String>,results:IntArray){
        super.onRequestPermissionsResult(code,permissions,results)
        if(code!=432)return
        permissionInFlight=false
        val request=pendingMedia?:return
        pendingMedia=null
        if(unlocked && web!=null && results.singleOrNull()==android.content.pm.PackageManager.PERMISSION_GRANTED)
            request.grant(request.resources)
        else request.deny()
    }
    @Suppress("DEPRECATION")
    @Deprecated("Lock when leaving the workspace")
    override fun onBackPressed(){
        if(unlocked)lockScreen() else super.onBackPressed()
    }
    private lateinit var lockScreen:()->Unit
    private var unlocked=false
    private var awaitingCredential=false
    private lateinit var showWorkspace:()->Unit
    private val idle=android.os.Handler(android.os.Looper.getMainLooper())
    private val expire=Runnable { if(unlocked)lockScreen() }
    private fun armLock(){
        idle.removeCallbacks(expire)
        if(unlocked)idle.postDelayed(expire,300_000L)
    }
    override fun onUserInteraction(){super.onUserInteraction();armLock()}
    @Deprecated("Legacy device credential flow on Android 8 to 10")
    override fun onActivityResult(requestCode:Int,resultCode:Int,data:android.content.Intent?){
        super.onActivityResult(requestCode,resultCode,data)
        if(requestCode==431 && awaitingCredential){
            awaitingCredential=false
            if(resultCode==RESULT_OK && !isFinishing && !isDestroyed)showWorkspace() else selected=Mode.HOME
        }
    }
    private var prompt:CancellationSignal?=null
    override fun onStop(){
        prompt?.cancel()
        prompt=null
        lockScreen()
        super.onStop()
    }
    private var generation = 0
    private lateinit var speech:Speech
    override fun onPause(){speech.stop();super.onPause()}
    override fun onDestroy(){phone.clearSession();jarvis.clearSession();releaseWeb();idle.removeCallbacks(expire);generation++;speech.close();super.onDestroy()}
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
        val host=field("Trusted AUREX HTTPS origin").apply { setText("https://aurex-assistant.onrender.com"); isFocusable=false }
        val token=field("One-hour companion token").apply {
            inputType=InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            importantForAutofill=android.view.View.IMPORTANT_FOR_AUTOFILL_NO
        }
        val message=field("Message or task title")
        speech=Speech(this,box,message,host,token)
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
                if(origin.host!="aurex-assistant.onrender.com" || origin.rawAuthority !in listOf("aurex-assistant.onrender.com","aurex-assistant.onrender.com:443")){
                    result.text="Use the official AUREX workspace for this build"
                    return@setOnClickListener
                }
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
                        if(current==generation){result.text=output;if(key=="message")speech.speak(output)}
                    }
                }
            }
        }
        action("Send single message","chat","message")
        action("Queue task","tasks","title")
        action("View tasks","tasks",null)
        val root=FrameLayout(this)
        root.setBackgroundColor(android.graphics.Color.rgb(6,9,20))
        root.setOnApplyWindowInsetsListener { v, inset ->
            @Suppress("DEPRECATION")
            v.setPadding(inset.systemWindowInsetLeft,inset.systemWindowInsetTop,inset.systemWindowInsetRight,inset.systemWindowInsetBottom)
            inset
        }
        val unlock=Button(this).apply {
            text="Open workspace"
            isAllCaps=false
            setTextColor(android.graphics.Color.rgb(6,9,20))
            backgroundTintList=android.content.res.ColorStateList.valueOf(android.graphics.Color.rgb(145,237,248))
        }
        val alternate=Button(this).apply {
            text="Companion mode"
            isAllCaps=false
            setOnClickListener { selected=Mode.COMPANION; unlock.performClick() }
        }
        val gate=LinearLayout(this).apply {
            orientation=LinearLayout.VERTICAL
            gravity=android.view.Gravity.CENTER
            setPadding(64,48,64,48)
            addView(TextView(this@MainActivity).apply {
                text="A U R E X"
                textSize=25f
                setTextColor(android.graphics.Color.rgb(145,237,248))
            })
            addView(TextView(this@MainActivity).apply {
                text="Welcome back."
                textSize=32f
                setPadding(0,48,0,16)
            })
            addView(TextView(this@MainActivity).apply {
                text="Choose On this phone for offline chat. No PC or account required."
                gravity=android.view.Gravity.CENTER
                setTextColor(android.graphics.Color.rgb(160,175,200))
                setPadding(0,0,0,48)
            })
            addView(Button(this@MainActivity).apply {
                text="On this phone"
                isAllCaps=false
                setTextColor(android.graphics.Color.rgb(6,9,20))
                backgroundTintList=android.content.res.ColorStateList.valueOf(android.graphics.Color.rgb(145,237,248))
                setOnClickListener { selected=Mode.PHONE; unlock.performClick() }
            },LinearLayout.LayoutParams(-1,-2))
            addView(unlock,LinearLayout.LayoutParams(-1,-2))
            addView(alternate,LinearLayout.LayoutParams(-1,-2))
            addView(Button(this@MainActivity).apply {
                text="OpenJarvis USB"
                isAllCaps=false
                setOnClickListener { selected=Mode.JARVIS; unlock.performClick() }
            },LinearLayout.LayoutParams(-1,-2))
        }
        val nativePanel=ScrollView(this).apply { addView(box) }
        val gateScroll=ScrollView(this).apply { isFillViewport=true; addView(gate) }
        root.addView(gateScroll)
        root.addView(nativePanel)
        jarvis=OpenJarvisPanel(this) { lockScreen() }
        root.addView(jarvis)
        phone=PhonePanel(this) { lockScreen() }
        root.addView(phone)
        showWorkspace={
            unlocked=true
            gateScroll.visibility=View.GONE
            if(selected==Mode.PHONE)phone.open()
            else if(selected==Mode.JARVIS)jarvis.visibility=View.VISIBLE
            else if(selected==Mode.COMPANION)nativePanel.visibility=View.VISIBLE
            else {
                val page=Workspace(this,::requestMedia,{if(pendingMedia===it)pendingMedia=null})
                web=page
                root.addView(page)
                page.loadUrl("https://aurex-assistant.onrender.com/")
            }
            armLock()
        }
        lockScreen={
            unlocked=false
            releaseWeb()
            if(!awaitingCredential)selected=Mode.HOME
            armLock()
            speech.stop()
            generation++
            token.text.clear()
            message.text.clear()
            result.text=""
            host.setText("https://aurex-assistant.onrender.com")
            phone.clearSession()
            jarvis.clearSession()
            nativePanel.visibility=View.GONE
            gateScroll.visibility=View.VISIBLE
        }
        unlock.setOnClickListener {
            val mode=selected
            selected=Mode.HOME
            if(Build.VERSION.SDK_INT<30){
                if(awaitingCredential)return@setOnClickListener
                val manager=getSystemService(android.app.KeyguardManager::class.java)
                @Suppress("DEPRECATION")
                val intent=manager?.createConfirmDeviceCredentialIntent("Unlock AUREX","Verify your device screen lock")
                if(intent==null){
                    unlock.text="Set a device screen lock to use AUREX"
                    return@setOnClickListener
                }
                selected=mode
                awaitingCredential=true
                try{
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent,431)
                }catch(e:RuntimeException){
                    awaitingCredential=false
                    selected=Mode.HOME
                    unlock.text="Device authentication unavailable"
                }
            }else if(prompt==null){
                val signal=CancellationSignal()
                prompt=signal
                BiometricPrompt.Builder(this)
                    .setTitle("Unlock AUREX on this device")
                    .setAllowedAuthenticators(Authenticators.BIOMETRIC_STRONG or Authenticators.DEVICE_CREDENTIAL)
                    .build().authenticate(signal,mainExecutor,object:BiometricPrompt.AuthenticationCallback(){
                        override fun onAuthenticationSucceeded(result:BiometricPrompt.AuthenticationResult){
                            if(prompt!==signal || signal.isCanceled)return
                            prompt=null
                            selected=mode
                            showWorkspace()
                        }
                        override fun onAuthenticationError(errorCode:Int,errString:CharSequence){
                            if(prompt===signal){prompt=null;unlock.text="Retry device unlock · "+errString}
                        }
                    })
            }
        }
        box.addView(Button(this).apply {
            text="Lock"
            setOnClickListener { lockScreen() }
        })
        box.addView(result)
        lockScreen()
        setContentView(root)
    }
}
