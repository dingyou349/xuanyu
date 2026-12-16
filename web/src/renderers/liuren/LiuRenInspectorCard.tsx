import { useMemo } from "react";
import { Compass } from "lucide-react";
import { Button as ShadcnButton } from "@/components/ui/button";
import { StudioInspectorCard } from "../../components/workbench/StudioInspectorCard";
import type { buildLiurenWorkbenchPan } from "../../platform/liureng/workbench";
import { buildLiuRengHouseTipObj } from "../../platform/liureng/LRShenJiangDoc.js";
import { buildXiangContext } from "../../platform/liureng/LRXiangDoc.js";
import { zhangShengKeyShort } from "../../platform/liureng/LRZhangSheng.js";
import { requestQuickAsk } from "../../ai/quickAskBridge";
import {
  plainWangShuaiHint,
  TIAN_JIANG_BY_NAME,
} from "./liurenPlainCopy";
import type { LiurenDunItem, LiurenKongZhenJiaItem } from "./liurenTypes";

type Course = ReturnType<typeof buildLiurenWorkbenchPan>;

export interface LiuRenInspectorCardProps {
  course: Course;
  selectedBranch: string;
  viewMode: "plain" | "pro";
  onClose: () => void;
  onJumpToXiang: () => void;
}

function cleanMarkdown(text: string): string {
  return String(text || "").replace(/\*\*/g, "").trim();
}

