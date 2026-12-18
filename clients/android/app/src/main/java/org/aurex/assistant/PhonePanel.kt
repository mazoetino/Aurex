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
    private var lastQuestion = ""
    private var lastAnswer = ""

    private fun resetChat() {
        lastQuestion = ""
        lastAnswer = ""
    }
    private var busy = false
    private val paused = AtomicBoolean()
    private var transferring = false
    private val meter = ProgressBar(host, null, android.R.attr.progressBarStyleHorizontal).apply {
        max = 547
        contentDescription = "Model download"
    }
    private val status = TextView(host).apply { textSize = 16f }
    private val prompt = EditText(host).apply {
        hint = "Message…"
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
                text="Automations"
                setOnClickListener {
                    if(!busy){
                        dictation.cancel()
                        reply.text=tools.command("monitor status")+"\n\n"+tools.command("automations")+"\n\n"+tools.command("routines")
                        reply.visibility=View.VISIBLE
                        post { smoothScrollTo(0,reply.top) }
                    }
                }
            })
            addView(Button(host).apply {
                text="Power monitor"
                setOnClickListener {
                    if (!busy) {
                        dictation.cancel()
                        val action=if(WatchService.live) "Stop monitor" else "Start monitor"
                        android.app.AlertDialog.Builder(host).setTitle("Power monitor")
                            .setMessage(tools.command("monitor status"))
                            .setNegativeButton("Cancel",null)
                            .setPositiveButton(action) { _, _ ->
                                if(visibility==View.VISIBLE && !host.isFinishing && !host.isDestroyed){
                                    reply.text=tools.command(action)
                                    reply.visibility=View.VISIBLE
                                }
                            }.show()
                    }
                }
            })
            addView(Button(host).apply {
                text="Lock and clear chat"
                setOnClickListener { lock() }
            })
            addView(TextView(host).apply {
                text="OpenJarvis · Qwen 2.5 0.5B"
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
            if(q.isBlank()) return@setOnClickListener
            if (q.equals("clear chat", true)) {
                resetChat()
                prompt.text.clear()
                reply.text = ""
                reply.visibility = View.GONE
                return@setOnClickListener
            }
            val answer = if (q.startsWith("calculate ", true)) null else tools.command(q)
            if (answer != null) {
                resetChat()
                reply.text = answer
                reply.visibility = View.VISIBLE
                if (!answer.startsWith("Notification permission")) prompt.text.clear()
                post { if (visibility == View.VISIBLE) smoothScrollTo(0, (reply.top - dp(88)).coerceAtLeast(0)) }
            } else runTask()
        }
        go.setOnClickListener {
            if (transferring) {
                paused.set(true)
                go.isEnabled = false
                status.text = "Pausing after the current network read…"
            } else runTask(downloading = true)
        }
        remove.setOnClickListener {
            android.app.AlertDialog.Builder(host).setMessage("Delete the downloaded model and partial files?")
                .setNegativeButton("Cancel", null)
                .setPositiveButton("Delete") { _, _ ->
                    if (!busy && visibility == View.VISIBLE) {
                        resetChat()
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
        resetChat()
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
        submit.text = "Ask or run command"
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
            partial.length() > 0 -> "${meter.progress} of about 547 MB saved."
            else -> "Local commands available"
        }
    }

    private fun runTask(downloading:Boolean = false) {
        dictation.cancel()
        if (busy) return
        val previous = lastAnswer
        val prior = if (lastQuestion.isBlank()) "" else "Q: ${lastQuestion.take(72)} A: ${previous.take(140)}"
        val question = prompt.text.toString().trim()
        if (!downloading && (question.isBlank() || question.toByteArray().size > 320)) {
            status.text = "Maximum message size is 320 bytes."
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
            var answered = false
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
                    "Model verified."
                } else {
                    LocalAgent.run(host.applicationContext, question, prior, previous, interactive = true).also {
                        answered = it != "Chat model unavailable." && it != "No response."
                    }
                }
            } catch (_: ModelTransfer.Paused) {
                "Paused. Your progress is saved on this phone."
            } catch (_: ModelTransfer.RestartRequired) {
                "Resume unavailable. Saved progress retained."
            } catch (_: ModelTransfer.StorageFull) {
                "Insufficient storage. Saved progress retained."
            } catch (_: LinkageError) {
                "This Android build does not support the model runtime on your device."
            } catch (_: OutOfMemoryError) {
                "Low memory."
            } catch (_: SecurityException) {
                "Model verification failed."
            } catch (_: Exception) {
                if (downloading) "Download interrupted."
                else "Local generation failed."
            }
            host.runOnUiThread {
                busy = false
                transferring = false
                keepScreenOn = false
                if (!host.isDestroyed) {
                    refresh()
                    if (session == epoch) {
                        if (answered) {
                            prompt.text.clear()
                            resetChat()
                            // Never feed private note contents or diagnostics back to the model.
                            if (!result.startsWith("Note ") && !question.equals("test agent", true)) {
                                lastQuestion = question
                                lastAnswer = result
                            }
                        }
                        reply.text = result
                        reply.visibility = View.VISIBLE
                        reply.post { if (session == epoch) smoothScrollTo(0, (reply.top - dp(88)).coerceAtLeast(0)) }
                    }
                }
            }
        }
    }

}
