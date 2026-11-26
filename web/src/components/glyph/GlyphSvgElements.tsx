import React from "react";

/**
 * 技法入口图形（TechniqueGlyph 的图形层）
 * ------------------------------------------------------------------
 * 与 design/icons.tsx 共用同一套线描语法：
 *   · 24 × 24 网格，图形收在 3–21 安全区，视线重心在中宫
 *   · 只用 1.5px 描边、圆头圆角、无填充块、无多色
 *     （颜色一律由外层 svg 的 currentColor 决定）
 *   · 骨架取直线、正圆弧、45° 对角线与等分刻度；
 *     虚线圈只作「内盘 / 刻度」的次级层次，不改线重
 *
 * 每组图形都保留一个可读的「盘」意象：
 *   命理推运 = 天球与周期，三式易卜 = 式盘与爻画，
 *   术数命法 = 策与柱，时空历象 = 历与天象。
 * 未收录的 kind 落到 default 的八角星印，保证任何入口都有图形。
 */

/** 八向短刻度：环外 1.5 长的等距齿，取节气刻度的意思，可复用 */
const ringTicks = (
  <path d="M12 3.2v1.6M12 19.2v1.6M3.2 12h1.6M19.2 12h1.6M5.9 5.9l1.1 1.1M17 17l1.1 1.1M18.1 5.9 17 7M7 17l-1.1 1.1" />
);

/** 内盘虚线环：表示次级盘面或刻度环，线重仍为 1.5 */
const innerRing = (r: number) => (
  <circle cx="12" cy="12" r={r} strokeDasharray="1.8 2.6" />
);

