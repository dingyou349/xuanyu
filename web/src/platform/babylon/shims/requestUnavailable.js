// 移动端 shim：原版 utils/request 的取数适配（本文件即 shims/requestUnavailable.js，导入路径未变）。
// - `/astroextra/ephemeris` → universal_backend_rpc("astroextra/ephemeris")（Rust build_ephemeris
//   逐函数移植，见 web/src-tauri/src/astroextra_engine.rs；含逐日行/朔望/日月食/升落/limits）。
//   桌面走 Tauri invoke、网页/移动端走 POST /api/v1/predict/native——同一通道
//   （白名单 web/src/platform/tauriBridge.ts:291 `astroextra/ephemeris`）；
// - `/chart` 未经由本链路接线（巴比伦面板自身以 calculateChartNative({kind:"astrology",
//   zodiacal:1, siderealAyanamsa:"aldebaran_15tau"}) 取恒星黄道盘，再用口径闸校验）；
// - 取数失败 → 显式失败（fail-closed），绝不返回估算/示例历象。
import { invokeUniversalBackendRpc } from "../../tauriBridge";

export default async function request(url, opts = {}) {
	const path = String(url || "");
	const raw = opts && opts.body;
	let body = {};
	if (typeof raw === "string") {
		try { body = JSON.parse(raw); } catch (e) { body = {}; }
	} else if (raw && typeof raw === "object") {
		body = raw;
	}
	if (path.endsWith("/astroextra/ephemeris")) {
		const res = await invokeUniversalBackendRpc("astroextra/ephemeris", body);
		if (!res || res.ResultCode !== 0 || res.Result === undefined) {
			throw new Error("端点 /astroextra/ephemeris 未返回结果");
		}
		return { Result: res.Result };
	}
	throw new Error(`该功能本版未提供：巴比伦链路 ${path || "(空路径)"}（本仓只接线 /astroextra/ephemeris，fail-closed 不估算）`);
}
