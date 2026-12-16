import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Button as ShadcnButton } from "@/components/ui/button";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useEffect, useMemo, useRef, useState } from "react";
import { invokeUniversalBackendRpc } from "../../platform/tauriBridge";
import type { PalaceEvaluation } from "./qimenEvaluator";
import {
  isRawFaPan,
  isValidFaSourceAnalysis,
  type FaRpcReply,
  type FaSourceAnalysis,
  type RawFaPan,
} from "./qimenFaTypes";
import { isRecord } from "./qimenTypes";

// 星阙 DunJiaFaCalc 的宫号是 FaCalc 内部九宫序号（巽1、离2…乾9），不可混用洛书数字。
const FA_PALACE: Record<string, number> = { 巽: 1, 離: 2, 离: 2, 坤: 3, 震: 4, 中: 5, 兌: 6, 兑: 6, 艮: 7, 坎: 8, 乾: 9 };

async function source(method: string, pan: unknown, family = "calc", ctx?: unknown): Promise<unknown> {
  const r = await invokeUniversalBackendRpc<FaRpcReply>("dunjia/fa-p1-original-native", {
    family,
    method,
    args: ctx === undefined ? [pan] : [pan, ctx],
  });
  if (!r || r.ResultCode !== 0 || r.fullQimenModuleAvailable !== false) {
    throw Error("荀爽法奇门计算暂未完成，请稍后重试");
  }
  return r.Result;
}

const value = (v: string) => (v === "—" || v === "未录" ? "" : v);
// 真正的六十甲子均是阴阳同奇偶；缺失或非法四柱不能启动 P3 分论。
const GAN = "甲乙丙丁戊己庚辛壬癸";
const ZHI = "子丑寅卯辰巳午未申酉戌亥";
const isValidGanzhi = (v: unknown) =>
  typeof v === "string" &&
  Array.from(v).length === 2 &&
  GAN.indexOf(v[0]) >= 0 &&
  ZHI.indexOf(v[1]) >= 0 &&
  GAN.indexOf(v[0]) % 2 === ZHI.indexOf(v[1]) % 2;

