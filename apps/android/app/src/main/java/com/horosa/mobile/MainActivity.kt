package com.horosa.mobile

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

class MainActivity : Activity() {
    private lateinit var web: WebView
    private val paymentOwner = Any()
    private lateinit var archiveFiles: AndroidArchiveFiles
    override fun onCreate(state: Bundle?) {
        super.onCreate(state)
        web = WebView(this)
        archiveFiles = AndroidArchiveFiles(this) { web.url ?: "" }
        setContentView(web)
        web.settings.javaScriptEnabled = true
        web.settings.domStorageEnabled = true
        web.settings.allowFileAccess = false
        web.settings.allowContentAccess = false
        web.settings.mixedContentMode = if (BuildConfig.DEBUG) WebSettings.MIXED_CONTENT_ALWAYS_ALLOW else WebSettings.MIXED_CONTENT_NEVER_ALLOW
        WebView.setWebContentsDebuggingEnabled(BuildConfig.DEBUG)
        val loader = WebViewAssetLoader.Builder().addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this)).build()
        web.webViewClient = object : WebViewClient() {
            override fun shouldInterceptRequest(view: WebView, request: WebResourceRequest): WebResourceResponse? {
                val loaded = loader.shouldInterceptRequest(request.url)
                if (loaded != null) return loaded
                val path = request.url.path ?: ""
                if (path.startsWith("/data/") || path.startsWith("/astrodata/") || path.startsWith("/planetarium/") || path.startsWith("/vendor/")) {
                    try {
                        val assetPath = "web" + path
                        val stream = assets.open(assetPath)
                        val mime = when {
                            path.endsWith(".json") -> "application/json"
                            path.endsWith(".html") -> "text/html"
                            path.endsWith(".js") -> "application/javascript"
                            path.endsWith(".css") -> "text/css"
                            path.endsWith(".png") -> "image/png"
                            path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
                            path.endsWith(".wasm") -> "application/wasm"
                            path.endsWith(".gz") || path.endsWith(".sqlite") -> "application/octet-stream"
                            else -> "application/octet-stream"
                        }
                        return WebResourceResponse(mime, "utf-8", stream)
                    } catch (_: Exception) {
                        return null
                    }
                }
                return null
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
        WebViewCompat.addWebMessageListener(web, "HorosaNative", setOf("https://appassets.androidplatform.net")) { _, message, origin, main, reply ->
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
                    "pay" -> NativePayments.start(this, paymentOwner, payload) { data, error ->
                        if (isDestroyed || isFinishing) return@start
                        val response = JSONObject().put("id", request.getString("id")).put("ok", error == null)
                        if (error != null) response.put("error", JSONObject().put("code", "PAYMENT_UNAVAILABLE").put("message", error)) else response.put("data", data)
                        reply.postMessage(response.toString())
                    }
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
        NativePayments.cancelOwner(paymentOwner)
        if (::archiveFiles.isInitialized) archiveFiles.destroy()
        if (::web.isInitialized) web.destroy()
        super.onDestroy()
    }
}
