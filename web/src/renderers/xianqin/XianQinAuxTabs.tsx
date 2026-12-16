import { Input as ShadcnInput } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { useMemo, useState } from "react";
import { DIZHI, YANQIN_12GONG_ZIWEI } from "../../platform/yanqin/yanqinConst.js";
import {
  dingjuNianqin, dingjuRiqin, dingjuYueqin, ganzhiOfDay, toutaiDu, yuanJiangOfDay,
} from "../../platform/yanqin/yanqinEngine.js";
import { BAMEN, STROKE_LABELS, STROKE_TO_YAO, chaiziChart } from "../../platform/yanqin/chaiziEngine.js";
import { XIANGXING_MEANING, XIUYAO_27, sanjiu, xiangXing } from "../../platform/yanqin/xiuyaoEngine.js";
import { FieldSelect } from "../../components/shared/FieldSelect";
import type { XianQinFt } from "./xianqinCase";
import type {
  BamenEntry, ChaiziChartResult, DingjuNianqinRow, DingjuRiqinRow, DingjuYueqinRow,
  YanqinSettings, ZiweiEntry,
} from "./xianqinTypes";
import {
  CHIP_ROW_CLS, DIVIDER_CLS, KV_CLS, MISSING, MONTHS, NOTE_CLS, TONE_COLOR,
  YANFA_CARD, XqTable, XqTabs, renderXqChip,
} from "./xianqinYanfaShared";

const DIZHI_LIST = DIZHI as string[];
const ZIWEI_LIST = YANQIN_12GONG_ZIWEI as ZiweiEntry[];
const STROKE_YAO_MAP = STROKE_TO_YAO as Record<string, string>;
const BAMEN_LIST = BAMEN as BamenEntry[];
const XIUYAO_LIST = XIUYAO_27 as string[];

const TOUTAI_DUAN: Record<string, string> = {
  凤凰: "至尊之禽。男主显贵、女主端淑;一生清高、近贵得名。",
  狮子: "男人多福寿,女人珠满箱。威重有权,宜掌印持柄。",
  孔雀: "女人多艳丽,男人作朝臣。文采风流、近华近贵。",
  金鸡: "女人从夫义,男人多廉节。勤谨守分、衣禄无亏。",
  白鸽: "男子为僧道,女子诵心经。清虚淡泊、近释道缘。",
  鸳鸯: "主和合姻缘、夫妻偕老;情厚而重义。",
  仙鹤: "清贵高寿、超然出尘;宜艺宜隐。",
  白鹿: "禄养丰足、林泉之福;性柔得安。",
  燕子: "勤而善营、往来得利;主迁动。",
  朱雀: "口才文明、亦防口舌是非。",
  双雁: "主信义、远行有成;伴侣相随。",
  鸿雁: "志高远行、音信往来;漂泊中得名。",
};

export function ToutaiTab({ ft, lunarMonth }: { ft: XianQinFt; lunarMonth: number | null }) {
  const bird = lunarMonth ? (toutaiDu(lunarMonth, ft.hourBranch) as string) : "";
  return (
    <div>
      {lunarMonth ? (
        <Card size="sm" className={YANFA_CARD} data-inspector-section="" data-xq-toutai="ok">
          <div className={KV_CLS}>投胎度数 · 农历 {MONTHS[lunarMonth - 1]}月 {DIZHI_LIST[ft.hourBranch]}时 · {ft.gender ? "男" : "女"}命</div>
          <div className="my-1 text-xl font-bold text-xy-accent">{bird}</div>
          <div className={DIVIDER_CLS} />
          <div className={KV_CLS}>{TOUTAI_DUAN[bird] || "此禽逐字命运分段待校《三世演禽》全本。"}</div>
          <div className={`${NOTE_CLS} mt-1`}>(月按农历朔望月。投胎度数 = 农历月令与时辰之差。)</div>
        </Card>
      ) : (
        <Card size="sm" className={YANFA_CARD} data-xq-toutai="missing">
          <SectionHeader title="投胎度数" titleAs="h4" />
          <div className={NOTE_CLS}>{MISSING}：农历月未知（域外年份/lunar-javascript 可靠域外，需调用方注入 lunarMonth 星历桥值）。</div>
        </Card>
      )}
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="演禽十二宫字位(六吉六凶 · 参考)" titleAs="h4" />
        <div className="flex flex-wrap gap-1.5">
          {ZIWEI_LIST.map((z) => (
            <span key={z.zi} className="font-semibold" style={{ color: z.ji ? TONE_COLOR.good : TONE_COLOR.worst }}>{z.zi}</span>
          ))}
        </div>
        <div className={NOTE_CLS}>贵文印权福寿为吉、劫伤孤空暗刑为凶(非紫微式固定宫神)。身命胎主星「落何字位」古籍未给精确锚点→待纸本,此处仅列字位表。</div>
      </Card>
    </div>
  );
}