export function renderGlyphSvg(kind: string, baseSvgProps: any): React.ReactElement {
  switch (kind) {
    // ══ 一 · 命理推运 ══════════════════════════════════════════
    case "astrology":
      // 星盘：外环 + 贯通十字 + 内环 + 四角斜刻，中心留空不落点
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 3.2v17.6M3.2 12h17.6" />
          {innerRing(4.6)}
          <path d="M6.4 6.4 8 8M17.6 6.4 16 8M6.4 17.6 8 16M17.6 17.6 16 16" />
        </svg>
      );

    case "bazi":
      // 四柱：四根立柱 + 干支两层横规，读作年月日时的柱表
      return (
        <svg {...baseSvgProps}>
          <path d="M3.6 5.4h16.8" />
          <path d="M6 5.4v14.4M10 5.4v14.4M14 5.4v14.4M18 5.4v14.4" />
          <path d="M4.4 10.2h15.2M4.4 15h15.2" />
          <path d="M5.2 19.8h1.6M9.2 19.8h1.6M13.2 19.8h1.6M17.2 19.8h1.6" />
        </svg>
      );

    case "ziwei":
      // 紫微垣：外环 + 五边形垣墙 + 中心帝星，取星垣环抱之势
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 5.6 18.1 10 15.8 17.2H8.2L5.9 10Z" />
          <circle cx="12" cy="12" r="1.6" />
          <path d="M12 3.2v1.4M12 19.4v1.4M3.2 12h1.4M19.4 12h1.4" />
        </svg>
      );

    case "qizhengkin":
      // 七政四余：双环天盘 + 四向刻度 + 中心曜点
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          {innerRing(6)}
          <path d="M12 3.2v6M12 14.8v6M3.2 12h6M14.8 12h6" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      );

    case "india":
      // 印占：方形外盘 + 内接菱形 + 两条对角线，北印菱形盘的标准骨架
      return (
        <svg {...baseSvgProps}>
          <rect x="3.6" y="3.6" width="16.8" height="16.8" rx="1.2" />
          <path d="M12 3.6 20.4 12 12 20.4 3.6 12Z" />
          <path d="M3.6 3.6 20.4 20.4M20.4 3.6 3.6 20.4" />
        </svg>
      );

    case "solararc":
      // 太阳弧：本命环外再套一层推进环，径向短箭指出「每岁一度」的偏移方向
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="5.2" />
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 6.8v-3" />
          <path d="M10.7 5.1 12 3.4 13.3 5.1" />
        </svg>
      );

    case "secondary":
      // 次限：一日一年的沙漏 + 中腰度量圆
      return (
        <svg {...baseSvgProps}>
          <path d="M6.4 4.4h11.2M6.4 19.6h11.2" />
          <path d="M6.4 4.4 17.6 19.6M17.6 4.4 6.4 19.6" />
          <circle cx="12" cy="12" r="1.6" />
        </svg>
      );

    case "profection":
      // 小限：宫位虚环 + 扇形岁主区（两半径 + 弧）
      return (
        <svg {...baseSvgProps}>
          {innerRing(8.8)}
          <path d="M12 12V3.2" />
          <path d="M12 3.2A8.8 8.8 0 0 1 19.6 7.6" />
          <path d="M12 12 19.6 7.6" />
          <circle cx="12" cy="12" r="1.6" />
        </svg>
      );

    case "solarreturn":
      // 太阳回归：地平线 + 半日轮 + 三束光 + 地平交点
      return (
        <svg {...baseSvgProps}>
          <path d="M3 16.6h18" />
          <path d="M6.4 16.6a5.6 5.6 0 0 1 11.2 0" />
          <path d="M12 6.4v2.6M7 9l1.9 1.9M17 9l-1.9 1.9" />
          <circle cx="12" cy="16.6" r="1.3" />
        </svg>
      );

    case "lunarreturn":
      // 月回归：朔望虚环 + 弦月轮廓 + 两侧望点
      return (
        <svg {...baseSvgProps}>
          {innerRing(8.8)}
          <path d="M14.6 5.4a6.6 6.6 0 1 0 0 13.2 8 8 0 0 1 0-13.2Z" />
          <circle cx="12" cy="3.2" r="0.9" />
          <circle cx="12" cy="20.8" r="0.9" />
        </svg>
      );

    case "planetaryarc":
      // 行星弧：中心本命圆 + 旋转轨道椭圆 + 弧端推进点
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="2.8" />
          <ellipse cx="12" cy="12" rx="9.2" ry="3.4" transform="rotate(-28 12 12)" />
          <circle cx="19.4" cy="7.4" r="1.3" />
        </svg>
      );

    case "zodiacalrelease":
      // 黄道释放：同一圆心落三段时间弧，弧长递减排出释放序列
      return (
        <svg {...baseSvgProps}>
          <path d="M12 3.2A8.8 8.8 0 0 1 20.8 12" />
          <path d="M12 7.6A4.4 4.4 0 0 1 16.4 12" />
          <path d="M12 3.2v17.6" strokeDasharray="1.8 2.6" />
          <circle cx="20.8" cy="12" r="1.1" />
          <circle cx="16.4" cy="12" r="1.1" />
        </svg>
      );

    case "synastry":
      // 比较盘：双圆咬合（Vesica）+ 交点小圆
      return (
        <svg {...baseSvgProps}>
          <circle cx="8.6" cy="12" r="5.6" />
          <circle cx="15.4" cy="12" r="5.6" />
          <circle cx="12" cy="12" r="1.2" />
        </svg>
      );

    case "composite":
      // 组合盘：时空中点——外环 + 对向弧 + 中轴
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M4.6 8.6A8.8 8.8 0 0 1 12 3.2" />
          <path d="M19.4 15.4A8.8 8.8 0 0 1 12 20.8" />
          <path d="M6 12h12" />
          <circle cx="12" cy="12" r="1.6" />
        </svg>
      );

    case "germany":
      // 汉堡量化 90° 盘：直角扇面 + 指针 + 两处刻度
      return (
        <svg {...baseSvgProps}>
          <path d="M4.4 20.4V3.6A16.8 16.8 0 0 1 20.4 20.4Z" />
          <path d="M4.4 20.4 14.6 10.2" />
          <circle cx="4.4" cy="20.4" r="1.5" />
          <circle cx="14.6" cy="10.2" r="1.2" />
          <path d="M4.4 12.4h2.2M12.4 20.4v-2.2" />
        </svg>
      );

    case "harmonic":
      // 泛音：基准环 + 一条完整正弦，峰谷卡在环内
      return (
        <svg {...baseSvgProps}>
          {innerRing(8.8)}
          <path d="M3.2 12c1.8-5.6 4.6-5.6 8.8 0s7 5.6 8.8 0" />
          <circle cx="12" cy="12" r="1.1" />
        </svg>
      );

    case "draconic":
      // 龙盘：双子圆 + 交点上扬弧 + 龙首圆点
      return (
        <svg {...baseSvgProps}>
          <circle cx="8.4" cy="15.4" r="2.8" />
          <circle cx="15.6" cy="15.4" r="2.8" />
          <path d="M10.8 14.4A5.6 5.6 0 0 1 12 5.6 5.6 5.6 0 0 1 13.2 14.4" />
          <circle cx="12" cy="5.6" r="1.4" />
        </svg>
      );

    case "relocation":
      // 重置盘：本命环 + 经纬虚十字 + 偏移的地点圆
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 3.2v17.6M3.2 12h17.6" strokeDasharray="1.8 2.6" />
          <circle cx="14.4" cy="9.6" r="3" />
          <circle cx="14.4" cy="9.6" r="1" />
        </svg>
      );

    case "analysis":
      // 综合分析：天平——立柱、横梁、两托盘、梁顶支点
      return (
        <svg {...baseSvgProps}>
          <path d="M12 4.4v15.8" />
          <path d="M5.8 8.2h12.4" />
          <path d="M5.8 8.2 4.4 13.4M5.8 8.2 7.2 13.4" />
          <path d="M4.4 13.4a1.6 1.6 0 0 0 3.2 0" />
          <path d="M18.2 8.2 16.8 13.4M18.2 8.2 19.6 13.4" />
          <path d="M16.8 13.4a1.6 1.6 0 0 0 3.2 0" />
          <path d="M8.6 20.2h6.8" />
          <circle cx="12" cy="4.4" r="1.4" />
        </svg>
      );

    // ══ 二 · 术数命法 ══════════════════════════════════════════
    case "shaozi":
    case "shaoshi":
      // 邵子皇极：三重圆图 + 四向切线，取先天圆图之意
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          {innerRing(5.6)}
          <circle cx="12" cy="12" r="2.4" />
          <path d="M12 3.2v2.4M12 18.4v2.4M3.2 12h2.4M18.4 12h2.4" />
        </svg>
      );

    case "tieban":
      // 铁板神数：条文册页 + 三行批注 + 末行印点
      return (
        <svg {...baseSvgProps}>
          <rect x="4.6" y="3.8" width="14.8" height="16.4" rx="1.8" />
          <path d="M7.8 8h8.4M7.8 12h8.4M7.8 16h4.6" />
          <circle cx="15.8" cy="16" r="1.1" />
        </svg>
      );

    case "fendjing":
      // 鬼谷分定经：双柱并立 + 中缝对位
      return (
        <svg {...baseSvgProps}>
          <rect x="4.6" y="3.8" width="5.6" height="16.4" rx="1" />
          <rect x="13.8" y="3.8" width="5.6" height="16.4" rx="1" />
          <path d="M10.2 12h3.6" />
          <path d="M7.4 7.4v9.2M16.6 7.4v9.2" strokeDasharray="1.8 2.6" />
        </svg>
      );

    case "beiji":
      // 北极神数：四芒极星 + 虚环，方向指正北
      return (
        <svg {...baseSvgProps}>
          {innerRing(8.8)}
          <path d="M12 3.2 13.2 10.8 20.8 12 13.2 13.2 12 20.8 10.8 13.2 3.2 12 10.8 10.8Z" />
          <circle cx="12" cy="12" r="1.4" />
        </svg>
      );

    case "nanji":
      // 南极寿星：下半弧地平 + 弧上寿星 + 弧端双点
      return (
        <svg {...baseSvgProps}>
          <path d="M3.2 11.4a8.8 8.8 0 0 0 17.6 0" />
          <path d="M12 3.6 12.8 5.8 15 6.6 12.8 7.4 12 9.6 11.2 7.4 9 6.6 11.2 5.8Z" />
          <circle cx="3.2" cy="11.4" r="1" />
          <circle cx="20.8" cy="11.4" r="1" />
        </svg>
      );

    case "chunzi":
      // 蠢子神数：一根主轴分三支，端点各落一策
      return (
        <svg {...baseSvgProps}>
          <path d="M12 20.6V9.4" />
          <path d="M12 13.4 7.6 9M12 13.4 16.4 9M12 9.4V5.4" />
          <circle cx="7.6" cy="9" r="1.2" />
          <circle cx="16.4" cy="9" r="1.2" />
          <circle cx="12" cy="5.2" r="1.2" />
        </svg>
      );

    case "canping":
      // 邵子参评：外环 + 内方 + 虚线十字
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 3.2v17.6M3.2 12h17.6" strokeDasharray="1.8 2.6" />
          <rect x="8.4" y="8.4" width="7.2" height="7.2" />
        </svg>
      );

    case "heluo":
      // 河洛理数：外环内的九宫点阵，纵横斜皆成数
      return (
        <svg {...baseSvgProps}>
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
        </svg>
      );

    case "zhengchuan":
      // 神数正传：卷轴双轴 + 经面 + 三行经文
      return (
        <svg {...baseSvgProps}>
          <path d="M4.6 5.2v13.6M19.4 5.2v13.6" />
          <rect x="6.6" y="5.2" width="10.8" height="13.6" rx="1" />
          <path d="M9 9.2h6M9 12h6M9 14.8h3.8" />
        </svg>
      );

    case "shusuan":
      // 数算：算盘框、两道横梁、三档算珠
      return (
        <svg {...baseSvgProps}>
          <rect x="3.6" y="4.4" width="16.8" height="15.2" rx="1.6" />
          <path d="M3.6 9.4h16.8M3.6 14.4h16.8" />
          <path d="M8 4.4v15.2M12 4.4v15.2M16 4.4v15.2" strokeDasharray="1.8 2.6" />
          <circle cx="8" cy="6.8" r="1" />
          <circle cx="12" cy="12" r="1" />
          <circle cx="16" cy="6.8" r="1" />
          <circle cx="12" cy="17" r="1" />
        </svg>
      );

    // ══ 三 · 三式易卜 ══════════════════════════════════════════
    case "qimen":
      // 奇门遁甲：洛书九宫 + 中宫
      return (
        <svg {...baseSvgProps}>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.6" />
          <path d="M9.2 3.4v17.2M14.8 3.4v17.2M3.4 9.2h17.2M3.4 14.8h17.2" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      );

    case "taiyi":
      // 太乙神数：天圆地方——外环套内方，中心太乙
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <rect x="5.4" y="5.4" width="13.2" height="13.2" />
          <circle cx="12" cy="12" r="1.6" />
        </svg>
      );

    case "liureng-gods":
      // 大六壬式盘：方盘 + 天盘圆 + 十字轴线
      return (
        <svg {...baseSvgProps}>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.4" />
          <circle cx="12" cy="12" r="6" />
          <path d="M12 6v12M6 12h12" />
          <circle cx="12" cy="12" r="1.4" />
        </svg>
      );

    case "jinkou":
      // 金口诀：四位天阶——屋形外框 + 三层台阶
      return (
        <svg {...baseSvgProps}>
          <path d="M12 3.4 19.2 8v12.6H4.8V8Z" />
          <path d="M4.8 11.4h14.4M4.8 15h14.4M4.8 18.2h14.4" />
          <circle cx="12" cy="7" r="1.3" />
        </svg>
      );

    case "guazhan":
      // 六爻：阳爻整画、阴爻断画，天地人三才各两画
      return (
        <svg {...baseSvgProps}>
          <path d="M4.2 4.6h15.6" />
          <path d="M4.2 7.6h6.6M13.2 7.6h6.6" />
          <path d="M4.2 10.6h15.6" />
          <path d="M4.2 13.6h6.6M13.2 13.6h6.6" />
          <path d="M4.2 16.6h15.6" />
          <path d="M4.2 19.6h15.6" />
        </svg>
      );

    case "wuzhao":
      // 五兆：龟甲六边 + 中缝 + 三道 45° 兆纹
      return (
        <svg {...baseSvgProps}>
          <path d="M12 3.2 19.2 7.2v9.6L12 20.8 4.8 16.8V7.2Z" />
          <path d="M12 3.2v17.6" />
          <path d="M12 8.6 16 10.6M12 12.6 8 10.6M12 16.4 16 15.2" />
        </svg>
      );

    case "wangji":
    case "huangji":
      // 皇极经世：元会运世四重同心环
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <circle cx="12" cy="12" r="6.4" />
          {innerRing(4)}
          <circle cx="12" cy="12" r="1.2" />
        </svg>
      );

    case "taixuan":
      // 太玄：一画、二画、三画——三方九州的画数递进
      return (
        <svg {...baseSvgProps}>
          <path d="M5.6 7.4h12.8" />
          <path d="M5.6 12h5.2M13.2 12h5.2" />
          <path d="M5.6 16.6h3.4M10.3 16.6h3.4M15 16.6h3.4" />
        </svg>
      );

    case "jingjue":
      // 荆诀：双竹简 + 上下两道编绳 + 简端记号
      return (
        <svg {...baseSvgProps}>
          <rect x="5.6" y="3.8" width="4.4" height="16.4" rx="1" />
          <rect x="14" y="3.8" width="4.4" height="16.4" rx="1" />
          <path d="M10 9h4M10 15h4" />
          <circle cx="7.8" cy="7" r="0.9" />
          <circle cx="16.2" cy="17" r="0.9" />
        </svg>
      );

    case "shenyishu":
    case "meihua":
      // 梅花易数：五瓣等距环抱 + 花心
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="6.8" r="1.9" />
          <circle cx="16.95" cy="10.39" r="1.9" />
          <circle cx="15.06" cy="16.21" r="1.9" />
          <circle cx="8.94" cy="16.21" r="1.9" />
          <circle cx="7.05" cy="10.39" r="1.9" />
          <circle cx="12" cy="12" r="1.2" />
        </svg>
      );

    case "xianqin":
      // 演禽：六合双三角（上下相叠）+ 中心禽星
      return (
        <svg {...baseSvgProps}>
          <path d="M12 3.2 19.6 16.4H4.4Z" />
          <path d="M12 20.8 4.4 7.6h15.2Z" />
          <circle cx="12" cy="12" r="1.4" />
        </svg>
      );

    case "lingqijing":
      // 灵棋经：三子成三才位，子与子之间以短弦相连，象掷棋成局
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="6.4" r="2.8" />
          <circle cx="6.4" cy="16.8" r="2.8" />
          <circle cx="17.6" cy="16.8" r="2.8" />
          <path d="M10.7 8.9 7.7 14.3M13.3 8.9l3 5.4M9.2 16.8h5.6" />
        </svg>
      );

    case "geomancy":
      // 地占：盾形外框 + 两列点阵母题
      return (
        <svg {...baseSvgProps}>
          <path d="M5 3.8h14l-2.6 9.4L12 20.4 7.6 13.2Z" />
          <circle cx="9.6" cy="7.4" r="0.9" />
          <circle cx="14.4" cy="7.4" r="0.9" />
          <circle cx="9.6" cy="11" r="0.9" />
          <circle cx="9.6" cy="14.6" r="0.9" />
          <circle cx="14.4" cy="11" r="0.9" />
        </svg>
      );

    case "tarot":
      // 塔罗：牌框 + 内缘虚框 + 星 + 牌底弧
      return (
        <svg {...baseSvgProps}>
          <rect x="5.6" y="3.2" width="12.8" height="17.6" rx="2.2" />
          <rect x="7.6" y="5.2" width="8.8" height="13.6" rx="1.2" strokeDasharray="1.8 2.6" />
          <path d="M12 7 12.9 9.9 15.8 10.8 12.9 11.7 12 14.6 11.1 11.7 8.2 10.8 11.1 9.9Z" />
          <path d="M9.6 16.8a2.6 2.6 0 0 0 4.8 0" />
        </svg>
      );

    case "fengshui":
      // 风水罗盘：三重盘面 + 天心十道 + 指南针棱
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          {innerRing(6.2)}
          <circle cx="12" cy="12" r="3.6" />
          <path d="M12 3.2v17.6M3.2 12h17.6" strokeDasharray="1.8 2.6" />
          <path d="M12 8.2 13.4 12 12 15.8 10.6 12Z" />
        </svg>
      );

    case "xiaoliuren":
      // 小六壬：掌中六宫——两纵一横的指节格 + 起课点
      return (
        <svg {...baseSvgProps}>
          <rect x="4" y="4" width="16" height="16" rx="2.4" />
          <path d="M9.3 4v16M14.7 4v16M4 12h16" />
          <circle cx="6.7" cy="8" r="1.1" />
          <circle cx="12" cy="16" r="1.1" />
        </svg>
      );

    case "sanshi":
      // 三式：三宫等距环抱，同源一线
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="6.6" r="2.4" />
          <circle cx="6.9" cy="17" r="2.4" />
          <circle cx="17.1" cy="17" r="2.4" />
          <path d="M10.8 8.2 8.4 14.9M13.2 8.2l2.4 6.7M9.3 17h5.4" />
        </svg>
      );

    case "cetian-yiyu":
      // 策天飞星：一笔五芒（飞星轨迹）+ 星心
      return (
        <svg {...baseSvgProps}>
          <path d="M12 3.4 17.05 18.96 3.82 9.34 20.18 9.34 6.95 18.96Z" />
          <circle cx="12" cy="12" r="1.3" />
        </svg>
      );

    case "yizhangjing":
      // 一掌经：掌形——四指并拢 + 拇指外张 + 掌纹
      return (
        <svg {...baseSvgProps}>
          <rect x="7" y="7.6" width="10.4" height="12.4" rx="3.2" />
          <path d="M9.8 7.6v4.2M12 7.6v4.8M14.2 7.6v4.2" />
          <path d="M7 12.4 4.8 10.6a1.6 1.6 0 0 1 2-2.4l1.4 1.2" />
          <path d="M10.4 16.6h3.6" />
        </svg>
      );

    case "suzhan":
      // 宿盘：二十八宿分四象——外环 + 八向刻度 + 四象位点
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          {ringTicks}
          <circle cx="12" cy="6.4" r="1" />
          <circle cx="17.6" cy="12" r="1" />
          <circle cx="12" cy="17.6" r="1" />
          <circle cx="6.4" cy="12" r="1" />
        </svg>
      );

    case "zeri":
      // 择日：历框 + 干支刻度 + 落定的勾选
      return (
        <svg {...baseSvgProps}>
          <rect x="3.6" y="5" width="16.8" height="15.4" rx="2" />
          <path d="M8 3.2v4M16 3.2v4M3.6 9.6h16.8" />
          <path d="m7.8 14.6 2.6 2.6 5.8-5.8" />
        </svg>
      );

    case "guice":
      // 皇极轨策：双轨 + 四道枕木，一次推步
      return (
        <svg {...baseSvgProps}>
          <path d="M3.4 8h17.2M3.4 16h17.2" />
          <path d="M6.4 8v8M10.4 8v8M14.4 8v8M18.4 8v8" />
          <circle cx="12" cy="12" r="1.2" />
        </svg>
      );

    case "feigong":
      // 飞宫小奇门：九宫格 + 45° 飞线
      return (
        <svg {...baseSvgProps}>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.6" />
          <path d="M9.2 3.4v17.2M14.8 3.4v17.2M3.4 9.2h17.2M3.4 14.8h17.2" />
          <path d="M6.2 17.8 17.8 6.2" />
        </svg>
      );

    case "tongshefa":
      // 统摄法：外环内环 + 贯通上下的摄线
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          {innerRing(5.4)}
          <path d="M12 15.6V5.6" />
          <path d="M9.8 7.8 12 5.6l2.2 2.2" />
        </svg>
      );

    case "xiaochengtu":
      // 小成图：四四十六宫
      return (
        <svg {...baseSvgProps}>
          <rect x="3.4" y="3.4" width="17.2" height="17.2" rx="1.6" />
          <path d="M7.7 3.4v17.2M12 3.4v17.2M16.3 3.4v17.2" />
          <path d="M3.4 7.7h17.2M3.4 12h17.2M3.4 16.3h17.2" />
        </svg>
      );

    // ══ 四 · 时空历象 ══════════════════════════════════════════
    case "chart3d":
      // 三维天球：球缘 + 两条轨道椭圆 + 球心
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <ellipse cx="12" cy="12" rx="8.8" ry="3.4" transform="rotate(-26 12 12)" />
          <path d="M12 3.2a8.8 8.8 0 0 0 0 17.6" strokeDasharray="1.8 2.6" />
          <circle cx="12" cy="12" r="1.4" />
        </svg>
      );

    case "planetarium":
      // 天象仪：穹顶 + 地平虚椭圆 + 三垣星点
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <ellipse cx="12" cy="14.6" rx="8" ry="3.4" strokeDasharray="1.8 2.6" />
          <circle cx="12" cy="7.4" r="1.2" />
          <circle cx="8.4" cy="10.4" r="0.9" />
          <circle cx="15.6" cy="10.4" r="0.9" />
          <path d="M8.4 10.4 12 7.4 15.6 10.4" />
        </svg>
      );

    case "nongli":
      // 农历：日轮 + 弦月 + 四方光芒，日月同辉
      return (
        <svg {...baseSvgProps}>
          <circle cx="11" cy="12" r="5.4" />
          <path d="M13.4 7.4a5.4 5.4 0 0 1 0 9.2" />
          <path d="M11 3.2v2.2M11 18.6v2.2M3.2 12h2.2M18.6 12h2.2M5.6 6.6l1.6 1.6M15 15.8l1.6 1.6" />
        </svg>
      );

    case "calendar":
      // 黄历：历框 + 装订线 + 干支三栏 + 当值日圆
      return (
        <svg {...baseSvgProps}>
          <rect x="3.6" y="5" width="16.8" height="15.4" rx="2" />
          <path d="M8 3.2v4M16 3.2v4M3.6 9.6h16.8" />
          <path d="M7.6 13.2h2.2M11 13.2h2.2M14.4 13.2h2.2" />
          <circle cx="12" cy="17.2" r="1.3" />
        </svg>
      );

    case "fenzhi":
      // 二分二至：外环 + 十字 + 四向节令箭标 + 中宫
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M12 3.2v17.6M3.2 12h17.6" />
          <path d="M12 2.6 13.4 5.4H10.6Z" />
          <path d="M12 21.4 13.4 18.6H10.6Z" />
          <path d="M2.6 12 5.4 10.6v2.8Z" />
          <path d="M21.4 12 18.6 10.6v2.8Z" />
          <circle cx="12" cy="12" r="2.2" />
        </svg>
      );

    case "archives":
      // 案卷库：典籍屋架 + 楹门 + 堂上印点，与「按案卷归档」同构
      return (
        <svg {...baseSvgProps}>
          <path d="M4 20.6V10l8-6.4 8 6.4v10.6Z" />
          <path d="M9.2 20.6v-5.8h5.6v5.8" />
          <circle cx="12" cy="9.6" r="1.4" />
        </svg>
      );

    case "ai-intelligence":
      // 天机智鉴：四芒灵核 + 中心曜点，与导航层 ai 图标同源
      return (
        <svg {...baseSvgProps}>
          <path d="M12 3.2 13.6 10.4 20.8 12 13.6 13.6 12 20.8 10.4 13.6 3.2 12 10.4 10.4Z" />
          <circle cx="12" cy="12" r="1.5" />
          <path d="M12 3.2v1.8M12 19v1.8M3.2 12h1.8M19 12h1.8" />
        </svg>
      );

    // ══ 五 · 辅助条目 ══════════════════════════════════════════
    case "auxiliary-gong12":
      // 十二串宫：四列三行的十二宫格
      return (
        <svg {...baseSvgProps}>
          <rect x="3.4" y="4.6" width="17.2" height="14.8" rx="1.6" />
          <path d="M7.7 4.6v14.8M12 4.6v14.8M16.3 4.6v14.8" />
          <path d="M3.4 9.6h17.2M3.4 14.4h17.2" />
        </svg>
      );

    case "auxiliary-guasym":
      // 八卦类象：环中三爻，上爻与下爻完整、中爻断开
      return (
        <svg {...baseSvgProps}>
          <circle cx="12" cy="12" r="8.8" />
          <path d="M7.4 8.8h9.2M7.4 12h3.4M13.2 12h3.4M7.4 15.2h9.2" />
        </svg>
      );

    case "auxiliary-pithy":
      // 八字规则：三条规则行 + 末行校验勾
      return (
        <svg {...baseSvgProps}>
          <path d="M4.4 6.8h15.2M4.4 12h15.2" />
          <path d="M4.4 17.2h8.4" />
          <path d="M15.4 16.8 17.4 18.8 20.6 15" />
        </svg>
      );

    default:
      // 兜底：八角玄机星印（两枚正方形相叠），任何未收录的 kind 都落到这里
      return (
        <svg {...baseSvgProps}>
          <rect x="4.9" y="4.9" width="14.2" height="14.2" />
          <path d="M12 3.2 20.8 12 12 20.8 3.2 12Z" />
          <circle cx="12" cy="12" r="1.5" />
        </svg>
      );
  }
}
