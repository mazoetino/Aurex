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
    override fun onPause(){phone.cancelVoice();speech.stop();super.onPause()}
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
        box.addView(TextView(this).apply { text="AUREX  /  Companion"; textSize=24f; setTextColor(ice) })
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
        root.background=android.graphics.drawable.GradientDrawable(
            android.graphics.drawable.GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(0xff101d37.toInt(),0xff060914.toInt()))
        val manager=getSystemService(android.app.KeyguardManager::class.java)
        val gate=LinearLayout(this).apply {
            orientation=LinearLayout.VERTICAL
            gravity=android.view.Gravity.CENTER
        }
        fun label(copy:String,size:Float)=TextView(this).apply {
            text=copy
            textSize=size
            gravity=android.view.Gravity.CENTER
            setTextColor(ice)
            gate.addView(this)
        }
        label("A U R E X",17f)
        val halo=Halo(this)
        gate.addView(halo)
        label("Welcome back.",28f).setTextColor(android.graphics.Color.WHITE)
        label("Chat offline after one download. No account or PC needed.",16f)
        val feedback=label("",15f).apply {
            visibility=View.GONE
            accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE
        }
        val credential=CheckBox(this).apply {
            text="Use PIN, pattern or password"
            setTextColor(mist)
            visibility=if(Build.VERSION.SDK_INT>=30)View.VISIBLE else View.GONE
        }
        lateinit var enter:(Mode)->Unit
        fun option(title:String,mode:Mode)=Button(this).apply {
            text=title
            setOnClickListener { enter(mode) }
            gate.addView(this)
        }
        val offline=option("On this phone",Mode.PHONE)
        gate.addView(credential)
        option("Online workspace",Mode.HOME)
        val more=Button(this).apply { text="More connections  +" }
        gate.addView(more)
        val companionButton=option("Companion mode",Mode.COMPANION)
        val usbButton=option("OpenJarvis USB",Mode.JARVIS)
        fun expand(show:Boolean){
            more.text=if(show)"Fewer connections  −" else "More connections  +"
            companionButton.visibility=if(show)View.VISIBLE else View.GONE
            usbButton.visibility=companionButton.visibility
        }
        more.setOnClickListener { expand(usbButton.visibility!=View.VISIBLE) }
        gate.polish(offline)
        halo.layoutParams.height=gate.dp(if(resources.configuration.screenHeightDp<650) 80 else 136)
        fun problem(message:String){
            feedback.text=message
            feedback.visibility=View.VISIBLE
            feedback.setTextColor(0xffffcd99.toInt())
            feedback.post { feedback.requestRectangleOnScreen(android.graphics.Rect(0,0,feedback.width,feedback.height)) }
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
            expand(false)
            feedback.visibility=View.GONE
            gateScroll.scrollTo(0,0)
            gateScroll.visibility=View.VISIBLE
        }
        enter=attempt@{ mode ->
            if(awaitingCredential || prompt!=null || unlocked)return@attempt
            feedback.visibility=View.GONE
            if(manager?.isDeviceSecure!=true){
                problem("Set a PIN, pattern or password in Android Settings, then return here. A fingerprint is optional.")
                return@attempt
            }
            if(Build.VERSION.SDK_INT<30){
                @Suppress("DEPRECATION")
                val intent=manager.createConfirmDeviceCredentialIntent("Unlock AUREX","Verify your device screen lock")
                if(intent==null){
                    problem("Device verification unavailable. Check Android screen lock settings.")
                    return@attempt
                }
                selected=mode
                awaitingCredential=true
                try{
                    @Suppress("DEPRECATION")
                    startActivityForResult(intent,431)
                }catch(e:RuntimeException){
                    awaitingCredential=false
                    selected=Mode.HOME
                    problem("Device authentication unavailable. Try again.")
                }
            }else{
                val signal=CancellationSignal()
                prompt=signal
                val allowed=if(credential.isChecked) Authenticators.DEVICE_CREDENTIAL
                    else Authenticators.BIOMETRIC_STRONG or Authenticators.DEVICE_CREDENTIAL
                try {
                    BiometricPrompt.Builder(this)
                        .setTitle("Unlock AUREX on this device")
                        .setAllowedAuthenticators(allowed)
                        .build().authenticate(signal,mainExecutor,object:BiometricPrompt.AuthenticationCallback(){
                            override fun onAuthenticationSucceeded(result:BiometricPrompt.AuthenticationResult){
                                if(prompt!==signal || signal.isCanceled || isDestroyed || isFinishing)return
                                prompt=null
                                selected=mode
                                showWorkspace()
                            }
                            override fun onAuthenticationError(errorCode:Int,errString:CharSequence){
                                if(prompt!==signal)return
                                prompt=null
                                if(errorCode==BiometricPrompt.BIOMETRIC_ERROR_NO_BIOMETRICS ||
                                   errorCode==BiometricPrompt.BIOMETRIC_ERROR_HW_UNAVAILABLE ||
                                   errorCode==BiometricPrompt.BIOMETRIC_ERROR_LOCKOUT){
                                    credential.isChecked=true
                                    problem("Use your screen lock instead. Tap your preferred mode again.")
                                }else problem(errString.toString())
                            }
                        })
                }catch(e:RuntimeException){
                    prompt=null
                    credential.isChecked=true
                    problem("Verification unavailable. Try your screen lock again.")
                }
            }
        }
        box.addView(Button(this).apply {
            text="Lock"
            setOnClickListener { lockScreen() }
        })
        box.addView(result)
        box.polish()
        lockScreen()
        setContentView(root)
    }
}
