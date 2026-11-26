import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import React from "react";
import {
  type LuckSelection,
  type LuckItem,
  buildDaxianItems,
  birthYearOf,
  buildLiunianItems,
  buildXiaoxianItems,
  buildLiuyueItems,
  buildLiuriItems,
  buildLiushiItems,
  childLimits,
  luckSelectDaxian,
  luckSelectLiunian,
  luckSelectLiuyue,
  luckSelectLiuri,
  luckSelectLiushi,
  houseName,
  houseIdxByBranch,
  getLayerSihua,
  getFlowStars,
  getFlowJiangSui,
  collectSanhePalaces,
  LUNAR_MONTHS,
  emptyLuckSel,
} from "./ziweiLuck";
import { SI_HUA_COLORS } from "./ziweiConstants";
import { zhongxianOf } from "../../ai/original/eastern/ziweiVerbatim/ziweiCore";


export interface ZiWeiLuckPanelProps {
  chart: any;
  value: LuckSelection;
  onChange: (next: LuckSelection) => void;
  onHighlightHouse?: (houseIndex: number) => void;
  highlightedHouse?: number | null;
  /**
   * 流派叠层开关（`readZiWeiExtraOptions` 的产物）：
   * - `childLimit` 开才显示童限轴（参考端 `ZiWeiInput.js:924` 同款勾选）；
   * - `zhongxian` 开才在所选大限下画四段中限（沈氏三限，各 2.5 年）。
   */
  overlayExtras?: Record<string, unknown>;
}

