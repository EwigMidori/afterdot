package app.slreader.reader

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

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
    }

    override fun onWebViewCreate(webView: WebView) {
        super.onWebViewCreate(webView)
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
        speech.release()
        super.onDestroy()
    }
}
