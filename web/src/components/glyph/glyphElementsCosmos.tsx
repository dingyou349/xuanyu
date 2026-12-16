import React from "react";

/** 时空历象 + 辅助条目 技法线描图形体 */
export function renderCosmosGlyphBody(kind: string): React.ReactNode | null {
  switch (kind) {
    // ══ 四 · 时空历象 ══════════════════════════════════════════
    case "chart3d":
      // 三维天球：球缘 + 两条轨道椭圆 + 球心
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <ellipse cx="12" cy="12" rx="8.8" ry="3.4" transform="rotate(-26 12 12)" />
          <path d="M12 3.2a8.8 8.8 0 0 0 0 17.6" strokeDasharray="1.8 2.6" />
          <circle cx="12" cy="12" r="1.4" />
        </>
      );

    case "planetarium":
      // 天象仪：穹顶 + 地平虚椭圆 + 三垣星点
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <ellipse cx="12" cy="14.6" rx="8" ry="3.4" strokeDasharray="1.8 2.6" />
          <circle cx="12" cy="7.4" r="1.2" />
          <circle cx="8.4" cy="10.4" r="0.9" />
          <circle cx="15.6" cy="10.4" r="0.9" />
          <path d="M8.4 10.4 12 7.4 15.6 10.4" />
        </>
      );

    case "nongli":
      // 农历：日轮 + 弦月 + 四方光芒，日月同辉
      return (
        <>
          <circle cx="11" cy="12" r="5.4" />
          <path d="M13.4 7.4a5.4 5.4 0 0 1 0 9.2" />
          <path d="M11 3.2v2.2M11 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.6 6.6l1.6 1.6M15 15.8l1.6 1.6" />
        </>
      );

    case "calendar":
      // 黄历：历框 + 装订线 + 干支三栏 + 当值日圆
      return (
        <>
          <rect x="3.6" y="5" width="16.8" height="15.4" rx="2" />
          <path d="M8 3.2v4M16 3.2v4M3.6 9.6h16.8" />
          <path d="M7.6 13.2h2.2M11 13.2h2.2M14.4 13.2h2.2" />
          <circle cx="12" cy="17.2" r="1.3" />
        </>
      );

    case "fenzhi":
      // 二分二至：外环 + 十字 + 四向节令箭标 + 中宫
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 3.2v17.6M3.2 12h17.6" />
          <path d="M12 2.6 13.4 5.4H10.6Z" />
          <path d="M12 21.4 13.4 18.6H10.6Z" />
          <path d="M2.6 12 5.4 10.6v2.8Z" />
          <path d="M21.4 12 18.6 10.6v2.8Z" />
          <circle cx="12" cy="12" r="2.2" />
        </>
      );

    case "archives":
      // 案卷库：典籍屋架 + 楹门 + 堂上印点，与「按案卷归档」同构
      return (
        <>
          <path d="M4 20.6V10l8-6.4 8 6.4v10.6Z" />
          <path d="M9.2 20.6v-5.8h5.6v5.8" />
          <circle cx="12" cy="9.6" r="1.4" />
        </>
      );

    case "ai-intelligence":
      // 天机智鉴：四芒灵核 + 中心曜点，与导航层 ai 图标同源
      return (
        <>
          <path d="M12 3.2 13.6 10.4 20.8 12 13.6 13.6 12 20.8 10.4 13.6 3.2 12 10.4 10.4Z" />
          <circle cx="12" cy="12" r="1.5" />
          <path d="M12 3.2v1.8M12 19v1.8M3.2 12h1.8M19 12h1.8" />
        </>
      );

    // ══ 五 · 辅助条目 ══════════════════════════════════════════
    case "auxiliary-gong12":
      // 十二串宫：四列三行的十二宫格
      return (
        <>
          <rect x="3.4" y="4.6" width="17.2" height="14.8" rx="1.6" />
          <path d="M7.7 4.6v14.8M12 4.6v14.8M16.3 4.6v14.8" />
          <path d="M3.4 9.6h17.2M3.4 14.4h17.2" />
        </>
      );

    case "auxiliary-guasym":
      // 八卦类象：环中三爻，上爻与下爻完整、中爻断开
      return (
        <>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M7.4 8.8h9.2M7.4 12h3.4M13.2 12h3.4M7.4 15.2h9.2" />
        </>
      );

    case "auxiliary-pithy":
      // 八字规则：三条规则行 + 末行校验勾
      return (
        <>
          <path d="M4.4 6.8h15.2M4.4 12h15.2" />
          <path d="M4.4 17.2h8.4" />
          <path d="M15.4 16.8 17.4 18.8 20.6 15" />
        </>
      );

    default:
      return null;
  }
}

/** 兜底：八角玄机星印（两枚正方形相叠），任何未收录的 kind 都落到这里 */
export function renderDefaultGlyphBody(): React.ReactNode {
  return (
    <>
      <rect x="4.9" y="4.9" width="14.2" height="14.2" />
      <path d="M12 3.2 20.8 12 12 20.8 3.2 12Z" />
      <circle cx="12" cy="12" r="1.5" />
    </>
  );
}
