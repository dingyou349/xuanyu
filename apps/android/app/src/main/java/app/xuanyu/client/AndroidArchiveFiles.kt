package app.xuanyu.client

import android.app.Activity
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.provider.OpenableColumns
import android.util.Base64
import org.json.JSONObject
import java.io.Closeable
import java.io.InputStream
import java.io.OutputStream
import java.util.concurrent.ArrayBlockingQueue
import java.util.concurrent.ThreadPoolExecutor
import java.util.concurrent.TimeUnit
import java.util.concurrent.FutureTask
import java.util.concurrent.atomic.AtomicBoolean

/** Only picker-issued URIs enter this helper. No path or URI is accepted by its bridge protocol. */
class AndroidArchiveFiles(private val activity: Activity, private val currentPage: () -> String) {
    private val policy = ArchiveTransferPolicy()
    private val main = Handler(Looper.getMainLooper())
    private val io = ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, ArrayBlockingQueue(4))
    private val closer = ThreadPoolExecutor(1, 1, 0, TimeUnit.MILLISECONDS, ArrayBlockingQueue(4))
    private var active: Resource? = null
    private var picking: Resource? = null
    private var retiring: Resource? = null
    private var destroyed = false
    private var nextPicker = 4300
    private fun now() = SystemClock.elapsedRealtime()
    private class Resource(val transfer: ArchiveTransferPolicy.Transfer, val pickerCode: Int) {
        val drain = ArchiveIoDrain()
        @Volatile var cancelled = false
        var busy = true
        var reply: ((JSONObject?, String?) -> Unit)? = null
        private var stream: Closeable? = null
        private var closed = false
        @Synchronized fun attach(value: Closeable) {
            if (closed || cancelled) { value.close(); throw IllegalArgumentException("备份操作已取消。") }; stream = value
        }
        @Synchronized fun input() = stream as InputStream
        @Synchronized fun output() = stream as OutputStream
        fun close() {
            val value = synchronized(this) { if (closed) return; closed = true; stream.also { stream = null } }
            value?.close()
        }
    }
    private val tick = object : Runnable {
        override fun run() {
            if (destroyed) return
            policy.expire(currentPage(), now())?.let { expired ->
                active?.takeIf { it.transfer.handle == expired.handle }?.let { abandon(it, "备份操作已取消或超时，请重选文件。") }
            }
            main.postDelayed(this, 500)
        }
    }
    init { main.post(tick) }
    private fun trusted(resource: Resource) = !destroyed && !resource.cancelled && !activity.isDestroyed && !activity.isFinishing &&
        resource.transfer.page == currentPage() && NavigationPolicy.local(currentPage()) && policy.withinDeadline(resource.transfer, now())
    private fun once(resource: Resource?, respond: (JSONObject?, String?) -> Unit): (JSONObject?, String?) -> Unit {
        val settled = AtomicBoolean(false)
        val page = currentPage()
        return { data, error -> main.post {
            if (settled.compareAndSet(false, true) && !destroyed && !activity.isDestroyed && !activity.isFinishing) {
                try {
                    if ((resource == null && NavigationPolicy.local(currentPage()) && currentPage() == page) || (resource != null && trusted(resource))) respond(data, error)
                    else if (resource != null && NavigationPolicy.local(currentPage()) && resource.transfer.page == currentPage()) respond(null, error ?: "备份操作已取消。")
                } catch (_: Exception) { resource?.let { abandon(it, "备份页面已离开，操作已取消。") } }
            }
        } }
    }
    private fun abandon(resource: Resource, message: String) {
        if (resource.cancelled) return
        resource.cancelled = true
        resource.drain.cancel(); retiring = resource
        policy.cancel(resource.transfer.handle, null)
        if (active === resource) active = null
        resource.reply?.invoke(null, message); resource.reply = null
        // Separate bounded close worker can interrupt a stalled provider read without blocking the UI.
        // Only one lease may retire; new pickers are rejected until this close and provider IO finish.
        closer.execute {
            try { resource.close() } catch (_: Exception) { /* A close error never produces success. */ }
            finally { resource.drain.closed(); main.post { releaseRetired(resource) } }
        }
    }
    private fun releaseRetired(resource: Resource) { if (retiring === resource && resource.drain.drained()) retiring = null }
    private fun endIo(resource: Resource, publish: () -> Unit = {}) {
        resource.drain.endAndPublish { main.post { releaseRetired(resource); publish() } }
    }
    /** Background IO never reads WebView directly. Recheck actual URL on UI immediately before provider IO. */
    private fun verifyOnMain(resource: Resource) {
        val check = FutureTask { trusted(resource) }
        main.post(check)
        require(check.get(5, TimeUnit.SECONDS)) { "页面已变更，备份操作已取消。" }
    }
    fun invalidate() {
        active?.let { abandon(it, "页面已变更，备份操作已取消。") }
    }
    fun request(id: String, type: String, payload: JSONObject, respond: (JSONObject?, String?) -> Unit) {
        if (type == "archiveCancel") {
            val t = policy.cancel(payload.optString("handle").takeIf { it.isNotEmpty() }, payload.optString("requestId").takeIf { it.isNotEmpty() })
            active?.takeIf { it.transfer.handle == t?.handle }?.let { abandon(it, "备份操作已取消。") }
            respond(JSONObject().put("cancelled", true), null); return
        }
        if (type == "archiveExportStart" || type == "archiveImportStart") {
            val callback = once(null, respond)
            var started: Resource? = null
            try {
                // A cancelled system picker must return before a replacement is launched.
                require(picking == null) { "文件选择器仍在打开，请先返回应用。" }
                require(retiring == null) { "备份文件正在关闭，请稍后重试。" }
                val export = type == "archiveExportStart"
                val t = policy.begin(id, currentPage(), export, if (export) archiveInteger(payload.opt("bytes") as? Number, ArchiveTransferPolicy.MAX_BYTES) else null, now())
                val resource = Resource(t, nextPicker++).also { it.reply = once(it, respond) }
                started = resource
                active = resource; picking = resource
                val intent = Intent(if (export) Intent.ACTION_CREATE_DOCUMENT else Intent.ACTION_OPEN_DOCUMENT).apply {
                    // Some document providers classify JSON as plain text/octet-stream. Validation remains frontend-authoritative.
                    addCategory(Intent.CATEGORY_OPENABLE); this.type = if (export) "application/json" else "*/*"
                    if (export) putExtra(Intent.EXTRA_TITLE, "xuanyu-archive.json")
                }
                activity.startActivityForResult(intent, resource.pickerCode)
            } catch (error: Exception) {
                started?.let { picking = null; abandon(it, "无法打开文件选择器，请重试。") }
                callback(null, if (error is IllegalArgumentException && error.message?.contains("备份") == true) error.message else "无法打开文件选择器，请先返回应用后重试。")
            }
            return
        }
        val resource = active
        val handle = payload.optString("handle")
        if (resource == null || handle != resource.transfer.handle || !trusted(resource)) {
            respond(null, "备份操作已取消或文件无效，请重选文件。"); return
        }
        if (resource.busy) { respond(null, "备份文件正在读写，请稍后重试。"); return }
        resource.busy = true
        val callback = once(resource, respond); resource.reply = callback
        resource.drain.begin()
        try { io.execute {
            var publish: () -> Unit = {}
            try {
                require(!resource.cancelled)
                verifyOnMain(resource)
                val t = resource.transfer
                val data = when (type) {
                    "archiveWrite" -> {
                        val raw = payload.getString("base64")
                        require(raw.length in 4..32768 && raw.length % 4 == 0 && raw.matches(Regex("(?:[A-Za-z0-9+/]{4})*(?:[A-Za-z0-9+/]{2}==|[A-Za-z0-9+/]{3}=)?"))) { "备份分块无效。" }
                        val bytes = Base64.decode(raw, Base64.NO_WRAP)
                        require(Base64.encodeToString(bytes, Base64.NO_WRAP) == raw) { "备份分块无效。" }
                        policy.checkChunk(handle, t.page, archiveInteger(payload.opt("index") as? Number, ArchiveTransferPolicy.MAX_BYTES).toInt(), bytes.size, now())
                        verifyOnMain(resource)
                        // OutputStream.write writes the complete requested range or throws; partial providers are handled by its implementation.
                        resource.output().write(bytes)
                        JSONObject().put("bytes", policy.advance(handle, bytes.size, now()))
                    }
                    "archiveRead" -> {
                        val index = archiveInteger(payload.opt("index") as? Number, ArchiveTransferPolicy.MAX_BYTES).toInt()
                        policy.checkRead(handle, t.page, index, now())
                        verifyOnMain(resource)
                        val bytes = ByteArray(minOf(ArchiveTransferPolicy.CHUNK_BYTES.toLong(), ArchiveTransferPolicy.MAX_BYTES - t.bytes + 1).toInt())
                        val count = resource.input().read(bytes)
                        require(count != 0) { "文件读取未前进，请重选文件。" }
                        val total = policy.advance(handle, if (count < 0) 0 else count, now())
                        if (count < 0) { resource.close(); policy.cancel(handle, null) }
                        JSONObject().put("index", index).put("base64", if (count < 0) "" else Base64.encodeToString(bytes, 0, count, Base64.NO_WRAP)).put("bytes", total).put("done", count < 0)
                    }
                    "archiveFinish" -> {
                        require(t.bytes == t.expected) { "备份写入不完整。" }
                        resource.output().flush(); resource.close()
                        policy.finish(handle, t.page, now())
                        JSONObject().put("saved", true)
                    }
                    else -> throw IllegalArgumentException("不支持此备份操作。")
                }
                publish = {
                    resource.busy = false; resource.reply = null
                    if (data.optBoolean("saved") || data.optBoolean("done")) { if (active === resource) active = null }
                    callback(data, null)
                }
            } catch (error: Exception) { publish = { abandon(resource, "备份文件读写失败或已取消，请重新选择文件。") } }
            finally { endIo(resource, publish) }
        } } catch (_: Exception) { endIo(resource); abandon(resource, "备份文件读写繁忙，请重新选择文件。") }
    }
    fun onActivityResult(requestCode: Int, resultCode: Int, intent: Intent?): Boolean {
        val resource = picking?.takeIf { it.pickerCode == requestCode } ?: return false
        picking = null
        if (!trusted(resource)) { abandon(resource, "备份操作已取消。"); return true }
        val selected = intent?.data
        if (resultCode != Activity.RESULT_OK || selected == null) {
            val callback = resource.reply
            resource.reply = null
            policy.cancel(resource.transfer.handle, null); active = null
            callback?.invoke(JSONObject().put("cancelled", true), null); return true
        }
        resource.drain.begin()
        try { io.execute {
            var publish: () -> Unit = {}
            try {
                require(!resource.cancelled)
                verifyOnMain(resource)
                val t = resource.transfer
                // Provider metadata is a preflight hint; cumulative read bytes remain authoritative.
                var declared: Long? = null
                if (!t.export) activity.contentResolver.query(selected, arrayOf(OpenableColumns.SIZE), null, null, null)?.use { cursor ->
                    if (cursor.moveToFirst() && !cursor.isNull(0)) declared = cursor.getLong(0)
                }
                require(declared == null || declared!! in 0..ArchiveTransferPolicy.MAX_BYTES) { "备份超过 50 MiB。" }
                verifyOnMain(resource)
                val stream: Closeable = if (t.export) activity.contentResolver.openOutputStream(selected, "wt") ?: error("cannot write")
                    else activity.contentResolver.openInputStream(selected) ?: error("cannot read")
                resource.attach(stream)
                publish = publication@{
                    if (!trusted(resource)) { abandon(resource, "备份操作已取消。"); return@publication }
                    try {
                        policy.selected(t.handle, currentPage(), now())
                        resource.busy = false
                        val callback = resource.reply; resource.reply = null
                        callback?.invoke(JSONObject().put("handle", t.handle).apply { declared?.let { put("bytes", it) } }, null)
                    } catch (_: Exception) { abandon(resource, "备份操作已取消或超时。") }
                }
            } catch (error: Exception) { publish = { abandon(resource, if (declaredOversized(error)) "备份超过 50 MiB，请选择较小文件。" else "无法打开备份文件或操作已取消，请重试。") } }
            finally { endIo(resource, publish) }
        } } catch (_: Exception) { endIo(resource); abandon(resource, "无法读取备份文件，请重试。") }
        return true
    }
    private fun declaredOversized(error: Exception) = error.message?.contains("50 MiB") == true
    fun destroy() {
        destroyed = true; main.removeCallbacks(tick)
        active?.let { abandon(it, "备份操作已取消。") }
        picking?.let { it.cancelled = true }
        picking = null; io.shutdown(); closer.shutdown()
    }
}
