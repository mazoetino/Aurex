package org.aurex.assistant

import android.app.Activity
import android.text.InputType
import android.view.View
import android.widget.*
import java.io.DataInputStream
import java.io.DataOutputStream
import java.net.InetSocketAddress
import java.net.Socket
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.SecretKeySpec
import kotlin.concurrent.thread

class OpenJarvisPanel(private val activity: Activity, lock: () -> Unit) : ScrollView(activity) {
    private val pairing = EditText(activity).apply {
        hint = "32-character USB key from PC"
        inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
        isSaveEnabled = false
    }
    private val question = EditText(activity).apply {
        hint = "Ask a question"
        isSaveEnabled = false
        filters = arrayOf(android.text.InputFilter.LengthFilter(2000))
    }
    private val answer = TextView(activity).apply { textSize = 18f }
    private val send = Button(activity).apply { text = "Ask OpenJarvis" }
    private var active: Socket? = null

    init {
        visibility = View.GONE
        addView(LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(48, 72, 48, 72)
            addView(TextView(activity).apply {
                text = "OpenJarvis · USB"
                textSize = 25f
                setTextColor(android.graphics.Color.rgb(145,237,248))
            })
            addView(TextView(activity).apply {
                text = "Start Android USB mode on your PC. Only this question goes to the PC. OpenJarvis may log it. Use test data."
            })
            addView(pairing)
            addView(question)
            addView(send)
            addView(Button(activity).apply {
                text = "Lock and clear"
                setOnClickListener { lock() }
            })
            addView(answer)
            polish(send)
        })
        send.setOnClickListener { submit() }
    }

    fun clearSession() {
        val old = active
        active = null
        if (old != null) thread { runCatching { old.close() } }
        pairing.text.clear()
        question.text.clear()
        answer.text = ""
        send.isEnabled = true
        visibility = View.GONE
    }

    private fun submit() {
        val hex = pairing.text.toString().trim().replace(" ", "")
        val prompt = question.text.toString().trim()
        if (!hex.matches(Regex("[a-fA-F0-9]{32}")) || prompt.isBlank()) {
            answer.text = "Enter the USB key and a question."
            return
        }
        val key = ByteArray(16) { hex.substring(it*2, it*2+2).toInt(16).toByte() }
        val socket = Socket(java.net.Proxy.NO_PROXY)
        active = socket
        send.isEnabled = false
        answer.text = "Waiting for your PC…"
        thread {
            val output = runCatching {
                socket.use { exchange(it, key, prompt) }
            }.getOrDefault("Check your USB cable, PC session and key. No cloud retry.")
            key.fill(0)
            activity.runOnUiThread {
                if (active === socket) {
                    active = null
                    send.isEnabled = true
                    answer.text = output
                }
            }
        }
    }

    private fun exchange(socket: Socket, key: ByteArray, prompt: String): String {
        socket.connect(InetSocketAddress("127.0.0.1", 18765), 5000)
        socket.soTimeout = 310000
        val secret = SecretKeySpec(key, "AES")
        val nonce = ByteArray(12).also { SecureRandom().nextBytes(it) }
        val encrypt = Cipher.getInstance("AES/GCM/NoPadding")
        encrypt.init(Cipher.ENCRYPT_MODE, secret, GCMParameterSpec(128, nonce))
        encrypt.updateAAD("ask".toByteArray())
        val payload = nonce + encrypt.doFinal(prompt.toByteArray())
        DataOutputStream(socket.getOutputStream()).apply {
            writeInt(payload.size)
            write(payload)
            flush()
        }
        val input = DataInputStream(socket.getInputStream())
        val size = input.readInt()
        require(size in 28..65536)
        val reply = ByteArray(size)
        input.readFully(reply)
        val decrypt = Cipher.getInstance("AES/GCM/NoPadding")
        decrypt.init(Cipher.DECRYPT_MODE, secret, GCMParameterSpec(128, reply, 0, 12))
        decrypt.updateAAD("reply".toByteArray() + nonce)
        return String(decrypt.doFinal(reply, 12, size-12), Charsets.UTF_8)
    }
}
