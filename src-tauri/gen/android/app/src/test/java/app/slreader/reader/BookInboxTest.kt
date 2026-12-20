package app.slreader.reader

import java.io.IOException
import java.io.InputStream
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertThrows
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.rules.TemporaryFolder

class BookInboxTest {
    @get:Rule val temp = TemporaryFolder()

    @Test fun safeNamesPreserveOnlySupportedExtensions() {
        assertEquals("秋.epub", sharedName("../nested/秋.EPUB", "application/octet-stream"))
        assertEquals("novel.mobi", sharedName("C:\\temp\\novel.MOBI", null))
        assertEquals("Book.azw3", sharedName(null, "application/x-mobi8-ebook"))
        assertEquals("excerpt.txt", sharedName("excerpt", "text/plain"))
        assertThrows(IOException::class.java) { sharedName("book.pdf", "text/plain") }
        assertThrows(IOException::class.java) { sharedName("book", "application/octet-stream") }
    }

    @Test fun copiesBytesBeforePublishingAndLimitsPendingFiles() {
        val inbox = BookInbox(temp.root)
        val content = byteArrayOf(0, 1, -1)
        inbox.publish("book.epub", content.inputStream(), null)
        val file = temp.root.listFiles()!!.single()
        assertEquals("book.epub", file.name.substringAfter("--"))
        assertArrayEquals(content, file.readBytes())
        repeat(MAX_SHARED_FILES - 1) { inbox.reject() }
        assertFalse(inbox.hasRoom())
    }

    @Test fun failedCopiesNeverAppearInTheQueue() {
        val inbox = BookInbox(temp.root)
        for (declared in listOf(null, 0L, 10L, MAX_SHARED_BYTES + 1)) {
            assertThrows(IOException::class.java) {
                inbox.publish("bad.txt", byteArrayOf().inputStream(), declared)
            }
        }
        assertThrows(IOException::class.java) {
            inbox.publish("short.txt", byteArrayOf(42).inputStream(), 20L)
        }
        val endless = object : InputStream() {
            override fun read() = 1
            override fun read(buffer: ByteArray, offset: Int, length: Int) = length
        }
        assertThrows(IOException::class.java) { inbox.publish("large.txt", endless, null) }
        assertEquals(0, temp.root.listFiles()!!.size)
    }

    @Test fun coldStartRecoversCapacityBeforeTheFirstReaderScan() {
        val inbox = BookInbox(temp.root)
        repeat(MAX_SHARED_FILES - 1) { inbox.reject() }
        val stale = temp.newFile("abc--stale.txt")
        assertTrue(stale.setLastModified(1L))
        temp.newFile(".part-def")
        assertTrue(inbox.hasRoom())
        assertEquals(MAX_SHARED_FILES - 1, temp.root.listFiles()!!.size)
    }
}
