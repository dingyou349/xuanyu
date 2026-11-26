// [mobile-election-adapter] 原实现是「需后端」fail-closed shim；现已由真实适配器承接：
// adapters/nativeAstro.chartAtMoment 逐次走 calculateChartNative（桌面 Tauri / 网页本地 Rust 服务），
// 缺真实经纬度或时区显式失败，不用 0n00 默认地点。
// fetchMundaneEvents 仅供 returnCharts 之外的调用方；择日面板的时势合参直接使用
// platform/mundane（同一真实 astroextra/ephemeris 端点）。
export { chartAtMoment } from '../adapters/nativeAstro';
export { fetchMundaneEvents } from '../../mundane/momentPipeline.js';
