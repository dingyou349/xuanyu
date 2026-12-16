import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { useState } from "react";
import { DIZHI, DIZHI_TO_IDX, R_RING, mansionByIdx } from "../../platform/yanqin/yanqinConst.js";
import {
  huangHeiDao, jianChu, qinKeByWuxing, seasonOfMansionHead, wuxingOfMansion,
} from "../../platform/yanqin/yanqinEngine.js";
import {
  FENLEI_ZHAN, KEYING_MIAOJUE, KEYING_PENDING, SISHI_COLS, SISHI_YIJI,
  THIRTYSIX_XIHAO, TUNDAN_GE, TUNDAN_JUE_12ZHI, ZHANDUAN_ZONGZE, ZHIRI_JIXIONG,
} from "../../platform/yanqin/yanqinData.js";
import { FieldSelect } from "../../components/shared/FieldSelect";
import type { XianQinFt } from "./xianqinCase";
import {
  mod, suoboOf,
  type FenleiEntry, type ThirtySixXihaoEntry, type YanqinCast, type YanqinMansion,
  type YanqinSettings, type YanqinWoBiResolution, type ZhiriEntry,
} from "./xianqinTypes";
import {
  ACCENT, BORDER, CHIP_ROW_CLS, DANGER, DIVIDER_CLS, KV_CLS, MISSING, MUTED,
  NATURE_COLOR, NOTE_CLS, PILL_CLS, SUCCESS, TONE_COLOR, TONE_LABEL, WARNING,
  YANFA_CARD, NoTimeCard, XqTable, XqTabs, mansionColor, pillColorStyle, renderXqChip,
} from "./xianqinYanfaShared";

const DIZHI_LIST = DIZHI as string[];
const DIZHI_IDX_MAP = DIZHI_TO_IDX as Record<string, number>;
const ZHIRI_LIST = ZHIRI_JIXIONG as ZhiriEntry[];
const SISHI_MAP = SISHI_YIJI as Record<string, string[]>;
const SISHI_COL_LIST = SISHI_COLS as string[];
const KEYING_MAP = KEYING_MIAOJUE as Record<string, string>;
const FENLEI_LIST = FENLEI_ZHAN as FenleiEntry[];
const TUNDAN_12_MAP = TUNDAN_JUE_12ZHI as Record<string, string>;
const XIHAO_MAP = THIRTYSIX_XIHAO as Record<string, ThirtySixXihaoEntry>;

const KE_TEXT_PAGE: Record<string, string> = {
  meWin: "我克彼 → 吉(我胜)",
  theyWin: "彼克我 → 凶(彼胜)",
  meSheng: "我生彼 → 泄气",
  theySheng: "彼生我 → 受助",
  peace: "比和 → 相持",
};

const SANSUO_NOTES: Record<string, string> = {
  both: "断法重心:三传四课 + 翻禽倒将 + 锁泊 并用。",
  suobo: "断法重心:广东派 —— 重三传锁泊(飞伏得地失位为主)。",
  fanqin: "断法重心:江西派 —— 重翻禽倒将(我彼禽胜负为主)。",
};

const ZHANBU_RES_TEXT: Record<string, string> = {
  meWin: "我克彼 → 我胜(吉)",
  theyWin: "彼克我 → 我负(凶)",
  meSheng: "我生彼 → 我泄",
  theySheng: "彼生我 → 我受助",
  peace: "比和 → 和/相持",
};

