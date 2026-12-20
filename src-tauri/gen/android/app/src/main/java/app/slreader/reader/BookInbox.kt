package app.slreader.reader

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.UUID

internal const val MAX_SHARED_FILES = 10
internal const val MAX_SHARED_BYTES = 32L * 1024 * 1024
private const val MAX_BACKLOG = 100
private const val BACKLOG_BYTES = 512L * 1024 * 1024

internal fun sharedName(display: String?, mime: String?): String {
    val name = display.orEmpty().substringAfterLast('/').substringAfterLast('\\')
        .filterNot(Char::isISOControl).trim()
    val extension = if ('.' in name) {
        name.substringAfterLast('.').lowercase()
    } else when (mime) {
        "text/plain" -> "txt"
        "application/epub+zip" -> "epub"
        "application/x-mobipocket-ebook" -> "mobi"
        "application/vnd.amazon.ebook", "application/x-mobi8-ebook", "application/x-azw3" -> "azw3"
        else -> throw IOException("Missing book type")
    }
    if (extension !in setOf("epub", "txt", "mobi", "azw3")) throw IOException("Unsupported book type")
    val stem = name.substringBeforeLast('.').trim(' ', '.').take(50).trimEnd { it.isHighSurrogate() }
    return "${stem.ifBlank { "Book" }}.$extension"
}

// Only a completed file is visible to shared_list. Provider metadata is advisory.
internal class BookInbox(private val directory: File) {
    companion object {
        fun forShare(root: File): BookInbox {
            val choice = File(root, ".profile")
            val profile = if (choice.isFile && choice.length() == 2L) choice.readText() else null
            val shelf = if (profile == "en" || profile == "ja") profile else "unassigned"
            return BookInbox(File(root, shelf))
        }
    }

    private fun pending(): List<File> {
        if (!directory.isDirectory && !directory.mkdirs()) throw IOException("Cannot create inbox")
        val files = directory.listFiles() ?: throw IOException("Cannot list inbox")
        // Only this serial worker creates .part- files inside a shelf directory.
        return files.filter { file ->
            if (file.name.startsWith(".part-")) !file.delete() && file.exists() else file.isFile
        }
    }

    fun hasRoom(): Boolean = pending().size < MAX_BACKLOG

    fun publish(name: String, stream: InputStream, declared: Long?) {
        val waiting = pending()
        if (waiting.size >= MAX_BACKLOG) throw IOException("Inbox full")
        val limit = minOf(MAX_SHARED_BYTES, BACKLOG_BYTES - waiting.sumOf { it.length() })
        if (limit <= 0 || (declared != null && declared > limit)) throw IOException("File too large")
        val id = UUID.randomUUID().toString()
        val pending = File(directory, ".part-$id")
        val ready = File(directory, "$id--$name")
        try {
            pending.outputStream().use { output ->
                val buffer = ByteArray(64 * 1024)
                var total = 0L
                while (true) {
                    val count = stream.read(buffer)
                    if (count < 0) break
                    total += count
                    if (count == 0 || total > limit) throw IOException("Invalid book size")
                    output.write(buffer, 0, count)
                }
                if (total == 0L || (declared != null && declared > 0 && declared != total)) {
                    throw IOException("Incomplete book")
                }
            }
            if (!pending.renameTo(ready)) throw IOException("Cannot publish book")
        } finally {
            if (pending.exists()) pending.delete()
        }
    }

    fun reject() {
        if (!File(directory, "${UUID.randomUUID()}--error.invalid").createNewFile()) {
            throw IOException("Cannot report file error")
        }
    }
}
