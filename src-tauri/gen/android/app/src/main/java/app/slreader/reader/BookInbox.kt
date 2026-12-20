package app.slreader.reader

import java.io.File
import java.io.IOException
import java.io.InputStream
import java.util.UUID
import java.util.concurrent.TimeUnit

internal const val MAX_SHARED_FILES = 10
internal const val MAX_SHARED_BYTES = 32L * 1024 * 1024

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
    fun hasRoom(): Boolean {
        if (!directory.isDirectory && !directory.mkdirs()) throw IOException("Cannot create inbox")
        val files = directory.listFiles() ?: throw IOException("Cannot list inbox")
        // A cold-start share can arrive before the Rust inbox scan. No other Android
        // writer runs while this serial worker checks capacity.
        val expiry = System.currentTimeMillis() - TimeUnit.DAYS.toMillis(1)
        return files.count { file ->
            val abandoned = file.name.startsWith(".part-") || file.lastModified() < expiry
            !abandoned || (!file.delete() && file.exists())
        } < MAX_SHARED_FILES
    }

    fun publish(name: String, stream: InputStream, declared: Long?) {
        if (declared != null && declared > MAX_SHARED_BYTES) throw IOException("File too large")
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
                    if (count == 0 || total > MAX_SHARED_BYTES) throw IOException("Invalid book size")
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