export function QiMenFaP1NativePanel({
  evaluations,
  pan: rawPan,
}: {
  evaluations: PalaceEvaluation[];
  pan?: unknown;
}) {
  const [result, setResult] = useState<FaSourceAnalysis | null>(null);
  const [status, setStatus] = useState("");
  const [selected, setSelected] = useState("巽");
  const [topic, setTopic] = useState("wealth");
  const [chartCategory, setChartCategory] = useState("shi");
  const rawFaPan = isRawFaPan(rawPan) ? rawPan : null;
  const rawGz = rawFaPan && isRecord(rawFaPan.ganzhi) ? rawFaPan.ganzhi : null;
  const hasOriginalGanzhi = Boolean(
    rawFaPan && rawGz && ["year", "month", "day", "time"].every((k) => isValidGanzhi(rawGz[k])),
  );
  const mobilePan = useMemo(() => {
    const rows = evaluations.filter((x) => FA_PALACE[x.pKey] != null);
    const cells = rows.map((x) => ({
      palaceNum: FA_PALACE[x.pKey],
      isCenter: FA_PALACE[x.pKey] === 5,
      tianGan: value(x.tian),
      diGan: value(x.di),
      god: value(x.shen),
      door: value(x.men),
      tianXing: value(x.xing),
    }));
    const block = (key: keyof PalaceEvaluation) => rows.filter((x) => Boolean(x[key])).map((x) => FA_PALACE[x.pKey]);
    const tianPan = Object.fromEntries(cells.map((c) => [c.palaceNum, c.tianGan]));
    const diPan = Object.fromEntries(cells.map((c) => [c.palaceNum, c.diGan]));
    return {
      cells,
      tianPan,
      diPan,
      jiXingPalaces: block("jiXing"),
      ruMuPalaces: block("ruMu"),
      menPo: { palaces: block("menPo") },
      kongWangPalaces: block("isKong"),
    };
  }, [evaluations]);
  const pan: RawFaPan = rawFaPan ?? mobilePan;
  const fingerprint = JSON.stringify(pan);
  const latest = useRef("");
  latest.current = JSON.stringify([fingerprint, topic, chartCategory]);
  useEffect(() => {
    setResult(null);
    setStatus("");
  }, [fingerprint]);

  const calculate = async () => {
    setStatus("");
    setResult(null);
    if (!Array.isArray(pan.cells) || pan.cells.length < 8) {
      setStatus("真实奇门盘宫位不足八宫，无法进行危险、五合和伏反吟计算。");
      return;
    }
    try {
      const key = latest.current;
      const data = await source(
        hasOriginalGanzhi ? "buildFaQimenAnalysis" : "buildFaP1P2NativeBatch",
        pan,
        "calc",
        { topic, chartCategory },
      );
      if (key !== latest.current) return;
      if (!isValidFaSourceAnalysis(data)) throw Error("荀爽法奇门返回数据不完整，请重试");
      setResult(data);
      setStatus("荀爽法奇门判读已更新。");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : String(e));
    }
  };

  const group = (result?.dangers || []).filter((x) => x.palaceName === selected);
  const jiehua = result?.jieHua?.find((x) => x.palaceName === selected);
  return (
    <section aria-label="奇门荀爽法判读" style={{ marginTop: 14, padding: 12, borderTop: "1px solid var(--xy-border)" }}>
      <h4>荀爽法奇门判读</h4>
      {!hasOriginalGanzhi && <p>财富、事业和婚恋分论需要完整四柱，请补齐后重新起盘。</p>}
      <label>
        预测主题{" "}
        <ShadcnNativeSelect
          unstyled
          aria-label="荀爽法奇门预测主题"
          value={topic}
          onChange={(e) => {
            setTopic(e.target.value);
            setResult(null);
          }}
        >
          <option value="wealth">财富</option>
          <option value="career">事业</option>
          <option value="romance">婚恋</option>
        </ShadcnNativeSelect>
      </label>
      <label>
        盘类别{" "}
        <ShadcnNativeSelect
          unstyled
          aria-label="荀爽法奇门命事盘"
          value={chartCategory}
          onChange={(e) => {
            setChartCategory(e.target.value);
            setResult(null);
          }}
        >
          <option value="shi">事盘</option>
          <option value="ming">命盘</option>
        </ShadcnNativeSelect>
      </label>
      <ShadcnButton unstyled type="button" onClick={() => void calculate()}>
        计算荀爽法判读
      </ShadcnButton>
      {status && <p role="status">{status}</p>}
      {result && (
        <div aria-label="奇门荀爽法计算结果">
          <p>
            伏吟／反吟：{result.panType?.type || "非伏反吟"} — {result.panType?.text || "当前盘未满足该格定义"}
          </p>
          <p>
            六害：{result.dangers.length}条；天盘五合：{result.wuHe?.pairs?.length || 0}对；天地盘合：
            {result.wuHe?.tianDiHe?.length || 0}宫
          </p>
          <RadioGroup<string> className="flex flex-wrap" aria-label="法奇门八宫切换" value={selected} onValueChange={setSelected}>
            {["巽", "离", "坤", "震", "兑", "艮", "坎", "乾"].map((palace) => (
              <RadioGroupItem variant="segment" nativeButton render={<button type="button" />} key={palace} value={palace}>
                {palace}宫
              </RadioGroupItem>
            ))}
          </RadioGroup>
          <section aria-label="荀爽六害本宫原文">
            <h5>{selected}宫 · 当前六害</h5>
            {group.length ? (
              group.map((x, i) => (
                <p key={i}>
                  {x.type}（{x.oneChar}）· {x.symbol} · 危险序位{x.severity}：{x.note}
                </p>
              ))
            ) : (
              <p>当前无六害记载</p>
            )}
          </section>
          <section aria-label="荀爽法解化方案">
            <h5>逐宫解化 · 源推演</h5>
            {jiehua ? (
              <>
                <p>
                  本宫危险序级：{jiehua.worstSeverity}；本宫干：{jiehua.tianGan}，正对地支：{jiehua.duiZhi}
                </p>
                {(jiehua.mie || []).map((x, i) => <p key={i}>{x}</p>)}
                {(jiehua.placements || []).map((x, i) => <p key={i}>{x.where}：{x.text}</p>)}
                {(jiehua.notes || []).map((x, i) => <p key={i}>{x}</p>)}
              </>
            ) : (
              <p>当前宫位无解化条目</p>
            )}
          </section>
          <details>
            <summary>日干、时干与值符值使保护清单</summary>
            {(result.protect || []).map((x, i) => (
              <p key={i}>{x.label}：{x.gan} · {x.palaceName}{x.palaceNum}宫 · {x.advice}</p>
            ))}
          </details>
          <details>
            <summary>十干五合、天地合宫和孤寡化解</summary>
            {(result.wuHe?.pairs || []).map((x, i) => (
              <p key={i}>{x.ganA}{x.ganB}：{x.nameA}{x.palaceA}／{x.nameB}{x.palaceB} · {x.sameP ? "同宫" : "分宫"}</p>
            ))}
            {(result.guGua || []).map((x, i) => (
              <p key={i}>{x.name} · {x.zhi}：{x.jie}</p>
            ))}
          </details>
          {result.yongShen && (
            <section aria-label="荀爽法奇门P3分论">
              <h5>用神定位 · 分论</h5>
              <p>{result.yongShen.yongShenText}</p>
              <p>
                日干：{result.yongShen.dayGan?.symbol} · {result.yongShen.dayGan?.palaceName}宫；时干：
                {result.yongShen.timeGan?.symbol} · {result.yongShen.timeGan?.palaceName}宫
              </p>
              <details open={topic === "wealth"}>
                <summary>财富七要 · 月令／财星／行业</summary>
                <p>{result.wealth?.month?.zhi}月令：{result.wealth?.month?.relation || "无明确关系"}；{result.wealth?.industryHint}</p>
                {(result.wealth?.items || []).map((x, i) => (
                  <p key={i}>{x.name}：{x.note} · {x.symbol} · {x.palaceName}宫 · {x.hazards?.join("、") || "无六害"}</p>
                ))}
                {(result.wealth?.ganCai || []).map((x, i) => (
                  <p key={i}>{x.src}：{x.symbol} · {x.palaceName}宫</p>
                ))}
              </details>
              <details open={topic === "career"}>
                <summary>事业七要 · 符使／年时干</summary>
                <p>{result.career?.industryHint}</p>
                {(result.career?.items || []).map((x, i) => (
                  <p key={i}>{x.name}：{x.note} · {x.palaceName}宫</p>
                ))}
                {[...(result.career?.fuShi || []), ...(result.career?.zhuGan || [])].map((x, i) => (
                  <p key={i}>{x.rel}：{x.symbol || ""} · {x.palaceName}宫</p>
                ))}
              </details>
              <details open={topic === "romance"}>
                <summary>婚恋 · 正缘／桃花／不顺格局</summary>
                {(result.romance?.zhengYuan || []).map((x, i) => (
                  <p key={i}>{x.name}：{x.symbol} · {x.palaceName}宫</p>
                ))}
                <p>沐浴位：{result.romance?.taoHua?.muYu?.zhi} · {result.romance?.taoHua?.muYu?.palaceName}宫</p>
                {(result.romance?.trouble || []).map((x, i) => <p key={i}>{x}</p>)}
                <p>{result.romance?.zhanTaoHua}</p>
              </details>
            </section>
          )}
          <details>
            <summary>十干物象原文</summary>
            {(result.doc || []).map((x) => <p key={x.gan}>{x.gan}：{x.text}</p>)}
          </details>
        </div>
      )}
    </section>
  );
}
