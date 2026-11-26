import { Button as ShadcnButton } from "@/components/ui/button";
interface MobileFloatingCalculateBarProps {
  label: string;
  kind: string;
  calculating: boolean;
}

export function MobileFloatingCalculateBar({
  label,
  kind,
  calculating,
}: MobileFloatingCalculateBarProps) {
  return (
    <div
      className="mobile-floating-calculate-bar"
      role="toolbar"
      aria-label="移动快捷排盘栏"
    >
      <div className="floating-bar-info">
        <span className="floating-bar-icon">{label.slice(0, 2)}</span>
        <div className="floating-bar-text">
          <strong className="floating-bar-title">{label}</strong>
          <span className="floating-bar-hint">
            {kind === "nongli" ? "免排盘 · 点击即查" : "一触即排 · 无需滚屏"}
          </span>
        </div>
      </div>
      <ShadcnButton unstyled
        type="button"
        className="floating-calculate-btn primary"
        disabled={calculating}
        onClick={() => {
          const form = document.querySelector(
            ".input-card form, form",
          ) as HTMLFormElement | null;
          if (form) form.requestSubmit();
        }}
        title={kind === "nongli" ? "免排盘直接查看万年历与节气" : "立即开始排盘"}
      >
        {calculating ? "✦ 研算中..." : kind === "nongli" ? "立即查看" : "✦ 立即排盘"}
      </ShadcnButton>
    </div>
  );
}
