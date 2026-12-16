import { Table as SharedTable } from "@/components/ui/table";
import { useState, type ReactNode } from "react";
import { literal, object } from "../../utils/resultValue";

const titles: Record<string, string> = {
  positions: "星体位置",
  chart: "星盘",
  objects: "星体",
  aspects: "相位",
  midpoints: "中点",
  tnp: "虚星",
  houseFrames: "宫位框架",
  rows: "条目",
  label: "名称",
  id: "标识",
  idA: "星体 A",
  idB: "星体 B",
  lon: "黄经",
  lat: "黄纬",
  sign: "星座",
  signlon: "星座度数",
  natalLon: "本命黄经",
  delta: "容许度",
  aspect: "相位角",
  palace: "宫位",
  palaces: "宫位",
  house: "宫位",
  houses: "宫位",
  items: "星曜 / 标记",
  branch: "地支",
  content: "内容",
  ganZhi: "干支",
  element: "五行",
  yinYang: "阴阳",
  power: "旺衰",
  isYong: "用神",
  di: "地盘",
  tian: "天盘",
  jiang: "月将",
  shen: "神",
  gui: "贵神",
  date: "日期",
  datetime: "日期时间",
  ageDays: "年龄天数",
  target: "目标时刻",
  methods: "进展方法",
  method: "方法",
  progressedDate: "进展时刻",
  zr: "时间层级",
  level: "层级",
  days: "天数",
  sublevel: "子层级",
  pillars: "四柱",
  basic: "基础",
  birth: "出生信息",
  season: "季节",
  rules: "规则",
  reading: "占读",
  figures: "卦形",
  nameEn: "原名",
  nameZh: "名称",
  question: "问题",
  qizheng: "七政四余",
  lots: "阿拉伯点",
  patterns: "格局",
  distribution: "分布",
  almutem: "尊贵主星",
  accidentalDignity: "偶然尊贵",
  topicAlmuten: "主题主星",
  temperament: "气质",
  nakshatras: "月宿",
  panchanga: "历法五要素",
  yogas: "瑜伽",
  dasha: "时期",
  vargaVariants: "分盘",
  homeCal: "主算",
  awayCal: "客算",
  hostGuestRule: "主客规则",
  ganzhi: "干支",
  lunarDate: "农历",
  history: "历史",
  raw: "详细数据",
  value: "数值",
  qijuMethod: "起局方式",
  number: "起数",
  name: "名称",
  time: "时间",
  month: "月",
  day: "日",
  year: "年",
  solarTime: "真太阳时",
  clockTime: "钟表时",
  jieqi: "节气",
  jiedelta: "节气间隔",
  dayGanZi: "日干支",
  monthGanZi: "月干支",
  meta: "书目",
  author: "作者",
  selectedKey: "所选经典",
  sections: "经典章节",
  title: "标题",
  status: "状态",
  type: "类型",
  score: "评分",
  desc: "说明",
  description: "说明",
  summary: "摘要",
  notes: "备注",
  code: "编码",
  result: "结果",
  info: "信息",
  detail: "详情",
  details: "详情",
  count: "数量",
  index: "序号",
  start: "起始",
  end: "结束",
  duration: "时长",
  age: "岁数",
  grade: "等级",
  strength: "旺度",
  weight: "权重",
  angle: "夹角",
  orb: "容许度",
  speed: "速度",
  retrograde: "逆行",
  dignity: "尊贵状态",
  ruler: "守护星",
  lord: "主星",
  planet: "行星",
  planets: "行星",
  star: "星曜",
  stars: "星曜",
  shensha: "神煞",
  wuxing: "五行",
  dayMaster: "日主",
  gender: "性别",
  zone: "时区",
  latitude: "纬度",
  longitude: "经度",
  cityName: "地点",
  place: "地点",
  pillar: "柱位",
  stem: "天干",
  tenGod: "十神",
  hiddenStems: "藏干",
  nayin: "纳音",
  stage: "十二长生",
  xunKong: "旬空",
  direction: "方位",
  advice: "建议",
  comment: "评注",
  text: "正文",
  message: "提示",
  category: "分类",
  group: "分组",
  tag: "标签",
  tags: "标签",
  total: "总计",
  source: "来源",
};
function formatFallbackKey(key: string): string {
  if (/[\u3400-\u9fff]/.test(key)) return key;
  const spaced = key
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_-]+/g, " ")
    .trim();
  return spaced ? spaced[0].toUpperCase() + spaced.slice(1) : "项目";
}
const label = (key: string) => titles[key] || formatFallbackKey(key);
const excluded = /svg|html|snapshot|ai.?prompt/i;

