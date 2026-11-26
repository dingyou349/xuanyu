package com.horosa.mobile

import org.junit.Assert.*
import org.junit.Test

class ArchiveTransferPolicyTest {
    private fun rejects(block: () -> Unit) { try { block(); fail("invalid transfer accepted") } catch (_: IllegalArgumentException) {} }
    @Test fun exportRequiresOrderedCompleteBytesAndInvalidatesFinishedHandle() {
        val p = ArchiveTransferPolicy()
        val t = p.begin("request", "page#archive", true, 5, 0)
        p.selected(t.handle, "page#archive", 1)
        rejects { p.checkChunk(t.handle, "page#archive", 1, 3, 2) }
        p.checkChunk(t.handle, "page#archive", 0, 3, 2); p.advance(t.handle, 3, 2)
        rejects { p.finish(t.handle, "page#archive", 3) }
        p.checkChunk(t.handle, "page#archive", 1, 2, 3); p.advance(t.handle, 2, 3)
        p.finish(t.handle, "page#archive", 4)
        rejects { p.checkChunk(t.handle, "page#archive", 2, 1, 4) }
    }
    @Test fun exact50MiBIsSupportedButOneExtraByteAndUnboundedChunksAreRejected() {
        val p = ArchiveTransferPolicy()
        rejects { p.begin("request", "page", true, 52428801, 0) }
        val t = p.begin("request", "page", true, 52428800, 0); p.selected(t.handle, "page", 0)
        rejects { p.checkChunk(t.handle, "page", 0, 24577, 1) }
        var left = 52428800L; var index = 0
        while (left > 0) { val count = minOf(24576L, left).toInt(); p.checkChunk(t.handle, "page", index++, count, 1); p.advance(t.handle, count, 1); left -= count }
        rejects { p.checkChunk(t.handle, "page", index, 1, 2) }
        p.finish(t.handle, "page", 2)
    }
    @Test fun busySecondPickerCannotCancelOrReplaceTheFirst() {
        val p = ArchiveTransferPolicy(); val t = p.begin("first", "page", false, null, 0)
        rejects { p.begin("second", "page", false, null, 1) }
        assertNull(p.cancel(null, "second"))
        assertEquals(t.handle, p.selected(t.handle, "page", 1).handle)
        assertNotNull(p.cancel(null, "first"))
        rejects { p.checkRead(t.handle, "page", 0, 2) }
    }
    @Test fun ownershipPickerDeadlineIdleDeadlineAndTotalDeadlineExpireIndependently() {
        val p = ArchiveTransferPolicy()
        var t = p.begin("r", "page", false, null, 0)
        rejects { p.selected(t.handle, "other#route", 1) }; assertNotNull(p.cancel(t.handle, null))
        t = p.begin("r", "page", false, null, 0); assertNull(p.expire("page", 119999)); assertNotNull(p.expire("page", 120000))
        t = p.begin("r", "page", false, null, 0); p.selected(t.handle, "page", 100)
        assertNull(p.expire("page", 60099)); assertNotNull(p.expire("page", 60100))
        t = p.begin("r", "page", false, null, 0); p.selected(t.handle, "page", 0)
        for (now in 50000L..850000L step 50000L) { p.checkRead(t.handle, "page", 0, now) }
        assertNotNull(p.expire("page", 900000))
        t = p.begin("r", "page", false, null, 0); assertNotNull(p.expire("page#other", 1))
    }
    @Test fun cancellationInvalidatesLateIOWithoutTouchingAReplacement() {
        val p = ArchiveTransferPolicy(); val old = p.begin("old", "page", true, 2, 0); p.selected(old.handle, "page", 0)
        p.checkChunk(old.handle, "page", 0, 2, 1); p.cancel(old.handle, null)
        val fresh = p.begin("fresh", "page", true, 2, 1)
        rejects { p.advance(old.handle, 2, 2) }
        assertNull(p.cancel(old.handle, null)); assertEquals(fresh.handle, p.selected(fresh.handle, "page", 2).handle)
    }
    @Test fun cancelledLeaseBlocksReplacementUntilBothStreamCloseAndWorkerExit() {
        val lease = ArchiveIoDrain(); lease.begin(); lease.cancel()
        assertFalse(lease.drained())
        lease.closed(); assertFalse(lease.drained())
        lease.end(); assertTrue(lease.drained())
        val oppositeOrder = ArchiveIoDrain(); oppositeOrder.begin(); oppositeOrder.cancel()
        oppositeOrder.end(); assertFalse(oppositeOrder.drained())
        oppositeOrder.closed(); assertTrue(oppositeOrder.drained())
        rejects { lease.begin() }
    }
    @Test fun aClosedExportCannotReplySuccessAfterItsNativeDeadline() {
        val p = ArchiveTransferPolicy(); val t = p.begin("r", "page", true, 2, 0)
        p.selected(t.handle, "page", 0); p.checkChunk(t.handle, "page", 0, 2, 1); p.advance(t.handle, 2, 1)
        p.finish(t.handle, "page", 2)
        assertTrue(p.withinDeadline(t, 60000)); assertFalse(p.withinDeadline(t, 60001))
    }
    @Test fun successfulIoEndsBeforeAnImmediateReplyCanBeginTheNextChunk() {
        val lease = ArchiveIoDrain(); lease.begin()
        var nextStarted = false
        lease.endAndPublish { lease.begin(); nextStarted = true }
        assertTrue(nextStarted)
        lease.end()
    }
    @Test fun cancelledIoEndsBeforeErrorReplyAndStillWaitsForStreamClose() {
        val lease = ArchiveIoDrain(); lease.begin(); lease.cancel()
        var published = false
        lease.endAndPublish {
            assertFalse(lease.drained())
            rejects { lease.begin() }
            published = true
        }
        assertTrue(published)
        lease.closed(); assertTrue(lease.drained())
        rejects { lease.end() }
    }
    @Test fun rejectedExecutionCanEndOnceBeforePublishingAndCannotReopenACancelledLease() {
        val lease = ArchiveIoDrain(); lease.begin(); lease.cancel(); lease.closed()
        var published = false
        lease.endAndPublish { assertTrue(lease.drained()); published = true }
        assertTrue(published)
        rejects { lease.begin() }
        rejects { lease.endAndPublish { fail("duplicate completion published") } }
    }
    @Test fun bridgeByteCountsAndIndicesCannotTruncateFractionsOverflowOrNonNumbers() {
        assertEquals(52428800L, archiveInteger(52428800.0, 52428800))
        assertEquals(3L, archiveInteger(3, 52428800))
        for (bad in listOf<Number?>(null, -1, 3.5, Double.NaN, Double.POSITIVE_INFINITY, 52428801L, Long.MAX_VALUE))
            rejects { archiveInteger(bad, 52428800) }
    }
}
