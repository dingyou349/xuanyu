package com.horosa.mobile

import org.junit.Assert.*
import org.junit.Test

class PendingWechatPaymentTest {
    @Test fun returnWithoutSdkCallbackTimesOutBeforeBridgeAndAllowsRetry() {
        val clock = TestClock()
        val state = clock.state()
        val results = mutableListOf<PendingWechatPayment.Outcome>()
        val first = state.begin(Any(), "order-1", results::add)!!
        assertNull(state.begin(Any(), "order-2", results::add))

        clock.advance(54_999)
        assertTrue(results.isEmpty())
        clock.advance(1)
        assertEquals(listOf("order-1"), results.map { it.orderId })
        assertEquals(PendingWechatPayment.Failure.TIMEOUT, results.single().failure)
        assertNotNull(state.begin(Any(), "order-2", results::add))
        assertFalse(state.finish(first.transactionId, 0))
    }

    @Test fun destroyedOwnerReleasesCallbackAndCannotCompleteReplacement() {
        val clock = TestClock()
        val state = clock.state()
        val destroyedOwner = Any()
        val oldResults = mutableListOf<PendingWechatPayment.Outcome>()
        val currentResults = mutableListOf<PendingWechatPayment.Outcome>()
        val first = state.begin(destroyedOwner, "old-order", oldResults::add)!!
        state.cancelOwner(Any()) // An unrelated Activity must not cancel this owner.
        assertTrue(state.hasPending())
        state.cancelOwner(destroyedOwner)
        assertFalse(state.hasPending())

        val replacement = state.begin(Any(), "new-order", currentResults::add)!!
        assertFalse(state.finish(first.transactionId, 0))
        clock.fireCancelledTasks() // A queued old timer is also harmless after teardown.
        assertTrue(oldResults.isEmpty())
        assertTrue(currentResults.isEmpty())
        assertTrue(state.finish(replacement.transactionId, -2))
        assertEquals("new-order", currentResults.single().orderId)
        assertEquals(-2, currentResults.single().channelCode)
    }

    @Test fun completionClearsStateBeforeReentrantOrThrowingReply() {
        val clock = TestClock()
        val state = clock.state()
        var replacement: PendingWechatPayment.Attempt? = null
        val first = state.begin(Any(), "first-order") {
            replacement = state.begin(Any(), "second-order") { }
            throw IllegalStateException("WebView reply is no longer available")
        }!!
        assertTrue(state.finish(first.transactionId, 0))
        assertNotNull(replacement)
        assertTrue(state.finish(replacement!!.transactionId, 0))
        assertFalse(state.hasPending())
    }

    @Test fun expiredResultCannotWinWhenMainLooperTimeoutWasDelayed() {
        val clock = TestClock()
        val state = clock.state()
        val results = mutableListOf<PendingWechatPayment.Outcome>()
        val attempt = state.begin(Any(), "expired-order", results::add)!!
        clock.now = 60_000 // Advance monotonic time without running queued callbacks.
        assertFalse(state.finish(attempt.transactionId, 0))
        assertEquals(PendingWechatPayment.Failure.TIMEOUT, results.single().failure)
        assertNotNull(state.begin(Any(), "retry-order") { })
    }

    @Test fun unassociatedSdkResponseDoesNotSettleCurrentOrder() {
        val clock = TestClock()
        val state = clock.state()
        val results = mutableListOf<PendingWechatPayment.Outcome>()
        val attempt = state.begin(Any(), "current-order", results::add)!!
        assertFalse(state.finish(null, 0))
        assertFalse(state.finish("unrelated-transaction", 0))
        assertTrue(results.isEmpty())
        assertTrue(state.finish(attempt.transactionId, 0))
        assertEquals("current-order", results.single().orderId)
        assertNull(results.single().failure)
        assertFalse(state.finish(attempt.transactionId, 0))
        assertEquals(1, results.size)
    }

    @Test fun sdkRejectionCancelsTimeoutAndAllowsImmediateRetry() {
        val clock = TestClock()
        val state = clock.state()
        val results = mutableListOf<PendingWechatPayment.Outcome>()
        val attempt = state.begin(Any(), "rejected-order", results::add)!!
        assertTrue(state.reject(attempt.transactionId))
        assertEquals(PendingWechatPayment.Failure.SDK_REJECTED, results.single().failure)
        assertNotNull(state.begin(Any(), "retry-order") { })
        clock.fireCancelledTasks()
        assertEquals(1, results.size)
        assertTrue(state.hasPending())
    }

    private class TestClock {
        var now: Long = 0
        private var sequence = 0
        private data class Task(val at: Long, val run: () -> Unit, var cancelled: Boolean = false)
        private val tasks = mutableListOf<Task>()
        fun state() = PendingWechatPayment(
            nowMillis = { now },
            schedule = { delay, action ->
                val task = Task(now + delay, action)
                tasks.add(task)
                val cancel: () -> Unit = { task.cancelled = true }
                cancel
            },
            newTransaction = { "attempt-${++sequence}" }
        )
        fun advance(millis: Long) {
            now += millis
            tasks.filter { !it.cancelled && it.at <= now }.toList().forEach {
                tasks.remove(it)
                it.run()
            }
        }
        fun fireCancelledTasks() {
            tasks.filter { it.cancelled }.toList().forEach {
                tasks.remove(it)
                it.run()
            }
        }
    }
}
