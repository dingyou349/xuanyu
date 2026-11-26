package com.horosa.mobile

import android.app.Activity
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import com.alipay.sdk.app.PayTask
import com.tencent.mm.opensdk.openapi.WXAPIFactory
import com.tencent.mm.opensdk.modelpay.PayReq
import com.tencent.mm.opensdk.modelpay.PayResp
import org.json.JSONObject

object NativePayments {
    var wechatAppId: String? = null
        private set
    private val main = Handler(Looper.getMainLooper())
    private val pending = PendingWechatPayment(
        nowMillis = SystemClock::elapsedRealtime,
        schedule = { delay, action ->
            val timeout = Runnable { action() }
            main.postDelayed(timeout, delay)
            val cancel: () -> Unit = { main.removeCallbacks(timeout) }
            cancel
        }
    )
    fun cancelOwner(owner: Any) { pending.cancelOwner(owner) }
    fun finishWechat(response: PayResp) {
        val extra = response.extData?.takeIf { it.isNotBlank() }
        val transaction = response.transaction?.takeIf { it.isNotBlank() }
        // Never apply an old/uncorrelated SDK response to the currently pending order.
        if (extra != null && transaction != null && extra != transaction) return
        pending.finish(extra ?: transaction, response.errCode)
    }
    fun start(activity: Activity, owner: Any, input: JSONObject, callback: (JSONObject?, String?) -> Unit) {
        if (pending.hasPending()) { callback(null, "已有支付正在处理"); return }
        val parameters = input.getJSONObject("payload")
        val orderId = input.getString("orderId")
        require(orderId.isNotBlank() && orderId.length <= 128)
        when (input.getString("provider")) {
            "alipay" -> {
                val order = parameters.getString("orderString")
                require(order.length in 1..32768)
                Thread {
                    try {
                        val result = PayTask(activity).payV2(order, true)
                        activity.runOnUiThread { callback(JSONObject().put("channelCode", result["resultStatus"]).put("requiresSync", true), null) }
                    } catch (e: Exception) { activity.runOnUiThread { callback(null, "支付宝 SDK 启动失败，请稍后查询订单") } }
                }.start()
            }
            "wechat" -> {
                wechatAppId = parameters.getString("appid")
                val api = WXAPIFactory.createWXAPI(activity, wechatAppId, true)
                api.registerApp(wechatAppId)
                if (!api.isWXAppInstalled) { callback(null, "未安装微信"); return }
                val req = PayReq().apply {
                    appId = parameters.getString("appid"); partnerId = parameters.getString("partnerid")
                    prepayId = parameters.getString("prepayid"); packageValue = parameters.getString("package")
                    nonceStr = parameters.getString("noncestr"); timeStamp = parameters.getString("timestamp"); sign = parameters.getString("sign")
                }
                val attempt = pending.begin(owner, orderId) { outcome ->
                    when (outcome.failure) {
                        PendingWechatPayment.Failure.TIMEOUT -> callback(null, "微信支付回调超时，请查询订单状态后重试")
                        PendingWechatPayment.Failure.SDK_REJECTED -> callback(null, "微信支付 SDK 拒绝请求，请查询订单状态")
                        null -> callback(JSONObject().put("orderId", outcome.orderId).put("channelCode", outcome.channelCode).put("requiresSync", true), null)
                    }
                }
                if (attempt == null) { callback(null, "已有支付正在处理"); return }
                req.transaction = attempt.transactionId
                req.extData = attempt.transactionId
                try {
                    if (!api.sendReq(req)) pending.reject(attempt.transactionId)
                } catch (_: Exception) {
                    pending.reject(attempt.transactionId)
                }
            }
            else -> callback(null, "支付渠道不可用")
        }
    }
}
