import { useEffect } from "react";

/**
 * 承载原语：无直接对应——Base UI 的 Dialog/Drawer 自带滚动锁，但本仓库
 * 另有 12 处自绘浮层（AiPosterModal、AboutModal、GlassFormDialog、HelpSheet、
 * PdModals、QiMenCustomSettingsModal 等）不经过 Base UI，仍依赖本 hook 锁背景。
 * 因此这里保留独立实现（模块级计数，支持多层浮层叠加时只在最后一个关闭时还原），
 * 不做成委托或空实现；export 名与签名保持不变。
 */
let activeLocks = 0;
let originalOverflow = "";

/** Keep the background locked until the last shared overlay closes. */
export function useBodyScrollLock(active: boolean): void {
  useEffect(() => {
    if (!active) return;
    if (activeLocks === 0) {
      originalOverflow = document.body.style.overflow;
      document.body.style.overflow = "hidden";
    }
    activeLocks += 1;
    return () => {
      activeLocks -= 1;
      if (activeLocks === 0) document.body.style.overflow = originalOverflow;
    };
  }, [active]);
}
