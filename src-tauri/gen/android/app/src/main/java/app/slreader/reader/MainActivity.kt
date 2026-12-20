package app.slreader.reader

import android.content.Intent
import android.os.Bundle
import android.view.View
import android.webkit.WebView
import androidx.activity.addCallback
import androidx.activity.enableEdgeToEdge
import androidx.core.view.ViewCompat
import androidx.core.view.WindowInsetsCompat

internal const val READER_ORIGIN = "https://tauri.localhost"

class MainActivity : TauriActivity() {
    private val speech = ReaderSpeech()
    private var reader: WebView? = null

    override fun onCreate(savedInstanceState: Bundle?) {
        val incoming = intent.takeIf { it.isBookShare() }
        // Do not forward a provider URI or untrusted extras to the WebView runtime.
        if (incoming != null) setIntent(Intent(Intent.ACTION_MAIN))
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        if (incoming != null && savedInstanceState == null) receive(incoming)
    }

    override fun onNewIntent(intent: Intent) {
        if (!intent.isBookShare()) return super.onNewIntent(intent)
        super.onNewIntent(Intent(Intent.ACTION_MAIN))
        receive(intent)
    }

    private fun receive(intent: Intent) {
        if (intent.flags and Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY != 0) return
        SharedBooks.receive(applicationContext, intent) {
            runOnUiThread {
                reader?.evaluateJavascript("window.dispatchEvent(new Event('shared-books'))", null)
            }
        }
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
        reader = webView
        webView.settings.apply {
            allowFileAccess = false
            allowContentAccess = false
            javaScriptCanOpenWindowsAutomatically = false
            setGeolocationEnabled(false)
        }
        val host = findViewById<View>(android.R.id.content)
        ViewCompat.setOnApplyWindowInsetsListener(host) { view, insets ->
            val types = WindowInsetsCompat.Type.systemBars() or
                WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime()
            val area = insets.getInsets(types)
            view.setPadding(area.left, area.top, area.right, area.bottom)
            WindowInsetsCompat.CONSUMED
        }
        ViewCompat.requestApplyInsets(host)
        bindSystemBars(window, host, webView)
        speech.bind(webView)
        // Keep one activity-scoped handler across tab, profile and chapter changes.
        // dispatchEvent returns false when the current screen consumed Back.
        onBackPressedDispatcher.addCallback(this) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new Event('afterdot:back', { cancelable: true }))"
            ) { unhandled ->
                if (unhandled == "true" && !isDestroyed && !isFinishing) moveTaskToBack(true)
            }
        }
    }

    override fun onPause() {
        speech.stop()
        super.onPause()
    }

    override fun onDestroy() {
        reader = null
        speech.release()
        super.onDestroy()
    }
}
