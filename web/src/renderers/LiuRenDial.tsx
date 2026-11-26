import { Button as ShadcnButton } from "@/components/ui/button";
import React, { useState, type ReactNode } from "react";
import { object, literal } from "../utils/resultValue";

interface LiuRenDialProps {
  result: Record<string, unknown>;
}

export type LiuRenTab = "geju" | "info" | "bifa" | "cankao" | "gailan" | "zhanduan" | "quxiang" | "qizheng";

const DIZHI_12 = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const SHENJIANG_12 = [
  "贵人", "螣蛇", "朱雀", "六合", "勾陈", "青龙",
  "天空", "白虎", "太常", "玄武", "太阴", "天后"
];

const ZHI_COLORS: Record<string, string> = {
  寅: "#4ade80",
  卯: "#4ade80",
  巳: "#f87171",
  午: "#f87171",
  申: "#fbbf24",
  酉: "#fbbf24",
  亥: "#60a5fa",
  子: "#60a5fa",
  辰: "#d97706",
  戌: "#d97706",
  丑: "#d97706",
  未: "#d97706",
};

export function LiuRenDial({ result }: LiuRenDialProps): ReactNode {
  const lr = object(result.liureng);
  const nongli = object(lr.nongli);
  const xun = object(lr.xun);
  const sanchuan = (lr.sanchuan || lr.sanChuan || lr.threePasses || null) as any;
  const sike = (lr.sike || lr.siKe || lr.fourLessons || null) as any;

  const [showRoundModal, setShowRoundModal] = useState(false);
  const [activeTab, setActiveTab] = useState<LiuRenTab>("geju");
  const tianMap = object(lr.tian || (result as any)?.tian);
  const guiMap = object(lr.gui || lr.shen || (result as any)?.gui || (result as any)?.shen);

  // Astrolabe geometry in 340x340 SVG
  const center = 170;
  const rOuter = 136;
  const rMid = 98;
  const rInner = 60;

  const dayGanZi = literal(nongli.dayGanZi || lr.dayGanZi || (result as any)?.dayGanZi || "--");
  const timeGanZi = literal(nongli.time || lr.timeGanZi || (result as any)?.timeGanZi || "--");

  return (
    <section className="result-block liuren-section" style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {/* Top Banner */}
      <div
        className="section-title"
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 10,
        }}
      >
        <div>
          <span className="eyebrow">DA LIUREN · TIAN DI PAN</span>
          <h4 style={{ margin: 0 }}>大六壬天地盘双环式盘</h4>
        </div>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <ShadcnButton unstyled
            type="button"
            className={`btn btn-sm ${showRoundModal ? "btn-primary active" : "btn-secondary"}`}
            aria-expanded={showRoundModal}
            style={{ fontSize: 11, padding: "3px 10px", borderRadius: 4 }}
            onClick={() => setShowRoundModal(!showRoundModal)}
          >
            {showRoundModal ? "收起圆形盘" : "圆形盘"}
          </ShadcnButton>
          <span className="tag gold-tag">六壬神将</span>
        </div>
      </div>

      {/* XunKong and ShenSha Quick Info */}
      <div className="liuren-meta-grid">
        <div className="liuren-pill">
          <span className="lp-label">旬空</span>
          <strong className="lp-val text-gold">{literal(xun.旬空 || "寅卯")}</strong>
        </div>
        <div className="liuren-pill">
          <span className="lp-label">旬首</span>
          <strong className="lp-val">{literal(xun.旬首 || "甲辰")}</strong>
        </div>
        <div className="liuren-pill">
          <span className="lp-label">日干支</span>
          <strong className="lp-val">{dayGanZi}</strong>
        </div>
        <div className="liuren-pill">
          <span className="lp-label">时干支</span>
          <strong className="lp-val">{timeGanZi}</strong>
        </div>
      </div>

      {/* SanChuan & SiKe (三传四课) */}
      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
        <div
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            background: "var(--bg-surface-elevated)",
            border: "1px solid rgba(212, 175, 55, 0.25)",
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--gold-light)", marginBottom: 4 }}>三传</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: sanchuan ? "var(--text-primary)" : "var(--text-muted)" }}>
            {sanchuan ? literal(sanchuan) : "待起三传"}
          </div>
        </div>
        <div
          style={{
            padding: "8px 10px",
            borderRadius: 8,
            background: "var(--bg-surface-elevated)",
            border: "1px solid rgba(212, 175, 55, 0.25)",
          }}
        >
          <div style={{ fontSize: 11, fontWeight: 700, color: "var(--gold-light)", marginBottom: 4 }}>四课</div>
          <div style={{ fontSize: 13, fontWeight: 600, color: sike ? "var(--text-primary)" : "var(--text-muted)" }}>
            {sike ? literal(sike) : "待起四课"}
          </div>
        </div>
      </div>

      {/* Main Grid: Astrolabe Dial + Right Info Tabs Deck */}
      <div className="liuren-workbench-grid">
        {/* Left Column: Dial Container */}
        <div
          className="liuren-dial-container"
          style={{
            background: "var(--bg-surface-elevated)",
            border: "1px solid var(--border-gold, rgba(212, 175, 55, 0.25))",
            borderRadius: 10,
            padding: 16,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            position: "relative",
          }}
        >
          <svg
            viewBox="0 0 340 340"
            className="liuren-dial-svg"
            role="img"
            aria-label="大六壬天地盘式盘"
            style={{ width: "100%", maxWidth: 360, height: "auto" }}
          >
            {/* Base Plate */}
            <circle
              cx={center}
              cy={center}
              r={rOuter + 14}
              fill="var(--theme-center-disc, rgba(8, 14, 25, 0.95))"
              stroke="var(--border-gold)"
              strokeWidth="1.5"
            />

            {/* Three Concentric Rings: Outer (Gods), Middle (TianPan), Inner (DiPan) */}
            <circle cx={center} cy={center} r={rOuter} fill="none" stroke="var(--border-gold, rgba(212, 175, 55, 0.3))" strokeWidth="1" />
            <circle cx={center} cy={center} r={rMid} fill="var(--bg-surface, rgba(14, 22, 38, 0.6))" stroke="var(--border-gold, rgba(212, 175, 55, 0.4))" strokeWidth="1" />
            <circle cx={center} cy={center} r={rInner} fill="var(--bg-surface-elevated, rgba(20, 30, 52, 0.9))" stroke="var(--border-gold)" strokeWidth="1.2" />

            {/* 12 Dividing Radial Sectors */}
            {Array.from({ length: 12 }, (_, i) => {
              const a = (i * Math.PI) / 6 - Math.PI / 2;
              return (
                <line
                  key={`spoke-${i}`}
                  x1={center + Math.cos(a) * rInner}
                  y1={center + Math.sin(a) * rInner}
                  x2={center + Math.cos(a) * (rOuter + 14)}
                  y2={center + Math.sin(a) * (rOuter + 14)}
                  stroke="rgba(212, 175, 55, 0.2)"
                  strokeWidth="0.8"
                />
              );
            })}

            {/* 12 Earthly Branches on DiPan (地盘) & TianPan (天盘) & 12 Generals */}
            {DIZHI_12.map((zhi, idx) => {
              const a = ((idx * 30 + 90) * Math.PI) / 180;
              const rGod = rOuter + 2;
              const rTian = (rOuter + rMid) / 2;
              const rDi = (rMid + rInner) / 2;
              const tianZhi = typeof tianMap[zhi] === "string" ? String(tianMap[zhi]) : zhi;
              const godName = typeof guiMap[zhi] === "string"
                ? String(guiMap[zhi])
                : typeof guiMap[tianZhi] === "string"
                  ? String(guiMap[tianZhi])
                  : SHENJIANG_12[idx % 12];

              return (
                <g key={`zhi-${zhi}`}>
                  {/* 12 Generals on outer rim */}
                  <text
                    x={center + Math.cos(a) * rGod}
                    y={center + Math.sin(a) * rGod + 3}
                    textAnchor="middle"
                    fill="var(--gold-primary)"
                    fontSize="8.5"
                    fontWeight="600"
                  >
                    {godName}
                  </text>

                  {/* TianPan (天盘十二支) */}
                  <text
                    x={center + Math.cos(a) * rTian}
                    y={center + Math.sin(a) * rTian + 4}
                    textAnchor="middle"
                    fill={ZHI_COLORS[tianZhi] || "var(--starlight-cyan)"}
                    fontSize="12"
                    fontWeight="bold"
                  >
                    {tianZhi}
                  </text>

                  {/* DiPan (地盘十二支) */}
                  <text
                    x={center + Math.cos(a) * rDi}
                    y={center + Math.sin(a) * rDi + 4}
                    textAnchor="middle"
                    fill={ZHI_COLORS[zhi] || "var(--text-secondary)"}
                    fontSize="11"
                    fontWeight="600"
                  >
                    {zhi}
                  </text>
                </g>
              );
            })}

            {/* Center Taiji Rose */}
            <circle cx={center} cy={center} r={28} fill="var(--theme-center-disc, rgba(8, 14, 25, 0.95))" stroke="var(--border-gold)" strokeWidth="1.2" />
            <text x={center} y={center - 8} textAnchor="middle" fill="var(--gold-primary)" fontSize="9" fontWeight="bold">
              {dayGanZi}日
            </text>
            <text x={center} y={center + 8} textAnchor="middle" fill="var(--starlight-cyan)" fontSize="8" fontWeight="600">
              课式尚未支持
            </text>
          </svg>

          {/* Floating Round Astrolabe Modal (when toggled) */}
          {showRoundModal && (
            <div
              style={{
                position: "absolute",
                top: 20,
                right: 20,
                width: 220,
                height: 220,
                borderRadius: "50%",
                background: "var(--bg-surface-elevated)",
                border: "2px solid var(--gold-primary)",
                boxShadow: "0 8px 32px rgba(0,0,0,0.8)",
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                justifyContent: "center",
                zIndex: 10,
                pointerEvents: "auto",
              }}
            >
              <div style={{ fontSize: 10, fontWeight: 700, color: "var(--gold-light)", marginBottom: 2 }}>
                圆形盘 · 环天将
              </div>
              <div style={{ fontSize: 9, color: "var(--starlight-cyan)" }}>
                {dayGanZi}
              </div>
              <div style={{ fontSize: 8, color: "var(--text-secondary)", marginTop: 4 }}>
                12天盘 / 12地盘 / 12天将同心运转
              </div>
              <ShadcnButton unstyled
                type="button"
                onClick={() => setShowRoundModal(false)}
                style={{
                  marginTop: 8,
                  fontSize: 9,
                  background: "rgba(212, 175, 55, 0.2)",
                  color: "var(--gold-light)",
                  border: "1px solid var(--border-gold)",
                  borderRadius: 4,
                  padding: "2px 8px",
                  cursor: "pointer",
                }}
              >
                关闭
              </ShadcnButton>
            </div>
          )}

          {/* Legend */}
          <div className="liuren-legend" style={{ marginTop: 10 }}>
            <span className="legend-item"><span className="dot gold" /> 十二神将环</span>
            <span className="legend-item"><span className="dot cyan" /> 天盘运转位</span>
            <span className="legend-item"><span className="dot gray" /> 地盘定位</span>
          </div>
        </div>

        {/* Right Column: 格局参考 8-Tab Deck */}
        <div
          style={{
            background: "var(--bg-surface-elevated)",
            border: "1px solid rgba(212, 175, 55, 0.25)",
            borderRadius: 8,
            padding: "12px 14px",
            display: "flex",
            flexDirection: "column",
            gap: 10,
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700, color: "var(--gold-light)" }}>格局参考</div>

          {/* Sub Tabs */}
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(4, 1fr)",
              gap: 4,
              borderBottom: "1px solid rgba(212, 175, 55, 0.2)",
              paddingBottom: 6,
            }}
          >
            {(
              [
                ["geju", "格局"],
                ["info", "信息"],
                ["bifa", "毕法"],
                ["cankao", "参考"],
                ["gailan", "概览"],
                ["zhanduan", "占断"],
                ["quxiang", "取象"],
                ["qizheng", "七政"],
              ] as Array<[LiuRenTab, string]>
            ).map(([tabKey, label]) => (
              <ShadcnButton unstyled
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                style={{
                  background: activeTab === tabKey ? "var(--gold-primary)" : "transparent",
                  color: activeTab === tabKey ? "#0b0f19" : "var(--text-secondary)",
                  border: "none",
                  borderRadius: 4,
                  padding: "4px 2px",
                  fontSize: 10,
                  fontWeight: activeTab === tabKey ? 700 : 500,
                  cursor: "pointer",
                }}
              >
                {label}
              </ShadcnButton>
            ))}
          </div>

          {/* Tab Content */}
          <div style={{ flex: 1, overflowY: "auto", display: "flex", flexDirection: "column", gap: 8 }}>
            {activeTab === "geju" && (
              <>
                <div
                  style={{
                    padding: "8px 10px",
                    borderRadius: 6,
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-gold)",
                    fontSize: 11,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between" }}>
                    <span style={{ color: "var(--text-secondary)" }}>日干支</span>
                    <span>{dayGanZi}</span>
                  </div>
                </div>

                <div
                  style={{
                    padding: "8px 10px",
                    borderRadius: 6,
                    background: "var(--bg-surface)",
                    border: "1px solid var(--border-gold)",
                    fontSize: 11,
                    display: "flex",
                    flexDirection: "column",
                    gap: 4,
                  }}
                >
                  {([
                    ["课式", literal(sanchuan?.name)],
                    [
                      "三传",
                      Array.isArray(sanchuan?.cuang) && sanchuan.cuang.length
                        ? `初 ${sanchuan.cuang[0]} · 中 ${sanchuan.cuang[1] || "—"} · 末 ${sanchuan.cuang[2] || "—"}`
                        : "",
                    ],
                    ["三传天将", Array.isArray(sanchuan?.tianJiang) ? sanchuan.tianJiang.join(" / ") : ""],
                    ["三传六亲", Array.isArray(sanchuan?.liuQin) ? sanchuan.liuQin.join(" / ") : ""],
                  ] as Array<[string, string]>).map(([label, value]) => (
                    <div key={label} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                      <span style={{ color: "var(--text-secondary)" }}>{label}</span>
                      <span style={{ textAlign: "right" }}>{value || "未取数"}</span>
                    </div>
                  ))}

                  <div
                    style={{
                      display: "flex",
                      flexDirection: "column",
                      gap: 4,
                      borderTop: "1px solid var(--border-gold)",
                      paddingTop: 6,
                    }}
                  >
                    <span style={{ color: "var(--text-secondary)" }}>四课</span>
                    {Array.isArray((sike as { raw?: unknown[] } | null)?.raw) &&
                    (sike as { raw: unknown[] }).raw.length > 0 ? (
                      (sike as { raw: unknown[] }).raw.map((lesson, i) => (
                        <div key={i} style={{ display: "flex", justifyContent: "space-between", gap: 8 }}>
                          <span>{["一课", "二课", "三课", "四课"][i] || `第 ${i + 1} 课`}</span>
                          <span style={{ textAlign: "right" }}>
                            {Array.isArray(lesson)
                              ? lesson.filter((v) => v !== undefined && v !== null && v !== "").join(" · ")
                              : literal(lesson)}
                          </span>
                        </div>
                      ))
                    ) : (
                      <span style={{ color: "#94a3b8" }}>未取数</span>
                    )}
                  </div>
                </div>

              </>
            )}

            {activeTab === "bifa" && (
              <div style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.6 }}>
                <strong style={{ color: "var(--gold-light)" }}>毕法赋精义（文献参考，非本盘判定）：</strong>
                <p>前後引从升迁吉，首尾相见始末周。鬼贼当时无畏惧，神藏煞没喜迎休。</p>
              </div>
            )}

            {(activeTab === "info" ||
              activeTab === "cankao" ||
              activeTab === "gailan" ||
              activeTab === "zhanduan" ||
              activeTab === "quxiang" ||
              activeTab === "qizheng") && (
              <div style={{ fontSize: 11, color: "#cbd5e1", lineHeight: 1.6 }}>
                <div style={{ fontWeight: 700, color: "var(--gold-light)", marginBottom: 4 }}>
                  {activeTab === "zhanduan"
                    ? "三传占断要领"
                    : activeTab === "quxiang"
                    ? "十二天将取象"
                    : activeTab === "qizheng"
                    ? "六壬合七政天星"
                    : "神煞考证参考"}
                </div>
                <p>
                  （文献参考，非本盘判定）六壬以日干为主为阳为己，以支为客为阴为人。天将随月将运行，克应无差。
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
