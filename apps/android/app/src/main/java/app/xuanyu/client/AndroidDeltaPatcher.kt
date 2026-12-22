package app.xuanyu.client

import com.github.luben.zstd.ZstdInputStreamNoFinalizer
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.InputStream
import java.io.OutputStream
import java.net.HttpURLConnection
import java.net.URI
import java.net.URL
import java.nio.charset.StandardCharsets
import java.security.MessageDigest
import java.util.Base64

data class UpdateFingerprint(
    val size: Long,
    val sha256: String,
) {
    fun validate() {
        require(size in 1L..AndroidDeltaPatcher.MAX_ARTIFACT_BYTES) {
            "签名文件体积超出允许范围"
        }
        require(sha256.length == 64 && sha256.all { it in '0'..'9' || it in 'a'..'f' }) {
            "签名校验和格式无效"
        }
    }
}

data class UpdateAsset(
    val file: String,
    val fingerprint: UpdateFingerprint,
)

data class UpdateDelta(
    val fromVersion: String,
    val base: UpdateFingerprint,
    val payload: UpdateAsset,
)

data class UpdateManifest(
    val schemaVersion: Int,
    val appId: String,
    val target: String,
    val version: String,
    val publishedAt: String?,
    val releaseNotes: String,
    val installer: UpdateFingerprint,
    val full: UpdateAsset,
    val deltas: List<UpdateDelta>,
)

object AndroidDeltaPatcher {
    const val MAX_FEED_BYTES = 128 * 1024L
    const val MAX_ARTIFACT_BYTES = 1024L * 1024L * 1024L
    const val MAX_REDIRECTS = 5
    const val ANDROID_TARGET = "android-universal-apk"

    fun parseSemver(version: String): Triple<Int, Int, Int>? {
        val parts = version.trim().split('.')
        if (parts.size != 3) return null
        val nums = parts.map { it.toIntOrNull() ?: return null }
        if (nums.any { it < 0 || it > 65535 }) return null
        return Triple(nums[0], nums[1], nums[2])
    }

    fun isNewerVersion(candidate: String, current: String): Boolean {
        val c = parseSemver(candidate) ?: return false
        val cur = parseSemver(current) ?: return false
        if (c.first != cur.first) return c.first > cur.first
        if (c.second != cur.second) return c.second > cur.second
        return c.third > cur.third
    }

    fun validateEndpointUrl(raw: String, allowLoopback: Boolean = false): URI {
        val uri = URI(raw.trim())
        val host = uri.host?.lowercase() ?: throw IllegalArgumentException("更新源地址缺少主机名")
        val loopback = host == "127.0.0.1" || host == "[::1]" || host == "::1"
        require(uri.userInfo == null && uri.fragment == null && uri.query == null) {
            "更新源地址不得包含认证信息或查询参数"
        }
        val scheme = uri.scheme?.lowercase() ?: ""
        require(scheme == "https" || (allowLoopback && loopback && scheme == "http")) {
            "更新源必须使用 HTTPS 地址"
        }
        return uri
    }

    fun validateRedirectUrl(uri: URI, allowLoopback: Boolean = false): Boolean {
        val host = uri.host?.lowercase() ?: return false
        val loopback = host == "127.0.0.1" || host == "[::1]" || host == "::1"
        val scheme = uri.scheme?.lowercase() ?: return false
        return uri.userInfo == null &&
            (scheme == "https" || (allowLoopback && loopback && scheme == "http"))
    }

    fun resolveCandidateFeeds(
        sourceMode: String,
        customFeedUrl: String,
        primaryFeed: String,
        mirrorFeeds: List<String>,
        allowLoopback: Boolean = false,
    ): List<URI> {
        val raw = mutableListOf<String>()
        val trimmedCustom = customFeedUrl.trim()
        if (sourceMode == "custom" && trimmedCustom.isNotEmpty()) {
            if (trimmedCustom.endsWith(".json")) {
                raw.add(trimmedCustom)
            } else {
                raw.add("${trimmedCustom.trimEnd('/')}/$primaryFeed")
            }
        }
        when (sourceMode) {
            "mirror" -> {
                raw.addAll(mirrorFeeds)
                raw.add(primaryFeed)
            }
            "primary", "github" -> raw.add(primaryFeed)
            else -> {
                raw.add(primaryFeed)
                raw.addAll(mirrorFeeds)
            }
        }
        val out = mutableListOf<URI>()
        for (candidate in raw) {
            val parsed = runCatching { validateEndpointUrl(candidate, allowLoopback) }.getOrNull()
            if (parsed != null && !out.contains(parsed)) {
                out.add(parsed)
            }
        }
        return out
    }

