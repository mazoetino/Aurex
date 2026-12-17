package org.aurex.assistant

import android.app.Activity
import android.view.View
import android.widget.*
import com.google.mediapipe.tasks.genai.llminference.LlmInference
import java.io.File
import java.net.URL
import java.util.concurrent.atomic.AtomicBoolean
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

class PhonePanel(private val host: Activity, lock: () -> Unit) : ScrollView(host) {
    private companion object {
        val worker = LocalAgent.worker
        const val URL_MODEL = "https://huggingface.co/litert-community/Qwen2.5-0.5B-Instruct/resolve/main/Qwen2.5-0.5B-Instruct_multi-prefill-seq_q8_ekv1280.task"
        const val HASH = "e608953f169aeb1bd7b9155fec2559825e08453fc209b84eda3a781ed0452fd2"
    }

    private val tools = PhoneTools(host)
    private val submit = Button(host)
    private val model = File(host.noBackupFilesDir, "qwen-05b-q8.task")
    private val partial = File(host.noBackupFilesDir, "qwen-05b.part")
    private var epoch = 0
    private var busy = false
    private val paused = AtomicBoolean()
    private var transferring = false
    private val meter = ProgressBar(host, null, android.R.attr.progressBarStyleHorizontal).apply {
        max = 547
        contentDescription = "Model download"
    }
    private val status = TextView(host).apply { textSize = 16f }
    private val prompt = EditText(host).apply {
        hint = "Type help for commands…"
        minLines = 2
        maxLines = 5
        inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        isSaveEnabled = false
        importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
        filters = arrayOf(android.text.InputFilter.LengthFilter(240))
    }
    private val dictation=Dictation(host,prompt,status)
    private val go = Button(host).apply { isAllCaps = false }
    private val reply = TextView(host).apply { textSize = 18f }
    private val remove = Button(host).apply { text = "Remove model" }

