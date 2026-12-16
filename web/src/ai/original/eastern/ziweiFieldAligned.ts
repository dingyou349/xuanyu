/**
 * 紫微斗数 AI 快照 · **字段对齐版**（task-16 收尾，明确标注：**非原版逐字**）
 *
 * ## 为什么不是逐字版
 * 原版 `components/ziwei/ZiWeiMain.js :: buildZiWeiSnapshotText`（已逐字留档于
 * `./ziweiSnapshot.ts`，源文件 sha256 = 1c23c9067e67a1c3c9511df211f713ece1e15391090330f8dbf431074115c3aa）
 * 依赖 14 个本仓尚未移植的跨模块 helper：
 *   ZWConst / ziweiOptions / ziweiOverlays / ziweiSchools / ziweiTables / ziweiCore / ZWLuckPanel
 *   （运限、星亮度、四化落宫、借星、来因宫等）。缺这些 helper 时原版函数会直接抛错，
 *   所以本文件**不是**逐字移植，而是「字段对齐」版：用本仓核心引擎的真实结果字段拼装，
 *   排版沿用原版的分节标题风格（[起盘信息]/[十二宫]/[四化]…）。
 *
 * ## 真实字段来源（本仓 core result，逐字段可核对）
 * `web/src/platform/ziwei/ziweiCalculation.ts :: calculateZiweiFull()` →
 *   - `chart`：birth / gender / yearGan / yearZi / yearPolar / timeZi /
 *     lifeHouseIndex / bodyHouseIndex / wuxingJu / wuxingJuText / ziweiIndex /
 *     lifeMaster / bodyMaster / zidou / doujun / nongli{year,month,day,time,leap} / fourPillars{year,month,day,time}
 *   - `houses[]`：name / ganzi / branch / phase / isLife / isBody / direction[起,止] /
 *     starsMain/Assist/Evil/OthersGood/OthersBad/Small（每颗 `{name, starlight?, sihua?}`）
 *   - `lifePalace` / `bodyPalace` / `dayMaster` / `lifeLord` / `bodyLord`
 *   - `patterns[]`：`{name, category, duanyi}`
 *
 * ## 严禁造假（本文件的硬约束）
 * - **只输出 result 里真实存在的字段**：任一字段缺失 → 该格/该行/该段直接不产出，
 *   绝不写「未知」「暂无」以外的补位值，也绝不用默认常量顶替。
 * - `result` 无 `houses` 或为空 → 返回 `''`（调用方 `saveTechniqueSnapshot` 对空串不覆盖旧快照）。
 * - 段头/列名是本仓自定的字段对齐排版，**不要**把它当成原版逐字口径对外宣称。
 */

function text(value: unknown): string {
  if (value === undefined || value === null) return "";
  const raw = `${value}`.trim();
  return raw === "" || raw === "undefined" || raw === "null" ? "" : raw;
}