export function LazyData({ value, title }: { value: unknown; title: string }) {
  const [open, setOpen] = useState(false);
  return (
    <details className="xy-result-details" onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>{title}</summary>
      {open && <DataView value={value} depth={0} />}
    </details>
  );
}
export function DataView({
  value,
  depth = 0,
  label: scopeLabel,
}: {
  value: unknown;
  depth?: number;
  /** Accessible name for the top-level table rendered by this view. */
  label?: string;
}): ReactNode {
  if (value === null || value === undefined)
    return <span className="meta">未提供</span>;
  if (typeof value !== "object")
    return <span className="literal">{literal(value)}</span>;
  if (depth > 4) return <LazyData value={value} title="展开更多详情" />;
  if (Array.isArray(value)) {
    if (!value.length) return <span className="meta">无条目</span>;
    const rows = value.slice(0, 20),
      records = rows.every(
        (v) => v && typeof v === "object" && !Array.isArray(v),
      );
    const keys = records
      ? [...new Set(rows.flatMap((v) => Object.keys(object(v))))].filter(
          (k) => !excluded.test(k),
        )
      : [];
    return (
      <>
        {records && keys.length ? (
          
            <SharedTable density="compact" containerProps={{"className":"table-scroll xy-table-scroll","tabIndex":0,"role":"group","aria-label":scopeLabel ? `${scopeLabel}数据表，可横向滚动` : "数据表，可横向滚动"}}
              className="xy-result-table"
              aria-label={scopeLabel ? `${scopeLabel}数据表` : undefined}
            >
              <thead>
                <tr>
                  {keys.map((k) => (
                    <th key={k} scope="col">
                      {label(k)}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((v, i) => (
                  <tr key={i}>
                    {keys.map((k) => (
                      <td key={k}>
                        <DataView value={object(v)[k]} depth={depth + 1} />
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </SharedTable>
          
        ) : (
          <div className="data-list xy-data-cards">
            {rows.map((v, i) => (
              <article key={i}>
                <DataView value={v} depth={depth + 1} />
              </article>
            ))}
          </div>
        )}
        {value.length > 20 && (
          <LazyData
            value={value.slice(20)}
            title={`展开剩余 ${value.length - 20} 条`}
          />
        )}
      </>
    );
  }
  const entries = Object.entries(object(value)).filter(
    ([k]) => !excluded.test(k),
  );
  return entries.length ? (
    <>
      <SharedTable containerProps={{"className":"table-scroll xy-table-scroll","tabIndex":0,"role":"group","aria-label":scopeLabel ? `${scopeLabel}详情表，可横向滚动` : "详情表，可横向滚动"}} density="compact"
        className="field-table xy-result-table"
        aria-label={scopeLabel ? `${scopeLabel}详情表` : undefined}
      >
        <tbody>
          {entries.slice(0, 24).map(([k, v]) => (
            <tr key={k}>
              <th scope="row">{label(k)}</th>
              <td>
                <DataView value={v} depth={depth + 1} />
              </td>
            </tr>
          ))}
        </tbody>
      </SharedTable>
      {entries.length > 24 && (
        <LazyData
          title={`展开剩余 ${entries.length - 24} 项`}
          value={Object.fromEntries(entries.slice(24))}
        />
      )}
    </>
  ) : (
    <span className="meta">暂无内容</span>
  );
}
