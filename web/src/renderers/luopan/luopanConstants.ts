export const SHAN_24 = [
  "壬", "子", "癸", "丑", "艮", "寅",
  "甲", "卯", "乙", "辰", "巽", "巳",
  "丙", "午", "丁", "未", "坤", "申",
  "庚", "酉", "辛", "戌", "乾", "亥",
];

export const BAGUA_8 = [
  { name: "坎", dir: "正北", element: "水", degree: 0, baZhaiGood: "伏位", baZhaiBad: "绝命" },
  { name: "艮", dir: "东北", element: "土", degree: 45, baZhaiGood: "天医", baZhaiBad: "五鬼" },
  { name: "震", dir: "正东", element: "木", degree: 90, baZhaiGood: "延年", baZhaiBad: "六煞" },
  { name: "巽", dir: "东南", element: "木", degree: 135, baZhaiGood: "生气", baZhaiBad: "祸害" },
  { name: "离", dir: "正南", element: "火", degree: 180, baZhaiGood: "延年", baZhaiBad: "绝命" },
  { name: "坤", dir: "西南", element: "土", degree: 225, baZhaiGood: "天医", baZhaiBad: "五鬼" },
  { name: "兑", dir: "正西", element: "金", degree: 270, baZhaiGood: "生气", baZhaiBad: "六煞" },
  { name: "乾", dir: "西北", element: "金", degree: 315, baZhaiGood: "伏位", baZhaiBad: "祸害" },
];

export function calculatePalaceDirection(
  x: number,
  y: number,
  cx = 170,
  cy = 170
): { palace: string; dir: string; status: "qi" | "shui" | "neutral" } {
  const dx = x - cx;
  const dy = y - cy;
  let deg = (Math.atan2(dx, -dy) * 180) / Math.PI;
  if (deg < 0) deg += 360;

  if (deg >= 337.5 || deg < 22.5) return { palace: "坎宫", dir: "正北", status: "shui" };
  if (deg < 67.5) return { palace: "艮宫", dir: "东北", status: "neutral" };
  if (deg < 112.5) return { palace: "震宫", dir: "正东", status: "neutral" };
  if (deg < 157.5) return { palace: "巽宫", dir: "东南", status: "neutral" };
  if (deg < 202.5) return { palace: "离宫", dir: "正南", status: "qi" };
  if (deg < 247.5) return { palace: "坤宫", dir: "西南", status: "qi" };
  if (deg < 292.5) return { palace: "兑宫", dir: "正西", status: "neutral" };
  return { palace: "乾宫", dir: "西北", status: "neutral" };
}

export interface MarkerItem {
  id: string;
  type: string;
  x: number;
  y: number;
  direction: string;
  status: "qi" | "shui" | "neutral";
}
