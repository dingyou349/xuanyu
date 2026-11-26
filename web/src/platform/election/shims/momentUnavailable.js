// [mobile-election-adapter] 原实现是「需后端」fail-closed shim；现已由真实适配器承接：
// adapters/momentCompat.js 提供同一墙钟口径的解析/秒级算术/格式化（不引入本地时区）。
// 保留本文件名是因为 vendored returnCharts 的 import 归一化已登记在
// tests/fixtures/election-original-source-oracle.json（不得改 vendored 正文）。
export { default } from '../adapters/momentCompat';