export function PanTab({ cast, r, me, they }: {
  cast: YanqinCast | null;
  r: YanqinWoBiResolution;
  me: YanqinMansion | null;
  they: YanqinMansion | null;
}) {
  if (cast == null) return <NoTimeCard />;
  const nodeColor = (m: YanqinMansion | null | undefined) => (m ? mansionColor(m) : MUTED);
  return (
    <Card size="sm" className={YANFA_CARD}>
      <SectionHeader title="三传流转(日→时→翻)" titleAs="h4" />
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold" style={{ color: nodeColor(cast.dayQin) }}>{cast.dayQin.name}</span>
        <span className="text-xy-text-muted">→</span>
        <span className="font-semibold" style={{ color: nodeColor(cast.hourQin) }}>{cast.hourQin ? cast.hourQin.name : MISSING}</span>
        <span className="text-xy-text-muted">→</span>
        <span className="font-semibold" style={{ color: nodeColor(cast.fanQin) }}>{cast.fanQin ? cast.fanQin.name : MISSING}</span>
      </div>
      <div className={`${NOTE_CLS} mt-1`}>
        初传日禽(共用) → 中传时禽 → 末传翻禽；我 / 彼按左栏设置：{r.note}。我 <b>{me ? me.name : "—"}</b> / 彼 <b>{they ? they.name : "—"}</b>。
      </div>
    </Card>
  );
}

export function QiqinTab({ cast, mq }: { ft: XianQinFt; cast: YanqinCast | null; mq: YanqinMansion | null }) {
  if (!cast) return <NoTimeCard />;
  const oneYuanIdx = mod(cast.dayQin.idx - 1 - (cast.yuan - 1) * 4, 28) + 1;
  const row = [1, 2, 3, 4, 5, 6, 7].map((e) => (mansionByIdx(mod(oneYuanIdx - 1 + (e - 1) * 4, 28) + 1) as YanqinMansion).name);
  return (
    <div>
      <Card size="sm" className={YANFA_CARD} data-inspector-section="">
        <div className={KV_CLS}>{cast.ganzhi}日 · {cast.yuan}元{cast.jiang}将 · {cast.weekday}曜</div>
        <div className={DIVIDER_CLS} />
        <div className={CHIP_ROW_CLS}>
          {renderXqChip("年禽", cast.yearQin)}{renderXqChip("月禽", mq)}{renderXqChip("日禽", cast.dayQin)}{renderXqChip("时禽", cast.hourQin)}
          {renderXqChip("翻禽", cast.fanQin)}
          {cast.daoJiang ? renderXqChip("倒将·主", cast.daoJiang.zhuJiang) : null}
          {cast.daoJiang ? renderXqChip("倒将·次", cast.daoJiang.ciJiang) : null}
          {cast.huoYao ? renderXqChip("活曜", cast.huoYao) : null}
        </div>
      </Card>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="起禽推导" titleAs="h4" />
        <div className={KV_CLS}>① <b>日禽</b>：周历机制(锚 1996-01-28 甲子虚日鼠周日)→ <b>{cast.dayQin.name}</b>。</div>
        <div className={KV_CLS}>② <b>元将</b>：七元甲子 420 日 → <b>{cast.yuan}元{cast.jiang}将</b>。</div>
        <div className={KV_CLS}>③ <b>时禽</b>：元元相轮 {(R_RING as string[]).join("→")} {cast.ziStart ? <span>子时起 <b>{cast.ziStart.name}</b> →</span> : null} <b>{cast.hourQin?.name || MISSING}</b>。</div>
        <div className={KV_CLS}>④ <b>翻禽</b>：当日盘读时禽→日禽落点 → <b>{cast.fanQin?.name || MISSING}</b>。</div>
        <div className={KV_CLS}>⑤ <b>四季旺</b>：日禽{cast.dayQin.name[0]}宿旺于 <b style={{ color: ACCENT }}>{seasonOfMansionHead(cast.dayQin.name[0]) || "—"}</b>(得时令则强、失令则弱)。</div>
        <div className="mt-2.5 text-xs font-semibold">日禽定局 · {cast.ganzhi}行</div>
        <XqTable
          head={[1, 2, 3, 4, 5, 6, 7].map((e) => `${e}元`)}
          rows={[row.map((v, i) => (
            <span key={i} className={cast.yuan === i + 1 ? "font-bold text-xy-accent" : "font-normal"}>{v}</span>
          ))]}
        />
      </Card>
    </div>
  );
}

