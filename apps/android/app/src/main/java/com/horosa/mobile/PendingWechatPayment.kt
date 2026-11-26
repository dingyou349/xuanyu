package com.horosa.mobile

import java.util.UUID

/** All access is serialized on the Android main looper; no Activity/SDK dependency. */
internal class PendingWechatPayment(
    private val nowMillis: () -> Long,
    private val schedule: (Long, () -> Unit) -> (() -> Unit),
    private val newTransaction: () -> String = { UUID.randomUUID().toString() }
) {
    data class Attempt(val transactionId: String, val orderId: String)
    enum class Failure { TIMEOUT, SDK_REJECTED }
    data class Outcome(val orderId: String, val channelCode: Int? = null, val failure: Failure? = null)
    private data class Pending(
        val owner: Any,
        val attempt: Attempt,
        val expiresAt: Long,
        val callback: (Outcome) -> Unit,
        var cancelTimeout: (() -> Unit)? = null
    )
    private var pending: Pending? = null
    fun hasPending(): Boolean {
        expire()
        return pending != null
    }
    fun begin(owner: Any, orderId: String, callback: (Outcome) -> Unit): Attempt? {
        if (hasPending()) return null
        val attempt = Attempt(newTransaction(), orderId)
        val current = Pending(owner, attempt, nowMillis() + 55_000, callback)
        pending = current
        // The scheduled task captures only an attempt ID, never its owner/reply closure.
        current.cancelTimeout = schedule(55_000) {
            if (pending?.attempt?.transactionId == attempt.transactionId) expire()
        }
        return attempt
    }
    fun finish(transactionId: String?, channelCode: Int): Boolean {
        expire()
        val current = pending ?: return false
        if (transactionId == null || current.attempt.transactionId != transactionId) return false
        settle(current, Outcome(current.attempt.orderId, channelCode))
        return true
    }
    fun reject(transactionId: String): Boolean {
        expire()
        val current = pending ?: return false
        if (current.attempt.transactionId != transactionId) return false
        settle(current, Outcome(current.attempt.orderId, failure = Failure.SDK_REJECTED))
        return true
    }
    fun cancelOwner(owner: Any) {
        val current = pending ?: return
        if (current.owner !== owner) return
        clear(current) // A destroyed WebView receives no completion.
    }
    private fun expire() {
        val current = pending ?: return
        if (nowMillis() >= current.expiresAt) {
            settle(current, Outcome(current.attempt.orderId, failure = Failure.TIMEOUT))
        }
    }
    private fun clear(current: Pending) {
        pending = null
        current.cancelTimeout?.invoke()
        current.cancelTimeout = null
    }
    private fun settle(current: Pending, outcome: Outcome) {
        clear(current)
        // Stale or throwing bridge replies must never lock future payment attempts.
        runCatching { current.callback(outcome) }
    }
}
