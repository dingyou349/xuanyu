// 移动端 shim：原版 utils/constants 的 ServerRoot/ResultKey 仅为后端请求服务；
// 所有请求经 shims/requestUnavailable.js 走 universal RPC（桌面 invoke / 网页 /predict/native）；此二值仅占位、无实义。
export const ServerRoot = '';
export const ResultKey = 'Result';
