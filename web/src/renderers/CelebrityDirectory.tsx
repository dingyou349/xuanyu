import { Button as ShadcnButton } from "@/components/ui/button";
import { Input as ShadcnInput } from "@/components/ui/input";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { useState, type ReactNode } from "react";

export interface CelebrityProfile {
  id: string;
  nameZh: string;
  nameEn: string;
  category: "科学" | "哲学" | "艺术" | "传奇";
  date: string;
  time: string;
  zone: string;
  latitude: number;
  longitude: number;
  gender: "male" | "female";
  desc: string;
}

/**
 * 内置示例命例（非 AstroDatabank 权威档案）。
 *
 * 这些条目是手写的演示用出生数据，出生时间未经权威核验，
 * 且对随包 AstroDatabank 真库（59,199 人）检索无法确认其为 AA 级档案，
 * 因此不得标注 Rodden AA 或任何权威出处；仅用于演示"载入排盘"流程。
 */
export const CELEBRITIES: CelebrityProfile[] = [
  {
    id: "einstein",
    nameZh: "阿尔伯特·爱因斯坦",
    nameEn: "Albert Einstein",
    category: "科学",
    date: "1879-03-14",
    time: "11:30:00",
    zone: "+00:40",
    latitude: 48.4005,
    longitude: 9.9872,
    gender: "male",
    desc: "相对论之父，双鱼座群星合相白羊座生机，时空几何维度的奠基大师。",
  },
  {
    id: "jung",
    nameZh: "卡尔·荣格",
    nameEn: "Carl Jung",
    category: "哲学",
    date: "1875-07-26",
    time: "19:32:00",
    zone: "+00:38",
    latitude: 47.5596,
    longitude: 9.3333,
    gender: "male",
    desc: "分析心理学宗师，提出共时性与集体潜意识，现代玄学与占星心理学理论先驱。",
  },
  {
    id: "davinci",
    nameZh: "列奥纳多·达·芬奇",
    nameEn: "Leonardo da Vinci",
    category: "艺术",
    date: "1452-04-15",
    time: "21:40:00",
    zone: "+00:45",
    latitude: 43.7844,
    longitude: 10.9256,
    gender: "male",
    desc: "文艺复兴跨界全才，解剖、力学、天文学与艺术的完美黄金分割化身。",
  },
  {
    id: "jobs",
    nameZh: "史蒂夫·乔布斯",
    nameEn: "Steve Jobs",
    category: "传奇",
    date: "1955-02-24",
    time: "19:15:00",
    zone: "-08:00",
    latitude: 37.7749,
    longitude: -122.4194,
    gender: "male",
    desc: "东方禅修与极致美学的产品先知，将极简与人文科技融合至艺术高度。",
  },
  {
    id: "mozart",
    nameZh: "沃尔夫冈·莫扎特",
    nameEn: "Wolfgang Mozart",
    category: "艺术",
    date: "1756-01-27",
    time: "20:00:00",
    zone: "+00:52",
    latitude: 47.8095,
    longitude: 13.0550,
    gender: "male",
    desc: "古典主义音乐旷世神童，天籁之律流淌如宇宙星宿和谐。",
  },
  {
    id: "curie",
    nameZh: "玛丽·居里",
    nameEn: "Marie Curie",
    category: "科学",
    date: "1867-11-07",
    time: "12:00:00",
    zone: "+01:24",
    latitude: 52.2297,
    longitude: 21.0122,
    gender: "female",
    desc: "两次诺贝尔奖得主，发现镭与钋，献身放射性科学研究的卓越女性泰斗。",
  },
];

interface CelebrityDirectoryProps {
  onSelect: (celeb: CelebrityProfile) => void;
}

export function CelebrityDirectory({ onSelect }: CelebrityDirectoryProps): ReactNode {
  const [activeCategory, setActiveCategory] = useState<string>("全部");
  const [search, setSearch] = useState("");

  const categories = ["全部", "科学", "哲学", "艺术", "传奇"];

  const filtered = CELEBRITIES.filter((c) => {
    const matchCat = activeCategory === "全部" || c.category === activeCategory;
    const matchSearch =
      !search ||
      `${c.nameZh} ${c.nameEn} ${c.desc}`.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div className="celebrity-directory">
      <div className="directory-header">
        <div>
          <span className="eyebrow">示例命例 · 非 AstroDatabank 权威档案</span>
          <h4>示例名人命例库</h4>
        </div>
        <span className="tag rodden-tag">示例数据 · 不可作权威基准</span>
      </div>

      <p className="celeb-demo-note" role="note">
        以下为内置示例命例：出生数据未经权威核验，未采用 AstroDatabank AA 级档案，
        仅用于演示"载入排盘"流程；如需真实权威档案请使用名人星盘数据库。
      </p>

      {/* Category Pills & Search */}
      <div className="directory-toolbar">
        <RadioGroup className="category-pills" aria-label="名人类别" value={activeCategory} style={{ display: "flex", gap: 6 }}
          onValueChange={(value) => { if (typeof value === "string") setActiveCategory(value); }}>
          {categories.map((cat) => (
            <RadioGroupItem variant="segment" nativeButton render={<button type="button" />}
              key={cat}
              value={cat}
              className={activeCategory === cat ? "primary" : "quiet"}
            >
              {cat}
            </RadioGroupItem>
          ))}
        </RadioGroup>
        <ShadcnInput unstyled
          type="search"
          aria-label="检索名人"
          placeholder="检索名人（如：爱因斯坦、荣格、达芬奇）"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="directory-search"
        />
      </div>

      {/* Celebrity Cards Grid */}
      <div className="celebrity-grid">
        {filtered.map((c) => (
          <div key={c.id} className="celeb-card">
            <div className="celeb-card-top">
              <div>
                <strong>{c.nameZh}</strong>
                <small className="en-name">{c.nameEn}</small>
              </div>
              <div className="badge-group">
                <span className="cat-badge">{c.category}</span>
                <span className="rodden-badge">示例命例</span>
              </div>
            </div>

            <p className="celeb-desc">{c.desc}</p>

            <div className="celeb-meta-data">
              <span>生辰：{c.date} {c.time} (UTC{c.zone})</span>
              <span>坐标：{c.latitude.toFixed(2)}°, {c.longitude.toFixed(2)}°</span>
            </div>

            <ShadcnButton unstyled
              type="button"
              className="primary celeb-load-btn"
              onClick={() => onSelect(c)}
            >
              载入此盘排盘 ↗
            </ShadcnButton>
          </div>
        ))}
      </div>
    </div>
  );
}
