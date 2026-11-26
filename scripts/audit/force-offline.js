// 强制离线模式：把 API base 指向必然拒绝连接的端口，使 fetch 归类为 unreachable，
// 从而走 platform/offlineCalculationEngine（bazi/ziwei/qimen/guazhan/taiyi/liureng）
// 与 COMPLETE_MODULE_DIRECTORY 全量目录。仅用于本地视觉/交互审计。
try {
  window.HOROSA_API_BASE_URL = "http://127.0.0.1:9";
} catch (e) {}
