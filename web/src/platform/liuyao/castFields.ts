import { parseCoinFaces } from "./compute";

export function readLiuyaoCastFields(pick: (key: string) => unknown) {
  const asText = (value: unknown) => Array.isArray(value) ? value.join(",") : String(value ?? "");
  const coinParam = pick("coinFaces");
  const coinRows = Array.isArray(coinParam) ? parseCoinFaces(coinParam) : undefined;
  const numberMethod = pick("numberMovingLine");
  const customSeed = pick("customRandomSeed");
  const numberSeed = pick("numberRandomSeed");
  return {
    castMode: String(pick("castMode") ?? "time"),
    numberValue: asText(pick("numberValue")),
    coinFaces: coinRows ? coinRows.map(row => row.map(coin => coin ? "1" : "0").join("")).join(",") : asText(coinParam),
    yarrowRolls: asText(pick("yarrowRolls")),
    lines: asText(pick("lines")),
    moving: asText(pick("moving")),
    upTrigram: Number(pick("upTrigram") ?? 0),
    downTrigram: Number(pick("downTrigram") ?? 7),
    movingLine: Number(pick("movingLine") ?? 0),
    customRandomSeed: customSeed == null ? null : Number(customSeed),
    numberMovingLine: numberMethod == null ? undefined : Number(numberMethod),
    numberRandomSeed: numberSeed == null ? null : Number(numberSeed),
  };
}

export type LiuyaoCastFields = ReturnType<typeof readLiuyaoCastFields>;

export const LIUYAO_CAST_MODES = [
  { value: "time", label: "时间卦" },
  { value: "coins", label: "摇卦（三钱）" },
  { value: "yarrow", label: "蓍草" },
  { value: "number", label: "数字卦" },
  { value: "custom", label: "自定义经卦" },
  { value: "manual", label: "直接输入六爻" },
];

export const liuyaoCastLabel = (mode?: string) => LIUYAO_CAST_MODES.find(option => option.value === mode)?.label;

export function liuyaoCastSignature(input: LiuyaoCastFields): string {
  // Preserve the v1 field order for both old frozen cases and the saved AI reader.
  const fields = [input.castMode, input.numberValue, input.coinFaces, input.yarrowRolls, input.lines, input.moving,
    input.upTrigram, input.downTrigram, input.movingLine];
  if (input.castMode === "custom" && input.movingLine === -2) return JSON.stringify([...fields, input.customRandomSeed]);
  if (input.castMode === "number" && input.numberMovingLine !== undefined) {
    fields.push(input.numberMovingLine);
    if (input.numberMovingLine === -2) return JSON.stringify([...fields, input.numberRandomSeed]);
  }
  return JSON.stringify(fields);
}

export const LIUYAO_GENDER_LABELS = { unknown: "未知", female: "女", male: "男" } as const;

export function liuyaoGender(value: unknown): keyof typeof LIUYAO_GENDER_LABELS {
  const text = String(value ?? "").toLowerCase();
  if (["female", "女", "0"].includes(text)) return "female";
  if (["male", "男", "1"].includes(text)) return "male";
  return "unknown";
}