export function ZeriTab({ cast, lunarMonth, settings, me, they, r }: {
  ft: XianQinFt;
  cast: YanqinCast | null;
  lunarMonth: number | null;
  settings: YanqinSettings;
  me: YanqinMansion | null;
  they: YanqinMansion | null;
  r: YanqinWoBiResolution;
}) {
  if (!cast) return <NoTimeCard />;
  const di: ZhiriEntry = ZHIRI_LIST.find((x) => x.head === cast.dayQin.name[0]) || {};
  const sishi = SISHI_MAP[cast.dayQin.name[0]] || [];
  const monthZhiIdx = lunarMonth ? mod(lunarMonth + 1, 12) : null;
  const dayZhiIdx = DIZHI_IDX_MAP[cast.ganzhi[1]];
  const hd = monthZhiIdx === null ? null : huangHeiDao(monthZhiIdx, dayZhiIdx) as { shen: string; huang: boolean; idx: number };
  const jc = monthZhiIdx === null ? null : jianChu(monthZhiIdx, dayZhiIdx) as { shen: string; good: boolean; idx: number };
  const keying = KEYING_MAP[cast.dayQin.name[0]];
  let ke = "—";
  if (me && they) {
    const judgeKey = qinKeByWuxing(wuxingOfMansion(me, settings.qinWuxing), wuxingOfMansion(they, settings.qinWuxing)) as string;
    ke = KE_TEXT_PAGE[judgeKey] || "—";
  }
  const keColor = ke.includes("吉") ? NATURE_COLOR["吉"] : (ke.includes("凶") ? NATURE_COLOR["凶"] : "inherit");
  return (
    <div>
      <Card size="sm" className={YANFA_CARD} data-inspector-section="">
        <div className={KV_CLS}>{cast.ganzhi}日 · {cast.yuan}元{cast.jiang}将 · {cast.weekday}曜</div>
        <div className="my-1 flex items-baseline gap-2">
          <span className="text-xl font-bold" style={{ color: mansionColor(cast.dayQin) }}>{cast.dayQin.name}</span>
          <span className={PILL_CLS} style={pillColorStyle((di.nature && NATURE_COLOR[di.nature]) || MUTED)}>{di.nature || "—"}</span>
        </div>
        <div className={DIVIDER_CLS} />
        <div className={CHIP_ROW_CLS}>{renderXqChip("年禽", cast.yearQin)}{renderXqChip("日禽", cast.dayQin)}{renderXqChip("时禽", cast.hourQin)}{renderXqChip("翻禽", cast.fanQin)}</div>
        <div className={DIVIDER_CLS} />
        <div className={KV_CLS}>禽课：我 <b>{me ? me.name : "—"}</b> / 彼 <b>{they ? they.name : "—"}</b> → <b style={{ color: keColor }}>{ke}</b></div>
        <div className={NOTE_CLS}>{r.note}(须宿吉 ＋ 我得地克彼 双吉为上课)</div>
        <div className={DIVIDER_CLS} />
        <div className={KV_CLS}>
          诸吉神叠加：
          {hd && jc ? <span>黄黑道 <b style={{ color: hd.huang ? TONE_COLOR.good : TONE_COLOR.worst }}>{hd.shen}</b>({hd.huang ? "黄道吉" : "黑道凶"})　建除 <b style={{ color: jc.good ? TONE_COLOR.good : "inherit" }}>{jc.shen}</b>{jc.good ? "(择吉常用)" : ""}</span>
            : <span>{MISSING}（黄黑道/建除需农历月支：域外年份请注入 lunarMonth）</span>}
        </div>
        <div className={NOTE_CLS}>(三奇紫白需飞星,较重,本期未叠·待深化。)</div>
      </Card>
      <XqTabs
        label="择日详情"
        items={[
          { key: "verse", label: "值日吉凶歌" }, { key: "sishi", label: "四事项" },
          { key: "hun", label: "婚课" }, { key: "keying", label: "克应·应兆" },
        ]}
        defaultValue="verse"
        render={(k) => {
          if (k === "verse") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <div className={KV_CLS}>{di.verse || "—"}</div>
                <div className={`${KV_CLS} mt-1`}><span style={{ color: SUCCESS }}>宜</span> {di.yi || "—"}　<span style={{ color: DANGER }}>忌</span> {di.ji || "—"}</div>
              </Card>
            );
          }
          if (k === "sishi") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <XqTable head={["事项", cast.dayQin.name]} rows={SISHI_COL_LIST.map((c, i) => [c, sishi[i] || "—"])} />
              </Card>
            );
          }
          if (k === "hun") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <div className={KV_CLS}><b>婚课</b>：男家问以体(时禽)为男；女家问以天禽(翻禽)为男、地禽为女。两禽比和/相生、我得地为和合吉；相克(尤彼克我)主刑克。</div>
                <div className={`${NOTE_CLS} mt-1.5`}>上等婚课＝吉宿值日 ＋ 吉时之时禽与翻禽「我得地克彼/比和」 ＋ 黄道吉神 ＋ 建除定/成。</div>
              </Card>
            );
          }
          return (
            <Card size="sm" className={YANFA_CARD} data-inspector-section="">
              {keying
                ? <div className={KV_CLS}>{keying}</div>
                : <div className={NOTE_CLS}>{cast.dayQin.name[0]}宿克应妙诀源头截断→待纸本核({(KEYING_PENDING as string[]).join("")}后十宿)。</div>}
              <div className={`${NOTE_CLS} mt-1`}>克应妙诀断「占时应何兆」(来人/风云/声响/禽兽),区别于值日造作吉凶歌。</div>
            </Card>
          );
        }}
      />
    </div>
  );
}

