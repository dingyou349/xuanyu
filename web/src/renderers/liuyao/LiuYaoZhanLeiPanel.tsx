import { Card as SharedCard } from "@/components/ui/card";
import { INFO_CARD } from "@/components/shared/surfaces";
import { SectionHeader } from "@/components/shared/SectionHeader";
import React, { useEffect, useState } from "react";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "../../components/ui/collapsible";
import {
  BIANYAO_FA, QUE_LIUQIN, SIGUA_ILLNESS, BING_WEI, GUI_ZHENG, YAO_FANG, JI_RANG, LIUSHEN_SONG, LIUSHEN_SUI,
  ZEI_SHOUFA, CANG_WU_FANG, XUN_ZEI_ZONG, YING_ZEI_WO, TAO_CANG, ZOU_FANG_BAGUA, YINXIN_BAGUA, XINGGE_ZHI,
  JIULIU_ZISUN, NIUMA_GUA, TIANHE_GUI, CAN_GUI_YAO, LIUCHU_BENMING,
} from "../../platform/liuyao/data/tianjiZhanleiCore.js";
import { guaLoreOf } from "../../platform/liuyao/data/tianjiGuaLore.js";
import { xunWuCompute } from "../../platform/liuyao/xunWu.js";
import { loadDoctrine, ASK_TO_DOCTRINE } from "../../platform/liuyao/data/liuyaoDoctrineCache.js";
import { LiuYaoTianshi } from "./LiuYaoTianshi";
import { isRecord, type LiuYaoAnalysis, type LiuYaoDoctrineMap, type LiuYaoDoctrineRow } from "./liuyaoTypes";

/**
 * 六爻「占类」三栏（原版 components/guazhan/LiuYaoZhanLeiView.js 逐段移植）：
 * 鬼谷辨爻法 + 占类专用对照卡（tianjiZhanleiCore）+ 《断易天机》歌赋断语库（tianjiDoctrine，40 门 2374 条，
 * 478KB 古籍抽取件逐字节随包）+ 本卦历史占例（tianjiGuaLore）。
 *
 * 契约（严禁造假）：断语与对照卡一律照录随包数据；数据未就绪时显示「断语库载入中」，
 * 不以任何示例条文顶替；缺本卦名/爻线时对应卡片不显示或如实说明。
 */
type KVRecord = Record<string, string | string[] | undefined>;
type IllnessTableRow = { source: string; guas: string[]; note?: string };
type BingWeiTable = { yaoSunBin: string[]; yaoYuanGui: string[]; baguaGong: Record<string, string> };
type GuiZhengTable = { 细: KVRecord };
type YaoFangTable = { 药型: KVRecord; 忌食: string };

const BIANYAO_MAP = BIANYAO_FA as Record<string, string[]>;
const BING_WEI_DATA = BING_WEI as BingWeiTable;
const GUI_ZHENG_DATA = GUI_ZHENG as GuiZhengTable;
const YAO_FANG_DATA = YAO_FANG as YaoFangTable;
const SIGUA_ILLNESS_LIST = SIGUA_ILLNESS as IllnessTableRow[];
const NIUMA_GUA_MAP = NIUMA_GUA as Record<string, string>;
const CAN_GUI_LIST = CAN_GUI_YAO as string[];
const ASK_TO_DOCTRINE_MAP = ASK_TO_DOCTRINE as Record<string, string[]>;

// askType → 占类门（辨爻法键 + 专用卡集）——与原版同表
const ASK_TO_MEN: Record<string, string[]> = {
  lost: ["遗失", "盗贼", "逃亡"], travel: ["出行", "行人", "音信", "觅人"], lawsuit: ["词讼", "斗殴"],
  home: ["家宅", "田禾", "迁移", "香火", "地理"], guishen: ["鬼神六亲", "鬼神神位", "鬼神杂祟", "怪异", "咒诅"],
  study: ["选举", "求事"], guochao: ["国朝"],
  self: ["求事"], opponent: ["趋谒"], wealth: ["求财", "买卖"], career: ["选举", "仕宦", "词讼"],
  marriage_m: ["分娩"], marriage_f: ["分娩"], illness: ["疾病凶象", "疾病身位", "医药"], parents: ["家宅", "田禾"],
  children: ["六畜", "春蚕"], doctor: ["医药"], sibling: ["斗殴"], thief: ["盗贼", "遗失", "逃亡"],
  weather_rain: [], weather_sun: [],
};

let doctrineCache: LiuYaoDoctrineMap | null = null;

