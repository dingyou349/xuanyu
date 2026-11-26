import { buildTaiyiSnapshotText } from '../sanshi/taiyiSnapshotSlice.js';
import { getTaiyiMethodSource } from './TaiYiCore.js';

/** The reference overlay leaves the base chapters and palace marks intact. */
export function taiyiSchoolBasis(pan: any): string | null {
  if (typeof pan?._schoolNote !== 'string' || !pan._schoolNote.trim()) return null;
  return '流派仅覆盖所选神煞及相关主客算；将参落宫、原始章节和十六宫标记沿用底盘，未按当前流派重算。';
}

/** Project the reference's display labels over the calculation's original chapters. */
export function buildTaiyiDisplaySnapshot(pan: any): string {
  try {
    const current = pan?.options;
    const life = Number(pan?.style) === 5;
    const options = current && {
      ...current,
      styleLabel: current.styleLabel?.replace('時計', '时计').replace('計', '计'),
      methodLabel: life ? '命法不适用' : (current.methodLabel || current.accumLabel)?.replace('統', '统').replace('鏡', '镜'),
      methodSource: life ? '' : getTaiyiMethodSource(Number(pan.tnForPan ?? pan.tn)) || current.methodSource,
      sexLabel: pan.sex === '男' || pan.sex === '女' ? pan.sex
        : current.sexLabel === '乾造' ? '男' : current.sexLabel === '坤造' ? '女' : current.sexLabel,
    };
    const text = buildTaiyiSnapshotText(current ? { ...pan, options } : pan);
    if (!text) return '';
    const basis = taiyiSchoolBasis(pan);
    return basis ? `[流派与底盘口径]\n${basis}\n\n${text}` : text;
  } catch { return ''; }
}
