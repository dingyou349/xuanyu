export interface SourceSpreadPosition {
  i: number;
  key: string;
  label: string;
  meaning: string;
  x?: number;
  y?: number;
  row?: number;
  col?: number;
  crossFixed: boolean;
  alwaysUpright: boolean;
}

export interface SourceSpreadMatrix {
  cols: number;
  rowLabels: string[];
  colLabels?: string[];
}

export interface SourceSpread {
  label: string;
  count: number;
  fixedCenter?: string;
  positions: SourceSpreadPosition[];
  layout?: "matrix";
  matrix?: SourceSpreadMatrix;
}

/* The generated registry intentionally keeps only source card/position facts and
 * strips the presentation-only `layout`/`matrix` fields. Restore the original
 * matrix tables here so the frontend never invents a layout at render time. */
const MATRIX_LAYOUTS: Record<
  string,
  {
    matrix: SourceSpreadMatrix;
    at: (index: number) => { row: number; col: number };
  }
> = {
  annual: {
    matrix: { cols: 4, rowLabels: ["年度主题", "一–四月", "五–八月", "九–十二月"] },
    at: (i) =>
      i === 0 ? { row: 0, col: 0 } : { row: 1 + Math.floor((i - 1) / 4), col: (i - 1) % 4 },
  },
  problem_solving9: {
    matrix: { cols: 3, rowLabels: ["界定", "描述", "出路", "愿望"] },
    at: (i) => {
      const cells = [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
        [1, 2],
        [2, 0],
        [2, 1],
        [2, 2],
        [3, 1],
      ];
      const [row, col] = cells[i] || [0, 0];
      return { row, col };
    },
  },
  world15: {
    matrix: {
      cols: 3,
      rowLabels: ["本质·高我", "智力(鹰)", "情感(天使)", "性/创造(狮)", "物质(牛)"],
    },
    at: (i) => ({ row: Math.floor(i / 3), col: i % 3 }),
  },
  hero22: {
    matrix: {
      cols: 5,
      rowLabels: ["本质(首尾)", "智力(头)", "情感(心)", "性/创造(盆)", "物质(足)"],
      colLabels: ["现状", "内在障碍", "外在障碍", "钥匙/盟友", "目标"],
    },
    at: (i) =>
      i < 2
        ? { row: 0, col: i === 0 ? 0 : 4 }
        : { row: 1 + Math.floor((i - 2) / 5), col: (i - 2) % 5 },
  },
  choice22: {
    matrix: {
      cols: 5,
      rowLabels: ["本质(首尾)", "智力", "情感", "性/创造", "物质"],
      colLabels: ["承受·一", "承受·二", "现状", "主动·一", "主动·二"],
    },
    at: (i) =>
      i < 2
        ? { row: 0, col: i === 0 ? 0 : 4 }
        : { row: 1 + Math.floor((i - 2) / 5), col: (i - 2) % 5 },
  },
  latent26: {
    matrix: {
      cols: 5,
      rowLabels: [
        "意念/灵感(火)",
        "感受/幻想(水)",
        "头脑/态度(风)",
        "物质/结果(土)",
        "潜在动机",
        "更深之因",
      ],
      colLabels: ["遥远过去", "最近过去", "现在", "将临未来", "更远未来"],
    },
    at: (i) => (i < 25 ? { row: Math.floor(i / 5), col: i % 5 } : { row: 5, col: 2 }),
  },
  calendar31: {
    matrix: { cols: 7, rowLabels: ["一", "二", "三", "四", "五"] },
    at: (i) => ({ row: Math.floor(i / 7), col: i % 7 }),
  },
};

export function restoreSpreadMatrix(id: string, spread: SourceSpread): SourceSpread {
  const spec = MATRIX_LAYOUTS[id];
  if (!spec) return spread;
  return {
    ...spread,
    layout: "matrix",
    matrix: spec.matrix,
    positions: spread.positions.map((position, index) => ({
      ...position,
      ...spec.at(index),
    })),
  };
}
