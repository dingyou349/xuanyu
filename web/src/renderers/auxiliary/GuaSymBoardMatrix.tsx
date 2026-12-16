import { Grid3X3, Search, X } from "lucide-react";
import { useMemo } from "react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { auxiliaryReading } from "./AuxiliaryReading";
import { GUA8, type Gua64, type GuaCatalog } from "./guaSym";

function MiniHexGlyph({ yao }: { yao: readonly number[] }) {
  return (
    <span aria-hidden="true" className="flex w-5 flex-col-reverse gap-[2px] text-xy-accent">
      {yao.map((value, idx) => (
        <span key={idx} className="flex h-[2px] gap-[2px]">
          <span className="flex-1 rounded-full bg-current" />
          {value === 1 ? null : <span className="flex-1 rounded-full bg-current" />}
        </span>
      ))}
    </span>
  );
}

type HexCell = {
  upName: string;
  upAbr: string;
  downName: string;
  downAbr: string;
  yaoKey: string;
  yao: number[];
  gua: Gua64 | undefined;
};

export function GuaHexagramMatrix({
  catalog,
  upName,
  downName,
  query,
  onQueryChange,
  onSelectPair,
}: {
  catalog: GuaCatalog;
  upName: string;
  downName: string;
  query: string;
  onQueryChange: (value: string) => void;
  onSelectPair: (up: string, down: string) => void;
}) {
  const needle = query.trim().toLowerCase();
  const matrix = useMemo<HexCell[][]>(() => {
    return GUA8.map((up) =>
      GUA8.map((down) => {
        const yao = [...down.value, ...up.value];
        const yaoKey = yao.join("");
        return {
          upName: up.name,
          upAbr: up.abrname,
          downName: down.name,
          downAbr: down.abrname,
          yaoKey,
          yao,
          gua: catalog.byYao[yaoKey],
        };
      }),
    );
  }, [catalog]);

  const matches = useMemo(() => {
    if (!needle) return null;
    const hitKeys = new Set<string>();
    const list: HexCell[] = [];
    for (const row of matrix) {
      for (const cell of row) {
        const hay = [
          cell.gua?.name,
          cell.gua?.guaname,
          cell.gua?.abrname,
          cell.gua?.desc,
          cell.upName,
          cell.upAbr,
          cell.downName,
          cell.downAbr,
        ]
          .filter(Boolean)
          .join(" ")
          .toLowerCase();
        if (hay.includes(needle)) {
          hitKeys.add(cell.yaoKey);
          list.push(cell);
        }
      }
    }
    return { hitKeys, list };
  }, [matrix, needle]);

  return (
    <Card as="section" aria-label="八乘八六十四卦速选网格" variant="default" className={auxiliaryReading.card}>
      <div className={`${auxiliaryReading.header} flex flex-wrap items-center justify-between gap-2`}>
        <div className="min-w-0">
          <h2 className="flex items-center gap-1.5 text-sm font-semibold text-xy-text">
            <Grid3X3 className="size-4 text-xy-accent" aria-hidden="true" />
            <span>8×8 六十四卦可视化速选</span>
          </h2>
          <p className="text-xs text-xy-text-secondary">
            行定上卦、列定下卦，点选任意一卦即刻查阅本卦、对照卦与梅易类象。
          </p>
        </div>
        <div className="relative flex w-full max-w-xs items-center">
          <Search className="pointer-events-none absolute left-2.5 size-4 text-xy-text-muted" aria-hidden="true" />
          <Input
            type="search"
            aria-label="搜索六十四卦"
            value={query}
            onChange={(event) => onQueryChange(event.currentTarget.value)}
            placeholder="搜索卦名、别称或象意（如 泰 / 水火）"
            className="min-h-11 pl-8 pr-8 text-base sm:min-h-9 sm:text-sm"
          />
          {query ? (
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label="清空卦名搜索"
              className="absolute right-1"
              onClick={() => onQueryChange("")}
            >
              <X className="size-3.5" aria-hidden="true" />
            </Button>
          ) : null}
        </div>
      </div>
      <CardContent className="space-y-3 py-3">
        {matches ? (
          matches.list.length > 0 ? (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label="六十四卦搜索结果">
              {matches.list.slice(0, 16).map((cell) => (
                <Button
                  key={cell.yaoKey}
                  type="button"
                  size="sm"
                  variant={upName === cell.upName && downName === cell.downName ? "default" : "outline"}
                  className="min-h-11 gap-1.5 text-xs sm:min-h-8"
                  onClick={() => onSelectPair(cell.upName, cell.downName)}
                >
                  <MiniHexGlyph yao={cell.yao} />
                  <span>{cell.gua?.name || `${cell.upName}${cell.downName}`}</span>
                  <span className="text-xy-text-muted">{cell.gua?.abrname || `${cell.upAbr}${cell.downAbr}`}</span>
                </Button>
              ))}
            </div>
          ) : (
            <p role="status" className="text-xs text-xy-text-secondary">
              未找到匹配「{query.trim()}」的卦象，请换一个卦名或自然象关键词试试。
            </p>
          )
        ) : null}

        <div className="overflow-x-auto pb-1">
          <div className="grid min-w-[540px] grid-cols-[2.75rem_repeat(8,minmax(0,1fr))] gap-1" role="grid" aria-label="六十四卦矩阵">
            <div className="flex items-center justify-center rounded bg-xy-surface-sunken px-1 py-1.5 text-[11px] font-medium text-xy-text-muted">
              上＼下
            </div>
            {GUA8.map((down) => (
              <div
                key={`col-${down.name}`}
                role="columnheader"
                className="flex flex-col items-center justify-center rounded bg-xy-surface-sunken py-1 text-xs font-semibold text-xy-text-secondary"
              >
                <span>{down.name}</span>
                <span className="text-[11px] font-normal text-xy-text-muted">{down.abrname}</span>
              </div>
            ))}
            {matrix.map((row, rowIdx) => {
              const up = GUA8[rowIdx];
              return (
                <div key={`row-${up.name}`} role="row" className="contents">
                  <div
                    role="rowheader"
                    className="flex flex-col items-center justify-center rounded bg-xy-surface-sunken py-1 text-xs font-semibold text-xy-text-secondary"
                  >
                    <span>{up.name}</span>
                    <span className="text-[11px] font-normal text-xy-text-muted">{up.abrname}</span>
                  </div>
                  {row.map((cell) => {
                    const active = upName === cell.upName && downName === cell.downName;
                    const dimmed = Boolean(matches && !matches.hitKeys.has(cell.yaoKey));
                    const title = cell.gua ? `${cell.gua.name}（${cell.gua.abrname}）· 上${cell.upName}下${cell.downName}` : `上${cell.upName}下${cell.downName}`;
                    return (
                      <Button
                        key={cell.yaoKey}
                        type="button"
                        variant={active ? "secondary" : "outline"}
                        size="sm"
                        data-testid={`gua-matrix-${cell.upName}-${cell.downName}`}
                        aria-label={title}
                        aria-pressed={active}
                        title={title}
                        onClick={() => onSelectPair(cell.upName, cell.downName)}
                        className={`h-auto min-h-12 flex-col gap-0.5 px-1 py-1.5 text-center ${
                          active ? "border-xy-accent bg-xy-accent-soft text-xy-accent" : ""
                        } ${dimmed ? "opacity-30" : ""}`}
                      >
                        <MiniHexGlyph yao={cell.yao} />
                        <span className="text-xs font-semibold leading-tight">{cell.gua?.name || `${cell.upName}${cell.downName}`}</span>
                      </Button>
                    );
                  })}
                </div>
              );
            })}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
