// [zeri shim] 原版 utils/request.js（dva fetch + 加解密 + 重试）本仓未随包：取用即显式失败。
// 本仓真实取数通道是 platform/tauriBridge.invokeUniversalBackendRpc（桌面 invoke / 网页 POST
// /api/v1/predict/native），不经原版本地服务代理。
export default function request() {
  throw new Error("该功能本版未提供：utils/request 本地服务通道（原版 utils/request.js 未随包）");
}
