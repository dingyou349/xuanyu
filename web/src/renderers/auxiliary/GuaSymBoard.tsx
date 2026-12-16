import { ExternalLink, Grid3X3 } from "lucide-react";
import { FieldSelect } from "@/components/shared/FieldSelect";
import { ResultFeedback } from "@/components/ui/feedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { useEffect, useMemo, useState } from "react";
import { safeLocalStorageGet, safeLocalStorageSet } from "../shared/rendererStorage";
import { auxiliaryReading } from "./AuxiliaryReading";
import { DualPersonaStudioFrame } from "../../components/workbench/DualPersonaStudioFrame";
import { StudioPlainInsightDeck } from "../../components/workbench/StudioPlainInsightDeck";
import { buildCnTraditionPlainModel } from "./cntraditionPlainInsights";
import { haptic } from "../../mobile/mobileHaptics";
import { GuaHexagramMatrix } from "./GuaSymBoardMatrix";
import {
  GUA8,
  GUA_TYPES,
  GUA_TYPE_INVERSE_KEY,
  deriveGuaYao,
  deriveHuTrigrams,
  loadGuaCatalog,
  loadMeiyiCatalog,
  type Gua64,
  type GuaYaoSet,
  type MeiyiCatalog,
  type GuaCatalog,
  type MeiyiGua,
} from "./guaSym";

/**
 * 辅助菜单 · 八卦类象（原版 `components/gua/GuaSymDesc.js` + `DoubleMeiyiGuaSym` + `MeiyiGuaSym`）。
 *
 * 上下卦取原版 `Gua8` 八经卦，卦型取原版八种（本卦/互卦/上1/上2/下1/下2/旁通/覆卦）；
 * 六爻由原版爻变口径本地推导，卦与类象文本全部来自随包的原版数据文件，缺字段即不渲染。
 */
function YaoChart({ yao }: { yao: number[] | undefined }) {
  if (!Array.isArray(yao)) return null;
  return (
    <span aria-hidden="true" className="flex size-14 shrink-0 items-center justify-center rounded-lg border border-xy-border bg-xy-surface-sunken text-xy-accent">
      {/* 原版卦图自下而上，初爻在底部。 */}
      <span className="flex w-8 flex-col-reverse gap-0.5">
        {yao.map((value, idx) => (
          <span key={idx} className="flex h-0.5 gap-1">
            <span className="flex-1 rounded-full bg-current" />
            {value === 1 ? null : <span className="flex-1 rounded-full bg-current" />}
          </span>
        ))}
      </span>
    </span>
  );
}

function SymbolizeList({ title, items }: { title?: string; items?: string[] }) {
  if (!Array.isArray(items) || items.length === 0) return null;
  return (
    <div>
      {title ? <h3 className={`mb-2 ${auxiliaryReading.subheading}`}>{title}</h3> : null}
      <ul className={auxiliaryReading.list}>
        {items.map((item, idx) => (
          <li key={`${idx}-${item.slice(0, 8)}`} className={auxiliaryReading.item}>{item}</li>
        ))}
      </ul>
    </div>
  );
}

function GuaPanel({ gua, label, empty }: { gua: Gua64 | undefined; label: string; empty: string }) {
  return (
    <Card as="section" aria-label={`${label}取象`} variant="default" className={auxiliaryReading.card}>
      {gua ? (
        <>
          <header className={`${auxiliaryReading.header} flex items-center justify-between gap-3`}>
            <div className="min-w-0 space-y-0.5 wrap-anywhere">
              <p className="text-xs font-medium text-xy-text-secondary">{label}</p>
              <h2 className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-[family-name:var(--xy-font-display)] text-2xl leading-tight font-semibold">{gua.name}</span>
                <span className="text-sm font-normal text-xy-text-secondary">{gua.guaname ? `${gua.guaname} · ` : ""}{gua.abrname}</span>
              </h2>
              {gua.url ? (
                <a href={gua.url} target="_blank" rel="noreferrer" className="group inline-flex items-center gap-1 rounded-sm text-sm text-xy-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xy-focus">
                  <span className="underline decoration-xy-accent/50 underline-offset-4 group-hover:decoration-xy-accent">{gua.desc}</span>
                  <ExternalLink className="size-3.5 shrink-0 opacity-75 transition-opacity group-hover:opacity-100 motion-reduce:transition-none" aria-hidden="true" />
                </a>
              ) : (
                <p className="text-sm text-xy-text-secondary">{gua.desc}</p>
              )}
            </div>
            <YaoChart yao={gua.yao} />
          </header>
          <CardContent className="py-4"><SymbolizeList items={gua.symbolize} /></CardContent>
        </>
      ) : (
        <CardContent className="py-4 text-sm text-xy-text-secondary">{empty}</CardContent>
      )}
    </Card>
  );
}

