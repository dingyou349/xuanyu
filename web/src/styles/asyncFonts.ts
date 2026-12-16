/**
 * 异步无阻塞字体包：首帧渲染后动态加载，避免 ~317 KB 的 @font-face 声明阻塞首屏 FCP。
 * 全部声明均带 font-display: swap + unicode-range 按需子集加载，切入平滑无跳动。
 */
import "lxgw-wenkai-screen-web/lxgwwenkaiscreen/result.css";
import "@fontsource-variable/noto-sans-sc";
import "@fontsource-variable/jetbrains-mono";
