import { Button } from "@/components/ui/button";
import { GLOSSARY } from "../../platform/divinationGlossary.js";
import { AppModal } from "../../components/shared";

export function DivinationGlossary({ onClose }: { onClose: () => void }) {
  return <AppModal open title="术语速查（西洋卜卦/择日）" width={420} onClose={onClose}
    footer={<Button aria-label="关闭术语速查" onClick={onClose} variant="outline" type="button">关闭</Button>}>
      <div style={{ maxHeight: "62vh", overflow: "auto" }}>
        {Object.entries(GLOSSARY as Record<string, { cn: string; def: string }>).map(([id, item]) => <div key={id} style={{ padding: "6px 2px", borderBottom: "1px dashed rgba(148,163,184,.2)", fontSize: 13, lineHeight: 1.65 }}>
          <b>{item.cn}</b>：{item.def}
        </div>)}
      </div>
  </AppModal>;
}