function num(value: unknown): number | null {
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function genderLabel(value: unknown): string {
  const raw = text(value).toLowerCase();
  if (raw === "male" || raw === "男" || raw === "乾造" || raw === "1") return "男";
  if (raw === "female" || raw === "女" || raw === "坤造" || raw === "0") return "女";
  return "";
}

type UnknownRecord = Record<string, unknown>;

function asRecord(value: unknown): UnknownRecord | null {
  return value && typeof value === "object" && !Array.isArray(value) ? (value as UnknownRecord) : null;
}

function starCell(stars: unknown): string {
  if (!Array.isArray(stars) || stars.length === 0) return "";
  const parts: string[] = [];
  for (const rawStar of stars) {
    const star = asRecord(rawStar);
    const name = text(star?.name);
    if (!name) continue;
    const extra: string[] = [];
    const light = text(star?.starlight);
    const sihua = text(star?.sihua);
    if (light) extra.push(light);
    if (sihua) extra.push(`化${sihua}`);
    parts.push(extra.length ? `${name}(${extra.join("/")})` : name);
  }
  return parts.join(" ");
}

function gfmTable(header: string[], rows: string[][]): string[] {
  const head = `| ${header.join(" | ")} |`;
  const sep = `| ${header.map(() => "---").join(" | ")} |`;
  return [head, sep, ...rows.map((row) => `| ${row.join(" | ")} |`)];
}

export interface ZiWeiFieldAlignedOptions {
  /** 目标年份（流年）；缺省不输出流年段（绝不用当前年份顶替）。 */
  targetYear?: number;
}

/**
 * 字段对齐版紫微快照。输入必须是 `calculateZiweiFull()` 的真实结果对象。
 * @returns 快照文本；无真实数据时返回 `''`。
 */
export function buildZiWeiFieldAlignedSnapshot(result: unknown, options: ZiWeiFieldAlignedOptions = {}): string {
  const resultRec = asRecord(result);
  if (!resultRec) return "";
  const chart = asRecord(resultRec.chart);
  const houses = Array.isArray(resultRec.houses) ? resultRec.houses.map((h) => asRecord(h)).filter((h): h is UnknownRecord => h !== null) : [];
  if (!chart || houses.length === 0) return "";

  const lines: string[] = [];
  const nongli = asRecord(chart.nongli) ?? {};
  const fourPillars = asRecord(chart.fourPillars) ?? {};

  // ── 起盘信息（逐字段判定，缺则不写该行）──
  lines.push("[起盘信息]");
  const birth = text(chart.birth);
  if (birth) lines.push(`出生：${birth}`);
  const gender = genderLabel(chart.gender);
  if (gender) lines.push(`性别：${gender}`);
  const yearGanZi = `${text(chart.yearGan)}${text(chart.yearZi)}`;
  if (yearGanZi) {
    const polar = text(chart.yearPolar) === "Positive" ? "阳" : text(chart.yearPolar) === "Negative" ? "阴" : "";
    lines.push(`年干支：${yearGanZi}${polar ? `（${polar}${gender || "命"}）` : ""}`);
  }
  const pillars = [text(fourPillars.year), text(fourPillars.month), text(fourPillars.day), text(fourPillars.time)];
  if (pillars.some(Boolean)) lines.push(`四柱：${pillars.filter(Boolean).join(" ")}`);
  const lunarBits = [text(nongli.year), text(nongli.month), text(nongli.day), text(nongli.time)].filter(Boolean);
  if (lunarBits.length) lines.push(`农历：${lunarBits.join(" ")}${nongli.leap === true ? "（闰月）" : ""}`);
  const ju = text(chart.wuxingJuText);
  if (ju) lines.push(`五行局：${ju}`);
  if (text(chart.zidou)) lines.push(`紫微星落支：${text(chart.zidou)}`);
  if (text(chart.doujun)) lines.push(`斗君：${text(chart.doujun)}`);
  const lifeMaster = text(chart.lifeMaster) || text(resultRec.lifeLord);
  const bodyMaster = text(chart.bodyMaster) || text(resultRec.bodyLord);
  if (lifeMaster) lines.push(`命主：${lifeMaster}`);
  if (bodyMaster) lines.push(`身主：${bodyMaster}`);
  if (text(resultRec.dayMaster)) lines.push(`日主（日干）：${text(resultRec.dayMaster)}`);
  const lifeHouse = houses[num(chart.lifeHouseIndex) ?? -1] || asRecord(resultRec.lifePalace);
  if (lifeHouse && text(lifeHouse.name)) {
    lines.push(`命宫：${text(lifeHouse.name)}${text(lifeHouse.ganzi) ? `（${text(lifeHouse.ganzi)}）` : ""}`);
  }
  const bodyHouse = houses[num(chart.bodyHouseIndex) ?? -1] || asRecord(resultRec.bodyPalace);
  if (bodyHouse && text(bodyHouse.name)) {
    lines.push(`身宫：${text(bodyHouse.name)}${text(bodyHouse.ganzi) ? `（${text(bodyHouse.ganzi)}）` : ""}`);
  }

  // ── 十二宫（真实星曜/亮度/四化/大限，全缺的宫仍保留宫位名与干支）──
  const houseRows: string[][] = [];
  for (const house of houses) {
    const name = text(house?.name);
    const ganzi = text(house?.ganzi);
    if (!name && !ganzi) continue;
    const range = Array.isArray(house?.direction) && house.direction.length === 2 ? `${house.direction[0]}–${house.direction[1]}岁` : "";
    houseRows.push([
      `${name}${house?.isLife ? "（命）" : ""}${house?.isBody ? "（身）" : ""}`,
      ganzi,
      starCell(house?.starsMain),
      starCell(house?.starsAssist),
      starCell(house?.starsEvil),
      starCell(house?.starsOthersGood) || starCell(house?.starsOthersBad),
      starCell(house?.starsSmall),
      range,
    ]);
  }
  if (houseRows.length) {
    lines.push("");
    lines.push("[十二宫]");
    lines.push(
      ...gfmTable(
        ["宫位", "干支", "主星", "辅星", "煞星", "杂曜", "小星", "大限"],
        houseRows,
      ),
    );
  }

  // ── 四化（只输出 result 里带 sihua 的真实星曜）──
  const sihuaRows: string[][] = [];
  for (const house of houses) {
    const pools = [house?.starsMain, house?.starsAssist, house?.starsEvil, house?.starsOthersGood, house?.starsOthersBad, house?.starsSmall];
    for (const pool of pools) {
      if (!Array.isArray(pool)) continue;
      for (const rawStar of pool) {
        const star = asRecord(rawStar);
        const name = text(star?.name);
        const sihua = text(star?.sihua);
        if (!name || !sihua) continue;
        sihuaRows.push([`化${sihua}`, name, `${text(house?.name)}${text(house?.ganzi) ? `（${text(house?.ganzi)}）` : ""}`, text(star?.starlight)]);
      }
    }
  }
  if (sihuaRows.length) {
    lines.push("");
    lines.push("[四化]");
    lines.push(...gfmTable(["四化", "星曜", "落宫", "亮度"], sihuaRows));
  }

  // ── 格局（result.patterns 真实条目）──
  const patterns = Array.isArray(resultRec.patterns) ? resultRec.patterns : [];
  const patternRows = patterns
    .map((rawPattern): string[] => {
      const pattern = asRecord(rawPattern);
      return [text(pattern?.name), text(pattern?.category), text(pattern?.duanyi)];
    })
    .filter((row: string[]) => Boolean(row[0]));
  if (patternRows.length) {
    lines.push("");
    lines.push("[格局]");
    lines.push(...gfmTable(["格局", "类别", "断语"], patternRows));
  }

  // ── 流年（仅当调用方给出目标年份，且该年落在大限区间内时才标注）──
  const targetYear = num(options.targetYear);
  if (targetYear !== null && birth) {
    const birthYear = num(birth.slice(0, 4));
    if (birthYear !== null) {
      const nominalAge = targetYear - birthYear + 1; // 虚岁（与原版一致口径）
      const active = houses.find((house) => {
        const range = house?.direction;
        return Array.isArray(range) && range.length === 2 && nominalAge >= Number(range[0]) && nominalAge <= Number(range[1]);
      });
      const palaceName = text(active?.name);
      if (palaceName) {
        lines.push("");
        lines.push("[流年]");
        lines.push(`目标年：${targetYear}（虚岁 ${nominalAge}）`);
        lines.push(`所在大限宫：${palaceName}${text(active?.ganzi) ? `（${text(active?.ganzi)}）` : ""}`);
        const mainStars = starCell(active?.starsMain);
        if (mainStars) lines.push(`该宫主星：${mainStars}`);
        // 流年干支：仅当 result 提供（本仓 core 不提供时不写，绝不推演）。
        const flowGanZhi = text(resultRec.flowYearGanZhi) || text(chart.flowYearGanZhi);
        if (flowGanZhi) lines.push(`流年干支：${flowGanZhi}`);
      }
    }
  }

  const output = lines.join("\n").trim();
  return output;
}

/** 面板守卫：只有真实紫微结果（含 houses）才产快照；否则返回 `''`（不覆盖旧快照）。 */
export function buildZiWeiFieldAlignedGuarded(result: unknown, options: ZiWeiFieldAlignedOptions = {}): string {
  const rec = asRecord(result);
  if (!rec) return "";
  const chart = rec.chart;
  const houses = rec.houses;
  if (!chart || typeof chart !== "object") return "";
  if (!Array.isArray(houses) || houses.length === 0) return "";
  return `${buildZiWeiFieldAlignedSnapshot(rec, options)}`.trim();
}
