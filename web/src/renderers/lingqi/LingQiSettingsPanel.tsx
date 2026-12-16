import { TimePlaceControls, type TimePlaceValue } from "@/components/time/TimePlaceControls";
import { Button } from "@/components/ui/button";
import { CheckboxField, TextInput, RadioSegmentedControl, FieldSelect, SidebarSection, SwitchField } from "../../components/shared";
import { LINGQI_CATEGORY_OPTIONS } from "../../ai/original/mantic/lingqiSnapshot";

export type LingQiSeedMode = "random" | "time" | "manual";
export type LingQiVisibility = { yan: boolean; he: boolean; chen: boolean; liu: boolean; ke: boolean; shi: boolean };

export function LingQiSettingsPanel(p: {
  moment: TimePlaceValue; onMomentChange: (value: TimePlaceValue) => void;
  seedMode: LingQiSeedMode; setSeedMode: (value: LingQiSeedMode) => void;
  manualSeed: string; setManualSeed: (value: string) => void; lastSeed: string;
  cast: () => void; lock: () => void; onSave?: () => void; pending: boolean; hasReading: boolean;
  manualMode: boolean; setManualMode: (value: boolean) => void;
  counts: number[]; setCount: (index: number, value: number) => void;
  textMode: "simplified" | "original"; setTextMode: (value: "simplified" | "original") => void;
  visible: LingQiVisibility; setVisible: (value: LingQiVisibility) => void;
  question: string; setQuestion: (value: string) => void; category: string; setCategory: (value: string) => void;
}) {
  const labels: [keyof LingQiVisibility, string][] = [["yan", "颜注"], ["he", "何注"], ["chen", "陈解"], ["liu", "刘注"], ["ke", "课断"], ["shi", "断诗"]];
  return <aside data-workbench-settings="" className="lingqi-settings" aria-label="灵棋经设置">
    <SidebarSection title="时间与地点" storageKey="lingqi.moment">
      <TimePlaceControls label="灵棋经" value={p.moment} onChange={p.onMomentChange} heading={null} className="" />
    </SidebarSection>
    <SidebarSection title="起卦" storageKey="lingqi.cast">
      <div className="xy-workbench-settings-stack lingqi-fields"><span>种子来源</span>
        <RadioSegmentedControl size="sm" ariaLabel="种子来源" value={p.seedMode} onChange={p.setSeedMode}
          options={[{ value: "random", label: "随机", disabled: p.manualMode }, { value: "time", label: "时间", disabled: p.manualMode }, { value: "manual", label: "手动", disabled: p.manualMode }]} />
        {p.seedMode === "time" && <small>同一分钟同种子，可复现。</small>}
        {p.seedMode === "manual" && !p.manualMode && <label className="lingqi-field">手动种子
          <TextInput aria-label="手动种子" value={p.manualSeed} onChange={event => p.setManualSeed(event.currentTarget.value)} placeholder="任意数字或文字" />
        </label>}
        <Button variant="default" disabled={p.manualMode || p.pending} onClick={p.cast} type="button">掷 棋 起 卦</Button>
        <div className="xy-workbench-settings-grid"><Button size="sm" disabled={!p.lastSeed} onClick={p.lock} variant="outline" type="button">锁定复现</Button>
          <Button size="sm" disabled={!p.hasReading || p.pending || !p.onSave} onClick={p.onSave} variant="outline" type="button">保 存</Button></div>
        {p.lastSeed && <small>种子：{p.lastSeed}</small>}
        <SwitchField size="sm" checked={p.manualMode} onChange={p.setManualMode} label="手动摆棋" disabled={p.pending && !p.manualMode} />
        {p.manualMode && <div className="lingqi-counts">{["上", "中", "下"].map((label, index) =>
          <label key={label} className="lingqi-field">{label}
            <TextInput aria-label={`${label}棋数`} type="number" min={0} max={4} step={1} value={p.counts[index]}
              onChange={event => { const text = event.currentTarget.value; if (text !== "") p.setCount(index, Number(text)); }} />
          </label>)}</div>}
      </div>
    </SidebarSection>
    <SidebarSection title="显示与注家" storageKey="lingqi.display"><div className="xy-workbench-settings-stack lingqi-fields">
      <span>文字</span><RadioSegmentedControl size="sm" ariaLabel="文字" value={p.textMode} onChange={p.setTextMode}
        options={[{ value: "simplified", label: "简体" }, { value: "original", label: "四库原文" }]} />
      <span>注家与断语</span><div className="xy-workbench-settings-grid">{labels.map(([key, label]) => <CheckboxField key={key} label={label} checked={p.visible[key]}
        onChange={value => p.setVisible({ ...p.visible, [key]: value })} />)}</div>
    </div></SidebarSection>
    <SidebarSection title="问事" storageKey="lingqi.question"><div className="xy-workbench-settings-stack">
      <label className="lingqi-field">所问之事<TextInput aria-label="所问之事" value={p.question} maxLength={1000}
        onChange={event => p.setQuestion(event.currentTarget.value)} /></label>
      <FieldSelect label="问类" value={p.category} options={LINGQI_CATEGORY_OPTIONS} onChange={p.setCategory} />
    </div></SidebarSection>
  </aside>;
}
