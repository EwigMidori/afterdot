package app.slreader.reader

import android.graphics.Color
import android.view.View
import android.view.Window
import android.webkit.WebView
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import androidx.core.view.WindowInsetsControllerCompat
import androidx.webkit.WebMessageCompat
import androidx.webkit.WebViewCompat
import androidx.webkit.WebViewFeature

// The shared UI owns the palette, including changes made while a book is open.
private const val WATCH_THEME = """
    if (window === window.top) {
        document.addEventListener('DOMContentLoaded', () => {
            const meta = document.querySelector('meta[name="theme-color"]')
            if (!meta) return
            const sync = () => window.readerBars.postMessage(meta.content)
            const immersive = () => window.readerBars.postMessage(document.documentElement.hasAttribute('data-reading') ? 'read' : 'browse')
            new MutationObserver(immersive).observe(document.documentElement, { attributeFilter: ['data-reading'] })
            immersive()
            new MutationObserver(sync).observe(meta, {attributeFilter: ['content']})
            sync()
        }, {once: true})
    }
"""
private val hexColor = Regex("#[0-9A-Fa-f]{6}")

internal fun bindSystemBars(window: Window, host: View, reader: WebView) {
    if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER) ||
        !WebViewFeature.isFeatureSupported(WebViewFeature.DOCUMENT_START_SCRIPT)
    ) return

    val origins = setOf(READER_ORIGIN)
    val bars = WindowCompat.getInsetsController(window, host)
    WebViewCompat.addWebMessageListener(reader, "readerBars", origins) { _, message, _, main, _ ->
        if (!main || message.type != WebMessageCompat.TYPE_STRING) return@addWebMessageListener
        val content = message.data ?: return@addWebMessageListener
        if (content == "read" || content == "browse") {
            val types = WindowInsetsCompat.Type.systemBars()
            if (content == "read") {
                bars.systemBarsBehavior = WindowInsetsControllerCompat.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
                bars.hide(types)
            } else {
                bars.show(types)
            }
            return@addWebMessageListener
        }
        val value = content.takeIf(hexColor::matches) ?: return@addWebMessageListener
        val background = Color.parseColor(value)
        val light = Color.luminance(background) > 0.5
        host.setBackgroundColor(background)
        bars.isAppearanceLightStatusBars = light
        bars.isAppearanceLightNavigationBars = light
    }
    WebViewCompat.addDocumentStartJavaScript(reader, WATCH_THEME, origins)
}
