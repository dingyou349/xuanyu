import React from "react";

/** 八向短刻度：环外 1.5 长的等距齿，取节气刻度的意思，可复用 */
export const ringTicks = (
  <path d="M12 3.2v1.6M12 19.2v1.6M3.2 12h1.6M19.2 12h1.6M5.9 5.9l1.1 1.1M17 17l1.1 1.1M18.1 5.9 17 7M7 17l-1.1 1.1" />
);

/** 内盘虚线环：表示次级盘面或刻度环，线重仍为 1.5 */
export const innerRing = (r: number) => (
  <circle cx="12" cy="12" r={r} strokeDasharray="1.8 2.6" />
);