export const ZiWeiLuckPanel: React.FC<ZiWeiLuckPanelProps> = ({
  chart,
  value,
  onChange,
  onHighlightHouse,
  highlightedHouse,
  overlayExtras,
}) => {
  const sel = value || emptyLuckSel();

  const daxianItems = buildDaxianItems(chart);
  const currentDaxian = sel.daxian || daxianItems[0] || null;
  const liunianItems = buildLiunianItems(chart, currentDaxian);
  const xiaoxianItems = buildXiaoxianItems(chart, currentDaxian);
  const currentLiunian = sel.liunian;
  const currentYear = currentLiunian?.year ?? (currentDaxian?.start != null ? birthYearOf(chart) + currentDaxian.start - 1 : new Date().getFullYear());
  const liuyueItems = buildLiuyueItems(chart, currentYear);
  const currentLiuyue = sel.liuyue;
  const liuriItems = buildLiuriItems(chart, currentYear, currentLiuyue);
  const currentLiuri = sel.liuri;
  const liushiItems = buildLiushiItems(chart, currentLiuri);
  const childLimitList = overlayExtras?.childLimit === true ? childLimits(chart) : [];
  // 沈氏三限：所选大限细分四段中限（宫位沿该大限宫，与 ziweiCore.zhongxianOf 同源）。
  const zhongxianList =
    overlayExtras?.zhongxian === true && currentDaxian
      ? zhongxianOf(currentDaxian.start, currentDaxian.mingIndex) || []
      : [];

  const handlePickDaxian = (item: LuckItem) => {
    onChange(luckSelectDaxian(chart, item, sel));
  };

  const handlePickLiunian = (item: LuckItem) => {
    onChange(luckSelectLiunian(chart, item, sel));
  };

  const handlePickLiuyue = (item: LuckItem) => {
    onChange(luckSelectLiuyue(chart, item, sel));
  };

  const handlePickLiuri = (item: LuckItem) => {
    onChange(luckSelectLiuri(chart, item, sel));
  };

  const handlePickLiushi = (item: LuckItem) => {
    onChange(luckSelectLiushi(chart, item, sel));
  };

  const handleReset = () => {
    onChange(emptyLuckSel());
  };

  // 渲染单一层级的运限卡片
  const renderLayerCard = (layer: LuckItem) => {
    if (!layer) return null;
    const mingIdx = layer.mingIndex;
    const oppIdx = (mingIdx + 6) % 12;
    const sihua = getLayerSihua(chart, layer.gan) || [];
    const flowStars = getFlowStars(layer.gan, layer.zhi) || [];
    const sanhe = collectSanhePalaces(chart, mingIdx);
    const jiangSui = layer.level === "liunian" ? getFlowJiangSui(layer.zhi) : [];

    let levelName = "大限";
    let subDesc = "";
    if (layer.level === "daxian") {
      levelName = "大限十年";
      subDesc = `${layer.start}~${layer.end}岁`;
    } else if (layer.level === "liunian") {
      levelName = "流年";
      subDesc = `${layer.year}年 · ${layer.age}虚岁`;
    } else if (layer.level === "liuyue") {
      levelName = "流月";
      subDesc = LUNAR_MONTHS[(layer.month || 1) - 1] || "";
    } else if (layer.level === "liuri") {
      levelName = "流日";
      subDesc = `${layer.day}日`;
    } else if (layer.level === "liushi") {
      levelName = "流时";
      subDesc = `${layer.top}`;
    }

    return (
      <div className={`horosa-ziwei-luck-card cat-${layer.level}`} key={layer.id}>
        <div className="horosa-ziwei-luck-card-head">
          <span className="horosa-ziwei-luck-badge">{levelName}</span>
          <strong className="horosa-ziwei-luck-ganzi">{layer.ganzi}</strong>
          {subDesc && <span className="horosa-ziwei-luck-sub-tag">{subDesc}</span>}
          <span className="horosa-ziwei-luck-pal-inline">
            命【{houseName(chart, mingIdx, true)}】· 对【{houseName(chart, oppIdx, true)}】
          </span>
        </div>

        {/* 四化落宫 */}
        {sihua.length > 0 && (
          <div className="horosa-ziwei-luck-sihua">
            {sihua.map((h) => (
              <span
                key={h.star}
                className="hua-chip"
                style={{
                  backgroundColor: SI_HUA_COLORS[h.hua]?.bg,
                  color: SI_HUA_COLORS[h.hua]?.text,
                }}
              >
                <b>{h.hua}</b>
                <span className="hua-star">{h.star}</span>
                <i className="hua-palace">{houseName(chart, h.houseIndex, true)}</i>
              </span>
            ))}
          </div>
        )}

        {/* 流曜落宫 */}
        {flowStars.length > 0 && (
          <div className="horosa-ziwei-luck-flow">
            <span className="flow-label">流曜：</span>
            {flowStars.map((s, idx) => (
              <span key={idx} className="flow-chip">
                {s.name}
                <i>{houseName(chart, houseIdxByBranch(chart, s.zhi), true)}</i>
              </span>
            ))}
          </div>
        )}

        {/* 流年神煞 (将前十二神/岁前十二神) */}
        {jiangSui.length > 0 && (
          <div className="horosa-ziwei-luck-jiangsui">
            <div className="jiangsui-group">
              <span className="jiangsui-label">将前：</span>
              {jiangSui
                .filter((x) => x.group === "jiang")
                .map((x, idx) => (
                  <span key={idx} className="jiangsui-tag">
                    {x.name.replace(/^流/, "")}({x.zhi})
                  </span>
                ))}
            </div>
            <div className="jiangsui-group">
              <span className="jiangsui-label">岁前：</span>
              {jiangSui
                .filter((x) => x.group === "sui")
                .map((x, idx) => (
                  <span key={idx} className="jiangsui-tag">
                    {x.name.replace(/^流/, "")}({x.zhi})
                  </span>
                ))}
            </div>
          </div>
        )}

        {/* 运限三合 (运财帛 + 运官禄) */}
        {sanhe.length === 2 && (
          <div className="horosa-ziwei-luck-sanhe">
            <div className="sanhe-title">运限三合照会</div>
            <div className="sanhe-grid">
              {sanhe.map((p, idx) => (
                <div key={idx} className={`sanhe-box ${idx === 0 ? "caibo" : "guanlu"}`}>
                  <div className="sanhe-head">
                    <span className="role">{p.runName}</span>
                    <strong className="palace">
                      {p.palaceName}
                      {p.ganZhi ? `(${p.ganZhi})` : ""}
                    </strong>
                  </div>
                  <div className="sanhe-stars">
                    {p.stars.length > 0 ? (
                      p.stars.slice(0, 6).join("、")
                    ) : (
                      <span className="empty-stars">(无主辅曜)</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    );
  };

  const hasAnyLuckActive = Boolean(
    sel.daxian || sel.liunian || sel.liuyue || sel.liuri || sel.liushi
  );
  const selectedPath = ([
    ["大限", sel.daxian], ["流年", sel.liunian], ["流月", sel.liuyue],
    ["流日", sel.liuri], ["流时", sel.liushi],
  ] as Array<[string, LuckItem | null]>).filter(([, item]) => item)
    .map(([label, item]) => `${label} ${item!.top} ${item!.sub}`);

  return (
    <div className="horosa-ziwei-luck-container">
      {/* 顶部控制横条 */}
      <div className="horosa-ziwei-luck-header">
        <div className="luck-header-title">
          <span>✦ 行运推演 (大限 · 流年 · 流月 · 流日 · 流时)</span>
        </div>
        {hasAnyLuckActive && (
          <ShadcnButton unstyled type="button" className="luck-reset-btn" onClick={handleReset}>
            ↺ 复位本命盘
          </ShadcnButton>
        )}
      </div>
      <p className="horosa-ziwei-luck-path" role="status" aria-label="当前运限路径">
        当前：{selectedPath.length ? selectedPath.join(" › ") : "本命盘（未选择运限）"}
      </p>
      <p className="horosa-ziwei-luck-scroll-hint">左右滑动查看各级运限</p>

      {/* 轴线 1：大限十年 */}
      <div className="horosa-ziwei-luck-axis-row">
        <div className="horosa-ziwei-luck-axis-label">大限</div>
        <RadioGroup<string | null> className="horosa-ziwei-luck-axis flex" aria-label="大限" value={sel.daxian?.id ?? null}
          onValueChange={id => { const item = daxianItems.find(entry => entry.id === id); if (item) handlePickDaxian(item); }}>
          {daxianItems.map((item) => (
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              key={item.id}
              value={item.id}
              className={`horosa-ziwei-luck-chip ${
                sel.daxian?.id === item.id ? "is-selected" : ""
              }`}
              onClick={() => { if (sel.daxian?.id === item.id) handlePickDaxian(item); }}
            >
              <span className="chip-top">{item.top}</span>
              <span className="chip-sub">{item.sub}</span>
            </RadioGroupItem>
          ))}
        </RadioGroup>
      </div>

      {/* 轴线 1.5：沈氏三限（大限内四分，各 2.5 年；宫位沿本大限宫） */}
      {zhongxianList.length > 0 && (
        <div className="horosa-ziwei-luck-axis-row zhongxian-row">
          <div className="horosa-ziwei-luck-axis-label">中限</div>
          <div className="horosa-ziwei-luck-axis">
            {zhongxianList.map((z) => (
              <ShadcnButton key={`zx-${z.index}`} variant="ghost" className={`horosa-ziwei-luck-chip is-zhongxian ${
                  highlightedHouse === z.houseIndex ? "is-selected" : ""
                }`} aria-current={highlightedHouse === z.houseIndex ? "true" : undefined} onClick={() => onHighlightHouse?.(z.houseIndex)} type="button">
                <span className="chip-top">中限{z.index + 1}</span>
                <span className="chip-sub">
                  {z.startAge}~{z.endAge}岁
                </span>
              </ShadcnButton>
            ))}
          </div>
        </div>
      )}

      {/* 轴线 2：童限 (若盘局有童限) */}
      {childLimitList.length > 0 && (
        <div className="horosa-ziwei-luck-axis-row child-limit-row">
          <div className="horosa-ziwei-luck-axis-label">童限</div>
          <div className="horosa-ziwei-luck-axis">
            {childLimitList.map((item) => (
              <ShadcnButton unstyled
                type="button"
                key={item.id}
                className={`horosa-ziwei-luck-chip is-child ${
                  highlightedHouse === item.houseIndex ? "is-selected" : ""
                }`}
                aria-current={highlightedHouse === item.houseIndex ? "true" : undefined}
                onClick={() => onHighlightHouse?.(item.houseIndex)}
              >
                <span className="chip-top">{item.top}</span>
                <span className="chip-sub">{item.sub}</span>
              </ShadcnButton>
            ))}
          </div>
        </div>
      )}

      {/* 轴线 3：流年小限 (合并展示：上行年份干支，下行小限岁数) */}
      {liunianItems.length > 0 && (
        <div className="horosa-ziwei-luck-axis-row">
          <div className="horosa-ziwei-luck-axis-label">流年</div>
          <RadioGroup<string | null> className="horosa-ziwei-luck-axis flex" aria-label="流年" value={sel.liunian?.id ?? null}
            onValueChange={id => { const item = liunianItems.find(entry => entry.id === id); if (item) handlePickLiunian(item); }}>
            {liunianItems.map((item) => {
              const matchingXiao = xiaoxianItems.find((x) => x.age === item.age);
              const subText = matchingXiao
                ? `${matchingXiao.ganzi} ${matchingXiao.age}岁`
                : `${item.age}岁`;
              return (
                <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                  key={item.id}
                  value={item.id}
                  className={`horosa-ziwei-luck-chip ${
                    sel.liunian?.id === item.id ? "is-selected" : ""
                  }`}
                  onClick={() => { if (sel.liunian?.id === item.id) handlePickLiunian(item); }}
                >
                  <span className="chip-top">
                    {item.top} {item.ganzi}
                  </span>
                  <span className="chip-sub">{subText}</span>
                </RadioGroupItem>
              );
            })}
          </RadioGroup>
        </div>
      )}

      {/* 轴线 4：流月 */}
      {liuyueItems.length > 0 && (
        <div className="horosa-ziwei-luck-axis-row">
          <div className="horosa-ziwei-luck-axis-label">流月</div>
          <RadioGroup<string | null> className="horosa-ziwei-luck-axis flex" aria-label="流月" value={sel.liuyue?.id ?? null}
            onValueChange={id => { const item = liuyueItems.find(entry => entry.id === id); if (item) handlePickLiuyue(item); }}>
            {liuyueItems.map((item) => (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                key={item.id}
                value={item.id}
                className={`horosa-ziwei-luck-chip ${
                  sel.liuyue?.id === item.id ? "is-selected" : ""
                }`}
                onClick={() => { if (sel.liuyue?.id === item.id) handlePickLiuyue(item); }}
              >
                <span className="chip-top">{item.top}</span>
                <span className="chip-sub">{item.sub}</span>
              </RadioGroupItem>
            ))}
          </RadioGroup>
        </div>
      )}

      {/* 轴线 5：流日 */}
      {liuriItems.length > 0 && (
        <div className="horosa-ziwei-luck-axis-row">
          <div className="horosa-ziwei-luck-axis-label">流日</div>
          <RadioGroup<string | null> className="horosa-ziwei-luck-axis flex" aria-label="流日" value={sel.liuri?.id ?? null}
            onValueChange={id => { const item = liuriItems.find(entry => entry.id === id); if (item) handlePickLiuri(item); }}>
            {liuriItems.map((item) => (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                key={item.id}
                value={item.id}
                className={`horosa-ziwei-luck-chip ${
                  sel.liuri?.id === item.id ? "is-selected" : ""
                }`}
                onClick={() => { if (sel.liuri?.id === item.id) handlePickLiuri(item); }}
              >
                <span className="chip-top">{item.top}</span>
                <span className="chip-sub">{item.sub}</span>
              </RadioGroupItem>
            ))}
          </RadioGroup>
        </div>
      )}

      {/* 轴线 6：流时 */}
      {liushiItems.length > 0 && (
        <div className="horosa-ziwei-luck-axis-row">
          <div className="horosa-ziwei-luck-axis-label">流时</div>
          <RadioGroup<string | null> className="horosa-ziwei-luck-axis flex" aria-label="流时" value={sel.liushi?.id ?? null}
            onValueChange={id => { const item = liushiItems.find(entry => entry.id === id); if (item) handlePickLiushi(item); }}>
            {liushiItems.map((item) => (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
                key={item.id}
                value={item.id}
                className={`horosa-ziwei-luck-chip ${
                  sel.liushi?.id === item.id ? "is-selected" : ""
                }`}
                onClick={() => { if (sel.liushi?.id === item.id) handlePickLiushi(item); }}
              >
                <span className="chip-top">{item.top}</span>
                <span className="chip-sub">{item.sub}</span>
              </RadioGroupItem>
            ))}
          </RadioGroup>
        </div>
      )}

      {/* 详细卡片列表：自深至浅展示当前激活的各层运限 */}
      <div className="horosa-ziwei-luck-cards-stack">
        {sel.liushi && renderLayerCard(sel.liushi)}
        {sel.liuri && renderLayerCard(sel.liuri)}
        {sel.liuyue && renderLayerCard(sel.liuyue)}
        {sel.liunian && renderLayerCard(sel.liunian)}
        {sel.daxian && renderLayerCard(sel.daxian)}
        {!hasAnyLuckActive && daxianItems.length > 0 && (
          <div className="horosa-luck-empty-guide">
            <span>点击上方大限、流年、流月轴线，实时联动中间盘面飞星与四化。</span>
          </div>
        )}
      </div>
    </div>
  );
};
