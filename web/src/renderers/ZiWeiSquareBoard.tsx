import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React, { useState, useMemo, useEffect } from "react";
import {
  DI_ZI,
  SI_HUA_MAP,
  SI_HUA_NAMES,
  getPalaceCenterPct,
  type ZiWeiHouseData,
  type ZiWeiSquareBoardProps,
} from "./ziwei/ziweiConstants";
import { ZiWeiGridMatrix } from "./ziwei/ZiWeiGridMatrix";
import { ZiWeiMobileCards } from "./ziwei/ZiWeiMobileCards";
import { ZiWeiSideDock } from "./ziwei/ZiWeiSideDock";

export * from "./ziwei/ziweiConstants";

export const ZiWeiSquareBoard: React.FC<ZiWeiSquareBoardProps> = ({
  chartData,
  compactMode = false,
}) => {
  // 归一化 houses 数据结构 (防御性兼容器驼峰与蛇形序列化，保障主辅煞杂神煞 100% 显现)
  const normalizedHouses = useMemo<ZiWeiHouseData[]>(() => {
    const list = Array.isArray(chartData.houses) ? chartData.houses : [];
    return list.map((raw: any) => ({
      name: raw.name,
      ganzi: raw.ganzi,
      phase: raw.phase,
      isLife: Boolean(raw.isLife ?? raw.is_life),
      isBody: Boolean(raw.isBody ?? raw.is_body),
      direction: raw.direction,
      smallDirection: raw.smallDirection ?? raw.small_direction ?? [],
      starsMain: raw.starsMain ?? raw.stars_main ?? [],
      starsAssist: raw.starsAssist ?? raw.stars_assist ?? [],
      starsEvil: raw.starsEvil ?? raw.stars_evil ?? [],
      starsSmall: raw.starsSmall ?? raw.stars_small ?? [],
      starsOthersGood: raw.starsOthersGood ?? raw.stars_others_good ?? [],
      starsOthersBad: raw.starsOthersBad ?? raw.stars_others_bad ?? [],
    }));
  }, [chartData.houses]);

  // 选中的地支宫位索引 (0..11)
  const [selectedZi, setSelectedZi] = useState<number>(() => {
    const lifeIdx = normalizedHouses.findIndex((h) => h.isLife);
    if (lifeIdx >= 0) {
      const ziChar = normalizedHouses[lifeIdx].ganzi?.slice(-1);
      const zIdx = DI_ZI.indexOf(ziChar);
      return zIdx >= 0 ? zIdx : 0;
    }
    return 0;
  });

  // 选中的十年大限索引 (0..11)
  const [selectedLimitIdx, setSelectedLimitIdx] = useState<number | null>(null);

  // 移动端视图切换：方阵模式 (grid) vs 十二宫卡片流 (cards)
  const [mobileView, setMobileView] = useState<"grid" | "cards">("grid");

  // 当命盘数据更新时，自动同步聚焦到新命盘的命宫地支
  useEffect(() => {
    if (normalizedHouses.length > 0) {
      const lifeIdx = normalizedHouses.findIndex((h) => h.isLife);
      if (lifeIdx >= 0) {
        const ziChar = normalizedHouses[lifeIdx].ganzi?.slice(-1);
        const zIdx = DI_ZI.indexOf(ziChar);
        if (zIdx >= 0) {
          setSelectedZi(zIdx);
          return;
        }
      }
    }
  }, [normalizedHouses]);

  // 将 houses 数组映射为以地支 (0..11) 为索引的 Map
  const houseByZi = useMemo(() => {
    const map = new Map<number, ZiWeiHouseData>();
    for (let i = 0; i < normalizedHouses.length; i++) {
      const h = normalizedHouses[i];
      const ziChar = h.ganzi?.slice(-1);
      const zIdx = DI_ZI.indexOf(ziChar);
      if (zIdx >= 0) {
        map.set(zIdx, h);
      } else {
        map.set(i % 12, h);
      }
    }
    return map;
  }, [normalizedHouses]);

  // 获取生年天干（用于推导生年四化）
  const birthYearGan = useMemo(() => {
    if (chartData.yearGan) return chartData.yearGan;
    if (typeof chartData.nongli === "string" && chartData.nongli.length > 0) {
      return chartData.nongli.charAt(0);
    }
    if (typeof chartData.nongli === "object" && chartData.nongli?.year) {
      return String(chartData.nongli.year).charAt(0);
    }
    if (typeof chartData.fourPillars === "string" && chartData.fourPillars.length > 0) {
      return chartData.fourPillars.charAt(0);
    }
    if (typeof chartData.fourPillars === "object" && chartData.fourPillars?.year) {
      return String(chartData.fourPillars.year).charAt(0);
    }
    // 默认从命宫或第一宫推测
    return "甲";
  }, [chartData]);

  // 生年四化曜表
  const birthSiHua = useMemo(() => {
    return SI_HUA_MAP[birthYearGan] || SI_HUA_MAP["甲"];
  }, [birthYearGan]);

  // 三方四正计算（基于当前选中的宫位地支）
  const sangheDuiGong = useMemo(() => {
    const dui = (selectedZi + 6) % 12; // 对宫 (相冲)
    const san1 = (selectedZi + 4) % 12; // 三合方1
    const san2 = (selectedZi + 8) % 12; // 三合方2
    return { dui, san1, san2 };
  }, [selectedZi]);

  // 当前选中宫位数据
  const currentHouse = houseByZi.get(selectedZi);

  // 计算行运大限列表
  const limitsList = useMemo(() => {
    return normalizedHouses
      .map((h, idx) => {
        const ziChar = h.ganzi?.slice(-1);
        const zIdx = DI_ZI.indexOf(ziChar);
        return {
          originalIndex: idx,
          ziIndex: zIdx >= 0 ? zIdx : idx,
          name: h.name,
          ganzi: h.ganzi,
          direction: h.direction,
        };
      })
      .filter((item) => Array.isArray(item.direction))
      .sort((a, b) => (a.direction?.[0] || 0) - (b.direction?.[0] || 0));
  }, [normalizedHouses]);

  // 包装具备规范化 houses 的 chartData 引用
  const normalizedChartData = useMemo(() => ({
    ...chartData,
    houses: normalizedHouses,
  }), [chartData, normalizedHouses]);

  // 计算特定星曜的四化标记（生年四化 + 宫干自化）
  const getStarHuaBadges = (starName: string, houseGanzi: string) => {
    const badges: { type: string; isSelf?: boolean }[] = [];

    // 1. 生年四化
    const sidx = birthSiHua.indexOf(starName);
    if (sidx >= 0) {
      badges.push({ type: SI_HUA_NAMES[sidx], isSelf: false });
    }

    // 2. 本宫宫干自化 (向心/离心)
    const houseGan = houseGanzi?.charAt(0);
    if (houseGan && SI_HUA_MAP[houseGan]) {
      const selfHuaStars = SI_HUA_MAP[houseGan];
      const hidx = selfHuaStars.indexOf(starName);
      if (hidx >= 0) {
        badges.push({ type: SI_HUA_NAMES[hidx], isSelf: true });
      }
    }

    return badges;
  };

  // 连线坐标：从 selectedZi 到 对宫和三方
  const centerPos = getPalaceCenterPct(selectedZi);
  const duiPos = getPalaceCenterPct(sangheDuiGong.dui);
  const san1Pos = getPalaceCenterPct(sangheDuiGong.san1);
  const san2Pos = getPalaceCenterPct(sangheDuiGong.san2);

  return (
    <div
      className={`ziwei-master-container ${compactMode ? "compact-layout" : ""}`}
    >
      {/* 顶部控制与指示栏 */}
      <div className="ziwei-top-control-bar">
        <div className="ziwei-branding">
          <span className="ziwei-pill-badge">紫微斗数 · 十二宫全景方阵</span>
          <span className="ziwei-meta-tag">
            {chartData.wuxingJuText || "五行局"}
          </span>
          <span className="ziwei-meta-tag">
            命主 {chartData.lifeMaster || "-"}
          </span>
          <span className="ziwei-meta-tag">
            身主 {chartData.bodyMaster || "-"}
          </span>
        </div>

        {/* 窄屏视图切换 */}
        <RadioGroup liquidTabs className="ziwei-view-toggle" aria-label="紫微移动视图" value={mobileView} onValueChange={(value) => setMobileView(value as "grid" | "cards")}>
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="grid"
            className={`view-pill ${mobileView === "grid" ? "active" : ""}`}
          >
            ✦ 方阵全盘
          </RadioGroupItem>
          <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} value="cards"
            className={`view-pill ${mobileView === "cards" ? "active" : ""}`}
          >
            ☰ 十二宫速览
          </RadioGroupItem>
        </RadioGroup>
      </div>

      {/* 主工作区：左侧/中宫方阵 + 右侧大限与信息透镜 */}
      <div className="ziwei-board-content-grid">
        <ZiWeiGridMatrix
          chartData={normalizedChartData}
          houseByZi={houseByZi}
          selectedZi={selectedZi}
          onSelectZi={setSelectedZi}
          selectedLimitIdx={selectedLimitIdx}
          sangheDuiGong={sangheDuiGong}
          centerPos={centerPos}
          duiPos={duiPos}
          san1Pos={san1Pos}
          san2Pos={san2Pos}
          birthYearGan={birthYearGan}
          getStarHuaBadges={getStarHuaBadges}
          currentHouse={currentHouse}
          mobileHidden={mobileView === "cards"}
        />

        <ZiWeiMobileCards
          chartData={normalizedChartData}
          selectedZi={selectedZi}
          onSelectZi={setSelectedZi}
          mobileView={mobileView}
        />

        <ZiWeiSideDock
          chartData={normalizedChartData}
          currentHouse={currentHouse}
          houseByZi={houseByZi}
          limitsList={limitsList}
          selectedLimitIdx={selectedLimitIdx}
          onSelectLimit={(limitIdx, ziIdx) => {
            setSelectedLimitIdx(limitIdx);
            setSelectedZi(ziIdx);
          }}
          onResetLimit={() => setSelectedLimitIdx(null)}
          sangheDuiGong={sangheDuiGong}
          onSelectZi={setSelectedZi}
          getStarHuaBadges={getStarHuaBadges}
        />
      </div>
    </div>
  );
};