    init {
        visibility = View.GONE
        addView(LinearLayout(host).apply {
            orientation = LinearLayout.VERTICAL
            addView(TextView(host).apply {
                text="A U R E X     /     O F F L I N E"
                textSize=15f
                gravity=android.view.Gravity.CENTER
            })
            val orb=Halo(host)
            addView(orb)
            addView(TextView(host).apply {
                text="How can I help?"
                textSize=26f
                gravity=android.view.Gravity.CENTER
            })
            status.gravity=android.view.Gravity.CENTER
            addView(status)
            addView(prompt)
            addView(submit)
            reply.accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE
            addView(reply)
            addView(Button(host).apply {
                text="Speak a command"
                setOnClickListener { if(!busy)dictation.start() }
            })
            addView(Button(host).apply {
                text="Automation and monitor"
                setOnClickListener {
                    if(!busy){
                        dictation.cancel()
                        reply.text=tools.command("monitor status")+"\n\n"+tools.command("automation help")
                        reply.visibility=View.VISIBLE
                        post { smoothScrollTo(0,reply.top) }
                    }
                }
            })
            addView(Button(host).apply {
                text="Lock and clear chat"
                setOnClickListener { lock() }
            })
            addView(TextView(host).apply {
                text="OpenJarvis · Qwen 2.5 0.5B  /  Type help for routines. Check important answers."
                gravity=android.view.Gravity.CENTER
            })
            addView(meter)
            addView(go)
            addView(remove)
            polish(submit)
            orb.layoutParams.height=dp(80)
            reply.background=surface()
            reply.setPadding(dp(16),dp(14),dp(16),dp(14))
            reply.setTextColor(android.graphics.Color.WHITE)
            reply.visibility=View.GONE
        })
        submit.setOnClickListener {
            if (busy) return@setOnClickListener
            dictation.cancel()
            val q = prompt.text.toString().trim()
            val answer = tools.command(q.ifBlank { "help" })
            if (answer != null || (!model.isFile && !q.equals("test agent",true))) {
                reply.text = answer ?: "Download the model below for chat. Type help for built-in commands."
                reply.visibility = View.VISIBLE
                if (answer != null && !answer.startsWith("Allow notifications")) prompt.text.clear()
                post { if (visibility == View.VISIBLE) smoothScrollTo(0, (reply.top - dp(88)).coerceAtLeast(0)) }
            } else runTask()
        }
        go.setOnClickListener {
            if (transferring) {
                paused.set(true)
                go.isEnabled = false
                status.text = "Pausing after the current network read…"
            } else runTask()
        }
        remove.setOnClickListener {
            android.app.AlertDialog.Builder(host).setMessage("Delete the downloaded model and partial files?")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Delete") { _, _ ->
                    if (!busy && visibility == View.VISIBLE) {
                        model.delete()
                        partial.delete()
                        reply.text = ""; reply.visibility = View.GONE
                        refresh()
                    }
                }.show()
        }
    }

    fun open() {
        visibility = View.VISIBLE
        scrollTo(0,0)
        refresh()
    }

    fun cancelVoice()=dictation.cancel()
    fun clearSession() {
        dictation.cancel()
        epoch++
        visibility = View.GONE
        prompt.text.clear()
        reply.text = ""; reply.visibility = View.GONE
        keepScreenOn = false
    }

    private fun refresh() {
        val ready = model.isFile
        prompt.isEnabled = !busy
        go.isEnabled = !busy || (transferring && !paused.get())
        meter.visibility = if (ready) View.GONE else View.VISIBLE
        meter.progress = (partial.length() / 1000000).toInt()
        remove.isEnabled = !busy
        remove.visibility = if (ready || partial.exists()) View.VISIBLE else View.GONE
        submit.text = if (ready) "Ask or run command" else "Run command"
        submit.isEnabled = !busy
        go.visibility = if (ready) View.GONE else View.VISIBLE
        go.text = when {
            transferring -> if (paused.get()) "Pausing…" else "Pause download"
            ready -> "Ask offline"
            partial.length() > 0 -> "Resume download"
            else -> "Download model · 547 MB"
        }
        status.text = when {
            transferring -> "Downloading model…"
            busy -> "Working…"
            ready -> "Ready for offline chat"
            partial.length() > 0 -> "${meter.progress} of about 547 MB saved. Resume over Wi-Fi."
            else -> "Commands work now. For chat, download Qwen from Hugging Face over Wi-Fi below."
        }
    }

    private fun runTask() {
        dictation.cancel()
        if (busy) return
        val downloading = !model.isFile && !prompt.text.toString().trim().equals("test agent",true)
        val question = prompt.text.toString().trim()
        if (!downloading && (question.isBlank() || question.toByteArray().size > 320)) {
            status.text = "Enter a short question (up to 320 UTF-8 bytes)."
            return
        }
        val session = epoch
        busy = true
        paused.set(false)
        transferring = downloading
        refresh()
        keepScreenOn = true
        reply.text = ""; reply.visibility = View.GONE
        status.text = if (downloading) "Connecting…" else "Thinking on your phone…"
        worker.execute {
            val result = try {
                if (downloading) {
                    ModelTransfer.fetch({ URL(URL_MODEL).openConnection() as HttpsURLConnection },
                        partial, model, HASH, { paused.get() }) { count ->
                        host.runOnUiThread {
                            if (transferring && !paused.get() && visibility == View.VISIBLE) {
                                if (count < 0) {
                                    status.text = "Verifying download…"
                                    go.isEnabled = false
                                } else {
                                    meter.progress = (count / 1000000).toInt()
                                    status.text = "${meter.progress} of about 547 MB downloaded"
                                }
                            }
                        }
                    }
                    "Model verified. Try asking a question in airplane mode."
                } else {
                    LocalAgent.run(host.applicationContext, question)
                }
            } catch (_: ModelTransfer.Paused) {
                "Paused. Your progress is saved on this phone."
            } catch (_: ModelTransfer.RestartRequired) {
                "The server could not resume. Try again, or tap Remove model to discard saved progress and start over."
            } catch (_: ModelTransfer.StorageFull) {
                "Free some storage on this phone and try again. Saved progress is safe."
            } catch (_: LinkageError) {
                "This Android build does not support the model runtime on your device."
            } catch (_: OutOfMemoryError) {
                "Low memory. Close other apps and try again."
            } catch (_: SecurityException) {
                "Verification failed. Tap Remove model and download again on a trusted network."
            } catch (_: Exception) {
                if (downloading) "Download interrupted. Check Wi-Fi and free space, then retry."
                else "Local generation failed. Close other apps and try a shorter question."
            }
            host.runOnUiThread {
                busy = false
                transferring = false
                keepScreenOn = false
                if (!host.isDestroyed) {
                    refresh()
                    if (session == epoch) {
                        reply.text = result
                        reply.visibility = View.VISIBLE
                        reply.post { if (session == epoch) smoothScrollTo(0, (reply.top - dp(88)).coerceAtLeast(0)) }
                    }
                }
            }
        }
    }

}
