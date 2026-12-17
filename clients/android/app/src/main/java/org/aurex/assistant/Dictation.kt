package org.aurex.assistant

import android.app.Activity
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import android.speech.*
import android.widget.*

class Dictation(private val host:Activity,private val field:EditText,private val status:TextView) {
    private var active:SpeechRecognizer?=null
    fun cancel(){
        val old=active
        active=null
        old?.destroy()
    }
    fun start(){
        cancel()
        if(Build.VERSION.SDK_INT<31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(host)){
            status.text="Offline speech unavailable. Use the keyboard."
            return
        }
        if(host.checkSelfPermission(android.Manifest.permission.RECORD_AUDIO)!=PackageManager.PERMISSION_GRANTED){
            host.requestPermissions(arrayOf(android.Manifest.permission.RECORD_AUDIO),733)
            status.text="Allow microphone access, then tap Speak again."
            return
        }
        try {
            val rec=SpeechRecognizer.createOnDeviceSpeechRecognizer(host)
            active=rec
            rec.setRecognitionListener(object:RecognitionListener {
                override fun onReadyForSpeech(params:Bundle?) { if(active===rec)status.text="Listening on this phone…" }
                override fun onBeginningOfSpeech(){}
                override fun onRmsChanged(rmsdB:Float){}
                override fun onBufferReceived(buffer:ByteArray?){}
                override fun onEndOfSpeech(){}
                override fun onEvent(eventType:Int,params:Bundle?){}
                override fun onPartialResults(partialResults:Bundle?){}
                override fun onError(error:Int){
                    if(active!==rec)return
                    cancel()
                    status.text="Speech unavailable. Check the offline language pack."
                }
                override fun onResults(results:Bundle?){
                    if(active!==rec)return
                    val text=results?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)?.firstOrNull()
                    cancel()
                    if(!text.isNullOrBlank())field.setText(text)
                    status.text="Review the text before running it."
                }
            })
            rec.startListening(Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE,true))
        }catch(_:RuntimeException){cancel();status.text="Offline speech unavailable."}
    }
}