function MeiyiSymbolize({ gua, label }: { gua: MeiyiGua | undefined; label: string }) {
  if (!gua) return null;
  const meiyi = gua.梅易 || {};
  const categories = Object.keys(meiyi);
  return (
    <Card as="section" variant="default" className={auxiliaryReading.card}>
      <SectionHeader titleAs="h2" title={`${label} · ${gua.name} · ${gua.abrname}`} className={auxiliaryReading.header} />
      <CardContent className="space-y-5 py-4">
        {categories.map((key) => (
          <SymbolizeList key={key} title={key} items={meiyi[key]} />
        ))}
        <SymbolizeList title={categories.length ? "未分类" : undefined} items={gua.symbolize} />
      </CardContent>
    </Card>
  );
}

const GUA_PREFERENCES_KEY = "horosa-gua-sym-v1";

type GuaPreferences = { upName: string; downName: string; guaType: number };
function loadGuaPreferences(): GuaPreferences {
  const empty = { upName: "", downName: "", guaType: 0 };
  try {
    const saved = JSON.parse(safeLocalStorageGet(GUA_PREFERENCES_KEY) || "null");
    if (!saved || typeof saved !== "object") return empty;
    return {
      upName: GUA8.some(gua => gua.name === saved.upName) ? saved.upName : "",
      downName: GUA8.some(gua => gua.name === saved.downName) ? saved.downName : "",
      guaType: Number.isInteger(saved.guaType) && GUA_TYPES.some(type => type.value === saved.guaType) ? saved.guaType : 0,
    };
  } catch { return empty; }
}

