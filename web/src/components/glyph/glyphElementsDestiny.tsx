import React from "react";
import { innerRing } from "./glyphPrimitives";

/** 命理推运 + 术数命法 技法线描图形体 */
export function renderDestinyGlyphBody(kind: string): React.ReactNode | null {
  switch (kind) {
    // ══ 一 · 命理推运 ══════════════════════════════════════════
    case "astrology":
      // 星盘：外环 + 贯通十字 + 内环 + 四角斜刻，中心留空不落点
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 3.2v17.6M3.2 12h17.6" />
          {innerRing(4.6)}
          <path d="M6.4 6.4 8 8M17.6 6.4 16 8M6.4 17.6 8 16M17.6 17.6 16 16" />
        </>
      );

    case "bazi":
      // 四柱：四根立柱 + 干支两层横规，读作年月日时的柱表
      return (
        <>
          <path d="M3.6 5.4h16.8" />
          <path d="M6 5.4v14.4M10 5.4v14.4M14 5.4v14.4M18 5.4v14.4" />
          <path d="M4.4 10.2h15.2M4.4 15h15.2" />
          <path d="M5.2 19.8h1.6M9.2 19.8h1.6M13.2 19.8h1.6M17.2 19.8h1.6" />
        </>
      );

    case "ziwei":
      // 紫微垣：外环 + 五边形垣墙 + 中心帝星，取星垣环抱之势
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 5.6 18.1 10 15.8 17.2H8.2L5.9 10Z" />
          <circle cx="12" cy="12" r="1.6" />
          <path d="M12 3.2v1.4M12 19.4v1.4M3.2 12h1.4M19.4 12h1.4" />
        </>
      );

    case "qizhengkin":
      // 七政四余：双环天盘 + 四向刻度 + 中心曜点
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          {innerRing(6)}
          <path d="M12 3.2v6M12 14.8v6M3.2 12h6M14.8 12h6" />
          <circle cx="12" cy="12" r="1.5" />
        </>
      );

    case "india":
      // 印占：方形外盘 + 内接菱形 + 两条对角线，北印菱形盘的标准骨架
      return (
        <>
          <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="1.2" />
          <path d="M12 3.6 20.4 12 12 20.4 3.6 12Z" />
          <path d="M3.6 3.6 20.4 20.4M20.4 3.6 3.6 20.4" />
        </>
      );

    case "solararc":
      // 太阳弧：本命环外再套一层推进环，径向短箭指出「每岁一度」的偏移方向
      return (
        <>
          <circle cx="12" cy="12" r="5.2" />
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 6.8v-3" />
          <path d="M10.7 5.1 12 3.4 13.3 5.1" />
        </>
      );

    case "secondary":
      // 次限：一日一年的沙漏 + 中腰度量圆
      return (
        <>
          <path d="M6.4 4.4h11.2M6.4 19.6h11.2" />
          <path d="M6.4 4.4 17.6 19.6M17.6 4.4 6.4 19.6" />
          <circle cx="12" cy="12" r="1.6" />
        </>
      );

    case "profection":
      // 小限：宫位虚环 + 扇形岁主区（两半径 + 弧）
      return (
        <>
          {innerRing(8.8)}
          <path d="M12 12V3.2" />
          <path d="M12 3.2A8.8 8.8 0 0 1 19.6 7.6" />
          <path d="M12 12 19.6 7.6" />
          <circle cx="12" cy="12" r="1.6" />
        </>
      );

    case "solarreturn":
      // 太阳回归：地平线 + 半日轮 + 三束光 + 地平交点
      return (
        <>
          <path d="M3 16.6h18" />
          <path d="M6.4 16.6a5.6 5.6 0 0 1 11.2 0" />
          <path d="M12 6.4v2.6M7 9l1.9 1.9M17 9l-1.9 1.9" />
          <circle cx="12" cy="16.6" r="1.3" />
        </>
      );

    case "lunarreturn":
      // 月回归：朔望虚环 + 弦月轮廓 + 两侧望点
      return (
        <>
          {innerRing(8.8)}
          <path d="M14.6 5.4a6.6 6.6 0 1 0 0 13.2 8 8 0 0 1 0-13.2Z" />
          <circle cx="12" cy="3.2" r="0.9" />
          <circle cx="12" cy="20.8" r="0.9" />
        </>
      );

    case "planetaryarc":
      // 行星弧：中心本命圆 + 旋转轨道椭圆 + 弧端推进点
      return (
        <>
          <circle cx="12" cy="12" r="2.8" />
          <ellipse cx="12" cy="12" rx="9.2" ry="3.4" transform="rotate(-28 12 12)" />
          <circle cx="19.4" cy="7.4" r="1.3" />
        </>
      );

    case "zodiacalrelease":
      // 黄道释放：同一圆心落三段时间弧，弧长递减排出释放序列
      return (
        <>
          <path d="M12 3.2A8.8 8.8 0 0 1 20.8 12" />
          <path d="M12 7.6A4.4 4.4 0 0 1 16.4 12" />
          <path d="M12 3.2v17.6" strokeDasharray="1.8 2.6" />
          <circle cx="20.8" cy="12" r="1.1" />
          <circle cx="16.4" cy="12" r="1.1" />
        </>
      );

    case "synastry":
      // 比较盘：双圆咬合（Vesica）+ 交点小圆
      return (
        <>
          <circle cx="8.6" cy="12" r="5.6" />
          <circle cx="15.4" cy="12" r="5.6" />
          <circle cx="12" cy="12" r="1.2" />
        </>
      );

    case "composite":
      // 组合盘：时空中点——外环 + 对向弧 + 中轴
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M4.6 8.6A8.8 8.8 0 0 1 12 3.2" />
          <path d="M19.4 15.4A8.8 8.8 0 0 1 12 20.8" />
          <path d="M6 12h12" />
          <circle cx="12" cy="12" r="1.6" />
        </>
      );

    case "germany":
      // 汉堡量化 90° 盘：直角扇面 + 指针 + 两处刻度
      return (
        <>
          <path d="M4.4 20.4V3.6A16.8 16.8 0 0 1 20.4 20.4Z" />
          <path d="M4.4 20.4 14.6 10.2" />
          <circle cx="4.4" cy="20.4" r="1.5" />
          <circle cx="14.6" cy="10.2" r="1.2" />
          <path d="M4.4 12.4h2.2M12.4 20.4v-2.2" />
        </>
      );

    case "harmonic":
      // 泛音：基准环 + 一条完整正弦，峰谷卡在环内
      return (
        <>
          {innerRing(8.8)}
          <path d="M3.2 12c1.8-5.6 4.6-5.6 8.8 0s7 5.6 8.8 0" />
          <circle cx="12" cy="12" r="1.1" />
        </>
      );

    case "draconic":
      // 龙盘：双子圆 + 交点上扬弧 + 龙首圆点
      return (
        <>
          <circle cx="8.4" cy="15.4" r="2.8" />
          <circle cx="15.6" cy="15.4" r="2.8" />
          <path d="M10.8 14.4A5.6 5.6 0 0 1 12 5.6 5.6 5.6 0 0 1 13.2 14.4" />
          <circle cx="12" cy="5.6" r="1.4" />
        </>
      );

    case "relocation":
      // 重置盘：本命环 + 经纬虚十字 + 偏移的地点圆
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 3.2v17.6M3.2 12h17.6" strokeDasharray="1.8 2.6" />
          <circle cx="14.4" cy="9.6" r="3" />
          <circle cx="14.4" cy="9.6" r="1" />
        </>
      );

    case "analysis":
      // 综合分析：天平——立柱、横梁、两托盘、梁顶支点
      return (
        <>
          <path d="M12 4.4v15.8" />
          <path d="M5.8 8.2h12.4" />
          <path d="M5.8 8.2 4.4 13.4M5.8 8.2 7.2 13.4" />
          <path d="M4.4 13.4a1.6 1.6 0 0 0 3.2 0" />
          <path d="M18.2 8.2 16.8 13.4M18.2 8.2 19.6 13.4" />
          <path d="M16.8 13.4a1.6 1.6 0 0 0 3.2 0" />
          <path d="M8.6 20.2h6.8" />
          <circle cx="12" cy="4.4" r="1.4" />
        </>
      );

    // ══ 二 · 术数命法 ══════════════════════════════════════════
    case "shaozi":
    case "shaoshi":
      // 邵子皇极：三重圆图 + 四向切线，取先天圆图之意
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          {innerRing(5.6)}
          <circle cx="12" cy="12" r="2.4" />
          <path d="M12 3.2v2.4M12 18.4v2.4M3.2 12h2.4M18.4 12h2.4" />
        </>
      );

    case "tieban":
      // 铁板神数：条文册页 + 三行批注 + 末行印点
      return (
        <>
          <rect x="4.6" y="3.8" width="14.8" height="16.4" rx="1.8" />
          <path d="M7.8 8h8.4M7.8 12h8.4M7.8 16h4.6" />
          <circle cx="15.8" cy="16" r="1.1" />
        </>
      );

    case "fendjing":
      // 鬼谷分定经：双柱并立 + 中缝对位
      return (
        <>
          <rect x="4.6" y="3.8" width="5.6" height="16.4" rx="1" />
          <rect x="13.8" y="3.8" width="5.6" height="16.4" rx="1" />
          <path d="M10.2 12h3.6" />
          <path d="M7.4 7.4v9.2M16.6 7.4v9.2" strokeDasharray="1.8 2.6" />
        </>
      );

    case "beiji":
      // 北极神数：四芒极星 + 虚环，方向指正北
      return (
        <>
          {innerRing(8.8)}
          <path d="M12 3.2 13.2 10.8 20.8 12 13.2 13.2 12 20.8 10.8 13.2 3.2 12 10.8 10.8Z" />
          <circle cx="12" cy="12" r="1.4" />
        </>
      );

    case "nanji":
      // 南极寿星：下半弧地平 + 弧上寿星 + 弧端双点
      return (
        <>
          <path d="M3.2 11.4a8.8 8.8 0 0 0 17.6 0" />
          <path d="M12 3.6 12.8 5.8 15 6.6 12.8 7.4 12 9.6 11.2 7.4 9 6.6 11.2 5.8Z" />
          <circle cx="3.2" cy="11.4" r="1" />
          <circle cx="20.8" cy="11.4" r="1" />
        </>
      );

    case "chunzi":
      // 蠢子神数：一根主轴分三支，端点各落一策
      return (
        <>
          <path d="M12 20.6V9.4" />
          <path d="M12 13.4 7.6 9M12 13.4 16.4 9M12 9.4V5.4" />
          <circle cx="7.6" cy="9" r="1.2" />
          <circle cx="16.4" cy="9" r="1.2" />
          <circle cx="12" cy="5.2" r="1.2" />
        </>
      );

    case "canping":
      // 邵子参评：外环 + 内方 + 虚线十字
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 3.2v17.6M3.2 12h17.6" strokeDasharray="1.8 2.6" />
          <rect x="8.4" y="8.4" width="7.2" height="7.2" />
        </>
      );

    case "heluo":
      // 河洛理数：外环内的九宫点阵，纵横斜皆成数
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <circle cx="7.6" cy="7.6" r="0.9" />
          <circle cx="12" cy="7.6" r="0.9" />
          <circle cx="16.4" cy="7.6" r="0.9" />
          <circle cx="7.6" cy="12" r="0.9" />
          <circle cx="12" cy="12" r="0.9" />
          <circle cx="16.4" cy="12" r="0.9" />
          <circle cx="7.6" cy="16.4" r="0.9" />
          <circle cx="12" cy="16.4" r="0.9" />
          <circle cx="16.4" cy="16.4" r="0.9" />
        </>
      );

    case "zhengchuan":
      // 神数正传：卷轴双轴 + 经面 + 三行经文
      return (
        <>
          <path d="M4.6 5.2v13.6M19.4 5.2v13.6" />
          <rect x="6.6" y="5.2" width="10.8" height="13.6" rx="1" />
          <path d="M9 9.2h6M9 12h6M9 14.8h3.8" />
        </>
      );

    case "shusuan":
      // 数算：算盘框、两道横梁、三档算珠
      return (
        <>
          <rect x="3.6" y="4.4" width="16.8" height="15.2" rx="1.6" />
          <path d="M3.6 9.4h16.8M3.6 14.4h16.8" />
          <path d="M8 4.4v15.2M12 4.4v15.2M16 4.4v15.2" strokeDasharray="1.8 2.6" />
          <circle cx="8" cy="6.8" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="16" cy="6.8" r="1" />
          <circle cx="12" cy="17" r="1" />
        </>
      );

    default:
      return null;
  }
}
