package com.horosa.mobile.wxapi
import android.app.Activity
import android.os.Bundle
import android.content.Intent
import com.horosa.mobile.NativePayments
import com.tencent.mm.opensdk.openapi.*
import com.tencent.mm.opensdk.modelbase.*
import com.tencent.mm.opensdk.constants.ConstantsAPI
import com.tencent.mm.opensdk.modelpay.PayResp
class WXPayEntryActivity : Activity(), IWXAPIEventHandler {
    override fun onCreate(state: Bundle?) { super.onCreate(state); handle(intent) }
    override fun onNewIntent(intent: Intent) { super.onNewIntent(intent); handle(intent) }
    private fun handle(intent: Intent) {
        val appId = NativePayments.wechatAppId
        if (appId == null || !WXAPIFactory.createWXAPI(this, appId, true).handleIntent(intent, this)) finish()
    }
    override fun onReq(request: BaseReq) { finish() }
    override fun onResp(response: BaseResp) {
        try {
            if (response.type == ConstantsAPI.COMMAND_PAY_BY_WX && response is PayResp) NativePayments.finishWechat(response)
        } finally { finish() }
    }
}