export function DingjuTab({ ft, settings }: { ft: XianQinFt | null; settings: YanqinSettings }) {
  const cur: { gz?: string; yuan?: number; year?: number } = ft
    ? {
        gz: ganzhiOfDay(ft.year, ft.month, ft.day) as string,
        yuan: (yuanJiangOfDay(ft.year, ft.month, ft.day) as { yuan: number }).yuan,
        year: ft.year,
      }
    : {};
  const ri = useMemo(() => dingjuRiqin() as DingjuRiqinRow[], []);
  const yue = useMemo(() => dingjuYueqin(settings.monthVerse) as DingjuYueqinRow[], [settings.monthVerse]);
  const nian = useMemo(() => dingjuNianqin(1864, 2043) as DingjuNianqinRow[], []);
  const hiClass = (on: boolean) => (on ? "font-bold text-xy-accent" : undefined);
  return (
    <Card size="sm" className={YANFA_CARD} data-inspector-section="">
      <XqTabs
        label="定局详情"
        items={[{ key: "ri", label: "日禽 60×7" }, { key: "yue", label: "月禽 7×12" }, { key: "nian", label: "年禽三元" }]}
        defaultValue="ri"
        render={(k) => {
          if (k === "ri") {
            return (
              <div>
                <div className={`${NOTE_CLS} mb-1`}>干支 × 七元 → 值日宿(当前 {cur.gz || "—"}·{cur.yuan || "—"}元 高亮)。</div>
                <div className="max-h-[380px] overflow-auto">
                  <XqTable
                    head={["干支", ...[1, 2, 3, 4, 5, 6, 7].map((e) => `${e}元`)]}
                    rows={ri.map((row) => [
                      <span className={hiClass(row.ganzhi === cur.gz)}>{row.ganzhi}</span>,
                      ...row.cells.map((cell, i) => <span className={hiClass(row.ganzhi === cur.gz && cur.yuan === i + 1)}>{cell}</span>),
                    ])}
                  />
                </div>
              </div>
            );
          }
          if (k === "yue") {
            return (
              <div>
                <div className={`${NOTE_CLS} mb-1`}>年禽曜 × 农历月 → 月禽({settings.monthVerse}版口诀)。</div>
                <XqTable
                  head={["年禽曜", ...MONTHS]}
                  rows={yue.map((row) => [`${row.yao}曜`, ...row.cells])}
                />
              </div>
            );
          }
          return (
            <div>
              <div className={`${NOTE_CLS} mb-1`}>上元1864 / 中元1924 / 下元1984,一年一宿(当前 {cur.year || "—"} 高亮)。</div>
              <div className="grid grid-cols-[repeat(auto-fill,minmax(96px,1fr))] gap-1">
                {nian.map((n) => (
                  <span key={n.year} className={n.year === cur.year ? "text-xs font-bold text-xy-accent" : "text-xs"}>
                    <i className="mr-1 not-italic text-xy-text-muted">{n.year}</i>{n.name}
                  </span>
                ))}
              </div>
            </div>
          );
        }}
      />
    </Card>
  );
}

