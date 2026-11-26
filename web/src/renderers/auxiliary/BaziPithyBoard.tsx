import { ResultFeedback } from "@/components/shared/ResultFeedback";
import { useEffect, useState } from "react";
import { AuxiliaryReadingCard, auxiliaryReading } from "./AuxiliaryReading";
import {
  PITHY_GAN,
  PITHY_ZI,
  PITHY_SPECIAL_SECTIONS,
  loadBaziPithy,
  pithySectionLines,
  twoTextOneLine,
  type BaziPithy,
} from "./baziPithy";

/**
 * 辅助菜单 · 八字规则（原版 `components/commtools/BaziPithy.js`）。
 *
 * 原版面板从 `/common/pithy` 取断语表后按固定版式铺开：四柱加三垣（三字诀/四字诀）、
 * 日柱纳音见大运地支、五行颠倒，以及其余段落逐段成列。共用辅助阅读卡片，
 * 断语的分组、顺序和合并规则沿用原版 JSON。
 */
function RuleSection({ title, description, lines }: { title: string; description?: string; lines: string[] }) {
  return (
    <AuxiliaryReadingCard title={title} description={description}>
      <ul className={auxiliaryReading.list}>
        {lines.map((line, index) => (
          <li key={`${index}-${line.slice(0, 8)}`} className={auxiliaryReading.item}>{line}</li>
        ))}
      </ul>
    </AuxiliaryReadingCard>
  );
}

export function BaziPithyBoard({ chart }: { chart?: any }) {
  void chart;
  const [pithy, setPithy] = useState<BaziPithy | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let alive = true;
    loadBaziPithy()
      .then((value) => { if (alive) { setPithy(value); setError(""); } })
      .catch((err) => { if (alive) { setPithy(null); setError(err instanceof Error ? err.message : "八字规则加载失败"); } });
    return () => { alive = false; };
  }, []);

  if (!pithy) {
    return (
      <div className={auxiliaryReading.page}>
        {error ? <ResultFeedback error={error} /> : (
          <ResultFeedback loading loadingText="正在读取断语表…" className={auxiliaryReading.feedback} />
        )}
      </div>
    );
  }

  const sections = Object.keys(pithy).filter((key) => !PITHY_SPECIAL_SECTIONS.includes(key));

  return (
    <div className={`${auxiliaryReading.page} @container`}>
      <div className={`${auxiliaryReading.columns} @min-[52rem]:grid-cols-[1.25fr_0.9fr_0.9fr_1.2fr]`}>
        <RuleSection title="天干三字诀" description="四柱加三垣" lines={PITHY_GAN.map((gan) => pithy["三字诀"][gan]).filter(Boolean)} />
        <RuleSection title="地支三字诀" description="四柱加三垣" lines={PITHY_ZI.map((zi) => pithy["三字诀"][zi]).filter(Boolean)} />
        <RuleSection title="四字诀" description="四柱加三垣" lines={PITHY_GAN.map((gan) => pithy["四字诀"]?.[gan]).filter(Boolean)} />
        <RuleSection title="日柱纳音见大运地支" lines={Object.values(pithy["纳音断运"] || {})} />
      </div>
      <RuleSection title="五行颠倒" lines={Object.values(pithy["五行颠倒"] || {}).map((value) => Array.isArray(value) ? value.join("，") : String(value))} />
      <div className={auxiliaryReading.columns}>
        {Object.entries(pithy["从格"] || {}).filter(([, value]) => value.length > 0).map(([key, value]) => (
          <RuleSection key={key} title={key} lines={twoTextOneLine(value)} />
        ))}
        {sections.map((key) => {
          const value = pithy[key];
          if (!Array.isArray(value) || value.length === 0) return null;
          return <RuleSection key={key} title={key} lines={pithySectionLines(key, value as string[])} />;
        })}
      </div>
    </div>
  );
}
