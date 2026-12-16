/**
 * Built-in Astro-Databank life-event catalog (142 types observed in AA/A samples)
 * with Chinese labels and anchored exact-type regexes.
 */

export interface VerifyEventTypeOption {
  readonly value: string;
  readonly label: string;
  readonly en: string;
}

export interface VerifyEventSelectGroup {
  readonly label: string;
  readonly options: ReadonlyArray<{ readonly value: string; readonly label: string }>;
}

const ALL_EVENT_TYPE_ROWS: ReadonlyArray<readonly [string, string]> = [
  ["Death, Cause unspecified", "去世（死因不详）"],
  ["Relationship : Marriage", "结婚"],
  ["Work : Published/ Exhibited/ Released", "出版 / 展出 / 发行"],
  ["Work : Prize", "获奖"],
  ["Death by Disease", "因病去世"],
  ["Work : New Job", "新工作"],
  ["Family : Change in family responsibilities", "家庭责任变化"],
  ["Work : Gain social status", "社会地位上升"],
  ["Work : New Career", "新事业"],
  ["Relationship : Divorce dates", "离婚"],
  ["Work : Begin Major Project", "开始重大项目"],
  ["Death of Mate", "配偶去世"],
  ["Death by Heart Attack", "死于心脏病发作"],
  ["Social : Joined group", "加入团体"],
  ["Death by Accident", "意外身亡"],
  ["Death of Father", "父亲去世"],
  ["Family : Change residence", "搬家"],
  ["Work : Retired", "退休"],
  ["Crime : Trial dates", "受审"],
  ["Work : Great Achievement", "重大成就"],
  ["Death by Homicide", "被杀身亡"],
  ["Crime : Homicide Perpetration", "杀人（作案）"],
  ["Social : End a program of study", "结束学业"],
  ["Death of Mother", "母亲去世"],
  ["Health : Medical diagnosis", "确诊疾病"],
  ["Crime : Arrest", "被捕"],
  ["Death by Suicide", "自杀"],
  ["Health : Medical procedure", "手术 / 医疗处置"],
  ["Relationship : Begin significant relationship", "开始一段重要感情"],
  ["Health : Accident (Non-fatal)", "意外受伤（未致命）"],
  ["Social : Great Publicity", "广受关注"],
  ["Death by War or Terrorism", "死于战争或恐怖袭击"],
  ["Social : Institutionalized - prison, hospital", "入狱或住院收容"],
  ["Relationship : End significant relationship", "结束一段重要感情"],
  ["Other Death", "其他死亡"],
  ["Work : Contracts, agreements", "签约 / 协议"],
  ["Death of Sibling", "兄弟姐妹去世"],
  ["Work : Lose social status", "社会地位下降"],
  ["Social : Begin a program of study", "开始学业"],
  ["Work : Fired/Laid off/Quit", "被解雇 / 裁员 / 辞职"],
  ["Relationship : Meet a significant person", "遇到重要的人"],
  ["Death of Child", "子女去世"],
  ["Work : Start Business", "创业"],
  ["Social : Secrets revealed", "秘密被揭露"],
  ["Death of Significant person", "重要的人去世"],
  ["Work : End Major Project", "结束重大项目"],
  ["Death by Execution", "被处决"],
  ["Social : Deinstitutionalized - prison, hospital", "出狱或出院"],
  ["Health : Acute illness", "急病"],
  ["Family : Adopted a child", "收养子女"],
  ["Social : Begin Travel", "开始远行"],
  ["Other Family", "其他家庭事件"],
  ["Financial : Gain significant money", "得到大笔钱财"],
  ["Family trauma", "家庭创伤"],
  ["Social : Left group", "退出团体"],
  ["Crime : Assault/ Battery Perpetration", "伤人（作案）"],
  ["Crime : Law suit", "诉讼"],
  ["Social Crime Victimization", "社会犯罪受害"],
  ["Other Social", "其他社会事件"],
  ["Social : Change of Lifestyle", "生活方式改变"],
  ["Other Crime", "其他犯罪事件"],
  ["Family : Parents divorced", "父母离婚"],
  ["Health : Violent trauma", "暴力创伤"],
  ["Death, Mysterious", "离奇死亡"],
  ["Crime : Assault/ Battery Victimization", "被人伤害"],
  ["Financial : Buy/Sell Property", "买卖房产"],
  ["Financial Crime Perpetration", "经济犯罪（作案）"],
  ["Financial : Lose significant money", "损失大笔钱财"],
  ["Misc. : Mystical Experience", "神秘体验"],
  ["Health : Job related injury", "工伤"],
  ["Social : Acquired Citizenship", "取得国籍"],
  ["Crime : Missing Person", "失踪"],
  ["Other Work", "其他工作事件"],
  ["Social Crime Perpetration", "社会犯罪（作案）"],
  ["Mental Health : Depressive episode", "抑郁发作"],
  ["Social : Return Home", "回到故乡"],
  ["Misc. : Retain professional help", "求助专业人士"],
  ["Crime : Kidnap Victimization", "被绑架"],
  ["Crime : Sex Perpetration/Rape", "性侵（作案）"],
  ["Relationship : Difficult period", "感情困难期"],
  ["Misc. : Great Insight", "重大领悟"],
  ["Financial : Best Period", "财务最好的时期"],
  ["Other Relationship", "其他感情事件"],
  ["Health : Change in Appearance", "外貌改变"],
  ["Health : Chronic illness", "慢性病"],
  ["Crime : Kidnap Perpetration", "绑架（作案）"],
  ["Relationship : First Sex", "初次性经历"],
  ["Financial : Worst Period", "财务最差的时期"],
  ["Misc. : Trauma from Nature", "自然灾害创伤"],
  ["Misc. : Changed Name", "改名"],
  ["Relationship : Extramarital Affair", "婚外情"],
  ["Other Health", "其他健康事件"],
  ["Death : Suicide Attempt", "自杀未遂"],
  ["Financial : Bankruptcy", "破产"],
  ["Other Misc.", "其他杂项"],
  ["Misc. : Released from waiting", "等待结束"],
  ["Crime : Sex Victimization/Rape", "遭受性侵"],
  ["Mental Health : Psychotic episode", "精神病发作"],
  ["Mental Health : Begin Addiction", "开始成瘾"],
  ["Family : Abortion/ Miscarriage", "堕胎 / 流产"],
  ["Other Financial", "其他财务事件"],
  ["Financial Crime Victimization", "经济犯罪受害"],
  ["Mental Health : Anxiety attack", "焦虑发作"],
  ["Misc. : Find something", "寻获某物"],
  ["Mental Health : End Addiction", "戒除成瘾"],
  ["Crime : Child Sexual Abuse Perpetration", "性侵儿童（作案）"],
  ["Other Mental Health", "其他心理健康事件"],
  ["Family : Adopted by Parent", "被收养"],
  ["Health : Decumbiture", "卧病（起病）"],
  ["Financial : Inherited money", "继承遗产"],
  ["Social : Secret activity", "秘密活动"],
  ["Health : Begin remission", "病情开始缓解"],
  ["Mundane : Terrorist attack", "恐怖袭击"],
  ["Misc. : Waiting/ On Hold", "等待 / 搁置"],
  ["Misc. : Lose something", "失去某物"],
  ["Financial : Investments", "投资"],
  ["Health : Finally healed", "痊愈"],
  ["Family : Conception sex", "受孕"],
  ["Mundane : Fire, major", "重大火灾"],
  ["Misc. : UFO experience", "不明飞行物经历"],
  ["Health : Miraculous healing", "奇迹般痊愈"],
  ["Health : End remission", "缓解期结束（复发）"],
  ["Mundane : Stampede", "踩踏"],
  ["Mundane : Explosion", "爆炸"],
  ["Crime : Child Sexual Abuse Victimization", "童年遭受性侵"],
  ["Health : Body changes (menopause, etc.)", "身体变化（更年期等）"],
  ["Mundane : Riot", "暴乱"],
  ["Relationship : Least Sex", "性生活最少的时期"],
  ["Family : Physically abused", "遭受身体虐待"],
  ["Death and Came back", "濒死复生"],
  ["Mental Health : Manic episode", "躁狂发作"],
  ["Misc. : Important dream", "重要的梦"],
  ["Relationship : Peak Sex", "性生活最多的时期"],
  ["Mundane : Accident", "公共事故"],
  ["Crime : Incest Victimization", "遭受乱伦侵害"],
  ["Mundane : Winter storm", "暴风雪"],
  ["Mundane : Sports disaster", "体育赛事灾难"],
  ["Crime : Incest Perpetration", "乱伦（作案）"],
  ["Health : Epileptic seizure", "癫痫发作"],
  ["Mundane : Epidemic outbreak", "疫情暴发"],
  ["Mental Health : Mental health returned", "心理健康恢复"],
  ["Mundane : Flood (peak)", "洪水（高峰）"],
];

