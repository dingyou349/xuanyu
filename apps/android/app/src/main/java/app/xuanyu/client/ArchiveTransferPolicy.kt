package app.xuanyu.client

import java.util.UUID

/** JSON getInt/getLong coerce fractions and numeric strings; archive counters must be exact integers. */
fun archiveInteger(value: Number?, maximum: Long): Long {
    val number = value?.toDouble()
    require(number != null && number.isFinite() && number >= 0 && number <= maximum && number == number.toLong().toDouble()) { "备份数字字段无效。" }
    return number.toLong()
}

/** Byte/order/deadline policy shared by picker, worker IO and lifecycle cancellation. */
class ArchiveTransferPolicy {
    companion object {
        const val MAX_BYTES = 50L * 1024 * 1024
        const val CHUNK_BYTES = 24 * 1024
        const val PICKER_MS = 120_000L
        const val IDLE_MS = 60_000L
        const val TOTAL_MS = 900_000L
    }
    data class Transfer(val handle: String, val requestId: String, val page: String, val export: Boolean,
                        val expected: Long?, val created: Long, var touched: Long,
                        var selected: Boolean = false, var index: Int = 0, var bytes: Long = 0)
    private var active: Transfer? = null
    @Synchronized fun begin(requestId: String, page: String, export: Boolean, expected: Long?, now: Long): Transfer {
        require(active == null) { "已有备份操作，请先完成或取消。" }
        require(!export || (expected != null && expected in 1..MAX_BYTES)) { "备份超过 50 MiB 或为空。" }
        return Transfer(UUID.randomUUID().toString(), requestId, page, export, expected, now, now).also { active = it }
    }
    private fun owned(handle: String, page: String, now: Long): Transfer {
        val t = active
        require(t != null && t.handle == handle && t.page == page && !expired(t, now)) { "备份操作已取消或超时，请重选文件。" }
        return t
    }
    private fun expired(t: Transfer, now: Long) = now - t.created >= TOTAL_MS ||
        if (t.selected) now - t.touched >= IDLE_MS else now - t.created >= PICKER_MS
    @Synchronized fun withinDeadline(t: Transfer, now: Long) = !expired(t, now)
    @Synchronized fun selected(handle: String, page: String, now: Long): Transfer = owned(handle, page, now).also { it.selected = true; it.touched = now }
    @Synchronized fun checkChunk(handle: String, page: String, index: Int, count: Int, now: Long): Transfer = owned(handle, page, now).also {
        require(it.selected && it.export && index == it.index && count in 1..CHUNK_BYTES && it.bytes + count <= it.expected!!) { "备份分块顺序或大小无效。" }
        it.touched = now
    }
    @Synchronized fun checkRead(handle: String, page: String, index: Int, now: Long): Transfer = owned(handle, page, now).also {
        require(it.selected && !it.export && index == it.index) { "备份分块顺序无效。" }; it.touched = now
    }
    @Synchronized fun advance(handle: String, count: Int, now: Long): Long {
        val t = active; require(t != null && t.handle == handle && !expired(t, now)) { "备份操作已取消或超时。" }
        require(count in 0..CHUNK_BYTES && t.bytes + count <= MAX_BYTES && (!t.export || t.bytes + count <= t.expected!!)) { "备份超过 50 MiB。" }
        t.bytes += count; t.index++; t.touched = now; return t.bytes
    }
    @Synchronized fun finish(handle: String, page: String, now: Long) {
        val t = owned(handle, page, now)
        require(t.export && t.selected && t.bytes == t.expected) { "备份写入不完整。" }; active = null
    }
    @Synchronized fun cancel(handle: String?, requestId: String?): Transfer? {
        val t = active ?: return null
        if (t.handle != handle && t.requestId != requestId) return null
        active = null; return t
    }
    @Synchronized fun expire(page: String, now: Long): Transfer? {
        val t = active ?: return null
        if (t.page == page && !expired(t, now)) return null
        active = null; return t
    }
}

/** A cancelled descriptor can retire only after close AND any provider IO/open have returned. */
class ArchiveIoDrain {
    private var running = false
    private var cancelled = false
    private var closeCompleted = false
    @Synchronized fun begin() { require(!running && !cancelled); running = true }
    @Synchronized fun end() { require(running); running = false }
    /** A reply may synchronously trigger the next request, so publish only after worker exit. */
    fun endAndPublish(publish: () -> Unit) { end(); publish() }
    @Synchronized fun cancel() { cancelled = true }
    @Synchronized fun closed() { closeCompleted = true }
    @Synchronized fun drained() = cancelled && closeCompleted && !running
}
