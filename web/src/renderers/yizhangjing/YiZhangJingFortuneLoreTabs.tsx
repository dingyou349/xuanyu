import { Table as SharedTable, TableCell as Td } from "@/components/ui/table";
import {
  BRANCHES, ZODIAC, STARS, xunShenAt, xiaoxianStarAtDir, YIZHANGJING_LORE,
  type YiZhangJingModel,
} from "../../platform/yizhangjing";
import { FieldSelect } from "../../components/shared";
import type { yiZhangJingPeriodAt } from "./yizhangjingCalculation";
import { YzjCard, YzjKv } from "./YiZhangJingCoreTabs";
import {
  MONTH_LABELS, stripParen,
  type YiZhangJingDayStarPick, type YiZhangJingFlowSubPoint, type YiZhangJingHourDetail,
  type YiZhangJingHourGroupPick, type YiZhangJingLoreMap, type YiZhangJingShenshaHit,
  type YiZhangJingTongxianRow, type YiZhangJingXunRole,
} from "./yizhangjingTypes";

const LORE = YIZHANGJING_LORE as YiZhangJingLoreMap;

function renderTongxian(m: YiZhangJingModel) {
  const tongxian = (m.tongxian || []) as YiZhangJingTongxianRow[];
  if (!tongxian.length) {
    if (m.chart.startAge > 1) return null;
    return (
      <YzjCard title="童限">
        <p className="yizhangjing-info-note">1岁起运，无童限。</p>
      </YzjCard>
    );
  }
  return (
    <YzjCard title="童限（未交大运·一律逆行·一宫一年）">
      <SharedTable density="compact" wrap aria-label="童限">
        <thead><tr><th>虚岁</th><th>宫·星</th></tr></thead>
        <tbody>
          {tongxian.map((t) => (
            <tr key={t.age}>
              <th scope="row">{t.age}</th>
              <Td>{stripParen(t.palace)}·{t.star}（{t.dao}·{t.grade}）</Td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
    </YzjCard>
  );
}

/** 运限页：童限 + 大限 + 小限/流年十二神（逐年法互斥）+ 流月流日流时。 */
export function renderYiZhangJingDayun(
  m: YiZhangJingModel,
  flowYearIdx: number,
  setFlowYearIdx: (v: number) => void,
  period: ReturnType<typeof yiZhangJingPeriodAt>,
  referenceDate?: string,
) {
  const c = m.chart;
  const showXiao = m.annualMethod !== "liunian";
  const showLiunian = m.annualMethod !== "xiaoxian";
  const xiaoDir = m.xiaoDir === "always" ? "always" : "chart";
  const rows: { age: number; star: string }[] = [];
  for (let a = 1; a <= 12; a++) {
    rows.push({ age: a, star: xiaoxianStarAtDir(c.xiaoStartIdx, c.dir, a, xiaoDir) });
  }
  const flowIdx = flowYearIdx;
  const marks: Record<number, string> = {};
  const mk = (i: number, ch: string) => { marks[i] = (marks[i] || "") + ch; };
  mk(c.fourIdx.year, "年"); mk(c.fourIdx.month, "月"); mk(c.fourIdx.day, "日"); mk(c.fourIdx.time, "时"); mk(c.mingIdx, "命");
  const flowStar = STARS[flowIdx];
  const flowYunshi = (m.liunianYunshi && m.liunianYunshi[BRANCHES[flowIdx]]) || "";
  const xunRoles = (m.xunRoles || []) as YiZhangJingXunRole[];
  const flowSub = m.flowSub as { month: YiZhangJingFlowSubPoint; day: YiZhangJingFlowSubPoint; time: YiZhangJingFlowSubPoint } | undefined;

  return (
    <div className="grid min-w-0 gap-2">
      {period && (
        <p className="yizhangjing-info-note">
          {referenceDate} · {period.year}年 · {period.age}虚岁
          {period.limit ? ` · 大限 ${period.limit.star}` : period.childhood ? ` · 童限 ${period.childhood.star}` : ""}
          {" · "}{period.annual.label}
        </p>
      )}
      {m.annualMethod ? (
        <p className="yizhangjing-info-note">逐年法：当前只用「{m.annualMethod === "liunian" ? "流年十二神" : "小限"}」一套（文献明训二者不并用）。</p>
      ) : null}
      {renderTongxian(m)}
      <YzjCard title={`大限（从月宫起·一宫${c.opts.N}年·${c.dirText}）`}>
        <SharedTable density="compact" wrap aria-label="大限">
          <thead><tr><th>虚岁</th><th>宫·星·道</th><th>运×时断语</th></tr></thead>
          <tbody>
            {m.dayun.map((d, i) => (
              <tr key={i} aria-current={period?.limit === d ? "true" : undefined}>
                <Td>{d.from}–{d.to}</Td>
                <Td>{d.branch}·<b>{d.star}</b><br /><span className="text-xy-text-secondary">{d.dao}·{d.grade}{d.wuxing ? "·" + d.wuxing : ""}</span></Td>
                <Td>{d.yunshi || "—"}</Td>
              </tr>
            ))}
          </tbody>
        </SharedTable>
      </YzjCard>
      {showXiao ? (
        <YzjCard title={`小限（一宫一年·起${c.xiaoStartLabel}·${xiaoDir === "always" ? "一律顺行" : "随盘向"}）`}>
          <SharedTable density="compact" wrap aria-label="小限">
            <thead><tr><th>虚岁</th><th>小限星</th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.age} data-xiao-age={r.age}><th scope="row">{r.age}</th><Td>{r.star}</Td></tr>
              ))}
            </tbody>
          </SharedTable>
          <p className="yizhangjing-info-note">第13岁起循环，规律同上。</p>
        </YzjCard>
      ) : null}
      {showLiunian ? (
        <YzjCard title={`流年十二神（${c.opts.flowSet === "A" ? "甲组·太阳系" : c.opts.flowSet === "B" ? "乙组·六合系" : "丙组·岁破系"}）`}>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <FieldSelect<number>
              label="流年地支"
              ariaLabel="流年地支"
              density="compact"
              value={flowIdx}
              onChange={(val) => setFlowYearIdx(val)}
              options={BRANCHES.map((b, i) => ({ value: i, label: `${b}${ZODIAC[i]}年` }))}
            />
          </div>
          <SharedTable density="compact" wrap aria-label="流年十二神">
            <thead><tr><th>地支</th><th>值神</th></tr></thead>
            <tbody>
              {BRANCHES.map((b, i) => (
                <tr key={i} data-liunian-branch={i}>
                  <th scope="row" data-marked={marks[i] ? "" : undefined}>{b}{ZODIAC[i]}{marks[i] ? "·" + marks[i] : ""}</th>
                  <Td>{xunShenAt(flowIdx, i, c.opts.flowSet)}</Td>
                </tr>
              ))}
            </tbody>
          </SharedTable>
          {xunRoles.length ? (
            <p className="yizhangjing-info-note">巡宫四位：{xunRoles.map((r) => `${r.pillar}${r.role}=${r.shen}`).join("　")}</p>
          ) : null}
          {flowYunshi ? <p className="yizhangjing-info-note">运×时（论流年用月柱星{m.monthStar}×流年星{flowStar}）：{flowYunshi}</p> : null}
          <p className="yizhangjing-info-note">流年落「{BRANCHES[flowIdx]}{ZODIAC[flowIdx]}」，以其上起太岁顺布十二神；表头标「年/月/日/时/命」处即四柱与命宫落宫值神。</p>
        </YzjCard>
      ) : null}
      {flowSub ? (
        <YzjCard title="流月·流日·流时（一律顺行）">
          <YzjKv label="流月">{flowSub.month.branch}·{flowSub.month.star}</YzjKv>
          <YzjKv label="流日">{flowSub.day.branch}·{flowSub.day.star}</YzjKv>
          <YzjKv label="流时">{flowSub.time.branch}·{flowSub.time.star}</YzjKv>
          <p className="yizhangjing-info-note">流年宫起正月→初一→子时顺行（示本命年流值，切流年支后随之变）。</p>
        </YzjCard>
      ) : null}
    </div>
  );
}

