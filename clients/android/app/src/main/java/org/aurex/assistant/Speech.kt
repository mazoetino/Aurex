package org.aurex.assistant

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.speech.*
import android.speech.tts.TextToSpeech
import android.widget.*
import java.time.LocalTime
import java.time.format.DateTimeFormatter

class Speech(private val host:Activity, box:LinearLayout, private val field:EditText) {
 private var mic:SpeechRecognizer?=null
 private val status=TextView(host)
 private val aloud=CheckBox(host).apply { text="Speak replies on this device" }
 private val listen=Button(host).apply { text="Tap to talk" }
 private var ready=false
 private val voice=TextToSpeech(host){ready=it==TextToSpeech.SUCCESS}
 private val timeout=Runnable { stop() }
 init {
  box.addView(aloud)
  box.addView(listen)
  box.addView(status)
  status.text="Try Hello or What time is it? Review other messages before sending."
  listen.setOnClickListener { if(mic!=null)stop() else begin() }
  box.addView(Button(host).apply {text="Stop speech";setOnClickListener {stop()}})
  aloud.setOnCheckedChangeListener {_,enabled->if(!enabled)voice.stop()}
 }
 fun speak(text:String){
  if(!aloud.isChecked || !host.hasWindowFocus() || mic!=null)return
  val local=if(ready)voice.voices?.firstOrNull {it.locale.language=="en" && !it.isNetworkConnectionRequired} else null
  if(local==null || voice.setVoice(local)!=TextToSpeech.SUCCESS ||
     voice.speak(text.take(1800),TextToSpeech.QUEUE_FLUSH,null,"reply")==TextToSpeech.ERROR)
   status.text="Install an offline English voice in device settings."
 }
 fun stop(){
  listen.removeCallbacks(timeout)
  val current=mic
  mic=null
  current?.destroy()
  voice.stop()
  listen.text="Tap to talk"
  status.text=""
 }
 fun close(){stop();voice.shutdown()}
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
      "hello","hello aurex","hi"->"Hello. How can I help?"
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
