import { InspectorSection } from "@/components/workbench/InspectorSection";
import type { buildQimenBaGongPanelData } from "../../platform/qimen/DunJiaBaGongRules";

type Readings = ReturnType<typeof buildQimenBaGongPanelData>;

export function QiMenPalaceReadings({ readings, showInterpretations }: {
  readings: Readings;
  showInterpretations: boolean;
}) {
  const patternCards = [
    { title: "奇门吉格", names: readings.jiPatterns, descriptions: readings.jiPatternDetails, tone: "text-xy-success" },
    { title: "奇门凶格", names: readings.xiongPatterns, descriptions: readings.xiongPatternDetails, tone: "text-xy-danger" },
  ];
  return <>
    {patternCards.map(({ title, names, descriptions, tone }) => {
      const lines = showInterpretations && descriptions.length ? descriptions : names;
      return <InspectorSection key={title} title={title} action={<span className={`text-xs tabular-nums ${tone}`}>{names.length} 项</span>}>
        {lines.length
          ? <ul className="m-0 grid list-none gap-1.5 divide-y divide-xy-border p-0">{lines.map((line, index) => <li key={index} className="pt-1.5 first:pt-0">{line}</li>)}</ul>
          : <p className="m-0 text-xy-text-muted">未命中</p>}
      </InspectorSection>;
    })}
    <InspectorSection title="十干克应" description={`天${readings.tianGan || "—"}加地${readings.diGan || "—"}`}>
      <p className="m-0">{readings.tenGanText}</p>
    </InspectorSection>
    <InspectorSection title="八门克应和奇仪主应">
      <p className="m-0"><strong className="block text-xy-text">人{readings.renDoor || "—"}加地{readings.baseDoor || "—"}</strong>{readings.doorBaseText}</p>
      <p className="m-0"><strong className="block text-xy-text">人{readings.renDoor || "—"}加天{readings.tianGan || "—"}</strong>{readings.doorTianText}</p>
    </InspectorSection>
    <InspectorSection title="八神加八门" description={`${readings.godFull || "—"}加${readings.renDoor || "—"}门`}>
      <p className="m-0">{readings.godDoorText}</p>
    </InspectorSection>
    <InspectorSection title="奇门演卦" description={readings.menFangYiGua || undefined}>
      <p className="m-0">{readings.menFangYiGuaText}</p>
    </InspectorSection>
  </>;
}
