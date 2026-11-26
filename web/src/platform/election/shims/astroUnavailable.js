// [mobile-election-adapter] 原实现是「需后端」fail-closed shim；现已由真实适配器承接：
// 原版 services/astro.fetchChart（主限命中链路）→
// adapters/nativeAstro.fetchChart → calculateChartNative，返回与原版同形的 `{ Result }`。
export { fetchChart } from '../adapters/nativeAstro';
export { default } from '../adapters/nativeAstro';
