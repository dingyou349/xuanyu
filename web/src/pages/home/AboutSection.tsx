import { Button as ShadcnButton } from "@/components/ui/button";
import { useId, useState } from "react";
import { openExternalUrl } from "../../platform/tauriBridge";
import { useCompactViewport } from "./useCompactViewport";

export function AboutSection({ onOpenAbout, onOpenLegal }: { onOpenAbout: () => void; onOpenLegal: () => void }) {
  const compact = useCompactViewport();
  const [open, setOpen] = useState(false);
  const bodyId = useId();
  const expanded = !compact || open;

  return (
    <section className="xy-about" aria-labelledby="xy-about-title">
      <div className="xy-about-head">
        <h2 id="xy-about-title">关于玄语</h2>
        {compact ? (
          <ShadcnButton unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm xy-about-toggle"
            aria-expanded={expanded}
            aria-controls={bodyId}
            aria-label={expanded ? "收起关于玄语" : "展开关于玄语"}
            onClick={() => setOpen((value) => !value)}
          >
            {expanded ? "收起" : "展开"}
          </ShadcnButton>
        ) : null}
      </div>
      <div id={bodyId} className="xy-about-body" hidden={!expanded}>
        <p>
          玄语是一套本地优先的东方与西方术数工作台。计算与档案默认留在本机；云端账号、AI 与同步都是可选项。
          功能与数据模型参考并致敬开源项目「星阙」。
        </p>
        <div className="xy-hero-actions">
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" onClick={onOpenAbout}>开源致谢</ShadcnButton>
          <ShadcnButton unstyled type="button" className="xy-btn xy-btn-ghost xy-btn-sm" onClick={onOpenLegal}>法律与隐私</ShadcnButton>
          <ShadcnButton unstyled
            type="button"
            className="xy-btn xy-btn-ghost xy-btn-sm"
            onClick={() => openExternalUrl("https://github.com/Horace-Maxwell/Horosa-Web-App-comprehensively-improved-Windows")}
          >
            GitHub ↗
          </ShadcnButton>
        </div>
      </div>
    </section>
  );
}
