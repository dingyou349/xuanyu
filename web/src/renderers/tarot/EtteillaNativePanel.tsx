import { Input as ShadcnInput } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { NativeSelect as ShadcnNativeSelect } from "@/components/ui/native-select";
import { Textarea as ShadcnTextarea } from "@/components/ui/textarea";
import { useEffect, useRef, useState } from "react";
import {
  ETTEILLA_SPREADS,
  createEtteillaTextExport,
  makeEtteillaRequest,
  requestNativeEtteillaReport,
  type EtteillaNativeReport,
  type EtteillaReversal,
  type EtteillaSpread,
  type EtteillaTiming,
} from "./etteillaNative";
import {
  ETTEILLA_SNAPSHOT_KEY,
  compareEtteillaSnapshotWithNative,
  makeEtteillaSnapshot,
  parseEtteillaSnapshot,
  type EtteillaSnapshot,
} from "./etteillaSnapshot";
import type { EtteillaRequest } from "./etteillaNative";
import { XQToastNotice } from "../../components/xq-ui/XQToast";
import { newEntropySeed, seedDisplayText, TAROT_ENTROPY_BYTES } from "../../platform/castRandom";

export interface EtteillaNativePanelProps {
  onBack: () => void;
  onReading?: (result: EtteillaNativeReport, request: EtteillaRequest) => void;
  initialSnapshot?: unknown;
}

export async function exportEtteillaReportTxt(report: EtteillaNativeReport): Promise<void> {
  const text = createEtteillaTextExport(report);
  const filename = "horosa-etteilla-" + report.reading.seed.replace(/[^a-z0-9_-]/gi, "_").slice(0, 48) + ".txt";
  if (
    typeof File !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function"
  ) {
    const file = new File([text], filename, { type: "text/plain;charset=utf-8" });
    if (navigator.canShare({ files: [file] })) {
      await navigator.share({ files: [file], title: "玄语 Etteilla 塔罗报告" });
      return;
    }
  }
  const url = URL.createObjectURL(new Blob([text], { type: "text/plain;charset=utf-8" }));
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = filename;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    try {
      anchor.click();
    } finally {
      anchor.remove();
    }
  } finally {
    URL.revokeObjectURL(url);
  }
}

const controlStyle = { display: "flex", flexDirection: "column" as const, gap: 6 };
const gridStyle = {
  display: "grid",
  gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 210px), 1fr))",
  gap: 12,
};
const sectionStyle = {
  background: "var(--xq-secondary-system-background, rgba(90, 84, 128, 0.08))",
  border: "1px solid var(--xq-separator, rgba(128,128,128,.18))",
  borderRadius: 14,
  padding: 16,
  display: "grid",
  gap: 12,
};

