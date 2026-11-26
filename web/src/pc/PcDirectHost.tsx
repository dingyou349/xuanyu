import { forwardRef, useImperativeHandle } from 'react';
import type { PcHostHandle, PcHostInit, PcNavigationTarget, PcDirectionTarget, PcView } from '../../../pc-contract/messages';
import type { PcChart } from '../../../pc-contract/types';

export interface PcDirectHostProps {
  init: PcHostInit;
  onSave(chart: PcChart): void;
  onView(view: PcView): void;
  onError(message: string): void;
  onNavigate(target: { target: PcNavigationTarget; subTarget?: PcDirectionTarget }): void;
}

const unavailable = '旧格式本命档案暂不可查看';

/** Preserve existing archives without trying to render or overwrite them. */
export const PcDirectHost = forwardRef<PcHostHandle, PcDirectHostProps>(function PcDirectHost(_props, ref) {
  useImperativeHandle(ref, () => ({
    snapshotForSave: () => Promise.reject(new Error(unavailable)),
    back: () => {},
    dispose: () => {},
  }), []);

  return <section className="empty-chart" aria-label="占星本命" role="status">
    <h2>{unavailable}</h2>
    <p>档案仍然保留，可待此功能恢复后打开。</p>
  </section>;
});