    fun decodeSignedFeed(
        envelopeBytes: ByteArray,
        publicKeyBase64: String,
        expectedAppId: String,
    ): UpdateManifest {
        val envelope = JSONObject(String(envelopeBytes, StandardCharsets.UTF_8))
        val manifestBytes = Base64.getDecoder().decode(envelope.getString("manifest"))
        val signatureBase64 = envelope.getString("signature")
        require(MinisignVerifier.verify(manifestBytes, signatureBase64, publicKeyBase64)) {
            "更新清单 Minisign 签名校验未通过"
        }
        val json = JSONObject(String(manifestBytes, StandardCharsets.UTF_8))
        val schemaVersion = json.getInt("schemaVersion")
        val appId = json.getString("appId")
        val target = json.getString("target")
        val version = json.getString("version")
        require(schemaVersion == 1 && appId == expectedAppId && target == ANDROID_TARGET) {
            "更新清单与当前 Android 客户端不兼容"
        }
        require(parseSemver(version) != null) { "版本号格式不受支持" }

        val installer = parseFingerprint(json.getJSONObject("installer"))
        installer.validate()
        val full = parseAsset(json.getJSONObject("full"))
        full.fingerprint.validate()
        val deltas = mutableListOf<UpdateDelta>()
        val rawDeltas = json.optJSONArray("deltas") ?: JSONArray()
        for (i in 0 until rawDeltas.length()) {
            val entry = rawDeltas.optJSONObject(i) ?: continue
            runCatching {
                val delta = UpdateDelta(
                    fromVersion = entry.getString("fromVersion"),
                    base = parseFingerprint(entry.getJSONObject("base")).also { it.validate() },
                    payload = parseAsset(entry.getJSONObject("payload")).also { it.fingerprint.validate() },
                )
                deltas.add(delta)
            }
        }
        return UpdateManifest(
            schemaVersion = schemaVersion,
            appId = appId,
            target = target,
            version = version,
            publishedAt = json.optString("publishedAt", "").ifBlank { null },
            releaseNotes = json.optString("releaseNotes", ""),
            installer = installer,
            full = full,
            deltas = deltas,
        )
    }

    private fun parseFingerprint(obj: JSONObject): UpdateFingerprint =
        UpdateFingerprint(size = obj.getLong("size"), sha256 = obj.getString("sha256"))

    private fun parseAsset(obj: JSONObject): UpdateAsset =
        UpdateAsset(file = obj.getString("file"), fingerprint = parseFingerprint(obj))

    fun fingerprintFile(file: File): UpdateFingerprint {
        val digest = MessageDigest.getInstance("SHA-256")
        var total = 0L
        val buffer = ByteArray(64 * 1024)
        FileInputStream(file).use { input ->
            while (true) {
                val n = input.read(buffer)
                if (n <= 0) break
                total += n
                digest.update(buffer, 0, n)
            }
        }
        val hex = digest.digest().joinToString("") { "%02x".format(it) }
        return UpdateFingerprint(size = total, sha256 = hex)
    }

    fun verifyFile(file: File, expected: UpdateFingerprint): Boolean {
        if (!file.isFile || file.length() != expected.size) return false
        return runCatching { fingerprintFile(file) == expected }.getOrDefault(false)
    }

    fun copyVerified(
        input: InputStream,
        output: OutputStream,
        expected: UpdateFingerprint,
        onProgress: (Long, Long) -> Unit = { _, _ -> },
    ) {
        expected.validate()
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(64 * 1024)
        var total = 0L
        var lastReported = 0L
        while (true) {
            val n = input.read(buffer)
            if (n <= 0) break
            total += n
            require(total <= expected.size) { "下载或合成文件体积超出签名限制" }
            digest.update(buffer, 0, n)
            output.write(buffer, 0, n)
            if (total - lastReported >= 256 * 1024 || total == expected.size) {
                lastReported = total
                onProgress(total, expected.size)
            }
        }
        val actual = digest.digest().joinToString("") { "%02x".format(it) }
        require(total == expected.size && actual == expected.sha256) {
            "文件 SHA-256 哈希校验未通过"
        }
    }

    /**
     * Reconstruct target APK from installed [baseFile] and Zstandard `--patch-from` [patchFile].
     */
    fun applyDelta(
        baseFile: File,
        patchFile: File,
        outputFile: File,
        expectedTarget: UpdateFingerprint,
        onProgress: (Long, Long) -> Unit = { _, _ -> },
    ) {
        expectedTarget.validate()
        require(baseFile.isFile && baseFile.length() in 1L..MAX_ARTIFACT_BYTES) {
            "本地基线安装包不可读"
        }
        val baseBytes = baseFile.readBytes()
        if (outputFile.exists()) outputFile.delete()
        BufferedInputStream(FileInputStream(patchFile)).use { rawPatch ->
            ZstdInputStreamNoFinalizer(rawPatch).use { zstdIn ->
                zstdIn.setDict(baseBytes)
                FileOutputStream(outputFile).use { out ->
                    copyVerified(zstdIn, out, expectedTarget, onProgress)
                    out.fd.sync()
                }
            }
        }
    }

    fun openSafeGet(
        startUrl: URI,
        allowLoopback: Boolean,
        timeoutMs: Int,
        acceptIdentity: Boolean = false,
    ): HttpURLConnection {
        var current = startUrl
        repeat(MAX_REDIRECTS + 1) { hop ->
            val conn = (URL(current.toString()).openConnection() as HttpURLConnection).apply {
                instanceFollowRedirects = false
                requestMethod = "GET"
                connectTimeout = 15_000
                readTimeout = timeoutMs
                setRequestProperty("User-Agent", "Xuanyu/android-updater")
                setRequestProperty("Cache-Control", "no-cache")
                if (acceptIdentity) setRequestProperty("Accept-Encoding", "identity")
            }
            val code = conn.responseCode
            if (code in listOf(301, 302, 303, 307, 308)) {
                val location = conn.getHeaderField("Location")
                conn.disconnect()
                require(!location.isNullOrBlank() && hop < MAX_REDIRECTS) {
                    "更新源重定向次数过多或缺少目标地址"
                }
                val next = current.resolve(location)
                require(validateRedirectUrl(next, allowLoopback)) {
                    "拒绝跳转至不安全的非 HTTPS 地址"
                }
                current = next
            } else {
                return conn
            }
        }
        throw IllegalStateException("更新源重定向超限")
    }
}
