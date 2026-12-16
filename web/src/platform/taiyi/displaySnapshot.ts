import { buildTaiyiSnapshotText } from '../sanshi/taiyiSnapshotSlice.js';
import { getTaiyiMethodSource } from './TaiYiCore.js';

const isRec = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/** Summarize what the v3.16.1 school overlay recalculates relative to the base chart. */
export function taiyiSchoolBasis(pan: unknown): string | null {
  if (!isRec(pan) || typeof pan._schoolNote !== 'string' || !pan._schoolNote.trim()) return null;
  return '已按当前流派重算受影响神煞、主客定三算与将参落宫，并同步更新十六宫标记与对应章节断语。';
}

/** Project the reference's display labels over the calculation's original chapters. */
export function buildTaiyiDisplaySnapshot(pan: unknown): string {
  try {
    if (!isRec(pan)) return '';
    const current = isRec(pan.options) ? pan.options : null;
    const life = Number(pan.style) === 5;
    const styleLabel = typeof current?.styleLabel === 'string' ? current.styleLabel : undefined;
    const methodRaw = typeof current?.methodLabel === 'string' && current.methodLabel
      ? current.methodLabel
      : typeof current?.accumLabel === 'string' ? current.accumLabel : undefined;
    const options = current && {
      ...current,
      styleLabel: styleLabel?.replace('時計', '时计').replace('計', '计'),
      methodLabel: life ? '命法不适用' : methodRaw?.replace('統', '统').replace('鏡', '镜'),
      methodSource: life ? '' : getTaiyiMethodSource(Number(pan.tnForPan ?? pan.tn)) || current.methodSource,
      sexLabel: pan.sex === '男' || pan.sex === '女' ? pan.sex
        : current.sexLabel === '乾造' ? '男' : current.sexLabel === '坤造' ? '女' : current.sexLabel,
    };
    const text = buildTaiyiSnapshotText(options ? { ...pan, options } : pan);
    if (!text) return '';
    const basis = taiyiSchoolBasis(pan);
    return basis ? `[流派与底盘口径]\n${basis}\n\n${text}` : text;
  } catch { return ''; }
}
