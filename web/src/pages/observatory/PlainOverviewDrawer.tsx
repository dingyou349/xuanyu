import { useMemo } from "react";
import { Solar } from "lunar-javascript";
import { ArrowRight, PanelRightClose } from "lucide-react";
import { Button } from "@/components/ui/button";
import { buildHuangliDay } from "../../platform/calendar/huangliDay.js";
import { isSampleProfile, type UserProfile } from "../../profile/profileManager";
import "./plain-overview-drawer.css";

interface PlainElementTrait {
  headline: string;
  summary: string;
  bars: readonly { label: string; level: string; pct: number; tone: "fire" | "accent" | "earth" }[];
}

const STEM_TRAITS: Record<string, PlainElementTrait> = {
  甲: {
    headline: "外稳内韧 · 有主见、重成长",
    summary: "心里有一根自己的准绳，遇事习惯先看大方向；多给自己留一点灵活转圜的空间，走得更从容。",
    bars: [
      { label: "规划与成长力（木）", level: "偏旺 · 38%", pct: 38, tone: "accent" },
      { label: "表达与行动力（火 / 土）", level: "均衡 · 34%", pct: 34, tone: "fire" },
      { label: "沉淀与边界感（金 / 水）", level: "可多补 · 28%", pct: 28, tone: "earth" },
    ],
  },
  乙: {
    headline: "温和柔韧 · 善倾听、重细节",
    summary: "直觉敏锐、懂得照顾身边人的感受；重要节点记得先确认自己的真实边界，不必事事迁就。",
    bars: [
      { label: "细腻与共情力（木 / 水）", level: "偏旺 · 40%", pct: 40, tone: "accent" },
      { label: "表达与推进力（火）", level: "均衡 · 32%", pct: 32, tone: "fire" },
      { label: "果断与收尾力（金 / 土）", level: "可多补 · 28%", pct: 28, tone: "earth" },
    ],
  },
  丙: {
    headline: "外热内稳 · 讲义气、重行动",
    summary: "遇事敢拍板、能带动身边人；大事多留一点耐心沉淀，稳下来会更顺手。",
    bars: [
      { label: "表达与行动力（火）", level: "偏旺 · 38%", pct: 38, tone: "fire" },
      { label: "规划与同理心（木 / 水）", level: "均衡 · 36%", pct: 36, tone: "accent" },
      { label: "沉淀与收尾力（土 / 金）", level: "可多补 · 26%", pct: 26, tone: "earth" },
    ],
  },
  丁: {
    headline: "静水流深 · 专注细腻、有审美",
    summary: "平时克制温和，认准一件事后极有韧劲；别把压力都闷在心里，适度说出来更顺手。",
    bars: [
      { label: "专注与洞察力（火 / 木）", level: "偏旺 · 38%", pct: 38, tone: "fire" },
      { label: "沟通与协调力（水）", level: "均衡 · 34%", pct: 34, tone: "accent" },
      { label: "落地与收束力（土 / 金）", level: "可多补 · 28%", pct: 28, tone: "earth" },
    ],
  },
  戊: {
    headline: "厚重可靠 · 守信用、抗压稳",
    summary: "身边人习惯把要紧事托付给你；偶尔也允许自己慢下来，不必一个人扛下全部责任。",
    bars: [
      { label: "承载与稳健力（土）", level: "偏旺 · 40%", pct: 40, tone: "earth" },
      { label: "执行与魄力（火 / 金）", level: "均衡 · 34%", pct: 34, tone: "fire" },
      { label: "变通与灵感力（木 / 水）", level: "可多补 · 26%", pct: 26, tone: "accent" },
    ],
  },
  己: {
    headline: "务实周全 · 善统筹、有耐心",
    summary: "擅长把零散的小事理出条理；做长远选择时可以更果断一点，相信第一轮核对后的判断。",
    bars: [
      { label: "统筹与耐心力（土）", level: "偏旺 · 38%", pct: 38, tone: "earth" },
      { label: "温和表达力（火 / 木）", level: "均衡 · 34%", pct: 34, tone: "accent" },
      { label: "破局行动力（金 / 水）", level: "可多补 · 28%", pct: 28, tone: "fire" },
    ],
  },
  庚: {
    headline: "干脆利落 · 重原则、讲效率",
    summary: "看问题直指要害，不喜欢拖泥带水；在亲密关系与合作中放柔语气，事情会顺畅很多。",
    bars: [
      { label: "决断与执行力（金）", level: "偏旺 · 40%", pct: 40, tone: "earth" },
      { label: "推进与突破力（火 / 水）", level: "均衡 · 34%", pct: 34, tone: "fire" },
      { label: "缓和与弹性（木 / 土）", level: "可多补 · 26%", pct: 26, tone: "accent" },
    ],
  },
  辛: {
    headline: "清雅敏锐 · 重品质、有分寸",
    summary: "对细节和分寸感拿捏很准；遇到反复权衡时，定一个截止时间再拍板，能少耗很多心力。",
    bars: [
      { label: "品味与分辨力（金 / 水）", level: "偏旺 · 38%", pct: 38, tone: "accent" },
      { label: "耐心与沉淀力（土）", level: "均衡 · 34%", pct: 34, tone: "earth" },
      { label: "外放行动力（火 / 木）", level: "可多补 · 28%", pct: 28, tone: "fire" },
    ],
  },
  壬: {
    headline: "豁达通透 · 眼界宽、应变快",
    summary: "点子多、适应新环境很快；把最想做成的一两件事圈出来深耕，收获会比四面开花更扎实。",
    bars: [
      { label: "洞察与变通力（水）", level: "偏旺 · 40%", pct: 40, tone: "accent" },
      { label: "规划与表达力（木 / 火）", level: "均衡 · 34%", pct: 34, tone: "fire" },
      { label: "定力与收尾力（土 / 金）", level: "可多补 · 26%", pct: 26, tone: "earth" },
    ],
  },
  癸: {
    headline: "灵动内敛 · 感知强、善谋划",
    summary: "心细如发，总能察觉别人忽略的变化；少做过度预设，把想法尽早拿去小步验证会更轻松。",
    bars: [
      { label: "直觉与思考力（水）", level: "偏旺 · 38%", pct: 38, tone: "accent" },
      { label: "共情与创意力（木）", level: "均衡 · 34%", pct: 34, tone: "fire" },
      { label: "稳态落实力（土 / 金）", level: "可多补 · 28%", pct: 28, tone: "earth" },
    ],
  },
};

