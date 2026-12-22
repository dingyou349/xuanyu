import { Checkbox } from "@/components/ui/checkbox";
import { Button as ShadcnButton } from "@/components/ui/button";
import { AppModal } from "../../components/ui/adaptive-dialog";
import { SHENSHA_META, DEFAULT_SHENSHA_SET } from "../../platform/liuyao/liuyaoShenSha.js";
import { SHENSHA_EX, yueLingNames } from "../../platform/liuyao/liuyaoShenShaEx.js";
import { LiuYaoSelect } from "./LiuYaoSelect";
import type { LiuYaoSettings, LiuYaoShenShaConfig } from "./liuyaoTypes";

const basicShenShaNames = (): string[] => SHENSHA_META.map((item: { name: string }) => item.name);
const extendedShenShaNames = (): string[] => Array.from(new Set<string>(
  (SHENSHA_EX as Array<{ name: string }>).map(item => item.name).concat(yueLingNames()),
));

type GroupKey = "shensha" | "shenshaEx";
type Props = {
  open: boolean;
  settings: LiuYaoSettings;
  onClose: () => void;
  finalFocus: () => HTMLElement | null;
  setOption: (key: GroupKey, patch: Record<string, unknown>) => void;
  setMember: (key: GroupKey, name: string, checked: boolean, all: string[]) => void;
};

/** 基础/扩展神煞共享引擎元数据，单项操作由调用者分别叠加到事盘与本机记忆。 */
export function LiuYaoShenShaOptions({ open, settings, onClose, finalFocus, setOption, setMember }: Props) {
  const baseNames = basicShenShaNames();
  const extraNames = extendedShenShaNames();
  const base = settings.shensha;
  const extra = settings.shenshaEx;
  const group = (key: GroupKey, title: string, all: string[], value: LiuYaoShenShaConfig | null | undefined) => {
    const on = Boolean(value?.on);
    const selected: string[] = Array.isArray(value?.set) ? value.set : all;
    const defaultSelection = key === "shensha" ? DEFAULT_SHENSHA_SET.slice() : null;
    return (
      <fieldset className="xy-liuyao-shensha-group" key={key}>
        <legend>{title}</legend>
        <div className="xy-liuyao-shensha-head-row">
          <label className="pd-checkbox-wrap font-medium text-xy-text">
            <Checkbox aria-label={`启用${title}`} checked={on} onCheckedChange={checked => setOption(key, { on: checked })} />
            启用{title}
          </label>
          <span className="xy-ios-micro-badge tabular-nums">
            {on ? `已选 ${selected.length} / ${all.length}` : "未启用"}
          </span>
        </div>
        <div className="xy-liuyao-shensha-tools">
          <ShadcnButton type="button" variant="outline" size="xs" disabled={!on} onClick={() => setOption(key, { set: all.slice() })}>全选</ShadcnButton>
          <ShadcnButton type="button" variant="outline" size="xs" disabled={!on} onClick={() => setOption(key, { set: [] })}>清空</ShadcnButton>
          <ShadcnButton type="button" variant="outline" size="xs" disabled={!on} onClick={() => setOption(key, { set: defaultSelection })}>恢复默认</ShadcnButton>
        </div>
        <div className="xy-liuyao-shensha-list">
          {all.map(name => (
            <label key={name} className="pd-checkbox-wrap">
              <Checkbox checked={selected.includes(name)} disabled={!on}
                onCheckedChange={checked => setMember(key, name, checked, all)} /> {name}
            </label>
          ))}
        </div>
        {key === "shensha" ? (
          <div className="xy-liuyao-shensha-base">神煞起例
            <LiuYaoSelect aria-label="神煞起例" value={value?.base || "day"} disabled={!on}
              onChange={base => setOption(key, { base })}>
              <option value="day">以日干支起</option>
              <option value="year">以年干支起</option>
            </LiuYaoSelect>
          </div>
        ) : <p className="xy-liuyao-hint">默认全选；取消勾选即剔除。</p>}
      </fieldset>
    );
  };
  return (
    <AppModal
      open={open}
      title="神煞选项"
      subtitle="按需勾选随卦排布的基础神煞与月令扩展神煞"
      width={660}
      footer={null}
      onClose={onClose}
      finalFocus={finalFocus}
    >
      <div className="xy-liuyao-shensha-options">
        {group("shensha", "基础神煞", baseNames, base)}
        {group("shenshaEx", "扩展神煞", extraNames, extra)}
      </div>
    </AppModal>
  );
}
