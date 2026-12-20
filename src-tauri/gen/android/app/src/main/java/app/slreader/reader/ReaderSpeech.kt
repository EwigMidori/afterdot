package app.slreader.reader

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.webkit.WebView
import androidx.webkit.JavaScriptReplyProxy
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature
import org.json.JSONException
import org.json.JSONObject
import java.util.Locale

internal class ReaderSpeech {
    private data class Request(val id: String, val text: String, val language: Locale, val reply: JavaScriptReplyProxy)

    private val main = Handler(Looper.getMainLooper())
    private var engine: TextToSpeech? = null
    private var ready = false
    private var nextId = 0L
    private var current: Request? = null

    fun bind(reader: WebView) {
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) return
        WebViewCompat.addWebMessageListener(reader, "readerSpeech", setOf(READER_ORIGIN)) { view, message, _, top, reply ->
            if (!top || message.type != WebMessageCompat.TYPE_STRING) return@addWebMessageListener
            stop()
            val data = message.data ?: return@addWebMessageListener
            if (data == "stop") return@addWebMessageListener
            current = parse(data, reply)
            if (current == null) {
                reply.postMessage("failed")
                return@addWebMessageListener
            }
            if (ready) speak() else if (engine == null) initialize(view.context.applicationContext)
        }
    }

    private fun parse(data: String, reply: JavaScriptReplyProxy): Request? {
        val input = try {
            JSONObject(data)
        } catch (_: JSONException) {
            return null
        }
        val text = input.opt("text") as? String ?: return null
        if (text.isBlank() || text.length > TextToSpeech.getMaxSpeechInputLength()) return null
        val language = when (input.opt("lang")) {
            "en-US" -> Locale.US
            "ja-JP" -> Locale.JAPAN
            else -> return null
        }
        return Request((++nextId).toString(), text, language, reply)
    }

    private fun initialize(context: Context) {
        engine = TextToSpeech(context) { status ->
            main.post {
                val tts = engine ?: return@post
                if (status != TextToSpeech.SUCCESS) {
                    current?.let { finish(it.id, failed = true) }
                    release()
                    return@post
                }
                tts.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(id: String) = Unit
                    override fun onDone(id: String) { main.post { finish(id, failed = false) } }
                    // Android still declares the older one-argument method abstract.
                    @Suppress("OVERRIDE_DEPRECATION")
                    override fun onError(id: String) { main.post { finish(id, failed = true) } }
                    override fun onError(id: String, code: Int) { main.post { finish(id, failed = true) } }
                })
                ready = true
                speak()
            }
        }
    }

    private fun speak() {
        val tts = engine ?: return
        val request = current ?: return
        if (tts.setLanguage(request.language) < TextToSpeech.LANG_AVAILABLE ||
            tts.speak(request.text, TextToSpeech.QUEUE_FLUSH, null, request.id) == TextToSpeech.ERROR
        ) {
            finish(request.id, failed = true)
        }
    }

    private fun finish(id: String, failed: Boolean) {
        val spoken = current?.takeIf { it.id == id } ?: return
        current = null
        if (failed) spoken.reply.postMessage("failed")
    }

    fun stop() {
        current = null
        if (ready) engine?.stop()
    }

    fun release() {
        stop()
        ready = false
        engine?.shutdown()
        engine = null
    }
}
