import { asRecord, TECHNIQUE_CONFIG, type ShuSuanBoardProps } from "./shusuanConstants";

const sectionTitles = {
  shaozi: { pillars: ["四柱"], digits: ["四位起数", "河洛纳音", "完整结构", "64钥匙"], text: ["条文", "64钥匙", "元会运世"] },
  tieban: {
    pillars: ["四柱"], core: ["命身刻分", "神数号码", "算盘定部", "计算摘要", "六亲佐证"],
    palaces: ["三宫", "十二宫", "十二宫条文", "紫微安星"], verses: ["条文", "十二宫条文", "条文库"], dayun: ["大运"],
  },
  fendjing: { pillars: ["四柱"], twoGan: ["两头钳"], fate: ["命格"], verses: ["条文", "十二宫条文", "条文库", "判断", "六段断语"] },
  beiji: {
    yearHour: ["起盘", "年时", "条文索引"], queries: ["完整条文"], search: ["条文检索"],
    family: ["家亲"], fortune: ["财官性情"], dayun: ["大运"],
  },
  nanji: {
    pillars: ["四柱"], palaceText: ["宫部条文"], queryText: ["条文查询"],
    dayun: ["大运"], password: ["密码"], divine: ["星图推演"],
  },
  chunzi: {
    pillars: ["四柱"], codes: ["代码来源"], analysis: ["结构解析"], candidates: ["候选条文"],
    lookup: ["代码查询", "批量代码查询"],
    search: ["代码查询", "批量代码查询", "关键词检索", "多标签检索", "宿名检索", "时辰检索"],
  },
} satisfies Record<string, Record<string, string[]>>;

export function shusuanReferenceTabs(school: string, chart: ShuSuanBoardProps["chart"]) {
  const groups: Record<string, string[]> | undefined = sectionTitles[school as keyof typeof sectionTitles];
  if (!groups) return undefined;
  const result = asRecord(chart.result);
  const belongsToSchool = (chart.kind === "shusuan" ? "shaozi" : chart.kind) === school;
  const hasResult = belongsToSchool && Object.keys(asRecord(result[school])).length > 0;
  const sections: Array<Record<string, unknown> & { title: string }> = hasResult && Array.isArray(result.sections)
    ? result.sections.filter(
        (section): section is Record<string, unknown> & { title: string } =>
          Boolean(section) && typeof section === "object" && !Array.isArray(section) && typeof (section as Record<string, unknown>).title === "string",
      )
    : [];
  const sectionsFor = (key: string) => key === "overview" ? sections.slice(0, 4)
    : sections.filter(section => groups[key]?.includes(section.title) ||
      (key === "palaces" && /[宫宮]$/.test(section.title)));
  const tabs = TECHNIQUE_CONFIG[school].tabs.filter(tab => tab.key === "overview" ||
    (hasResult && (tab.key === "framework" || sectionsFor(tab.key).length > 0)));
  return { sections, sectionsFor, tabs };
}