export function LiuRenInspectorCard({
  course,
  selectedBranch,
  viewMode,
  onClose,
  onJumpToXiang,
}: LiuRenInspectorCardProps) {
  const { layout, meta, panels } = course;

  const info = useMemo(() => {
    if (!selectedBranch) return null;
    const upList: string[] = layout?.upZi || [];
    const idx = upList.indexOf(selectedBranch);
    if (idx < 0) return null;
    const up = upList[idx];
    const down: string = layout.downZi[idx] || "";
    const jiang: string = layout.houseTianJiang[idx] || "";
    const dayGan = meta.dayGanZi?.[0] || "";
    const elem = panels.zhangshengElem || panels.context?.dayGanWuXing || "";
    const xiang = buildXiangContext(up, dayGan, elem);
    const houseTip = buildLiuRengHouseTipObj(jiang, up, down);
    const jiangGloss = TIAN_JIANG_BY_NAME[jiang] || null;
    const ws: string = panels.context?.season?.[up] || "";
    const kongList = (panels.shensha?.kongZhenJia || []) as LiurenKongZhenJiaItem[];
    const dunList = (panels.shensha?.dun || []) as LiurenDunItem[];
    const kongItem = kongList.find((k) => k.zhi === up) || null;
    const dunItem = dunList.find((d) => d.branch === up) || null;
    const chuanIdx = (panels.context?.sanChuanBranches || []).indexOf(up);
    const chuanLabel = chuanIdx === 0 ? "初传·发用" : chuanIdx === 1 ? "中传" : chuanIdx === 2 ? "末传" : "";

    // 提取《将》文天盘/地盘两段核心古义
    const tipLines: string[] = Array.isArray(houseTip?.tips) ? houseTip.tips : [];
    const sections: string[][] = [[]];
    for (const line of tipLines) {
      if (line === "==") sections.push([]);
      else sections[sections.length - 1].push(cleanMarkdown(line));
    }
    const jiangClassical = sections[0]?.[0] || "";
    const tianClassical = (sections[1] || []).filter(Boolean);
    const diClassical = (sections[2] || []).filter(Boolean);

    return {
      up,
      down,
      jiang,
      xiang,
      jiangGloss,
      ws,
      kongItem,
      dunItem,
      chuanLabel,
      isYue: up === meta.yue,
      isTime: down === meta.hourZhi,
      jiangClassical,
      tianClassical,
      diClassical,
    };
  }, [selectedBranch, layout, meta, panels]);

  if (!info) return null;

  return (
    <StudioInspectorCard
      as="section"
      className="liuren-inspector-card"
      testId="liuren-inspector-card"
      ariaLabel={`宫神精判：天盘${info.up}`}
      eyebrow="宫神精判"
      title={
        <>
          天盘 <strong>{info.up}</strong>
          {info.xiang?.shenName ? `（${info.xiang.shenName}）` : ""} 临地盘 {info.down}
          <span className="liuren-inspector-jiang-pill">{info.jiang || "—"}</span>
        </>
      }
      onClose={onClose}
      closeLabel="关闭宫神精判卡"
      customBadges={
        <>
          {info.chuanLabel && <span className="liuren-chip is-cinnabar">{info.chuanLabel}</span>}
          {info.isYue && <span className="liuren-chip is-bronze">月将</span>}
          {info.isTime && <span className="liuren-chip is-bronze">占时位</span>}
          {info.ws && <span className={`liuren-chip is-ws-${info.ws}`}>月令·{info.ws}</span>}
          {info.kongItem && (
            <span className="liuren-chip is-kong">
              旬空·{info.kongItem.kind}
            </span>
          )}
          {info.xiang?.liuqin && <span className="liuren-chip">六亲·{info.xiang.liuqin}</span>}
          {info.xiang?.zhangsheng && (
            <span className="liuren-chip">
              {zhangShengKeyShort(info.xiang.zhangshengElem)}长生·{info.xiang.zhangsheng}
            </span>
          )}
          {info.xiang?.direction && <span className="liuren-chip">方位·{info.xiang.direction}</span>}
        </>
      }
      actions={
        <ShadcnButton type="button" size="xs" variant="outline" onClick={onJumpToXiang}>
          <Compass size={13} aria-hidden="true" />
          <span>在取象中定位</span>
        </ShadcnButton>
      }
      askAi={{
        label: "问灵枢详解",
        onClick: () =>
          requestQuickAsk({
            origin: "workbench",
            prompt: `请结合当前大六壬课盘（${course.sanChuan.name}，月将${meta.yue}加${meta.hourZhi}时），重点解读天盘「${info.up}」临地盘「${info.down}」、乘天将「${info.jiang}」的课传含义与现实取象。`,
          }),
      }}
    >
      {/* 小白白话速懂 */}
      {info.jiangGloss && (
        <div className="liuren-inspector-plain-box">
          <div className="liuren-inspector-plain-head">
            <span className={`liuren-polarity-dot is-${info.jiangGloss.polarity}`}>
              {info.jiangGloss.polarity}
            </span>
            <strong>{info.jiangGloss.name}</strong>
            <span className="liuren-inspector-plain-kw">{info.jiangGloss.keywords}</span>
          </div>
          <p className="liuren-inspector-plain-text">
            {info.jiangGloss.plain}
            {info.ws ? ` 本支月令为「${info.ws}」（${plainWangShuaiHint(info.ws)}）。` : ""}
            {info.kongItem ? ` 逢旬空（${info.kongItem.kind}）：${info.kongItem.basis}。` : ""}
          </p>
        </div>
      )}

      {/* 暗神遁干提醒 */}
      {info.dunItem && (
        <div className="liuren-inspector-alert">
          <strong>
            暗神遁干：{info.dunItem.pos}
            {info.dunItem.branch} 遁{info.dunItem.gan}
            {info.dunItem.flags?.length ? `（${info.dunItem.flags.join("·")}）` : ""}
          </strong>
          <p>{info.dunItem.note}</p>
        </div>
      )}

      {/* 神将临盘古义（引擎原生 LRShenJiangDoc 真值） */}
      {(info.tianClassical.length > 0 || info.diClassical.length > 0) && (
        <div className="liuren-inspector-section">
          <div className="liuren-inspector-sec-title">神将临盘古义</div>
          {viewMode === "pro" && info.jiangClassical && (
            <p className="liuren-inspector-body liuren-is-muted">{info.jiangClassical}</p>
          )}
          {info.tianClassical.map((line, i) => (
            <p key={`t-${i}`} className="liuren-inspector-body">{line}</p>
          ))}
          {info.diClassical.map((line, i) => (
            <p key={`d-${i}`} className="liuren-inspector-body liuren-is-muted">{line}</p>
          ))}
        </div>
      )}

      {/* 类象与五行取象 */}
      {info.xiang && (
        <div className="liuren-inspector-section">
          <div className="liuren-inspector-sec-title">类象与断用</div>
          {info.xiang.wuxingXiang && (
            <p className="liuren-inspector-body">
              <strong>{info.xiang.wuxing}（{info.xiang.wuxingXiang.keyword}）：</strong>
              人物 {info.xiang.wuxingXiang.person}；身体 {info.xiang.wuxingXiang.body}；事 {info.xiang.wuxingXiang.affair}
            </p>
          )}
          {info.xiang.symbol && (
            <p className="liuren-inspector-body liuren-is-muted">神象：{info.xiang.symbol}</p>
          )}
          {info.xiang.relations?.length > 0 && (
            <p className="liuren-inspector-body liuren-is-muted">
              关系：{info.xiang.relations.join(" · ")}
            </p>
          )}
        </div>
      )}
    </StudioInspectorCard>
  );
}
