import { useState, type ReactNode } from "react";
import { object, literal } from "../utils/resultValue";

interface UranianDialProps {
  value: unknown;
}

const TNP_INFO: Record<string, { glyph: string; zh: string; meaning: string }> = {
  Cupido: { glyph: "⯐", zh: "丘比特", meaning: "合相·社群·婚姻·艺术组织" },
  Hades: { glyph: "⯑", zh: "哈得斯", meaning: "远古·深潜·秘密·隐匿事物" },
  Zeus: { glyph: "⯒", zh: "宙斯", meaning: "神力·目标·创造力·推进爆发" },
  Kronos: { glyph: "⯓", zh: "克洛诺斯", meaning: "至高权威·独立首领·高位标杆" },
  Apollon: { glyph: "⯔", zh: "阿波罗", meaning: "繁盛·多重发展·和平与宏博" },
  Admetos: { glyph: "⯕", zh: "阿德墨托斯", meaning: "坚固根基·阻遏沉潜·深源聚力" },
  Vulcanus: { glyph: "⯖", zh: "武尔坎努斯", meaning: "浩大势能·命运巨力·无可撼动" },
  Poseidon: { glyph: "⯗", zh: "波塞冬", meaning: "灵性启迪·智慧真理·崇高道统" },
};

export function UranianDial90({ value }: UranianDialProps): ReactNode {
  const v = object(value);
  const tnpList = Array.isArray(v.tnp) ? v.tnp : [];
  const [selectedTnp, setSelectedTnp] = useState<string | null>(null);

  // Map 0-90° to a full circle (0° = Top, rotating clockwise)
  // angle in radians: a = (deg90 / 90) * 2 * PI - PI / 2
  const center = 170;
  const radius = 135;

  return (
    <section className="result-block uranian-section">
      <div className="section-title">
        <div>
          <span className="eyebrow">HAMBURG SCHOOL · 90° MODULUS DIAL</span>
          <h4>汉堡占星 90° 谐波量化盘</h4>
        </div>
        <span className="tag gold-tag">汉堡学派</span>
      </div>

      <div className="uranian-dial-container">
        <svg
          viewBox="0 0 340 340"
          className="uranian-dial-svg"
          role="img"
          aria-label="汉堡占星90度量化转盘"
        >
          {/* Dial Base Circle */}
          <circle
            cx={center}
            cy={center}
            r={radius}
            fill="rgba(8, 14, 25, 0.95)"
            stroke="var(--border-gold)"
            strokeWidth="1.5"
          />

          {/* Concentric Guide Rings */}
          <circle cx={center} cy={center} r={radius - 20} fill="none" stroke="rgba(212, 175, 55, 0.2)" strokeWidth="1" />
          <circle cx={center} cy={center} r={radius - 40} fill="none" stroke="rgba(212, 175, 55, 0.1)" strokeDasharray="3 3" />
          <circle cx={center} cy={center} r={40} fill="rgba(14, 22, 38, 0.9)" stroke="rgba(212, 175, 55, 0.3)" strokeWidth="1" />

          {/* 90-Degree Cross Axes (0°/90°, 22.5°, 45°, 67.5°) */}
          {[0, 22.5, 45, 67.5].map((deg) => {
            const a = (deg / 90) * Math.PI * 2 - Math.PI / 2;
            const x1 = center + Math.cos(a) * (radius - 20);
            const y1 = center + Math.sin(a) * (radius - 20);
            const x2 = center - Math.cos(a) * (radius - 20);
            const y2 = center - Math.sin(a) * (radius - 20);
            const isMain = deg === 0 || deg === 45;
            return (
              <line
                key={`axis-${deg}`}
                x1={x1}
                y1={y1}
                x2={x2}
                y2={y2}
                stroke={isMain ? "rgba(212, 175, 55, 0.45)" : "rgba(212, 175, 55, 0.15)"}
                strokeWidth={isMain ? 1.2 : 0.75}
              />
            );
          })}

          {/* Dial Graduations (0° to 90° in 2.5° steps) */}
          {Array.from({ length: 36 }, (_, i) => {
            const deg = i * 2.5;
            const a = (deg / 90) * Math.PI * 2 - Math.PI / 2;
            const isMajor = deg % 15 === 0;
            const isMedium = deg % 5 === 0;
            const r1 = radius - (isMajor ? 16 : isMedium ? 10 : 6);
            const r2 = radius;
            return (
              <g key={`tick-${deg}`}>
                <line
                  x1={center + Math.cos(a) * r1}
                  y1={center + Math.sin(a) * r1}
                  x2={center + Math.cos(a) * r2}
                  y2={center + Math.sin(a) * r2}
                  stroke={isMajor ? "var(--gold-primary)" : "rgba(212, 175, 55, 0.35)"}
                  strokeWidth={isMajor ? 1.5 : 0.75}
                />
                {isMajor && (
                  <text
                    x={center + Math.cos(a) * (radius - 26)}
                    y={center + Math.sin(a) * (radius - 26) + 3}
                    textAnchor="middle"
                    fill="var(--gold-light)"
                    fontSize="9"
                    fontWeight="600"
                  >
                    {deg}°
                  </text>
                )}
              </g>
            );
          })}

          {/* Modal Bands indicators */}
          <path
            d={`M ${center} ${center - radius} A ${radius} ${radius} 0 0 1 ${center + radius * Math.cos(Math.PI / 6 - Math.PI / 2)} ${center + radius * Math.sin(Math.PI / 6 - Math.PI / 2)}`}
            fill="none"
            stroke="rgba(244, 63, 94, 0.4)"
            strokeWidth="3"
          />

          {/* Plot TNPs (Transneptunians) */}
          {tnpList.map((item, idx) => {
            const tnp = object(item);
            const id = literal(tnp.id);
            const lon = typeof tnp.lon === "number" ? tnp.lon : 0;
            const deg90 = ((lon % 90) + 90) % 90;
            const a = (deg90 / 90) * Math.PI * 2 - Math.PI / 2;
            const r = radius - 52 - (idx % 2) * 14;
            const x = center + Math.cos(a) * r;
            const y = center + Math.sin(a) * r;
            const isSel = selectedTnp === id;

            return (
              <g
                key={`tnp-${id}`}
                onClick={() => setSelectedTnp(id)}
                style={{ cursor: "pointer" }}
              >
                {/* Pointer ray */}
                <line
                  x1={center}
                  y1={center}
                  x2={center + Math.cos(a) * (radius - 20)}
                  y2={center + Math.sin(a) * (radius - 20)}
                  stroke={isSel ? "var(--gold-primary)" : "rgba(56, 189, 248, 0.4)"}
                  strokeWidth={isSel ? 1.5 : 0.8}
                  strokeDasharray={isSel ? "none" : "2 2"}
                />
                {/* Glowing Node */}
                <circle
                  cx={x}
                  cy={y}
                  r={isSel ? 6 : 4.5}
                  fill={isSel ? "var(--gold-primary)" : "var(--starlight-cyan)"}
                  stroke="#06090e"
                  strokeWidth="1.5"
                />
                {/* Node Label */}
                <text
                  x={x}
                  y={y - 8}
                  textAnchor="middle"
                  fill={isSel ? "var(--gold-light)" : "var(--text-secondary)"}
                  fontSize="9.5"
                  fontWeight="600"
                >
                  {id} {deg90.toFixed(1)}°
                </text>
              </g>
            );
          })}

          {/* Central Rose Knob */}
          <circle cx={center} cy={center} r={18} fill="rgba(10, 16, 28, 0.95)" stroke="var(--gold-primary)" strokeWidth="1.2" />
          <text x={center} y={center + 4} textAnchor="middle" fill="var(--gold-primary)" fontSize="10" fontWeight="bold">
            90°
          </text>
        </svg>

        {/* 8 TNP Badges Grid */}
        <div className="tnp-grid">
          {tnpList.map((item) => {
            const tnp = object(item);
            const id = literal(tnp.id);
            const info = TNP_INFO[id] || { glyph: "⯐", zh: id, meaning: "汉堡虚星" };
            const lon = typeof tnp.lon === "number" ? tnp.lon : 0;
            const deg90 = ((lon % 90) + 90) % 90;
            const isSel = selectedTnp === id;

            return (
              <div
                key={id}
                className={`tnp-card ${isSel ? "selected" : ""}`}
                onClick={() => setSelectedTnp(id)}
              >
                <div className="tnp-header">
                  <span className="tnp-glyph">{info.glyph}</span>
                  <strong>{info.zh} ({id})</strong>
                  <span className="tnp-deg">{deg90.toFixed(2)}°</span>
                </div>
                <div className="tnp-desc">{info.meaning}</div>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
