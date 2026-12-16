import { useEffect, useState } from "react";

const BRANCHES = ["子", "丑", "寅", "卯", "辰", "巳", "午", "未", "申", "酉", "戌", "亥"];
const BRANCHES_EN = ["Zi", "Chou", "Yin", "Mao", "Chen", "Si", "Wu", "Wei", "Shen", "You", "Xu", "Hai"];

interface Reading {
  clock: string;
  hourBranch: string;
  hourBranchEn: string;
  meridiem: string;
}

function read(date: Date): Reading {
  const hour = date.getHours();
  const clock = [hour, date.getMinutes(), date.getSeconds()]
    .map((part) => String(part).padStart(2, "0"))
    .join(":");
  const index = Math.floor(((hour + 1) % 24) / 2);
  return {
    clock,
    hourBranch: `${BRANCHES[index]}时`,
    hourBranchEn: `${BRANCHES_EN[index]} hour`,
    meridiem: hour < 6 ? "夜" : hour < 11 ? "晨" : hour < 14 ? "午" : hour < 18 ? "昼" : "夕",
  };
}

/**
 * 此刻：只读本机时钟与十二时辰，不做星历估算，保证与真实排盘口径一致。
 */
export function MomentClock({
  label,
  hint,
  locale,
}: {
  label: string;
  hint: string;
  locale: "zh" | "en";
}) {
  const [reading, setReading] = useState<Reading | null>(null);

  useEffect(() => {
    const tick = () => setReading(read(new Date()));
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, []);

  return (
    <div className="xy-moment" title={hint}>
      <span className="xy-moment__label">{label}</span>
      <span className="xy-moment__clock" aria-live="off">
        {reading?.clock ?? "--:--:--"}
      </span>
      <span className="xy-moment__branch">
        {reading
          ? locale === "zh"
            ? `${reading.meridiem} · ${reading.hourBranch}`
            : reading.hourBranchEn
          : "--"}
      </span>
    </div>
  );
}