export function GuaSymBoard({ chart }: { chart?: unknown }) {
  void chart;
  const [guaCatalog, setGuaCatalog] = useState<GuaCatalog | null>(null);
  const [meiyiCatalog, setMeiyiCatalog] = useState<MeiyiCatalog | null>(null);
  const [error, setError] = useState("");
  const [preferences] = useState(loadGuaPreferences);
  const [upName, setUpName] = useState(preferences.upName);
  const [downName, setDownName] = useState(preferences.downName);
  const [guaType, setGuaType] = useState(preferences.guaType);
  const [searchQuery, setSearchQuery] = useState("");
  const [showMatrix, setShowMatrix] = useState(!preferences.upName || !preferences.downName);

  const selectHexPair = (nextUp: string, nextDown: string) => {
    haptic("selection");
    setUpName(nextUp);
    setDownName(nextDown);
    setGuaType(0);
    setShowMatrix(false);
  };

  useEffect(() => {
    try { safeLocalStorageSet(GUA_PREFERENCES_KEY, JSON.stringify({ upName, downName, guaType })); } catch { /* Selection stays usable when storage is unavailable. */ }
  }, [upName, downName, guaType]);

  useEffect(() => {
    let alive = true;
    Promise.all([loadGuaCatalog(), loadMeiyiCatalog()])
      .then(([gua, meiyi]) => {
        if (!alive) return;
        setGuaCatalog(gua);
        setMeiyiCatalog(meiyi);
        setError("");
      })
      .catch((err) => {
        if (alive) setError(err instanceof Error ? err.message : "卦象数据加载失败");
      });
    return () => {
      alive = false;
    };
  }, []);

  const upGua = meiyiCatalog?.byName[upName];
  const downGua = meiyiCatalog?.byName[downName];

  const derived = useMemo(() => {
    if (!upGua || !downGua) return null;
    const yao = deriveGuaYao(upGua.yao, downGua.yao);
    const hu = deriveHuTrigrams(upGua.yao, downGua.yao);
    return { yao, hu };
  }, [upGua, downGua]);

  const currentKey = GUA_TYPES[guaType].key as keyof GuaYaoSet;
  const currentGua = derived && guaCatalog ? guaCatalog.byYao[derived.yao[currentKey].join("")] : undefined;
  const currentInverse =
    derived && guaCatalog
      ? guaCatalog.byYao[derived.yao[GUA_TYPE_INVERSE_KEY[guaType] as keyof GuaYaoSet].join("")]
      : undefined;
  const huUpGua = derived && meiyiCatalog ? meiyiCatalog.byYao[derived.hu.huUp] : undefined;
  const huDownGua = derived && meiyiCatalog ? meiyiCatalog.byYao[derived.hu.huDown] : undefined;

  const plainBundle = useMemo(
    () =>
      buildCnTraditionPlainModel({
        kind: "guasym",
        guaSummary: currentGua
          ? {
              name: currentGua.name,
              inverseName: currentInverse?.name,
              huText: huUpGua && huDownGua ? `${huUpGua.name} / ${huDownGua.name}` : undefined,
            }
          : null,
      }),
    [currentGua, currentInverse, huUpGua, huDownGua],
  );

  if (error) return <div className="p-2 sm:p-4"><ResultFeedback error={error} /></div>;

  return (
    <DualPersonaStudioFrame
      studio="cntradition"
      title="八卦类象速查"
      testId="cntradition-guasym-dual-studio"
      guideSummary={plainBundle.model.guideLine}
      commandCenter={<span className="text-xs text-xy-text-secondary">{plainBundle.model.headline}</span>}
      getSummaryText={() => plainBundle.summaryText}
      aiPrompt={plainBundle.model.aiPrompts[0]?.prompt}
      plainDeck={({ setViewMode }) => (
        <StudioPlainInsightDeck
          model={plainBundle.model}
          onSwitchToPro={() => setViewMode("pro")}
          testId="cntradition-guasym-plain-deck"
        />
      )}
    >
    <div className={auxiliaryReading.page}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <div className="inline-flex items-center gap-2 text-sm text-xy-text-secondary">
          <span>上卦</span>
          <FieldSelect
            ariaLabel="上卦"
            density="compact"
            value={upName}
            onChange={(next) => setUpName(next)}
            options={[
              { value: "", label: "请选择" },
              ...GUA8.map((gua) => ({ value: gua.name, label: `${gua.name} -- ${gua.abrname}` })),
            ]}
          />
        </div>
        <div className="inline-flex items-center gap-2 text-sm text-xy-text-secondary">
          <span>下卦</span>
          <FieldSelect
            ariaLabel="下卦"
            density="compact"
            value={downName}
            onChange={(next) => setDownName(next)}
            options={[
              { value: "", label: "请选择" },
              ...GUA8.map((gua) => ({ value: gua.name, label: `${gua.name} -- ${gua.abrname}` })),
            ]}
          />
        </div>
        {upName && downName && (
          <div className="inline-flex items-center gap-2 text-sm text-xy-text-secondary">
            <span>卦型</span>
            <FieldSelect
              ariaLabel="卦型"
              density="compact"
              value={guaType}
              onChange={(next) => setGuaType(Number(next))}
              options={GUA_TYPES.map((type) => ({ value: type.value, label: type.label(upName, downName) }))}
            />
          </div>
        )}
        <p className="flex flex-wrap gap-x-3 text-sm leading-relaxed text-xy-text-secondary">
          <span>上互卦 {huUpGua ? `${huUpGua.name} · ${huUpGua.abrname}` : "—"}</span>
          <span>下互卦 {huDownGua ? `${huDownGua.name} · ${huDownGua.abrname}` : "—"}</span>
        </p>
        {derived && guaCatalog ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="min-h-11 sm:min-h-8 gap-1.5 text-xs"
            aria-expanded={showMatrix}
            onClick={() => setShowMatrix((open) => !open)}
          >
            <Grid3X3 className="size-3.5" aria-hidden="true" />
            <span>{showMatrix ? "收起 8×8 速选网格" : "展开 8×8 速选网格"}</span>
          </Button>
        ) : null}
      </div>

      {!guaCatalog || !meiyiCatalog ? (
        <ResultFeedback loading loadingText="正在读取卦象数据…" className={auxiliaryReading.feedback} />
      ) : !derived ? (
        <>
          <p role="status" className="text-sm text-xy-text-secondary">
            分别选择上卦与下卦，或直接点选下方 8×8 六十四卦网格查阅正反卦与梅易类象。
          </p>
          <GuaHexagramMatrix
            catalog={guaCatalog}
            upName={upName}
            downName={downName}
            query={searchQuery}
            onQueryChange={setSearchQuery}
            onSelectPair={selectHexPair}
          />
        </>
      ) : (
        <>
          {showMatrix ? (
            <GuaHexagramMatrix
              catalog={guaCatalog}
              upName={upName}
              downName={downName}
              query={searchQuery}
              onQueryChange={setSearchQuery}
              onSelectPair={selectHexPair}
            />
          ) : null}
          <div className={auxiliaryReading.columns}>
            <GuaPanel gua={currentGua} label="所选卦" empty="本卦型在数据中没有对应卦。" />
            <GuaPanel gua={currentInverse} label="对照卦" empty="反卦列没有对应卦。" />
          </div>
          <div className={auxiliaryReading.columns}>
            <MeiyiSymbolize gua={upGua} label="上卦类象" />
            <MeiyiSymbolize gua={downGua} label="下卦类象" />
          </div>
        </>
      )}
    </div>
    </DualPersonaStudioFrame>
  );
}