function DoctrineMen({ men, rows, defaultOpen }: { men: string; rows: LiuYaoDoctrineRow[]; defaultOpen?: boolean }) {
  const [open, setOpen] = useState(!!defaultOpen);
  let lastSrc: string | null = null;
  return (
    <Collapsible open={open} onOpenChange={setOpen} className="rounded-lg border border-xy-border">
      <CollapsibleTrigger
        className="flex min-h-9 w-full cursor-pointer items-center gap-2 bg-transparent px-3 text-left font-semibold text-xy-text max-md:min-h-(--xy-touch)"
      >
        <span aria-hidden="true" className="text-xy-text-muted">{open ? "▾" : "▸"}</span>
        {men} <span className="font-normal text-xy-text-muted">({rows.length} 条)</span>
      </CollapsibleTrigger>
      {open ? (
        <CollapsibleContent className="border-t border-xy-border px-3 py-2.5 leading-relaxed [overflow-wrap:anywhere]">
          {rows.map((r, i) => {
            const showSrc = r.source && r.source !== lastSrc;
            lastSrc = r.source || lastSrc;
            const dupTitle = r.text === r.source;
            const isFrag = !!r.text && r.text.length <= 5 && !/[。，、；：？！,.]/.test(r.text) && !/^[[（(【]/.test(r.text);
            return (
              <React.Fragment key={i}>
                {showSrc ? <div className="mb-1 mt-2 font-semibold text-xy-text first:mt-0">{r.source}</div> : null}
                {dupTitle ? null : (isFrag
                  ? <span className="my-0.5 mr-1 inline-block rounded-md bg-xy-accent-soft px-2 text-xs text-xy-text">{r.text}</span>
                  : <p className={r.text.startsWith("（") || r.text.includes("今注") ? "m-0 text-xy-text-muted" : "m-0 text-xy-text-secondary"}>{r.text}</p>)}
              </React.Fragment>
            );
          })}
        </CollapsibleContent>
      ) : null}
    </Collapsible>
  );
}

function Card({ title, children }: { title: string; children: React.ReactNode }) {
  return <SharedCard as="section" size="sm" variant="default" className={`${INFO_CARD} gap-2 bg-xy-surface-sunken`} aria-label={`占类卡·${title}`}>
    <SectionHeader title={title} titleAs="h5" titleClassName="text-sm" />{children}
  </SharedCard>;
}

const KV = ({ obj }: { obj: KVRecord }) => (
  <dl className="m-0 grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-x-3 gap-y-1.5">
    {Object.keys(obj).filter((k) => k !== "note").map((k) => {
      const value = obj[k];
      return (
        <div key={k} className="min-w-0 border-b border-xy-border pb-1.5">
          <dt className="text-xs text-xy-text-muted">{k}</dt>
          <dd className="m-0">{Array.isArray(value) ? value.join("、") : value}</dd>
        </div>
      );
    })}
    {obj.note ? <div className="col-span-full text-xy-text-muted"><dt className="inline">注</dt><dd className="ml-1 inline">{obj.note}</dd></div> : null}
  </dl>
);

function XunWu({ lines }: { lines?: number[] }) {
  const r = xunWuCompute(lines);
  if (!r) return <p className="m-0 text-xy-text-muted">起卦后显示寻物方位。</p>;
  return (
    <div className="grid gap-1 rounded-lg bg-xy-surface px-3 py-2">
      <div>上卦 <b className="text-xy-accent">{r.up}</b>（先天{r.upFang}→身位「{r.personHint}」）</div>
      <div>下卦 <b className="text-xy-accent">{r.down}</b>（地理{r.downFang}）</div>
      <p className="m-0 border-t border-xy-border pt-1.5">合成方位 <strong className="text-xy-accent">{r.combined || "—"}</strong></p>
      <p className="m-0 text-xs text-xy-text-muted">双向量合成，供占遗失时参考。</p>
    </div>
  );
}

export interface LiuYaoZhanLeiPanelProps {
  analysis?: LiuYaoAnalysis | null;
  currentGuaName?: string;
  castLines?: number[];
}

export function LiuYaoZhanLeiPanel({ analysis, currentGuaName, castLines }: LiuYaoZhanLeiPanelProps) {
  const [doc, setDoc] = useState<LiuYaoDoctrineMap | null>(doctrineCache);
  useEffect(() => {
    let alive = true;
    if (!doc) {
      loadDoctrine().then((loaded: unknown) => {
        if (alive && isRecord(loaded)) {
          const map = loaded as LiuYaoDoctrineMap;
          doctrineCache = map;
          setDoc(map);
        }
      }).catch(() => { /* 载入失败即保持载入中提示，不伪造条文 */ });
    }
    return () => { alive = false; };
  }, [doc]);

  const askType = analysis?.settings?.askType || "";
  const mens: string[] = ASK_TO_MEN[askType] || ["求事"];
  const lore = currentGuaName ? guaLoreOf(currentGuaName) : null;
  const isIllness = askType === "illness" || askType === "doctor";
  const isThief = askType === "thief" || askType === "lost";

  return (
    <section className="xy-liuyao-stack" aria-label="六爻占类三栏">
      <SectionHeader title="鬼谷辨爻法与歌赋断语库" titleAs="h4" titleClassName="text-sm"
        description="歌赋断语取自《断易天机》，按占测事项查阅。" />

      {lore ? (
        <Card title="本卦历史占例(诸卦得之例)">
          <div className="grid gap-1 leading-relaxed">
            <strong className="text-xy-text">{lore.who}</strong>
            <p className="m-0">{lore.event}，{lore.result}</p>
            {lore.note && <p className="m-0 text-xy-text-muted">勘注 {lore.note}</p>}
          </div>
        </Card>
      ) : null}

      {mens.map((men) => BIANYAO_MAP[men] ? (
        <Card key={men} title={`鬼谷辨爻法·${men}`}>
          <ul className="xy-liuyao-reading-tags">
            {BIANYAO_MAP[men].map((v, i) => (
              <li key={i}>
                {["初", "二", "三", "四", "五", "上"][i]}爻·{v}
              </li>
            ))}
          </ul>
        </Card>
      ) : null)}

      {isIllness ? (
        <div className="xy-liuyao-stack">
          <Card title="疾病对照(病位三套/症候/治法/祭禳)">
            <KV obj={{
              爻位病位甲: BING_WEI_DATA.yaoSunBin.join("/"),
              爻位病位乙: BING_WEI_DATA.yaoYuanGui.join("/"),
              卦宫病位: Object.keys(BING_WEI_DATA.baguaGong).map((k) => k + BING_WEI_DATA.baguaGong[k]).join("、"),
            }} />
            <KV obj={GUI_ZHENG_DATA.细} />
            <KV obj={YAO_FANG_DATA.药型} />
            <KV obj={JI_RANG as KVRecord} />
            <p className="m-0 text-xy-text-muted">{YAO_FANG_DATA.忌食}</p>
          </Card>
          <Card title="占病凶卦表(多家并存)">
            {SIGUA_ILLNESS_LIST.map((t, i) => (
              <div key={i} className="border-b border-xy-border pb-2 last:border-0">
                <strong className="block text-xy-text">{t.source}</strong>{t.guas.join("、")}
                {t.note ? `(${t.note})` : ""}
                {currentGuaName && t.guas.includes(currentGuaName) ? <b className="ml-1 text-xy-danger">◀本卦命中</b> : ""}
              </div>
            ))}
          </Card>
        </div>
      ) : null}

      {isThief ? (
        <div className="xy-liuyao-stack">
          <Card title="盗贼/遗失对照">
            <KV obj={ZEI_SHOUFA as KVRecord} /><KV obj={CANG_WU_FANG as KVRecord} /><KV obj={XUN_ZEI_ZONG as KVRecord} />
            <KV obj={YING_ZEI_WO as KVRecord} /><KV obj={TAO_CANG as KVRecord} /><KV obj={ZOU_FANG_BAGUA as KVRecord} />
          </Card>
          <Card title="寻物方位小盘(今法·双向量)">
            <XunWu lines={castLines} />
          </Card>
        </div>
      ) : null}

      <Card title="通用对照(六神案由/祟类/性情/音信/九流/本命)">
        <KV obj={LIUSHEN_SONG as KVRecord} /><KV obj={LIUSHEN_SUI as KVRecord} /><KV obj={XINGGE_ZHI as KVRecord} />
        <KV obj={YINXIN_BAGUA as KVRecord} /><KV obj={JIULIU_ZISUN as KVRecord} /><KV obj={LIUCHU_BENMING as KVRecord} />
      </Card>
      <Card title="六亲不全卦名单"><KV obj={QUE_LIUQIN as KVRecord} /></Card>
      {askType === "children" ? (
        <Card title="田禾/蚕桑对照">
          <KV obj={TIANHE_GUI as KVRecord} />
          <div>鬼临各爻（蚕）{CAN_GUI_LIST.map((v, i) => `${i + 1}爻${v}`).join("、")}</div>
        </Card>
      ) : null}
      {currentGuaName && NIUMA_GUA_MAP[currentGuaName] ? (
        <Card title="卦名直断(牛马章)"><div>{currentGuaName}:{NIUMA_GUA_MAP[currentGuaName]}</div></Card>
      ) : null}

      <Card title="歌赋断语库(断易天机·按占测事项筛选)">
        {doc ? (() => {
          const keys = Object.keys(doc);
          const words = ASK_TO_DOCTRINE_MAP[askType] || [];
          const hit = keys.filter((k) => words.some((w) => k.indexOf(w) >= 0));
          const zong = keys.find((k) => k.indexOf("总断") >= 0);
          const show = (zong ? [zong] : []).concat(hit.filter((k) => k !== zong));
          return (
            <div className="grid gap-2">
              {show.map((k, i) => <DoctrineMen key={k} men={k} rows={doc[k]} defaultOpen={i === (show.length > 1 ? 1 : 0)} />)}
              <p className="m-0 text-xs text-xy-text-muted">
                全库 {keys.length} 门 {keys.reduce((n, k) => n + doc[k].length, 0)} 条。正文照录原书，括注与今注为整理性文字。
              </p>
            </div>
          );
        })() : <p role="status" className="m-0 text-xy-text-muted">断语库载入中…</p>}
      </Card>
      <LiuYaoTianshi analysis={analysis} />
    </section>
  );
}

