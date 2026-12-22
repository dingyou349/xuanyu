import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { GLOSSARY } from "../../platform/divinationGlossary.js";
import { AppModal } from "../../components/shared";

export function DivinationGlossary({ onClose }: { onClose: () => void }) {
  const [query, setQuery] = useState("");
  const entries = useMemo(() => {
    const all = Object.entries(GLOSSARY as Record<string, { cn: string; def: string }>);
    const q = query.trim().toLowerCase();
    if (!q) return all;
    return all.filter(([id, item]) => `${id} ${item.cn} ${item.def}`.toLowerCase().includes(q));
  }, [query]);

  return (
    <AppModal
      open
      title="术语速查（西洋卜卦/择日）"
      subtitle="征象星、庙旺互容、光线传递与择时核心词典"
      width={460}
      onClose={onClose}
      footer={<Button aria-label="关闭术语速查" onClick={onClose} variant="outline" size="sm" type="button">关闭</Button>}
    >
      <div className="xy-glossary-body">
        <div className="xy-glossary-search">
          <Search size={14} className="xy-glossary-search-icon" aria-hidden="true" />
          <Input
            type="search"
            aria-label="搜索卜卦择日术语"
            placeholder="筛选术语或释义关键词…"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="pl-8"
          />
        </div>
        <div className="xy-ios-group-header">
          <span>核心词条</span>
          <span className="xy-ios-micro-badge tabular-nums">{entries.length} 项</span>
        </div>
        {entries.length === 0 ? (
          <div className="xy-ios-group p-4 text-center text-xs text-xy-text-secondary">
            没有匹配当前关键词的词条，可清空搜索浏览全部术语。
          </div>
        ) : (
          <div className="xy-ios-group xy-glossary-list">
            {entries.map(([id, item]) => (
              <div key={id} className="xy-glossary-row">
                <strong>{item.cn}</strong>
                <span>{item.def}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppModal>
  );
}
