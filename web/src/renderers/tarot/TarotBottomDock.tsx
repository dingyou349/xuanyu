import { Button as ShadcnButton } from "@/components/ui/button";
import React from "react";

export interface TarotBottomDockProps {
  handleSaveLocalSnapshot: () => void;
  handleLoadLocalSnapshot: () => void;
  handleSaveCase?: () => void;
  hasReading?: boolean;
  busy?:boolean;
  disabled?:boolean;
}

export function TarotBottomDock({
  handleSaveLocalSnapshot,
  handleLoadLocalSnapshot,
  handleSaveCase,
  hasReading=true,
  busy=false,
  disabled=false,
}: TarotBottomDockProps) {
  return (
    <footer className="tarot-setting-group" role="toolbar" aria-label="本地牌阵快照">
      <div className="setting-title">本地牌阵快照</div>
      <div className="flex flex-wrap gap-1.5">
        {handleSaveCase && <ShadcnButton variant="outline" size="sm" type="button"
          onClick={handleSaveCase} disabled={busy||disabled||!hasReading}>保存事盘</ShadcnButton>}
        <ShadcnButton variant="outline" size="sm" type="button" onClick={handleSaveLocalSnapshot}
          disabled={busy||disabled||!hasReading}>
          {handleSaveCase ? "保存快照" : "保存"}
        </ShadcnButton>
        <ShadcnButton variant="outline" size="sm" type="button" onClick={handleLoadLocalSnapshot}
          disabled={busy||disabled}>
          {handleSaveCase ? "载入快照" : "载入"}
        </ShadcnButton>
      </div>
    </footer>
  );
}