/** 神煞页（合参层·非原生）：按人事宫聚合本盘落入之神煞与断语。 */
export function renderYiZhangJingShensha(m: YiZhangJingModel) {
  const hits = (m.shenshaHits || []) as YiZhangJingShenshaHit[];
  if (!hits.length) {
    return (
      <YzjCard title="神煞入人事十二宫（合参层）">
        <p className="yizhangjing-info-note">本盘未定位到可入宫之合参神煞。</p>
      </YzjCard>
    );
  }
  const groups: { palace: string; branch: string; star: string; items: YiZhangJingShenshaHit[] }[] = [];
  const idx: Record<string, number> = {};
  hits.forEach((h) => {
    if (idx[h.palace] == null) {
      idx[h.palace] = groups.length;
      groups.push({ palace: h.palace, branch: h.branch, star: h.star, items: [] });
    }
    groups[idx[h.palace]].items.push(h);
  });
  return (
    <YzjCard title="神煞入人事十二宫（合参层）">
      <p className="yizhangjing-info-note">通用命理合参层：由生年支／日干／月支／日柱旬定位各神煞落地支，落坐哪一人事宫方现该宫断语（仅列本盘落宫，非全表罗列）。</p>
      <div className="grid gap-2">
        {groups.map((grp) => (
          <div key={grp.palace} className="min-w-0 overflow-hidden rounded-(--xy-radius-sm) border border-xy-border">
            <div className="flex flex-wrap items-baseline justify-between gap-x-2 bg-xy-surface-sunken px-2 py-1.5 font-semibold">
              <span>{stripParen(grp.palace)}</span>
              <span className="text-xs font-medium text-xy-text-secondary">{grp.branch}·{grp.star}</span>
            </div>
            <ul className="divide-y divide-xy-border">
              {grp.items.map((it, k) => (
                <li key={it.name + k} className="grid gap-1 px-2 py-1.5">
                  <div className="flex flex-wrap items-baseline gap-x-2 text-xs">
                    <strong className="text-xy-gold">{it.name}</strong>
                    <span className="text-xy-text-secondary">{it.group}</span>
                  </div>
                  <p>{it.text || "—"}</p>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </YzjCard>
  );
}

/** 诗文页：本月生人诗 / 本时生人 / 时组诗 / 逐日值星 / 时辰细断。 */
export function renderYiZhangJingLore(m: YiZhangJingModel) {
  const c = m.chart;
  const hourMain = LORE.poems?.hourMain?.[c.input.hourBranch] || null;
  const monthPoem = LORE.poems?.month?.[MONTH_LABELS[(m.input && m.input.lunarMonth) || c.input.month]] || null;
  const hg = m.hourGroupPick as YiZhangJingHourGroupPick | null | undefined;
  const ds = m.dayStarPick as YiZhangJingDayStarPick | null | undefined;
  const hd = m.hourDetail as YiZhangJingHourDetail | null | undefined;
  return (
    <div className="grid min-w-0 gap-2">
      {monthPoem ? (
        <YzjCard title="本月生人诗（文献）">
          <p className="whitespace-pre-wrap">{monthPoem.poem}</p>
          <p>{monthPoem.prose}</p>
        </YzjCard>
      ) : null}
      {hourMain ? (
        <YzjCard title="本时生人（文献）">
          <p>{hourMain.text}</p>
        </YzjCard>
      ) : null}
      {hg && hg.poem ? (
        <YzjCard title={`时组诗（${hg.key}）`}>
          <p className="whitespace-pre-wrap">{hg.poem}</p>
        </YzjCard>
      ) : null}
      {ds && ds.text ? (
        <YzjCard title={`逐日值星 · ${ds.star}`}>
          <p className="yizhangjing-info-note">值日：{ds.days}</p>
          <p>{ds.text}</p>
        </YzjCard>
      ) : null}
      {hd && (hd.prose || (hd.poems && hd.poems.length)) ? (
        <YzjCard title={`时辰细断 · ${c.input.hourBranch}时${m.hourSub}${hd.range ? `（${hd.range}）` : ""}`}>
          {hd.prose ? <p>{hd.prose}</p> : null}
          {(hd.poems || []).map((pm, i) => (
            <p key={i} className="whitespace-pre-wrap">{pm}</p>
          ))}
        </YzjCard>
      ) : null}
      <p className="yizhangjing-info-note">古本诗文含旧时代观念，仅作文献保留。</p>
    </div>
  );
}

/** 四柱文献：年/月/日/时四柱各主星的逐星全文，各柱独立成卡。 */
export function renderYiZhangJingSiZhuLore(m: YiZhangJingModel) {
  const labels = ["年柱 · 祖上", "月柱 · 父母事业", "日柱 · 夫妻", "时柱 · 自身主星"];
  const pillars = m.chart.pillars;
  const anyFull = pillars.some((p) => Boolean(LORE.starFull?.[p.star]));
  return (
    <div className="grid min-w-0 gap-2">
      {pillars.map((p, i) => {
        const full = LORE.starFull?.[p.star] || "";
        return (
          <YzjCard key={i} title={`${labels[i]} · ${p.star}`}>
            {full
              ? <pre className="yizhangjing-info-prose">{full}</pre>
              : <p className="yizhangjing-info-note">暂无该星逐星全文。</p>}
          </YzjCard>
        );
      })}
      {anyFull ? <p className="yizhangjing-info-note">古本诗文含旧时代观念，仅作文献保留。</p> : null}
    </div>
  );
}