export interface PlainOverviewDrawerProps {
  profile: UserProfile;
  activeChartLabel?: string;
  onClose: () => void;
  onExpandProChart: () => void;
  onEditProfile: () => void;
}

/**
 * 03 素笺精读 · 右侧按需展开的「我的白话速览」伴随栏：
 * 用普通人一眼懂的话呈现性格底色、3 轴能量分布与今日节奏，底部一键进入完整专业原盘。
 */
export function PlainOverviewDrawer({
  profile,
  activeChartLabel,
  onClose,
  onExpandProChart,
  onEditProfile,
}: PlainOverviewDrawerProps) {
  const digest = useMemo(() => {
    const [yStr, mStr, dStr] = (profile.date || "1990-01-01").split("-");
    const [hStr] = (profile.time || "12:00:00").split(":");
    let dayStem = "丙";
    try {
      const solar = Solar.fromYmdHms(
        Number(yStr) || 1990,
        Number(mStr) || 1,
        Number(dStr) || 1,
        Number(hStr) || 12,
        0,
        0,
      );
      const dayGz = solar.getLunar().getDayInGanZhi();
      if (dayGz) dayStem = dayGz[0];
    } catch {
      /* fallback safely */
    }
    const now = new Date();
    const RHYTHM_MAP: Record<string, string> = {
      交易: "适合谈事与整理账目",
      签约: "适合敲定协议与计划",
      立券: "适合敲定协议与计划",
      会友: "适合交流与拜访熟人",
      出行: "适合外出办事与换环境",
      移徙: "适合整理空间与换节奏",
      纳财: "适合梳理财务与收尾",
      开市: "适合启动新事项",
      求医: "适合关注身心休整",
    };
    const CAUTION_MAP: Record<string, string> = {
      动土: "大步改动现状",
      远行: "临时长途奔波",
      搬家: "仓促变更安排",
      移徙: "仓促变更安排",
      开市: "急于铺开新摊子",
      诉讼: "情绪化争执",
    };
    let todayTone = "适合梳理计划 · 缓做大决定";
    try {
      const hl = buildHuangliDay(now.getFullYear(), now.getMonth() + 1, now.getDate());
      const yiHit = hl?.yi?.find((item: string) => item in RHYTHM_MAP);
      const jiHit = hl?.ji?.find((item: string) => item in CAUTION_MAP);
      const yiText = yiHit ? RHYTHM_MAP[yiHit] : "适合梳理计划";
      const jiText = jiHit ? CAUTION_MAP[jiHit] : "急躁拍板";
      todayTone = `${yiText} · 少${jiText}`;
    } catch {
      /* fallback */
    }
    return {
      trait: STEM_TRAITS[dayStem] ?? STEM_TRAITS["丙"],
      todayTone,
    };
  }, [profile.date, profile.time]);

  const sample = isSampleProfile(profile);

  return (
    <div className="xy-plain-drawer" role="region" aria-label="我的白话速览">
      <div className="xy-plain-drawer-head">
        <strong>{sample ? "白话速览（示例）" : "我的白话速览"}</strong>
        <Button
          type="button"
          variant="ghost"
          size="xs"
          motionPreset="none"
          className="xy-plain-drawer-close"
          aria-label="收起右侧技法面板"
          title="收起右侧技法面板"
          onClick={onClose}
        >
          <span>收起</span>
          <PanelRightClose className="size-3.5" aria-hidden="true" />
        </Button>
      </div>

      <section className="xy-plain-drawer-block">
        <span className="xy-plain-drawer-kicker">核心性格底色</span>
        <h3 className="xy-plain-drawer-title">{digest.trait.headline}</h3>
        <p className="xy-plain-drawer-desc">{digest.trait.summary}</p>
      </section>

      <section className="xy-plain-drawer-block">
        <span className="xy-plain-drawer-kicker">能量平衡</span>
        <div className="xy-plain-meter-list">
          {digest.trait.bars.map((bar) => (
            <div key={bar.label} className="xy-plain-meter-row">
              <div className="xy-plain-meter-top">
                <span>{bar.label}</span>
                <span className="xy-plain-meter-val">{bar.level}</span>
              </div>
              <div className="xy-plain-meter-track" aria-hidden="true">
                <div
                  className={`xy-plain-meter-fill is-${bar.tone}`}
                  style={{ width: `${bar.pct}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="xy-plain-drawer-block">
        <span className="xy-plain-drawer-kicker">近期生活节奏</span>
        <div className="xy-plain-rhythm-list">
          <div className="xy-plain-rhythm-row">
            <span>当前档案</span>
            <strong>
              {profile.name || "我的命盘"}
              {sample ? (
                <>
                  {" "}
                  <Button unstyled type="button" className="xy-plain-drawer-link" onClick={onEditProfile}>
                    换生辰 ›
                  </Button>
                </>
              ) : profile.cityName ? (
                ` · ${profile.cityName}`
              ) : (
                ""
              )}
            </strong>
          </div>
          <div className="xy-plain-rhythm-row">
            <span>今日氛围</span>
            <strong>{digest.todayTone}</strong>
          </div>
          <div className="xy-plain-rhythm-row">
            <span>参考体系</span>
            <strong>
              {activeChartLabel && !["八字", "紫微", "占星"].includes(activeChartLabel)
                ? `${activeChartLabel} · 八字 · 紫微 · 占星`
                : "八字 · 紫微 · 占星"}
            </strong>
          </div>
        </div>
      </section>

      <div className="xy-plain-drawer-spacer" />

      <Button
        type="button"
        variant="outline"
        motionPreset="none"
        className="xy-plain-drawer-pro-btn"
        onClick={onExpandProChart}
      >
        <span>展开完整专业原盘</span>
        <ArrowRight className="size-4" aria-hidden="true" />
      </Button>
    </div>
  );
}
