import { ArrowRight, MousePointerClick } from "lucide-react";
import { Button } from "@/components/ui/button";
import "./page-control-approval.css";

export interface PageControlApprovalCardProps {
  label: string;
  preview: string;
  onApprove: (button: EventTarget) => void;
  onDeny: (button: EventTarget) => void;
}

interface ParsedApprovalPreview {
  heading: string;
  target: string;
  before: string;
  after: string;
  action: string;
}

function parseApprovalPreview(preview: string, fallbackLabel: string): ParsedApprovalPreview {
  const lines = preview
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);
  const heading = lines[0] || fallbackLabel;
  let target = "";
  let before = "";
  let after = "";
  let action = "";
  for (const line of lines.slice(1)) {
    if (line.startsWith("目标控件：")) {
      target = line.slice("目标控件：".length).trim();
    } else if (line.startsWith("变更预览：")) {
      const body = line.slice("变更预览：".length).trim();
      const parts = body.split("→").map((p) => p.trim());
      before = parts[0] ?? "";
      after = parts[1] ?? "";
    } else if (line.startsWith("执行动作：")) {
      action = line.slice("执行动作：".length).trim();
    }
  }
  return { heading, target, before, after, action };
}

export function isPageControlApprovalPreview(preview: string | undefined): boolean {
  return Boolean(preview && preview.includes("目标控件："));
}

export function PageControlApprovalCard({
  label,
  preview,
  onApprove,
  onDeny,
}: PageControlApprovalCardProps) {
  const parsed = parseApprovalPreview(preview, label);

  return (
    <div className="xy-page-control-card" role="region" aria-label={`确认${parsed.heading}`}>
      <div className="xy-page-control-card__head">
        <MousePointerClick size={14} aria-hidden="true" />
        <span className="xy-page-control-card__title">{parsed.heading}</span>
      </div>

      {parsed.target ? (
        <div className="xy-page-control-card__row">
          <span className="xy-page-control-card__key">目标控件</span>
          <span className="xy-page-control-card__val">{parsed.target}</span>
        </div>
      ) : null}

      {parsed.before && parsed.after ? (
        <div className="xy-page-control-card__diff">
          <span className="xy-page-control-card__pill is-before">{parsed.before}</span>
          <ArrowRight size={13} aria-hidden="true" />
          <span className="xy-page-control-card__pill is-after">{parsed.after}</span>
        </div>
      ) : parsed.action ? (
        <div className="xy-page-control-card__row">
          <span className="xy-page-control-card__key">即将执行</span>
          <span className="xy-page-control-card__val">{parsed.action}</span>
        </div>
      ) : null}

      <div className="xy-page-control-card__actions" role="group" aria-label={`确认${label}`}>
        <Button type="button" size="sm" variant="outline" onClick={(e) => onDeny(e.currentTarget)}>
          拒绝
        </Button>
        <Button type="button" size="sm" onClick={(e) => onApprove(e.currentTarget)}>
          允许操作
        </Button>
      </div>
    </div>
  );
}
