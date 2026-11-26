import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { SectionHeader } from "@/components/shared/SectionHeader";
import { Card, CardContent } from "@/components/ui/card";
import { NativeSelect } from "@/components/ui/native-select";
import { useEffect, useMemo, useState } from "react";
import { safeLocalStorageGet, safeLocalStorageSet } from "../astroClassical/safeStorage.js";
import { auxiliaryReading } from "./AuxiliaryReading";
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
                <a href={gua.url} target="_blank" rel="noreferrer" className="group inline-block rounded-sm text-sm text-xy-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-xy-focus">
                  <span className="underline decoration-xy-accent/50 underline-offset-4 group-hover:decoration-xy-accent">{gua.desc}</span>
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

export function GuaSymBoard({ chart }: { chart?: any }) {
  void chart;
  const [guaCatalog, setGuaCatalog] = useState<GuaCatalog | null>(null);
  const [meiyiCatalog, setMeiyiCatalog] = useState<MeiyiCatalog | null>(null);
  const [error, setError] = useState("");
  const [preferences] = useState(loadGuaPreferences);
  const [upName, setUpName] = useState(preferences.upName);
  const [downName, setDownName] = useState(preferences.downName);
  const [guaType, setGuaType] = useState(preferences.guaType);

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

  if (error) return <div className="p-2 sm:p-4"><ResultFeedback error={error} /></div>;

  return (
    <div className={auxiliaryReading.page}>
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <label className="inline-flex items-center gap-2 text-sm text-xy-text-secondary">
          上卦
          <NativeSelect
            aria-label="上卦"
            value={upName}
            onChange={(event) => setUpName(event.target.value)}
          >
            <option value="">请选择</option>
            {GUA8.map((gua) => (
              <option key={`up-${gua.name}`} value={gua.name}>
                {gua.name} -- {gua.abrname}
              </option>
            ))}
          </NativeSelect>
        </label>
        <label className="inline-flex items-center gap-2 text-sm text-xy-text-secondary">
          下卦
          <NativeSelect
            aria-label="下卦"
            value={downName}
            onChange={(event) => setDownName(event.target.value)}
          >
            <option value="">请选择</option>
            {GUA8.map((gua) => (
              <option key={`down-${gua.name}`} value={gua.name}>
                {gua.name} -- {gua.abrname}
              </option>
            ))}
          </NativeSelect>
        </label>
        {upName && downName && (
          <label className="inline-flex items-center gap-2 text-sm text-xy-text-secondary">
            卦型
            <NativeSelect
              aria-label="卦型"
              value={guaType}
              onChange={(event) => setGuaType(Number(event.target.value))}
            >
              {GUA_TYPES.map((type) => (
                <option key={type.value} value={type.value}>
                  {type.label(upName, downName)}
                </option>
              ))}
            </NativeSelect>
          </label>
        )}
        <p className="flex flex-wrap gap-x-3 text-sm leading-relaxed text-xy-text-secondary">
          <span>上互卦 {huUpGua ? `${huUpGua.name} · ${huUpGua.abrname}` : "—"}</span>
          <span>下互卦 {huDownGua ? `${huDownGua.name} · ${huDownGua.abrname}` : "—"}</span>
        </p>
      </div>

      {!guaCatalog || !meiyiCatalog ? (
        <ResultFeedback loading loadingText="正在读取卦象数据…" className={auxiliaryReading.feedback} />
      ) : !derived ? (
        <ResultFeedback status="分别选择上卦与下卦，查看所选卦与对照卦的取象。" className={auxiliaryReading.feedback} />
      ) : (
        <>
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
  );
}