export function ChaiziTab() {
  const [chaiziNum, setChaiziNum] = useState(8);
  const [chaiziStrokes, setChaiziStrokes] = useState("横,竖,撇,捺");
  const strokes = `${chaiziStrokes}`.split(/[,，、\s]+/).map((x) => x.trim()).filter(Boolean);
  const strokeYaos = strokes.map((x) => STROKE_YAO_MAP[x]).filter(Boolean);
  const r = chaiziChart(chaiziNum, strokeYaos) as ChaiziChartResult;
  return (
    <div>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="拆字演禽(八门)· 独立起盘" titleAs="h4" />
        <div className={KV_CLS}>
          报数：<ShadcnInput
            aria-label="报数"
            type="number"
            min={1}
            value={chaiziNum}
            className="ml-1.5 inline-block h-auto w-[90px] px-1.5 py-0.5 text-xs"
            onChange={(e) => setChaiziNum(parseInt(e.target.value, 10) || 1)}
          />
        </div>
        <div className={KV_CLS}>
          笔顺(逗号分隔)：<ShadcnInput
            aria-label="笔顺"
            value={chaiziStrokes}
            className="ml-1.5 inline-block h-auto w-[200px] px-1.5 py-0.5 text-xs"
            onChange={(e) => setChaiziStrokes(e.target.value)}
          />
        </div>
        <div className={NOTE_CLS}>笔画配政：{Object.values(STROKE_LABELS).join("、")}</div>
        <div className={DIVIDER_CLS} />
        <div className={CHIP_ROW_CLS}>{renderXqChip("遇星(彼)", r.yuXing)}{renderXqChip("主星(我)", r.zhuXing)}</div>
        <div className={KV_CLS}>流星(过程)：{r.liuXing.length ? r.liuXing.map((x) => x.name).join(" → ") : "—"}</div>
        <div className={NOTE_CLS}>断：主星=我/体、遇星=彼/用、日禽=彼我共用、流星=过程;看三星五行生克 + 禽性吞啖锁泊格局。</div>
      </Card>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="八门(事类方向 · 吉凶加权)" titleAs="h4" />
        <XqTable head={["门", "吉凶", "事类"]} rows={BAMEN_LIST.map((b) => [b.name, b.ji, b.use])} />
      </Card>
    </div>
  );
}

export function XiuyaoTab() {
  const [xiuyaoMing, setXiuyaoMing] = useState("昴");
  const [xiuyaoOther, setXiuyaoOther] = useState("角");
  const sj = sanjiu(xiuyaoMing) as { ming: string; ye: string; tai: string } | null;
  const xx = xiangXing(xiuyaoMing, xiuyaoOther) as { distance: number; key: string | null; meaning: string } | null;
  const select27 = (label: string, value: string, onChange: (v: string) => void) => (
    <FieldSelect
      ariaLabel={label}
      value={value}
      onChange={onChange}
      options={XIUYAO_LIST.map((host) => ({ value: host, label: host }))}
    />
  );
  return (
    <div>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="宿曜道 · 三九秘法(27 宿去牛)" titleAs="h4" />
        <div className={KV_CLS}>本命宿：{select27("本命宿", xiuyaoMing, setXiuyaoMing)}</div>
        <div className={DIVIDER_CLS} />
        {sj ? (
          <div className="flex flex-wrap gap-x-3.5 gap-y-1 text-[13px]">
            <span>命 <b>{sj.ming}</b></span>
            <span>业(前世) <b>{sj.ye}</b></span>
            <span>胎(来世) <b>{sj.tai}</b></span>
          </div>
        ) : null}
        <div className={NOTE_CLS}>三九：本命宿为「命」,每 9 宿取一 → 第 9 宿=业、第 18 宿=胎,三段各 9 宿覆盖 27(三世因缘)。</div>
      </Card>
      <Card size="sm" className={YANFA_CARD}>
        <SectionHeader title="人际相性(729 通)" titleAs="h4" />
        <div className={KV_CLS}>对方本命宿：{select27("对方本命宿", xiuyaoOther, setXiuyaoOther)}</div>
        <div className={KV_CLS}>相性：{xx ? <b>{xx.key ? `${xx.key}(${xx.meaning})` : xx.meaning}</b> : "—"}</div>
        <div className={NOTE_CLS}>十一字：{Object.entries(XIANGXING_MEANING).map(([k, v]) => `${k}=${v}`).join("、")}</div>
        <div className={NOTE_CLS}>(本命宿=旧历月朔日之宿顺数生日数;朔日值宿锚表待纸本,此处由用户指定本命宿。)</div>
      </Card>
    </div>
  );
}
