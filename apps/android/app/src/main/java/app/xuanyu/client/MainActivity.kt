package app.xuanyu.client

import android.app.Activity
import android.os.Bundle
import android.content.Intent
import android.net.Uri
import android.webkit.*
import android.widget.LinearLayout
import android.widget.Button
import android.widget.TextView
import androidx.webkit.*
import org.json.JSONObject
import java.io.ByteArrayInputStream

class MainActivity : Activity() {
    private lateinit var web: WebView
    private lateinit var archiveFiles: AndroidArchiveFiles
    private lateinit var updater: AndroidUpdateManager
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        web = WebView(this)
        web.setBackgroundColor(android.graphics.Color.parseColor("#070808"))
        archiveFiles = AndroidArchiveFiles(this) { web.url ?: "" }
        updater = AndroidUpdateManager(this) { progress ->
            runOnUiThread {
                if (!isDestroyed && !isFinishing && ::web.isInitialized) {
                    val literal = JSONObject.quote(progress.toString())
                    web.evaluateJavascript(
                        "window.dispatchEvent(new CustomEvent('xuanyu:updater-progress',{detail:JSON.parse($literal)}));",
                        null,
                    )
                }
            }
        }
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.settings.mixedContentMode = if (BuildConfig.DEBUG) WebSettings.MIXED_CONTENT_ALWAYS_ALLOW else WebSettings.MIXED_CONTENT_NEVER_ALLOW
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        val staticPrefixes = listOf(
            "assets/", "engine/", "astrodata/", "dianji/", "data/",
            "tarot-art/", "fengshui/", "planetarium/", "fonts/", "vendor/", "licenses/"
        )
        fun sanitizeAssetPath(raw: String): String? {
            val clean = raw.trimStart('/')
            if (clean.isEmpty() || clean.contains('\\') || clean.contains('\u0000')) return null
            val parts = clean.split('/')
            if (parts.any { it.isEmpty() || it == "." || it == ".." }) return null
            return clean
        }
        fun mimeAndEncoding(path: String): Pair<String, String?> = when {
            path.endsWith(".html", true) -> "text/html" to "utf-8"
            path.endsWith(".js", true) || path.endsWith(".mjs", true) -> "application/javascript" to "utf-8"
            path.endsWith(".css", true) -> "text/css" to "utf-8"
            path.endsWith(".json", true) || path.endsWith(".geojson", true) -> "application/json" to "utf-8"
            path.endsWith(".svg", true) -> "image/svg+xml" to "utf-8"
            path.endsWith(".txt", true) || path.endsWith(".cat", true) -> "text/plain" to "utf-8"
            path.endsWith(".wasm", true) -> "application/wasm" to null
            path.endsWith(".webp", true) -> "image/webp" to null
            path.endsWith(".png", true) -> "image/png" to null
            path.endsWith(".jpg", true) || path.endsWith(".jpeg", true) -> "image/jpeg" to null
            path.endsWith(".ico", true) -> "image/x-icon" to null
            path.endsWith(".woff2", true) -> "font/woff2" to null
            path.endsWith(".woff", true) -> "font/woff" to null
            path.endsWith(".ttf", true) -> "font/ttf" to null
            else -> "application/octet-stream" to null
        }
        fun openWebAsset(relativePath: String): WebResourceResponse? {
            val safe = sanitizeAssetPath(relativePath) ?: return null
            return try {
                val stream = assets.open("web/$safe")
                val (mime, encoding) = mimeAndEncoding(safe)
                WebResourceResponse(mime, encoding, stream)
            } catch (_: Exception) {
                null
            }
        }
        fun notFoundResponse(): WebResourceResponse =
            WebResourceResponse("text/plain", "utf-8", 404, "Not Found", emptyMap(), ByteArrayInputStream(ByteArray(0)))
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val url = request.url
                val host = url.host ?: ""
                val path = url.path ?: ""
                if (host == "appassets.androidplatform.net") {
                    if (path == "/assets/web" || path == "/assets/web/") {
                        return openWebAsset("index.html")
                    }
                    if (path.startsWith("/assets/web/")) {
                        val rel = path.removePrefix("/assets/web/")
                        val direct = openWebAsset(rel)
                        if (direct != null) return direct
                        val lastSegment = rel.substringAfterLast('/')
                        val isStaticPrefix = staticPrefixes.any { rel.startsWith(it) }
                        if (request.isForMainFrame && !isStaticPrefix && !lastSegment.contains('.')) {
                            return openWebAsset("index.html")
                        }
                    }
                    val rootRel = path.trimStart('/')
                    if (staticPrefixes.any { rootRel.startsWith(it) }) {
                        val direct = openWebAsset(rootRel)
                        if (direct != null) return direct
                    }
                    val fallback = loader.shouldInterceptRequest(url)
                    if (fallback != null && fallback.data != null) return fallback
                    return notFoundResponse()
                }
                return loader.shouldInterceptRequest(url)
            }
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                val url = request.url.toString()
                if (NavigationPolicy.local(url)) return false
                if (request.isForMainFrame && NavigationPolicy.external(url)) openExternal(url)
                return true
            }
            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showError("页面加载失败，请重试")
            }
        }
        if (!WebViewFeature.isFeatureSupported(WebViewFeature.WEB_MESSAGE_LISTENER)) {
            showError("请更新 Android System WebView 后重试")
            return
        }
        WebViewCompat.addWebMessageListener(web, "XuanyuNative", setOf("https://appassets.androidplatform.net")) { _, message, origin, main, reply ->
            if (!main || origin.toString() != "https://appassets.androidplatform.net" || !NavigationPolicy.local(web.url ?: "")) return@addWebMessageListener
            var id = ""
            try {
                require((message.data ?: "").length <= 65536)
                val request = JSONObject(message.data ?: "")
                id = request.getString("id")
                require(id.length in 1..128)
                val payload = request.optJSONObject("payload") ?: JSONObject()
                val requestType = request.getString("type")
                when (requestType) {
                    "getPlatform" -> reply.postMessage(JSONObject().put("id", id).put("ok", true).put("data", JSONObject().put("platform", "android").put("version", BuildConfig.VERSION_NAME).put("archive", JSONObject().put("version", 1).put("actions", org.json.JSONArray(listOf("import", "export"))).put("maxBytes", ArchiveTransferPolicy.MAX_BYTES).put("chunkBytes", ArchiveTransferPolicy.CHUNK_BYTES))).toString())
                    "archiveExportStart", "archiveWrite", "archiveFinish", "archiveImportStart", "archiveRead", "archiveCancel" -> archiveFiles.request(id, request.getString("type"), payload) { data, error ->
                        val response = JSONObject().put("id", request.getString("id")).put("ok", error == null)
                        if (error != null) response.put("error", JSONObject().put("code", "ARCHIVE_FILE_FAILED").put("message", error)) else response.put("data", data)
                        reply.postMessage(response.toString())
                    }
                    "openExternal" -> {
                        val url = payload.getString("url")
                        require(NavigationPolicy.external(url))
                        openExternal(url)
                        reply.postMessage(JSONObject().put("id", id).put("ok", true).toString())
                    }
                    "openGitHubAuthorization", "openGoogleAuthorization", "openDiscordAuthorization",
                    "openQqAuthorization", "openLinuxDoAuthorization" -> {
                        val url = payload.getString("url")
                        val trusted = when (requestType) {
                            "openGitHubAuthorization" -> NavigationPolicy.githubAuthorization(url)
                            "openGoogleAuthorization" -> NavigationPolicy.googleAuthorization(url)
                            "openDiscordAuthorization" -> NavigationPolicy.discordAuthorization(url)
                            "openQqAuthorization" -> NavigationPolicy.qqAuthorization(url)
                            "openLinuxDoAuthorization" -> NavigationPolicy.linuxDoAuthorization(url)
                            else -> false
                        }
                        require(trusted)
                        val browser = Intent(Intent.ACTION_VIEW, Uri.parse(url)).addCategory(Intent.CATEGORY_BROWSABLE)
                        browser.selector = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_APP_BROWSER)
                        startActivity(browser)
                        reply.postMessage(JSONObject().put("id", id).put("ok", true).toString())
                    }
                    "updaterGetState" -> reply.postMessage(JSONObject().put("id", id).put("ok", true).put("data", updater.stateJson()).toString())
                    "updaterSetPreferences" -> reply.postMessage(JSONObject().put("id", id).put("ok", true).put("data", updater.setPreferences(payload)).toString())
                    "updaterCheckNow" -> updater.checkNowAsync { data, error ->
                        if (isDestroyed || isFinishing) return@checkNowAsync
                        val response = JSONObject().put("id", id).put("ok", error == null)
                        if (error != null) response.put("error", JSONObject().put("code", "UPDATER_FAILED").put("message", error)) else response.put("data", data)
                        reply.postMessage(response.toString())
                    }
                    "updaterDownloadAndStage" -> updater.downloadAndStageAsync { data, error ->
                        if (isDestroyed || isFinishing) return@downloadAndStageAsync
                        val response = JSONObject().put("id", id).put("ok", error == null)
                        if (error != null) response.put("error", JSONObject().put("code", "UPDATER_FAILED").put("message", error)) else response.put("data", data)
                        reply.postMessage(response.toString())
                    }
                    "updaterInstallStaged" -> reply.postMessage(JSONObject().put("id", id).put("ok", true).put("data", updater.installStaged()).toString())
                    "pay" -> reply.postMessage(JSONObject().put("id", id).put("ok", false).put("error", JSONObject().put("code", "OSS_OFFLINE").put("message", "开源离线版不包含付费功能")).toString())
                    else -> throw IllegalArgumentException("不支持此桥接操作")
                }
            } catch (error: Exception) {
                reply.postMessage(JSONObject().put("id", id).put("ok", false).put("error", JSONObject().put("code", "BRIDGE_REQUEST_REJECTED").put("message", "桥接请求无效或当前操作不可用")).toString())
            }
        }
        web.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
    }
    private fun openExternal(url: String) { startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(url))) }
    private fun showError(message: String) {
        val layout = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(32,64,32,32) }
        layout.addView(TextView(this).apply { text = message })
        layout.addView(Button(this).apply { text = "重新加载"; setOnClickListener { recreate() } })
        setContentView(layout)
    }
    @Deprecated("Platform back compatibility")
    override fun onBackPressed() { if (::web.isInitialized && web.canGoBack()) web.goBack() else super.onBackPressed() }
    @Deprecated("Platform document picker compatibility")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        if (::archiveFiles.isInitialized && archiveFiles.onActivityResult(requestCode, resultCode, data)) return
        super.onActivityResult(requestCode, resultCode, data)
    }
    override fun onDestroy() {
        if (::updater.isInitialized) updater.destroy()
        if (::archiveFiles.isInitialized) archiveFiles.destroy()
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }
}