export function EtteillaNativePanel({ onBack, onReading, initialSnapshot }: EtteillaNativePanelProps) {
  const [spreadType, setSpreadType] = useState<EtteillaSpread>("three");
  const [seed, setSeed] = useState("");
  const [question, setQuestion] = useState("");
  const [reversals, setReversals] = useState(true);
  const [reversalGen, setReversalGen] = useState<EtteillaReversal>("shuffle");
  const [showBottomCard, setShowBottomCard] = useState(false);
  const [showCutCard, setShowCutCard] = useState(false);
  const [majorsOverlay, setMajorsOverlay] = useState(false);
  const [timingMethod, setTimingMethod] = useState<EtteillaTiming>("suit_unit");
  const [significator, setSignificator] = useState<"none" | "male" | "female">("none");
  const [clarifier, setClarifier] = useState(false);
  const [result, setResult] = useState<EtteillaNativeReport | null>(null);
  const [lastRequest, setLastRequest] = useState<EtteillaRequest | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const requestEpoch = useRef(0);
  const skipInvalidation = useRef(false);
  const initialRestoreStarted = useRef(false);

  // Changing any input invalidates both the report and any unfinished request.
  useEffect(() => {
    if (skipInvalidation.current) {
      skipInvalidation.current = false;
      return;
    }
    requestEpoch.current += 1;
    setBusy(false);
    setResult(null);
    setLastRequest(null);
    setError("");
    setNotice("");
  }, [spreadType, seed, question, reversals, reversalGen, showBottomCard,
      showCutCard, majorsOverlay, timingMethod, significator, clarifier]);
  useEffect(() => () => { requestEpoch.current += 1; }, []);

  async function draw() {
    const settings = {
      question,
      reversals,
      reversalGen,
      showBottomCard,
      showCutCard,
      majorsOverlay,
      timingMethod,
      sig: significator === "none"
        ? { mode: "none" as const }
        : { mode: "etteilla" as const, gender: significator },
    };
    const version = ++requestEpoch.current;
    setResult(null);
    setLastRequest(null);
    setError("");
    setNotice("");
    setBusy(true);
    try {
      const selectedSeed = seed || newEntropySeed(TAROT_ENTROPY_BYTES);
      const request = makeEtteillaRequest(spreadType, selectedSeed, settings, clarifier);
      const native = await requestNativeEtteillaReport(request);
      if (version !== requestEpoch.current) return;
      setResult(native);
      setLastRequest(request);
      onReading?.(native, request);
    } catch (err) {
      if (version === requestEpoch.current) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      if (version === requestEpoch.current) setBusy(false);
    }
  }

  async function restoreSnapshot(raw: unknown) {
    const version = ++requestEpoch.current;
    setBusy(true);
    setResult(null);
    setLastRequest(null);
    setError("");
    setNotice("");
    try {
      const snapshot = parseEtteillaSnapshot(raw);
      // Recompute from Rust before displaying cached output, including chart archives.
      const native = await requestNativeEtteillaReport(snapshot.request);
      if (version !== requestEpoch.current) return;
      compareEtteillaSnapshotWithNative(snapshot, native);
      const opts = snapshot.request.settings;
      // No state change means no dependency effect will run, so do not leave
      // the one-use guard armed for an unrelated future manual edit.
      skipInvalidation.current =
        spreadType !== snapshot.request.spreadType ||
        seed !== snapshot.request.seed ||
        question !== opts.question ||
        reversals !== opts.reversals ||
        reversalGen !== opts.reversalGen ||
        showBottomCard !== opts.showBottomCard ||
        showCutCard !== opts.showCutCard ||
        majorsOverlay !== opts.majorsOverlay ||
        timingMethod !== opts.timingMethod ||
        significator !== (opts.sig.mode === "etteilla" ? opts.sig.gender : "none") ||
        clarifier !== snapshot.request.reportOptions.clarifier;
      setSpreadType(snapshot.request.spreadType);
      setSeed(snapshot.request.seed);
      setQuestion(opts.question);
      setReversals(opts.reversals);
      setReversalGen(opts.reversalGen);
      setShowBottomCard(opts.showBottomCard);
      setShowCutCard(opts.showCutCard);
      setMajorsOverlay(opts.majorsOverlay);
      setTimingMethod(opts.timingMethod);
      setSignificator(opts.sig.mode === "etteilla" ? opts.sig.gender! : "none");
      setClarifier(snapshot.request.reportOptions.clarifier);
      setResult(native);
      setLastRequest(snapshot.request);
      setNotice("已由 Rust 按原始种子与参数重新验算，报告验证一致后恢复");
      onReading?.(native, snapshot.request);
    } catch (err) {
      if (version === requestEpoch.current)
        setError(err instanceof Error ? err.message : String(err));
    } finally {
      if (version === requestEpoch.current) setBusy(false);
    }
  }

  useEffect(() => {
    if (initialRestoreStarted.current) return;
    initialRestoreStarted.current = true;
    if (initialSnapshot != null) void restoreSnapshot(initialSnapshot);
  }, []);

  function saveSnapshot() {
    if (!lastRequest || !result) return;
    try {
      const snapshot = makeEtteillaSnapshot(lastRequest, result);
      localStorage.setItem(ETTEILLA_SNAPSHOT_KEY, JSON.stringify(snapshot));
      setNotice("原生报告及完整排盘参数已保存到此设备本地快照");
      setError("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "本地快照写入失败");
    }
  }

  function loadSnapshot() {
    try {
      const saved = localStorage.getItem(ETTEILLA_SNAPSHOT_KEY);
      if (!saved) throw new Error("未找到此设备的 Etteilla 原生排盘快照");
      void restoreSnapshot(JSON.parse(saved));
    } catch (err) {
      setError(err instanceof Error ? err.message : "本地快照读取失败");
    }
  }

  function deleteSnapshot() {
    try {
      localStorage.removeItem(ETTEILLA_SNAPSHOT_KEY);
      setNotice("已清除此设备的 Etteilla 本地快照，不影响当前报告或其他牌系");
      setError("");
    } catch {
      setError("无法删除本地快照，请检查存储权限");
    }
  }
  async function copyReport() {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(createEtteillaTextExport(result));
      setNotice("完整报告已复制到剪贴板");
    } catch {
      setError("剪贴板权限不可用；可以在下方报告框中手动选择和复制");
    }
  }

  async function exportTxt() {
    if (!result) return;
    try {
      await exportEtteillaReportTxt(result);
      setNotice("已发起 TXT 报告导出，请在系统分享或下载界面确认保存");
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const check = (label: string, checked: boolean, change: (next: boolean) => void) => (
    <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
      <Checkbox checked={checked} onCheckedChange={change} />
      {label}
    </label>
  );

  return (
    <section aria-label="埃蒂拉原生塔罗工作区" style={{ display: "grid", gap: 16, padding: 12 }}>
      <div style={{ display: "flex", justifyContent: "space-between", gap: 12, flexWrap: "wrap" }}>
        <div>
          <h3>Grand Etteilla · 原生 78 张排盘</h3>
          <p>由 Rust 执行洗牌、排盘、解读和完整报告；不使用浏览器随机抽牌替代。</p>
        </div>
        <ShadcnButton unstyled type="button" onClick={onBack}>返回常规塔罗</ShadcnButton>
      </div>

      <div style={sectionStyle}>
        <div style={gridStyle}>
          <label style={controlStyle}>
            牌阵
            <ShadcnNativeSelect unstyled aria-label="埃蒂拉牌阵" value={spreadType}
              onChange={e => setSpreadType(e.target.value as EtteillaSpread)}>
              {ETTEILLA_SPREADS.map(item =>
                <option key={item.value} value={item.value}>{item.label}</option>)}
            </ShadcnNativeSelect>
          </label>
          <label style={controlStyle}>
            随机种子（留空时自动生成）
            <ShadcnInput unstyled aria-label="埃蒂拉随机种子" value={seed}
              onChange={e => setSeed(e.target.value)} placeholder="留空随机；固定种子可复现结果" />
          </label>
          <label style={controlStyle}>
            指示牌
            <ShadcnNativeSelect unstyled aria-label="埃蒂拉指示牌" value={significator}
              onChange={e => setSignificator(e.target.value as "none" | "male" | "female")}>
              <option value="none">不指定</option>
              <option value="male">男性（Etteilla 0）</option>
              <option value="female">女性（Etteilla 7）</option>
            </ShadcnNativeSelect>
          </label>
          <label style={controlStyle}>
            计时规则
            <ShadcnNativeSelect unstyled aria-label="埃蒂拉计时规则" value={timingMethod}
              onChange={e => setTimingMethod(e.target.value as EtteillaTiming)}>
              <option value="suit_unit">花色单位</option>
              <option value="major_number">大牌数字</option>
              <option value="major_zodiac">大牌星座</option>
              <option value="decan_full">完整旬星</option>
              <option value="ace_hunt">Ace 寻牌</option>
            </ShadcnNativeSelect>
          </label>
          <label style={controlStyle}>
            逆位产生方式
            <ShadcnNativeSelect unstyled aria-label="埃蒂拉逆位方式" value={reversalGen} disabled={!reversals}
              onChange={e => setReversalGen(e.target.value as EtteillaReversal)}>
              <option value="shuffle">洗牌决定</option>
              <option value="fingers3">三指定牌</option>
              <option value="all">全部逆位</option>
            </ShadcnNativeSelect>
          </label>
        </div>
        <label style={controlStyle}>
          占问主题
          <ShadcnInput unstyled aria-label="埃蒂拉占问主题" value={question}
            onChange={e => setQuestion(e.target.value)} placeholder="选填" />
        </label>
        <div style={gridStyle}>
          {check("启用逆位", reversals, setReversals)}
          {check("显示牌底牌", showBottomCard, setShowBottomCard)}
          {check("显示切牌", showCutCard, setShowCutCard)}
          {check("大牌加盖", majorsOverlay, setMajorsOverlay)}
          {check("澄清牌", clarifier, setClarifier)}
        </div>
        <ShadcnButton unstyled type="button" onClick={draw} disabled={busy}
          aria-label="原生埃蒂拉抽牌并生成完整报告">
          {busy ? "原生排盘计算中…" : "原生抽牌 · 生成完整报告"}
        </ShadcnButton>
      </div>

        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <ShadcnButton unstyled type="button" onClick={saveSnapshot} disabled={!result || !lastRequest}>
            保存本机原生快照
          </ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={loadSnapshot} disabled={busy}>
            从本机快照恢复并验证
          </ShadcnButton>
          <ShadcnButton unstyled type="button" onClick={deleteSnapshot}>删除本机快照</ShadcnButton>
        </div>      {error && <p role="alert">{error}</p>}
      <XQToastNotice message={notice} onConsumed={() => setNotice("")} />

      {result && (
        <section aria-label="埃蒂拉原生结果" style={sectionStyle}>
          <h4>{result.reading.spreadTitle} · {result.reading.draws.length} 张</h4>
          <p title={result.reading.seed}>随机种子：{seedDisplayText(result.reading.seed)}</p>
          <div style={gridStyle}>
            {result.reading.draws.map((draw, index) => (
              <div key={index} style={sectionStyle}>
                <strong>{draw.position.label} · {draw.card.name_cn}</strong>
                <span>{draw.card.name_en}（{draw.isReversed ? "逆位" : "正位"}{draw.crossed ? " · 横置" : ""}）</span>
                {draw.position.meaning && <small>{draw.position.meaning}</small>}
              </div>
            ))}
          </div>
          <div style={{ display: "flex", gap: 12, flexWrap: "wrap" }}>
            <ShadcnButton unstyled type="button" onClick={copyReport}>复制完整报告</ShadcnButton>
            <ShadcnButton unstyled type="button" onClick={exportTxt}>导出 TXT 报告</ShadcnButton>
          </div>
          <label style={controlStyle}>
            完整报告（可选中复制）
            <ShadcnTextarea unstyled aria-label="埃蒂拉完整报告文本" readOnly rows={20}
              value={result.reportPreview} style={{ width: "100%", minHeight: 250, resize: "vertical" }} />
          </label>
        </section>
      )}
    </section>
  );
}
