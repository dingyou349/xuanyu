import React from "react";
import { innerRing, ringTicks } from "./glyphPrimitives";

/** 三式易卜 技法线描图形体 */
export function renderDivinationGlyphBody(kind: string): React.ReactNode | null {
  switch (kind) {
    // ══ 三 · 三式易卜 ══════════════════════════════════════════
    case "qimen":
      // 奇门遁甲：洛书九宫 + 中宫
      return (
        <>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.6" />
          <path d="M9.2 3.4v17.2M14.8 3.4v17.2M3.4 9.2h17.2M3.4 14.8h17.2" />
          <circle cx="12" cy="12" r="1.5" />
        </>
      );

    case "taiyi":
      // 太乙神数：天圆地方——外环套内方，中心太乙
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <rect x="5.4" y="5.4" width="13.2" height="13.2" />
          <circle cx="12" cy="12" r="1.6" />
        </>
      );

    case "liureng-gods":
      // 大六壬式盘：方盘 + 天盘圆 + 十字轴线
      return (
        <>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.4" />
          <circle cx="12" cy="12" r="6" />
          <path d="M12 6v12M6 12h12" />
          <circle cx="12" cy="12" r="1.4" />
        </>
      );

    case "jinkou":
      // 金口诀：四位天阶——屋形外框 + 三层台阶
      return (
        <>
          <path d="M12 3.4 19.2 8v12.6H4.8V8Z" />
          <path d="M4.8 11.4h14.4M4.8 15h14.4M4.8 18.2h14.4" />
          <circle cx="12" cy="7" r="1.3" />
        </>
      );

    case "guazhan":
      // 六爻：阳爻整画、阴爻断画，天地人三才各两画
      return (
        <>
          <path d="M4.2 4.6h15.6" />
          <path d="M4.2 7.6h6.6M13.2 7.6h6.6" />
          <path d="M4.2 10.6h15.6" />
          <path d="M4.2 13.6h6.6M13.2 13.6h6.6" />
          <path d="M4.2 16.6h15.6" />
          <path d="M4.2 19.6h15.6" />
        </>
      );

    case "wuzhao":
      // 五兆：龟甲六边 + 中缝 + 三道 45° 兆纹
      return (
        <>
          <path d="M12 3.2 19.2 7.2v9.6L12 20.8 4.8 16.8V7.2Z" />
          <path d="M12 3.2v17.6" />
          <path d="M12 8.6 16 10.6M12 12.6 8 10.6M12 16.4 16 15.2" />
        </>
      );

    case "wangji":
    case "huangji":
      // 皇极经世：元会运世四重同心环
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <circle cx="12" cy="12" r="6.4" />
          {innerRing(4)}
          <circle cx="12" cy="12" r="1.2" />
        </>
      );

    case "taixuan":
      // 太玄：一画、二画、三画——三方九州的画数递进
      return (
        <>
          <path d="M5.6 7.4h12.8" />
          <path d="M5.6 12h5.2M13.2 12h5.2" />
          <path d="M5.6 16.6h3.4M10.3 16.6h3.4M15 16.6h3.4" />
        </>
      );

    case "jingjue":
      // 荆诀：双竹简 + 上下两道编绳 + 简端记号
      return (
        <>
          <rect x="5.6" y="3.8" width="4.4" height="16.4" rx="1" />
          <rect x="14" y="3.8" width="4.4" height="16.4" rx="1" />
          <path d="M10 9h4M10 15h4" />
          <circle cx="7.8" cy="7" r="0.9" />
          <circle cx="16.2" cy="17" r="0.9" />
        </>
      );

    case "shenyishu":
    case "meihua":
      // 梅花易数：五瓣等距环抱 + 花心
      return (
        <>
          <circle cx="12" cy="6.8" r="1.9" />
          <circle cx="16.95" cy="10.39" r="1.9" />
          <circle cx="15.06" cy="16.21" r="1.9" />
          <circle cx="8.94" cy="16.21" r="1.9" />
          <circle cx="7.05" cy="10.39" r="1.9" />
          <circle cx="12" cy="12" r="1.2" />
        </>
      );

    case "xianqin":
      // 演禽：六合双三角（上下相叠）+ 中心禽星
      return (
        <>
          <path d="M12 3.2 19.6 16.4H4.4Z" />
          <path d="M12 20.8 4.4 7.6h15.2Z" />
          <circle cx="12" cy="12" r="1.4" />
        </>
      );

    case "lingqijing":
      // 灵棋经：三子成三才位，子与子之间以短弦相连，象掷棋成局
      return (
        <>
          <circle cx="12" cy="6.4" r="2.8" />
          <circle cx="6.4" cy="16.8" r="2.8" />
          <circle cx="17.6" cy="16.8" r="2.8" />
          <path d="M10.7 8.9 7.7 14.3M13.3 8.9l3 5.4M9.2 16.8h5.6" />
        </>
      );

    case "geomancy":
      // 地占：盾形外框 + 两列点阵母题
      return (
        <>
          <path d="M5 3.8h14l-2.6 9.4L12 20.4 7.6 13.2Z" />
          <circle cx="9.6" cy="7.4" r="0.9" />
          <circle cx="14.4" cy="7.4" r="0.9" />
          <circle cx="9.6" cy="11" r="0.9" />
          <circle cx="9.6" cy="14.6" r="0.9" />
          <circle cx="14.4" cy="11" r="0.9" />
        </>
      );

    case "tarot":
      // 塔罗：牌框 + 内缘虚框 + 星 + 牌底弧
      return (
        <>
          <rect x="5.6" y="3.2" width="12.8" height="17.6" rx="2.2" />
          <rect x="7.6" y="5.2" width="8.8" height="13.6" rx="1.2" strokeDasharray="1.8 2.6" />
          <path d="M12 7 12.9 9.9 15.8 10.8 12.9 11.7 12 14.6 11.1 11.7 8.2 10.8 11.1 9.9Z" />
          <path d="M9.6 16.8a2.6 2.6 0 0 0 4.8 0" />
        </>
      );

    case "fengshui":
      // 风水罗盘：三重盘面 + 天心十道 + 指南针棱
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          {innerRing(6.2)}
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 3.2v17.6M3.2 12h17.6" strokeDasharray="1.8 2.6" />
          <path d="M12 8.2 13.4 12 12 15.8 10.6 12Z" />
        </>
      );

    case "xiaoliuren":
      // 小六壬：掌中六宫——两纵一横的指节格 + 起课点
      return (
        <>
          <rect x="4" y="4" width="16" height="16" rx="2.4" />
          <path d="M9.3 4v16M14.7 4v16M4 12h16" />
          <circle cx="6.7" cy="8" r="1.1" />
          <circle cx="12" cy="16" r="1.1" />
        </>
      );

    case "sanshi":
      // 三式：三宫等距环抱，同源一线
      return (
        <>
          <circle cx="12" cy="6.6" r="2.4" />
          <circle cx="6.9" cy="17" r="2.4" />
          <circle cx="17.1" cy="17" r="2.4" />
          <path d="M10.8 8.2 8.4 14.9M13.2 8.2l2.4 6.7M9.3 17h5.4" />
        </>
      );

    case "cetian-yiyu":
      // 策天飞星：一笔五芒（飞星轨迹）+ 星心
      return (
        <>
          <path d="M12 3.4 17.05 18.96 3.82 9.34 20.18 9.34 6.95 18.96Z" />
          <circle cx="12" cy="12" r="1.3" />
        </>
      );

    case "yizhangjing":
      // 一掌经：掌形——四指并拢 + 拇指外张 + 掌纹
      return (
        <>
          <rect x="7" y="7.6" width="10.4" height="12.4" rx="3.2" />
          <path d="M9.8 7.6v4.2M12 7.6v4.8M14.2 7.6v4.2" />
          <path d="M7 12.4 4.8 10.6a1.6 1.6 0 0 1 2-2.4l1.4 1.2" />
          <path d="M10.4 16.6h3.6" />
        </>
      );

    case "suzhan":
      // 宿盘：二十八宿分四象——外环 + 八向刻度 + 四象位点
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          {ringTicks}
          <circle cx="12" cy="6.4" r="1" />
          <circle cx="17.6" cy="12" r="1" />
          <circle cx="12" cy="17.6" r="1" />
          <circle cx="6.4" cy="12" r="1" />
        </>
      );

    case "zeri":
      // 择日：历框 + 干支刻度 + 落定的勾选
      return (
        <>
          <rect x="3.6" y="5" width="16.8" height="15.4" rx="2" />
          <path d="M8 3.2v4M16 3.2v4M3.6 9.6h16.8" />
          <path d="m7.8 14.6 2.6 2.6 5.8-5.8" />
        </>
      );

    case "guice":
      // 皇极轨策：双轨 + 四道枕木，一次推步
      return (
        <>
          <path d="M3.4 8h17.2M3.4 16h17.2" />
          <path d="M6.4 8v8M10.4 8v8M14.4 8v8M18.4 8v8" />
          <circle cx="12" cy="12" r="1.2" />
        </>
      );

    case "feigong":
      // 飞宫小奇门：九宫格 + 45° 飞线
      return (
        <>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.6" />
          <path d="M9.2 3.4v17.2M14.8 3.4v17.2M3.4 9.2h17.2M3.4 14.8h17.2" />
          <path d="M6.2 17.8 17.8 6.2" />
        </>
      );

    case "tongshefa":
      // 统摄法：外环内环 + 贯通上下的摄线
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          {innerRing(5.4)}
          <path d="M12 15.6V5.6" />
          <path d="M9.8 7.8 12 5.6l2.2 2.2" />
        </>
      );

    case "xiaochengtu":
      // 小成图：四四十六宫
      return (
        <>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.6" />
          <path d="M7.7 3.4v17.2M12 3.4v17.2M16.3 3.4v17.2" />
          <path d="M3.4 7.7h17.2M3.4 12h17.2M3.4 16.3h17.2" />
        </>
      );

    default:
      return null;
  }
}
