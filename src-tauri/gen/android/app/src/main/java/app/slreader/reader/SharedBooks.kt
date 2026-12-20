package app.slreader.reader

import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Handler
import android.os.Looper
import android.provider.OpenableColumns
import android.widget.Toast
import androidx.core.content.IntentCompat
import java.io.File
import java.io.IOException
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.RejectedExecutionException
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit

internal fun Intent.isBookShare(): Boolean =
    action == Intent.ACTION_SEND || action == Intent.ACTION_SEND_MULTIPLE || action == Intent.ACTION_VIEW

private fun Intent.bookUris(): Set<Uri> {
    val items = linkedSetOf<Uri>()
    fun add(uri: Uri?) {
        if (uri != null) items.add(uri)
        if (items.size > MAX_SHARED_FILES) throw IOException("Too many files")
    }
    when (action) {
        Intent.ACTION_VIEW -> add(data)
        Intent.ACTION_SEND -> add(IntentCompat.getParcelableExtra(this, Intent.EXTRA_STREAM, Uri::class.java))
        Intent.ACTION_SEND_MULTIPLE ->
            IntentCompat.getParcelableArrayListExtra(this, Intent.EXTRA_STREAM, Uri::class.java)?.forEach(::add)
    }
    if (action != Intent.ACTION_VIEW) clipData?.let { clip ->
        for (index in 0 until clip.itemCount) add(clip.getItemAt(index).uri)
    }
    return items
}

internal object SharedBooks {
    // One writer for the process, even when the Activity is recreated during a copy.
    private val worker = ThreadPoolExecutor(
        1, 1, 30, TimeUnit.SECONDS, ArrayBlockingQueue(MAX_SHARED_FILES)
    ).apply { allowCoreThreadTimeOut(true) }

    fun receive(context: Context, intent: Intent, notify: () -> Unit) {
        try {
            worker.execute {
                try {
                    val inbox = BookInbox.forShare(File(context.cacheDir, "shared-books"))
                    val uris = intent.bookUris()
                    if (uris.isEmpty()) throw IOException("Missing book")
                    for (uri in uris) {
                        if (!inbox.hasRoom()) throw IOException("Inbox full")
                        try {
                            copy(context, uri, inbox)
                        } catch (_: Exception) {
                            // Providers can fail independently, including after granting access.
                            inbox.reject()
                        }
                    }
                } catch (_: Exception) {
                    showError(context)
                } finally {
                    // Scan the completed batch once, including files copied before an error.
                    notify()
                }
            }
        } catch (_: RejectedExecutionException) {
            showError(context)
        }
    }

    private fun showError(context: Context) {
        Handler(Looper.getMainLooper()).post {
            Toast.makeText(context, R.string.shared_book_error, Toast.LENGTH_LONG).show()
        }
    }

    private fun copy(context: Context, uri: Uri, inbox: BookInbox) {
        val authority = uri.authority
        if (uri.scheme != ContentResolver.SCHEME_CONTENT || authority.isNullOrBlank() ||
            authority.substringAfterLast('@') == "${context.packageName}.fileprovider"
        ) throw IOException("Invalid provider")

        val resolver = context.contentResolver
        var display: String? = null
        var declared: Long? = null
        val fields = arrayOf(OpenableColumns.DISPLAY_NAME, OpenableColumns.SIZE)
        resolver.query(uri, fields, null, null, null)?.use { cursor ->
            if (cursor.moveToFirst()) {
                val name = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                val size = cursor.getColumnIndex(OpenableColumns.SIZE)
                if (name >= 0) display = cursor.getString(name)
                if (size >= 0 && !cursor.isNull(size)) declared = cursor.getLong(size)
            }
        }
        val label = display ?: uri.lastPathSegment?.substringAfterLast(':')
        val name = sharedName(label, if ('.' in label.orEmpty()) null else resolver.getType(uri))
        // Consume the temporary grant now. Only an app-private copy crosses into Rust.
        val input = resolver.openInputStream(uri) ?: throw IOException("Cannot open shared book")
        input.use { inbox.publish(name, it, declared) }
    }
}
