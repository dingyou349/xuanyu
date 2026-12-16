/**
 * 官网品牌字体异步加载入口：仅加载霞鹜文楷（标题与长文）与 JetBrains Mono（等宽数值），
 * 界面无衬线与古籍衬线直接优先走操作系统原生高素质字体，显著降低首屏字体请求数与传输体积。
 */
import "lxgw-wenkai-screen-web/lxgwwenkaiscreen/result.css";
import "@fontsource-variable/jetbrains-mono";
