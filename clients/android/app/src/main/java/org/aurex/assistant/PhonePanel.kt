package org.aurex.assistant

import android.app.Activity
import android.view.View
import android.widget.*
import com.google.mediapipe.tasks.genai.llminference.LlmInference
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.Executors
import javax.net.ssl.HttpsURLConnection

class PhonePanel(private val host: Activity, lock: () -> Unit) : ScrollView(host) {
    private companion object {
        val worker = Executors.newSingleThreadExecutor()
        const val URL_MODEL = "https://huggingface.co/litert-community/Qwen2.5-0.5B-Instruct/resolve/main/Qwen2.5-0.5B-Instruct_multi-prefill-seq_q8_ekv1280.task"
        const val HASH = "e608953f169aeb1bd7b9155fec2559825e08453fc209b84eda3a781ed0452fd2"
    }

    private val model = File(host.noBackupFilesDir, "qwen-05b-q8.task")
    private val partial = File(host.noBackupFilesDir, "qwen-05b.part")
    private var epoch = 0
    private var busy = false
    private val status = TextView(host).apply { textSize = 16f }
    private val prompt = EditText(host).apply {
        hint = "Ask AUREX…"
        minLines = 2
        maxLines = 5
        inputType = android.text.InputType.TYPE_CLASS_TEXT or android.text.InputType.TYPE_TEXT_FLAG_MULTI_LINE or android.text.InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
        isSaveEnabled = false
        importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
        filters = arrayOf(android.text.InputFilter.LengthFilter(240))
    }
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
            addView(go)
            reply.accessibilityLiveRegion=View.ACCESSIBILITY_LIVE_REGION_POLITE
            addView(reply)
            addView(Button(host).apply {
                text="Lock and clear"
                setOnClickListener { lock() }
            })
            addView(TextView(host).apply {
                text="Qwen 2.5 · 0.5B  /  One question at a time. Check important answers."
                gravity=android.view.Gravity.CENTER
            })
            addView(remove)
            polish(go)
            orb.layoutParams.height=dp(80)
            reply.background=surface()
            reply.setPadding(dp(16),dp(14),dp(16),dp(14))
            reply.setTextColor(android.graphics.Color.WHITE)
            reply.visibility=View.GONE
        })
        go.setOnClickListener { runTask() }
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

    fun clearSession() {
        epoch++
        visibility = View.GONE
        prompt.text.clear()
        reply.text = ""; reply.visibility = View.GONE
        keepScreenOn = false
    }

    private fun refresh() {
        val ready = model.isFile
        prompt.isEnabled = !busy
        go.isEnabled = !busy
        remove.isEnabled = !busy
        remove.visibility = if (ready || partial.exists()) View.VISIBLE else View.GONE
        prompt.visibility = if (ready) View.VISIBLE else View.GONE
        go.text = when {
            ready -> "Ask offline"
            partial.length() > 0 -> "Retry download"
            else -> "Download model · 547 MB"
        }
        status.text = when {
            busy -> "Working…"
            ready -> "Ready for offline chat"
            else -> "Download once from Hugging Face. Use Wi-Fi and keep this screen open."
        }
    }

    private fun runTask() {
        if (busy) return
        val downloading = !model.isFile
        val question = prompt.text.toString().trim()
        if (!downloading && (question.isBlank() || question.toByteArray().size > 320)) {
            status.text = "Enter a short question (up to 320 UTF-8 bytes)."
            return
        }
        val session = epoch
        busy = true
        refresh()
        keepScreenOn = true
        reply.text = ""; reply.visibility = View.GONE
        status.text = if (downloading) "Connecting…" else "Thinking on your phone…"
        worker.execute {
            val result = try {
                if (downloading) {
                    download { message ->
                        host.runOnUiThread { if (session == epoch && busy) status.text = message }
                    }
                    "Model verified. Try asking a question in airplane mode."
                } else {
                    val options = LlmInference.LlmInferenceOptions.builder()
                        .setModelPath(model.absolutePath)
                        .setPreferredBackend(LlmInference.Backend.CPU)
                        .setMaxTokens(512).build()
                    val engine = LlmInference.createFromOptions(host.applicationContext, options)
                    try {
                        engine.generateResponse(question).trim().ifBlank { "Try a shorter question." }
                    } finally { engine.close() }
                }
            } catch (_: LinkageError) {
                "This Android build does not support the model runtime on your device."
            } catch (_: OutOfMemoryError) {
                "Low memory. Close other apps and try again."
            } catch (_: SecurityException) {
                "Model verification failed. Retry on a trusted network."
            } catch (failure: Exception) {
                android.util.Log.i("AurexProbe","Failure ${failure.javaClass.simpleName}")
                if (downloading) "Download interrupted. Check Wi-Fi and free space, then retry."
                else "Local generation failed. Close other apps and try a shorter question."
            }
            host.runOnUiThread {
                busy = false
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

    private fun download(progress: (String) -> Unit) {
        if (partial.length() > 560000000L) partial.delete()
        val offset = partial.length()
        val connection = URL(URL_MODEL).openConnection() as HttpsURLConnection
        try {
            connection.connectTimeout = 20000
            connection.readTimeout = 45000
            connection.setRequestProperty("Accept-Encoding", "identity")
            if (offset > 0) connection.setRequestProperty("Range", "bytes=$offset-")
            val code = connection.responseCode
            if (code == 416) partial.delete()
            require(code == 200 || code == 206)
            val append = code == 206
            if (append) require(connection.getHeaderField("Content-Range")?.startsWith("bytes $offset-") == true)
            var count = if (append) offset else 0L
            connection.inputStream.use { input ->
                java.io.FileOutputStream(partial, append).use { output ->
                    val buffer = ByteArray(131072)
                    var last = -1L
                    while (true) {
                        val n = input.read(buffer)
                        if (n < 0) break
                        count += n
                        require(count <= 560000000L)
                        output.write(buffer,0,n)
                        val mb = count / 1000000
                        if (mb != last) {
                            progress("Downloading $mb of about 547 MB")
                            last = mb
                        }
                    }
                }
            }
        } finally { connection.disconnect() }
        progress("Checking model integrity…")
        val digest = MessageDigest.getInstance("SHA-256")
        partial.inputStream().buffered(131072).use { input ->
            val buffer = ByteArray(131072)
            while (true) {
                val n = input.read(buffer)
                if (n < 0) break
                digest.update(buffer,0,n)
            }
        }
        if (digest.digest().joinToString("") { "%02x".format(it) } != HASH) {
            partial.delete()
            throw SecurityException()
        }
        check(partial.renameTo(model))
    }
}
