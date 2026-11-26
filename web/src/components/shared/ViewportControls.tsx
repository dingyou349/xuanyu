import { Lock, Maximize, Minus, Move, Plus } from "lucide-react";
import { Button } from "../ui/button";

export function ViewportControls({ subject, onZoom, onFit, fitLabel = `适应${subject}`, disabled, pan }: {
  subject: string;
  onZoom: (factor: number) => void;
  onFit: () => void;
  fitLabel?: string;
  disabled?: boolean;
  pan?: { enabled: boolean; toggle: () => void };
}) {
  return <div className="flex items-center gap-1" role="group" aria-label={`${subject}视图`}>
    {pan && <Button type="button" size="field" variant="outline" disabled={disabled}
      aria-label={`拖动${subject}`} aria-pressed={pan.enabled}
      title={pan.enabled ? `锁定${subject}` : `拖动${subject}`} onClick={pan.toggle}>
      {pan.enabled ? <Lock aria-hidden="true" /> : <Move aria-hidden="true" />}
      <span className="max-md:sr-only">{pan.enabled ? "锁定" : "拖动"}</span>
    </Button>}
    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled}
      aria-label={`缩小${subject}`} title="缩小" onClick={() => onZoom(0.8)}><Minus aria-hidden="true" /></Button>
    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled}
      aria-label={`放大${subject}`} title="放大" onClick={() => onZoom(1.25)}><Plus aria-hidden="true" /></Button>
    <Button type="button" variant="ghost" size="icon-sm" disabled={disabled}
      aria-label={fitLabel} title={fitLabel} onClick={onFit}><Maximize aria-hidden="true" /></Button>
  </div>;
}
