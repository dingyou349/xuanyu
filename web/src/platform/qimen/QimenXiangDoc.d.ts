export interface QimenXiangDocBlock {
  type: "blank" | "divider" | "subTitle" | "text" | string;
  text?: string;
}

export interface QimenXiangTipObject {
  type: "stem" | "door" | "star" | "god" | "branch" | "palace";
  key: string;
  title: string;
  blocks: QimenXiangDocBlock[];
}

export function buildQimenXiangTipObj(
  type: "stem" | "door" | "star" | "god" | "branch" | "palace",
  rawText: string,
): QimenXiangTipObject | null;
