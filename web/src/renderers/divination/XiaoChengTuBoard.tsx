import { BU_JU_SLOTS, DI_PAN, LUOSHU_ROWS, trigramLines, zhengTuiText, type XiaoChengTuView } from "@/platform/xiaochengtu/adapter";
import "./xiao-cheng-tu-board.css";

const SLOT_LABEL: Record<string, string> = {
  benUp: "本卦上卦", benLo: "本卦下卦", zhiUp: "之卦上卦", zhiLo: "之卦下卦",
  benShangHu: "本卦上互", benXiaHu: "本卦下互", zhiShangHu: "之卦上互", zhiXiaHu: "之卦下互",
};

/** 内核以初爻起排，卦画从上爻向下读。 */
function GuaGlyph({ lines, moving = [] }: { lines: number[] | null; moving?: number[] }) {
  if (!Array.isArray(lines)) return null;
  return (
    <span className="xct-gua-glyph" data-lines={lines.length} aria-hidden="true">
      {lines.toReversed().map((yang, index) => {
        const position = lines.length - index;
        const marked = moving.includes(position);
        return (
          <span key={position} className="xct-gua-line" data-moving={marked || undefined}>
            <span className="xct-gua-stroke"><i />{yang === 0 && <i />}</span>
            {marked && <span className="xct-gua-mark">{yang ? "○" : "×"}</span>}
          </span>
        );
      })}
    </span>
  );
}

export function XiaoChengTuBoard({ view }: { view: XiaoChengTuView }) {
  const { qi, pan, yongGong, tui, tuiText, pang } = view;
  const moving = qi.dongYaos || [];
  const stepOf = new Map<number, number>();
  if (!tui.fuWei) tui.steps?.forEach((step, index) => stepOf.set(step.gong, index + 1));
  const inference = tui.fuWei ? pang && zhengTuiText(pang) : tuiText;

  return (
    <div className="xct-board flex min-w-0 flex-1 flex-col gap-2.5">
      <header className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1">
        <div className="min-w-0">
          <h2 className="text-base font-semibold leading-tight">洛书九宫</h2>
          <p className="mt-0.5 text-xs leading-snug text-xy-text-secondary">
            {moving.length ? `天盘布卦 · 动爻 ${moving.join("、")}` : "天盘布卦 · 无动爻"}
          </p>
        </div>
        <span className="rounded-full border border-xy-accent bg-xy-accent-soft px-2.5 py-1 text-xs font-semibold text-xy-accent">
          {`用宫 ${yongGong}·${DI_PAN[yongGong]}`}
        </span>
      </header>

      <div className="xct-hex-pair" role="group" aria-label={`本卦 ${qi.ben.name} 之 ${qi.zhi.name}`}>
        <div className="xct-hex-tile">
          <GuaGlyph lines={qi.ben.lines} moving={moving} />
          <div className="min-w-0">
            <div className="text-xs text-xy-text-secondary">本卦</div>
            <strong className="xct-hex-name">{qi.ben.name}</strong>
          </div>
        </div>
        <span className="text-sm text-xy-text-secondary" aria-hidden="true">→</span>
        <div className="xct-hex-tile">
          <GuaGlyph lines={qi.zhi.lines} />
          <div className="min-w-0">
            <div className="text-xs text-xy-text-secondary">之卦</div>
            <strong className="xct-hex-name">{qi.zhi.name}</strong>
          </div>
        </div>
      </div>

      <table className="xct-grid flex-1" role="table" aria-label="小成图九宫盘" data-table-hover="cell">
        <tbody role="rowgroup">
          {LUOSHU_ROWS.map((rowGongs) => (
            <tr key={rowGongs[0]} role="row">
              {rowGongs.map((gong) => {
                if (gong === 5) {
                  return (
                    <td key={gong} role="cell" aria-label="5宫中宫无卦" className="xct-palace xct-palace--center">
                      <strong className="xct-palace-name">五·十</strong>
                      <span className="text-xs text-xy-text-secondary">中宫无卦</span>
                    </td>
                  );
                }
                const gua = pan.tianPan[gong] || "—";
                const step = stepOf.get(gong);
                const isYong = gong === yongGong;
                return (
                  <td key={gong} role="cell" aria-label={`${gong}宫天盘${gua}`}
                    className="xct-palace" data-yong={isYong || undefined} data-step={step}>
                    <div className="xct-palace-flags">
                      {isYong && <span className="xct-palace-flag xct-palace-flag--yong">用宫</span>}
                      {step && <span className="xct-palace-flag">{`推${step}`}</span>}
                    </div>
                    <div className="xct-palace-gua">
                      <GuaGlyph lines={trigramLines(gua)} />
                      <strong className="xct-palace-name">{gua}</strong>
                    </div>
                    <div className="grid gap-0.5 text-xs leading-tight text-xy-text-secondary">
                      <span className="font-medium tabular-nums">{`地${DI_PAN[gong]} · ${gong}宫`}</span>
                      <span>{SLOT_LABEL[BU_JU_SLOTS[gong]] || "暂无数据"}</span>
                    </div>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>

      <dl className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1 rounded-lg border border-xy-border bg-xy-surface-raised px-3 py-2 text-xs leading-relaxed">
        <dt className="font-semibold text-xy-accent">{tui.fuWei ? "伏位 · 旁推" : "正推链"}</dt>
        <dd className="min-w-0 flex-1 basis-36 wrap-anywhere text-xy-text">{inference || "暂无数据"}</dd>
      </dl>
    </div>
  );
}
