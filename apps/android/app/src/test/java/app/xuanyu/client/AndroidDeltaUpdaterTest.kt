package app.xuanyu.client

import com.github.luben.zstd.Zstd
import com.github.luben.zstd.ZstdDictCompress
import org.junit.Assert.assertArrayEquals
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File
import java.net.URI
import java.nio.file.Files
import java.security.MessageDigest

class AndroidDeltaUpdaterTest {
    private fun hex(bytes: ByteArray): String = bytes.joinToString("") { "%02x".format(it) }
    private fun unhex(s: String): ByteArray =
        ByteArray(s.length / 2) { i -> s.substring(i * 2, i * 2 + 2).toInt(16).toByte() }

    @Test
    fun blake2b512MatchesRfc7693AbcVector() {
        val digest = MinisignVerifier.blake2b512("abc".toByteArray(Charsets.UTF_8))
        val expected = "ba80a53f981c4d0d6a2797b69f12f6e94c212f14685ac4b74b12bb6fdbffa2d1" +
            "7d87c5392aab792dc252d5de4533cc9518d38aa8dbf1925ab92386edd4009923"
        assertEquals(expected, hex(digest))
    }

    @Test
    fun ed25519MatchesRfc8032EmptyMessageVector() {
        val pub = unhex("d75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a")
        val sig = unhex(
            "e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155" +
                "5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b",
        )
        assertTrue(MinisignVerifier.ed25519Verify(ByteArray(0), sig, pub))
        val tampered = sig.copyOf().apply { this[0] = (this[0].toInt() xor 0x01).toByte() }
        assertFalse(MinisignVerifier.ed25519Verify(ByteArray(0), tampered, pub))
    }

    @Test
    fun candidateFeedsAndRedirectPolicyAreStrict() {
        val primary = "https://github.com/dingyou349/xuanyu/releases/latest/download/android-latest.json"
        val mirror = "https://xuanyu.app/downloads/android/android-latest.json"

        val autoFeeds = AndroidDeltaPatcher.resolveCandidateFeeds("auto", "", primary, listOf(mirror))
        assertEquals(listOf(URI(primary), URI(mirror)), autoFeeds)

        val mirrorFeeds = AndroidDeltaPatcher.resolveCandidateFeeds("mirror", "", primary, listOf(mirror))
        assertEquals(listOf(URI(mirror), URI(primary)), mirrorFeeds)

        val customPrefix = AndroidDeltaPatcher.resolveCandidateFeeds(
            "custom",
            "https://ghproxy.example.org/",
            primary,
            listOf(mirror),
        )
        assertEquals(URI("https://ghproxy.example.org/$primary"), customPrefix[0])

        assertTrue(AndroidDeltaPatcher.validateRedirectUrl(URI("https://objects.githubusercontent.com/a.delta")))
        assertFalse(AndroidDeltaPatcher.validateRedirectUrl(URI("http://objects.githubusercontent.com/a.delta")))
        assertFalse(AndroidDeltaPatcher.validateRedirectUrl(URI("http://127.0.0.1:8080/a.delta"), allowLoopback = false))
        assertTrue(AndroidDeltaPatcher.validateRedirectUrl(URI("http://127.0.0.1:8080/a.delta"), allowLoopback = true))
    }

    @Test
    fun zstdDeltaPatchReconstructsExactApkAndRejectsMismatch() {
        val dir = Files.createTempDirectory("xuanyu-android-delta-test").toFile()
        try {
            val baseBytes = ByteArray(256 * 1024) { idx -> ((idx * 29 + 13) % 251).toByte() }
            val targetBytes = baseBytes.copyOf()
            val marker = "XUANYU-ANDROID-DELTA-OK".toByteArray(Charsets.UTF_8)
            System.arraycopy(marker, 0, targetBytes, 8192, marker.size)

            val baseFile = File(dir, "base.apk").apply { writeBytes(baseBytes) }
            val patchFile = File(dir, "patch.delta")
            val outFile = File(dir, "rebuilt.apk")

            ZstdDictCompress(baseBytes, 3).use { dict ->
                val compressed = Zstd.compress(targetBytes, dict)
                patchFile.writeBytes(compressed)
                assertTrue(
                    "delta should be significantly smaller than full target",
                    compressed.size < targetBytes.size / 10,
                )
            }

            val sha = hex(MessageDigest.getInstance("SHA-256").digest(targetBytes))
            val expected = UpdateFingerprint(targetBytes.size.toLong(), sha)
            AndroidDeltaPatcher.applyDelta(baseFile, patchFile, outFile, expected)
            assertArrayEquals(targetBytes, outFile.readBytes())

            val badExpected = UpdateFingerprint(targetBytes.size.toLong(), "0".repeat(64))
            var failed = false
            try {
                AndroidDeltaPatcher.applyDelta(baseFile, patchFile, File(dir, "bad.apk"), badExpected)
            } catch (_: IllegalArgumentException) {
                failed = true
            }
            assertTrue("tampered hash must be rejected", failed)
        } finally {
            dir.deleteRecursively()
        }
    }
}