export function ZhanbuTab({ cast, settings, me, they, r }: {
  ft: XianQinFt;
  cast: YanqinCast | null;
  settings: YanqinSettings;
  me: YanqinMansion | null;
  they: YanqinMansion | null;
  r: YanqinWoBiResolution;
}) {
  const [shiClass, setShiClass] = useState("hunyin");
  if (!cast || !cast.hourQin || cast.hourBranch === null) return <NoTimeCard />;
  const hb = cast.hourBranch;
  const j = me && they
    ? qinKeByWuxing(wuxingOfMansion(me, settings.qinWuxing), wuxingOfMansion(they, settings.qinWuxing)) as string
    : "peace";
  const sansuoNote = SANSUO_NOTES[settings.sansuo] || "";
  const res = ZHANBU_RES_TEXT[j] || ZHANBU_RES_TEXT.peace;
  const resColor = (res.includes("吉") || res.includes("胜")) ? TONE_COLOR.good : ((res.includes("凶") || res.includes("负")) ? TONE_COLOR.worst : "inherit");
  let caution = "";
  if (shiClass === "qiucai") caution = "空拳求财反断:以「用(彼)禽旺相、克体(我)」为得财之象。";
  else if (shiClass === "jibing") caution = "占病:地禽=病人,天禽=病症;地克天→病愈,天克地→难愈。";
  else if (shiClass === "hunyin") caution = "占婚:男问以体为男;女问以天禽为男、地禽为女。";
  const fl = FENLEI_LIST.find((x) => x.key === shiClass) || FENLEI_LIST[0];
  const meSb = suoboOf(me, hb);
  const theySb = suoboOf(they, hb);
  const isMe = (key: string) => r.me === key;
  const isThey = (key: string) => r.they === key;
  const chuan = (label: string, mansion: YanqinMansion | null | undefined, key?: string) => (
    <div
      key={label}
      className="flex justify-between gap-2 rounded-[6px] border px-2 py-[3px]"
      style={{ borderColor: key && isMe(key) ? SUCCESS : key && isThey(key) ? DANGER : BORDER }}
    >
      <span className="text-[11.5px] leading-[1.7] text-xy-text-muted">{label}</span>
      <span className="font-semibold" style={{ color: mansion ? mansionColor(mansion) : MUTED }}>{mansion ? mansion.name : MISSING}</span>
    </div>
  );
  return (
    <div>
      <Card size="sm" className={YANFA_CARD}>
        <div className={`${KV_CLS} mb-1.5`}>{cast.ganzhi}日 · {DIZHI_LIST[hb]}时 · {cast.yuan}元{cast.jiang}将</div>
        <SectionHeader title="三传四课" titleAs="h4" />
        <div className="grid grid-cols-[repeat(auto-fit,minmax(150px,1fr))] gap-1">
          {chuan("初传 / 日禽(共用)", cast.dayQin)}
          {chuan("中传 / 时禽(地禽)", cast.hourQin, "shi")}
          {chuan("末传 / 翻禽(天禽)", cast.fanQin, "fan")}
          {chuan("四课 / 活曜", cast.huoYao)}
          {cast.daoJiang ? chuan("倒将 / 主将", cast.daoJiang.zhuJiang, "dao") : null}
          {cast.daoJiang ? chuan("倒将 / 次将", cast.daoJiang.ciJiang) : null}
        </div>
        <div className={DIVIDER_CLS} />
        <div className={KV_CLS}>我(体) <b>{me ? me.name : "—"}</b>　彼(用) <b>{they ? they.name : "—"}</b></div>
        <div className={KV_CLS}>判：<b style={{ color: resColor }}>{res}</b> <span className={NOTE_CLS}>{r.note}</span></div>
        {caution ? <div className={`${NOTE_CLS} mt-0.5`} style={{ color: WARNING }}>{caution}</div> : null}
        {sansuoNote ? <div className={`${NOTE_CLS} mt-0.5`}>{sansuoNote}</div> : null}
      </Card>
      <XqTabs
        label="占卜详情"
        items={[
          { key: "suobo", label: "锁泊" }, { key: "fenlei", label: "分类占" },
          { key: "zongze", label: "应期·总则" }, { key: "tundan", label: "吞啖相战" },
        ]}
        defaultValue={settings.sansuo === "fanqin" ? "fenlei" : "suobo"}
        render={(k) => {
          if (k === "suobo") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                {[{ l: "我禽", m: me, sb: meSb }, { l: "彼禽", m: they, sb: theySb }].map(({ l, m, sb }) => (
                  <div key={l} className="mb-1.5">
                    <b>{l} {m ? m.name : "—"}</b>
                    {sb ? <span className="ml-2" style={{ color: TONE_COLOR[sb.tone] }}>落「{sb.pos}」· {TONE_LABEL[sb.tone]}</span> : " · —"}
                    {sb ? <div className={NOTE_CLS}>{sb.text}</div> : null}
                  </div>
                ))}
                <div className={`${NOTE_CLS} border-t border-xy-border pt-1`}>落天/风/月/水多得地化吉;刀位最凶。我得地、彼失位为吉。</div>
              </Card>
            );
          }
          if (k === "fenlei") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <FieldSelect ariaLabel="分类占" value={shiClass} onChange={setShiClass}
                  options={FENLEI_LIST.map((item) => ({ value: item.key, label: item.label }))} />
                <div className="text-sm font-bold">{fl.label}</div>
                <div className={KV_CLS}>{fl.text}</div>
              </Card>
            );
          }
          if (k === "zongze") {
            return (
              <Card size="sm" className={YANFA_CARD} data-inspector-section="">
                <div className={KV_CLS}><b>应期</b>：以所克之禽/用神之禽所值地支、宿次定应期月日。</div>
                <div className={`${NOTE_CLS} mt-1.5`}>{ZHANDUAN_ZONGZE}</div>
              </Card>
            );
          }
          const zhi = DIZHI_LIST[hb];
          const xihao = XIHAO_MAP[zhi];
          return (
            <Card size="sm" className={YANFA_CARD}>
              <div className={KV_CLS}><b>占时 {zhi} 位</b>相战：{TUNDAN_12_MAP[zhi] || "—"}</div>
              <div className={KV_CLS}>该位化境：{xihao ? `${xihao.place}境 · ${xihao.qin.join("/")}` : "—"}</div>
              <div className={DIVIDER_CLS} />
              <SectionHeader title="吞啖相战歌(禽性生克·动物相制)" titleAs="h4" />
              {(TUNDAN_GE as string[]).map((line, i) => <div key={i} className={NOTE_CLS}>{line}</div>)}
            </Card>
          );
        }}
      />
    </div>
  );
}