const escapeRegex = (x: string) => x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export const ALL_EVENT_TYPES: readonly VerifyEventTypeOption[] = Object.freeze(
  ALL_EVENT_TYPE_ROWS.map(([en, label]) =>
    Object.freeze({ value: `^${escapeRegex(en)}$`, label, en }),
  ),
);

const COMMON_EVENT_EN: readonly string[] = [
  "Relationship : Marriage",
  "Relationship : Divorce dates",
  "Relationship : Begin significant relationship",
  "Relationship : End significant relationship",
  "Death of Mate",
  "Death of Father",
  "Death of Mother",
  "Death of Sibling",
  "Work : Prize",
  "Work : New Job",
  "Work : New Career",
  "Work : Great Achievement",
  "Work : Published/ Exhibited/ Released",
  "Work : Gain social status",
  "Work : Lose social status",
  "Work : Fired/Laid off/Quit",
  "Work : Retired",
  "Health : Medical diagnosis",
  "Health : Medical procedure",
  "Health : Accident (Non-fatal)",
  "Crime : Arrest",
  "Social : Institutionalized - prison, hospital",
  "Family : Change residence",
  "Death by Disease",
  "Death by Accident",
  "Death by Suicide",
];

export const COMMON_EVENT_TYPES: readonly VerifyEventTypeOption[] = Object.freeze(
  COMMON_EVENT_EN
    .map((en) => ALL_EVENT_TYPES.find((item) => item.en === en))
    .filter((item): item is VerifyEventTypeOption => Boolean(item)),
);

