import type { ReactNode } from "react";

export function PanelFrame({
  title,
  showHead = true,
  actions,
  children,
  status,
  legacy = false,
}: {
  title: string;
  /** 是否渲染面板自身页头。技法页已把标题与动作并入顶部工作台页头，故传 false 避免两行。 */
  showHead?: boolean;
  actions?: ReactNode;
  children: ReactNode;
  status?: ReactNode;
  /** Native workbenches do not need the legacy compatibility wrapper. */
  legacy?: boolean;
}) {
  return (
    <section className="xy-panel-frame" aria-label={title}>
      {showHead ? (
        <div className="xy-panel-frame-head">
          <h2>{title}</h2>
          {actions ? <div className="xy-profile-actions">{actions}</div> : null}
        </div>
      ) : null}
      {status ? <div className="xy-panel-frame-head">{status}</div> : null}
      <div className="xy-panel-frame-body">
        {legacy ? <div className="xy-legacy-panel">{children}</div> : children}
      </div>
    </section>
  );
}
