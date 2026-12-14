package org.aurex.assistant

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.speech.*
import android.media.MediaDataSource
import android.media.MediaPlayer
import java.util.concurrent.Executors
import java.io.DataInputStream
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import org.json.JSONObject
import android.widget.*
import java.time.LocalTime
import java.time.format.DateTimeFormatter

class Speech(private val host:Activity, box:LinearLayout, private val field:EditText,private val origin:EditText,private val token:EditText) {
 private var mic:SpeechRecognizer?=null
 private val status=TextView(host)
 private val aloud=CheckBox(host).apply { isChecked=true; text="Speak replies via AUREX Piper" }
 private val listen=Button(host).apply { text="Tap to talk" }
 @Volatile private var sequence=0
 private var player:MediaPlayer?=null
 private val renderer=Executors.newSingleThreadExecutor()
 private fun silence(){
  sequence++
  player?.release()
  player=null
 }
 private val timeout=Runnable { stop() }
 init {
  box.addView(aloud)
  box.addView(listen)
  box.addView(status)
  status.text="Try Hello or What time is it? Review other messages before sending."
  listen.setOnClickListener { if(mic!=null)stop() else begin() }
  box.addView(Button(host).apply {text="Stop speech";setOnClickListener {stop()}})
  aloud.setOnCheckedChangeListener {_,enabled->if(!enabled)silence()}
 }
 fun speak(text:String){
  if(!aloud.isChecked || !host.hasWindowFocus() || mic!=null)return
  silence()
  val id=sequence
  val key=token.text.toString()
  if(origin.text.toString().trim().trimEnd('/')!="https://aurex-assistant.onrender.com" || key.length<32){
   status.append("\nPair with the hosted workspace for Piper speech.")
   return
  }
  renderer.execute {
   if(sequence!=id)return@execute
   val audio=runCatching {
    val c=URL("https://aurex-assistant.onrender.com/api/v1/playback").openConnection() as HttpsURLConnection
    try {
     c.instanceFollowRedirects=false
     c.connectTimeout=15000
     c.readTimeout=60000
     c.useCaches=false
     c.doOutput=true
     c.setRequestProperty("Authorization","Bearer "+key)
     c.setRequestProperty("Content-Type","application/json")
     c.outputStream.use { it.write(JSONObject().put("text",text.take(450)).toString().toByteArray()) }
     check(c.responseCode==200 && c.contentType?.startsWith("audio/wav")==true && c.contentLength in 45..8000000)
     ByteArray(c.contentLength).also { bytes -> DataInputStream(c.inputStream).use { it.readFully(bytes) } }
    }finally{ c.disconnect() }
   }.getOrNull()
   host.runOnUiThread {
    if(sequence!=id || !host.hasWindowFocus())return@runOnUiThread
    if(audio==null){status.append("\nPiper unavailable. Check pairing and connection.");return@runOnUiThread}
    runCatching {
     val p=MediaPlayer()
     player=p
     p.setDataSource(object:MediaDataSource(){
      override fun getSize()=audio.size.toLong()
      override fun close(){}
      override fun readAt(position:Long,buffer:ByteArray,offset:Int,size:Int):Int{
       if(position<0 || position>=audio.size)return -1
       val start=position.toInt()
       val n=minOf(size,audio.size-start)
       audio.copyInto(buffer,offset,start,start+n)
       return n
      }
     })
     p.setOnPreparedListener { if(player===it)it.start() }
     p.setOnCompletionListener { if(player===it)silence() }
     p.setOnErrorListener { media,_,_-> if(player===media)silence();true }
     p.prepareAsync()
    }.onFailure { silence();status.append("\nPlayback unavailable.") }
   }
  }
 }
 fun stop(){
  listen.removeCallbacks(timeout)
  val current=mic
  mic=null
  current?.destroy()
  silence()
  listen.text="Tap to talk"
  status.text=""
 }
 fun close(){stop();renderer.shutdownNow()}
 private fun begin(){
  stop()
  if(Build.VERSION.SDK_INT<31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(host)){
   status.text="On-device recognition is unavailable. Type your command."
   return
  }
  if(host.checkSelfPermission(Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
   host.requestPermissions(arrayOf(Manifest.permission.RECORD_AUDIO),71)
   status.text="Allow microphone access, then tap again."
   return
  }
  try {
   val r=SpeechRecognizer.createOnDeviceSpeechRecognizer(host)
   mic=r
   r.setRecognitionListener(object:RecognitionListener {
    override fun onReadyForSpeech(params:Bundle?) {}
    override fun onBeginningOfSpeech() {}
    override fun onRmsChanged(rmsdB:Float) {}
    override fun onBufferReceived(buffer:ByteArray?) {}
    override fun onEndOfSpeech() {}
    override fun onPartialResults(partialResults:Bundle?) {}
    override fun onEvent(eventType:Int,params:Bundle?) {}
    override fun onError(error:Int){
     if(mic!==r)return
     stop()
     status.text="Check microphone access and the offline English speech pack."
    }
    override fun onResults(results:Bundle?){
     if(mic!==r)return
     stop()
     val raw=results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()?.trim().orEmpty()
     val words=raw.lowercase().trimEnd('.','?','!').removePrefix("aurex ")
     val reply=when(words){
      "hello","hello aurex","hi"->"Hi there! What can I help you with today?"
      "time","what time is it"->"It is "+LocalTime.now().format(DateTimeFormatter.ofPattern("HH:mm"))
      else->null
     }
     if(reply!=null){status.text=reply;speak(reply);return}
     if(raw.isEmpty()){status.text="No speech detected.";return}
     val draft=if(words.startsWith("calculate "))"/calc "+words.removePrefix("calculate ")
      .replace("times","*").replace("plus","+").replace("minus","-").replace("divided by","/").replace("×","*") else raw
     if(field.length()>0)field.append(" ")
     field.append(draft)
     status.text="Review the message before sending."
    }
   })
   listen.text="Listening · cancel"
   status.text="Microphone on for one phrase"
   listen.postDelayed(timeout,20000)
   r.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
    putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
    putExtra(RecognizerIntent.EXTRA_LANGUAGE,"en-US")
    putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true)
   })
  }catch(e:RuntimeException){stop();status.text="Local speech unavailable."}
 }
}
