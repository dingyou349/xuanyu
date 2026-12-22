package app.xuanyu.client

import android.app.Activity
import android.content.Context
import android.content.Intent
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileOutputStream
import java.net.URI
import java.time.Instant
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class AndroidUpdateManager(
    private val activity: Activity,
    private val onProgressEvent: (JSONObject) -> Unit,
) {
    private val prefs = activity.getSharedPreferences("xuanyu_updater_prefs", Context.MODE_PRIVATE)
    private val executor = Executors.newSingleThreadExecutor()
    private val busy = AtomicBoolean(false)

    @Volatile private var phase: String = "idle"
    @Volatile private var lastError: String? = null
    @Volatile private var cachedManifest: UpdateManifest? = null
    @Volatile private var cachedFeedUri: URI? = null
    @Volatile private var stagedApk: File? = null
    @Volatile private var lastProgress: JSONObject? = null

    private val primaryFeed: String
        get() = BuildConfig.XUANYU_ANDROID_UPDATE_FEED.ifBlank {
            "https://github.com/dingyou349/xuanyu/releases/latest/download/android-latest.json"
        }

    private val mirrorFeeds: List<String>
        get() = BuildConfig.XUANYU_ANDROID_UPDATE_MIRRORS
            .split(',', ';', '\n')
            .map { it.trim() }
            .filter { it.isNotEmpty() }

    private val publicKey: String
        get() = BuildConfig.XUANYU_ANDROID_UPDATE_PUBLIC_KEY.trim()

    private val isConfigured: Boolean
        get() = publicKey.isNotEmpty() && primaryFeed.isNotEmpty()

    private fun stagingDir(): File = File(activity.cacheDir, "updates").apply { mkdirs() }

    private fun baseApkFile(): File = File(activity.applicationInfo.sourceDir)

    private fun readAutoCheck(): Boolean = prefs.getBoolean("auto_check", true)
    private fun readSourceMode(): String = prefs.getString("source_mode", "auto") ?: "auto"
    private fun readCustomFeedUrl(): String = prefs.getString("custom_feed_url", "") ?: ""
    private fun readLastCheckedAt(): String? = prefs.getString("last_checked_at", null)

    fun stateJson(): JSONObject {
        val manifest = cachedManifest
        val feedUri = cachedFeedUri
        val availableObj = if (manifest != null && feedUri != null) {
            buildAvailableJson(manifest, feedUri)
        } else {
            JSONObject.NULL
        }
        return JSONObject()
            .put("supported", true)
            .put("platform", "android")
            .put("configured", isConfigured)
            .put("installedViaNsis", false)
            .put("currentVersion", BuildConfig.VERSION_NAME)
            .put("phase", phase)
            .put("primaryFeedUrl", primaryFeed)
            .put("mirrorFeedUrls", JSONArray(mirrorFeeds))
            .put(
                "preferences",
                JSONObject()
                    .put("autoCheck", readAutoCheck())
                    .put("sourceMode", readSourceMode())
                    .put("customFeedUrl", readCustomFeedUrl())
                    .put("lastCheckedAt", readLastCheckedAt() ?: JSONObject.NULL),
            )
            .put("available", availableObj)
            .put("progress", lastProgress ?: JSONObject.NULL)
            .put("error", lastError ?: JSONObject.NULL)
    }

    private fun findMatchingDelta(manifest: UpdateManifest): UpdateDelta? {
        val base = baseApkFile()
        if (!base.isFile) return null
        val currentVersion = BuildConfig.VERSION_NAME
        val baseFingerprint = runCatching { AndroidDeltaPatcher.fingerprintFile(base) }.getOrNull() ?: return null
        return manifest.deltas.firstOrNull { delta ->
            delta.fromVersion == currentVersion &&
                delta.payload.fingerprint.size < manifest.full.fingerprint.size &&
                delta.base == baseFingerprint
        }
    }

    private fun buildAvailableJson(manifest: UpdateManifest, feedUri: URI): JSONObject {
        val delta = findMatchingDelta(manifest)
        val fullSize = manifest.full.fingerprint.size
        val deltaSize = delta?.payload?.fingerprint?.size
        val savedBytes = if (deltaSize != null && fullSize > deltaSize) fullSize - deltaSize else 0L
        val savedPercent = if (fullSize > 0 && savedBytes > 0) ((savedBytes * 100) / fullSize).toInt().coerceAtMost(99) else 0
        val readyFile = File(stagingDir(), "ready-${manifest.version}.apk")
        val ready = AndroidDeltaPatcher.verifyFile(readyFile, manifest.installer)
        return JSONObject()
            .put("version", manifest.version)
            .put("publishedAt", manifest.publishedAt ?: JSONObject.NULL)
            .put("releaseNotes", manifest.releaseNotes)
            .put("installerSizeBytes", manifest.installer.size)
            .put("fullSizeBytes", fullSize)
            .put("canUseDelta", delta != null)
            .put("deltaSizeBytes", deltaSize ?: JSONObject.NULL)
            .put("savedBytes", savedBytes)
            .put("savedPercent", savedPercent)
            .put("feedUrl", feedUri.toString())
            .put("stagedReady", ready)
    }

    fun setPreferences(payload: JSONObject): JSONObject {
        val editor = prefs.edit()
        if (payload.has("autoCheck")) {
            editor.putBoolean("auto_check", payload.optBoolean("autoCheck", true))
        }
        if (payload.has("sourceMode")) {
            val mode = payload.optString("sourceMode", "auto")
            require(mode in setOf("auto", "github", "primary", "mirror", "custom")) {
                "不支持的更新源模式"
            }
            editor.putString("source_mode", mode)
        }
        if (payload.has("customFeedUrl")) {
            val custom = payload.optString("customFeedUrl", "").trim()
            if (custom.isNotEmpty()) {
                val probe = if (custom.endsWith(".json")) custom else "${custom.trimEnd('/')}/$primaryFeed"
                AndroidDeltaPatcher.validateEndpointUrl(probe, allowLoopback = BuildConfig.DEBUG)
            }
            editor.putString("custom_feed_url", custom)
        }
        editor.apply()
        lastError = null
        return stateJson()
    }

    fun checkNowAsync(callback: (JSONObject?, String?) -> Unit) {
        executor.execute {
            try {
                if (!isConfigured) {
                    throw IllegalStateException("当前安装包未内置更新验签公钥，请安装正式开源发布版。")
                }
                phase = "checking"
                lastError = null
                val (manifest, feedUri) = fetchLatestManifest()
                prefs.edit().putString("last_checked_at", Instant.now().toString()).apply()
                if (manifest != null && feedUri != null) {
                    cachedManifest = manifest
                    cachedFeedUri = feedUri
                    val readyFile = File(stagingDir(), "ready-${manifest.version}.apk")
                    val ready = AndroidDeltaPatcher.verifyFile(readyFile, manifest.installer)
                    if (ready) stagedApk = readyFile
                    phase = if (ready) "ready" else "available"
                } else {
                    cachedManifest = null
                    cachedFeedUri = null
                    phase = "up-to-date"
                }
                callback(stateJson(), null)
            } catch (err: Exception) {
                phase = "error"
                lastError = err.message ?: "检查更新失败"
                callback(null, lastError)
            }
        }
    }

    fun downloadAndStageAsync(callback: (JSONObject?, String?) -> Unit) {
        if (!busy.compareAndSet(false, true)) {
            callback(null, "正在下载更新，请稍候。")
            return
        }
        executor.execute {
            try {
                if (!isConfigured) {
                    throw IllegalStateException("当前安装包未内置更新验签公钥，无法执行自动更新。")
                }
                val (manifest, feedUri) = if (cachedManifest != null && cachedFeedUri != null) {
                    cachedManifest!! to cachedFeedUri!!
                } else {
                    val fetched = fetchLatestManifest()
                    if (fetched.first == null || fetched.second == null) {
                        phase = "up-to-date"
                        callback(stateJson(), null)
                        return@execute
                    }
                    fetched.first!! to fetched.second!!
                }
                cachedManifest = manifest
                cachedFeedUri = feedUri

                val dir = stagingDir()
                val readyFile = File(dir, "ready-${manifest.version}.apk")
                if (AndroidDeltaPatcher.verifyFile(readyFile, manifest.installer)) {
                    stagedApk = readyFile
                    phase = "ready"
                    emitProgress("ready", manifest.installer.size, manifest.installer.size, 100, false, "新版本已校验就绪。")
                    callback(stateJson(), null)
                    return@execute
                }

                val workFile = File(dir, "work-installer.apk")
                val patchFile = File(dir, "work-patch.delta")
                workFile.delete()
                patchFile.delete()

                var usedDelta = false
                val delta = findMatchingDelta(manifest)
                if (delta != null) {
                    val deltaOk = runCatching {
                        downloadAsset(feedUri, delta.payload, ".delta", patchFile) { done, total ->
                            val pct = if (total > 0) ((done * 85) / total).toInt().coerceAtMost(85) else 0
                            emitProgress("downloading", done, total, pct, true, "正在下载增量更新补丁…")
                        }
                        emitProgress("patching", delta.payload.fingerprint.size, delta.payload.fingerprint.size, 90, true, "正在本地合成新版安装包并校验签名…")
                        AndroidDeltaPatcher.applyDelta(
                            baseFile = baseApkFile(),
                            patchFile = patchFile,
                            outputFile = workFile,
                            expectedTarget = manifest.installer,
                        )
                    }.isSuccess
                    patchFile.delete()
                    if (deltaOk) {
                        usedDelta = true
                    } else {
                        workFile.delete()
                    }
                }

                if (!usedDelta) {
                    downloadAsset(feedUri, manifest.full, ".apk", workFile) { done, total ->
                        val pct = if (total > 0) ((done * 90) / total).toInt().coerceAtMost(90) else 0
                        emitProgress("downloading", done, total, pct, false, "正在下载完整安装包…")
                    }
                    emitProgress("verifying", manifest.installer.size, manifest.installer.size, 95, false, "正在校验安装包哈希…")
                    require(AndroidDeltaPatcher.verifyFile(workFile, manifest.installer)) {
                        "完整安装包哈希校验失败"
                    }
                }

                if (readyFile.exists()) readyFile.delete()
                check(workFile.renameTo(readyFile)) { "无法暂存更新安装包" }
                stagedApk = readyFile
                phase = "ready"
                lastError = null
                emitProgress("ready", manifest.installer.size, manifest.installer.size, 100, usedDelta, "更新包已准备就绪，点击即可安装。")
                callback(stateJson(), null)
            } catch (err: Exception) {
                phase = "error"
                lastError = err.message ?: "下载更新失败"
                callback(null, lastError)
            } finally {
                busy.set(false)
            }
        }
    }

    fun installStaged(): JSONObject {
        val manifest = cachedManifest ?: throw IllegalStateException("当前没有待安装的更新。")
        val apk = stagedApk ?: File(stagingDir(), "ready-${manifest.version}.apk")
        require(AndroidDeltaPatcher.verifyFile(apk, manifest.installer)) {
            "更新安装包校验失败或已被清理，请重新下载。"
        }
        val contentUri = FileProvider.getUriForFile(
            activity,
            "${activity.packageName}.updateprovider",
            apk,
        )
        val intent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, "application/vnd.android.package-archive")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        }
        activity.startActivity(intent)
        return JSONObject().put("started", true)
    }

    private fun emitProgress(
        nextPhase: String,
        downloadedBytes: Long,
        totalBytes: Long,
        percent: Int,
        usingDelta: Boolean,
        message: String,
    ) {
        phase = nextPhase
        val obj = JSONObject()
            .put("phase", nextPhase)
            .put("downloadedBytes", downloadedBytes)
            .put("totalBytes", totalBytes)
            .put("percent", percent)
            .put("usingDelta", usingDelta)
            .put("message", message)
        lastProgress = obj
        onProgressEvent(obj)
    }

    private fun candidateFeeds(): List<URI> = AndroidDeltaPatcher.resolveCandidateFeeds(
        sourceMode = readSourceMode(),
        customFeedUrl = readCustomFeedUrl(),
        primaryFeed = primaryFeed,
        mirrorFeeds = mirrorFeeds,
        allowLoopback = BuildConfig.DEBUG,
    )

    private fun fetchLatestManifest(): Pair<UpdateManifest?, URI?> {
        val feeds = candidateFeeds()
        require(feeds.isNotEmpty()) { "更新源地址无效，请检查自定义更新源设置。" }
        var err: Exception? = null
        for (feed in feeds) {
            try {
                val conn = AndroidDeltaPatcher.openSafeGet(feed, BuildConfig.DEBUG, 25_000)
                try {
                    if (conn.responseCode == 204) return null to null
                    require(conn.responseCode == 200) { "更新源返回状态码 ${conn.responseCode}" }
                    val out = ByteArrayOutputStream()
                    val buf = ByteArray(16 * 1024)
                    conn.inputStream.use { input ->
                        while (true) {
                            val n = input.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            require(out.size().toLong() <= AndroidDeltaPatcher.MAX_FEED_BYTES) {
                                "更新清单体积超限"
                            }
                        }
                    }
                    val manifest = AndroidDeltaPatcher.decodeSignedFeed(
                        out.toByteArray(),
                        publicKey,
                        activity.packageName,
                    )
                    return if (AndroidDeltaPatcher.isNewerVersion(manifest.version, BuildConfig.VERSION_NAME)) {
                        manifest to feed
                    } else {
                        null to null
                    }
                } finally {
                    conn.disconnect()
                }
            } catch (e: Exception) {
                err = e
            }
        }
        throw err ?: IllegalStateException("无法连接更新源")
    }

    private fun downloadAsset(
        preferredFeed: URI,
        asset: UpdateAsset,
        expectedExt: String,
        output: File,
        onProgress: (Long, Long) -> Unit,
    ) {
        asset.fingerprint.validate()
        require(asset.file == "${asset.fingerprint.sha256}$expectedExt") {
            "更新载荷文件名与校验和不一致"
        }
        val sources = linkedSetOf(preferredFeed).apply { addAll(candidateFeeds()) }
        var err: Exception? = null
        for (feed in sources) {
            output.delete()
            try {
                val assetUri = feed.resolve(asset.file)
                val conn = AndroidDeltaPatcher.openSafeGet(assetUri, BuildConfig.DEBUG, 10 * 60_000, acceptIdentity = true)
                try {
                    require(conn.responseCode == 200) { "下载载荷返回状态码 ${conn.responseCode}" }
                    FileOutputStream(output).use { out ->
                        AndroidDeltaPatcher.copyVerified(conn.inputStream, out, asset.fingerprint, onProgress)
                        out.fd.sync()
                    }
                    return
                } finally {
                    conn.disconnect()
                }
            } catch (e: Exception) {
                output.delete()
                err = e
            }
        }
        throw err ?: IllegalStateException("所有更新源均下载失败")
    }

    fun destroy() {
        executor.shutdownNow()
    }
}