export const EVENT_SELECT_OPTIONS: readonly VerifyEventSelectGroup[] = Object.freeze((() => {
  const commonSet = new Set(COMMON_EVENT_TYPES.map((item) => item.value));
  return [
    {
      label: "常见",
      options: COMMON_EVENT_TYPES.map((item) => ({ value: item.value, label: item.label })),
    },
    {
      label: "其余类型",
      options: ALL_EVENT_TYPES.filter((item) => !commonSet.has(item.value)).map((item) => ({
        value: item.value,
        label: item.label,
      })),
    },
  ];
})());

/** Lists every built-in event type matched by a user/claim regex. */
export function eventTypeHits(type: string | undefined): VerifyEventTypeOption[] {
  const raw = `${type || ""}`;
  if (!raw) return [];
  try {
    const re = new RegExp(raw, "i");
    return ALL_EVENT_TYPES.filter((item) => re.test(item.en));
  } catch {
    return [];
  }
}

/** Resolves an event type regex into a readable Chinese label. */
export function eventTypeLabel(type: string | undefined): string {
  const raw = `${type || ""}`;
  if (!raw) return "";
  const exact = ALL_EVENT_TYPES.find((item) => item.value === raw);
  if (exact) return exact.label;
  const hits = eventTypeHits(raw);
  if (hits.length === 1) return hits[0].label;
  if (hits.length > 1) return `${hits[0].label}等 ${hits.length} 种`;
  return `${raw}（名人库里没有这种事件）`;
}
