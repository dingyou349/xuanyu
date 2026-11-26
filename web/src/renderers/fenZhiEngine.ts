/**
 * FenZhi / 24 Solar Terms 常量与类型。
 *
 * 历史版本在这里用"月中近似日 + 世纪线性修正"生成 24 节气时刻，并对 2026 年
 * 写死一组时刻充当"精确值"，冒充与星阙端 JieQiChartsMain 对齐的节气引擎。
 * 真实交节时刻由本地 Rust 节气年表和瑞士星历计算。
 *
 * 现在 fail-closed：本模块不再生成任何节气时刻，只保留类型与纯常量。
 */
import { offlineTechniqueUnavailable } from "../platform/offline/offlineUnavailable";

export interface SolarTermItem {
  jieqi: string;
  solarLongitude: number;
  time: string;
  yearGanZhi: string;
  yearNaYin: string;
  monthGanZhi: string;
  monthNaYin: string;
  dayGanZhi: string;
  dayNaYin: string;
  hourGanZhi: string;
  hourNaYin: string;
}

export const NA_YIN_MAP: Record<string, string> = {
  甲子: "海中金", 乙丑: "海中金", 丙寅: "炉中火", 丁卯: "炉中火",
  戊辰: "大林木", 己巳: "大林木", 庚午: "路旁土", 辛未: "路旁土",
  壬申: "剑锋金", 癸酉: "剑锋金", 甲戌: "山头火", 乙亥: "山头火",
  丙子: "涧下水", 丁丑: "涧下水", 戊寅: "城头土", 己卯: "城头土",
  庚辰: "白蜡金", 辛巳: "白蜡金", 壬午: "杨柳木", 癸未: "杨柳木",
  甲申: "泉中水", 乙酉: "泉中水", 丙戌: "屋上土", 丁亥: "屋上土",
  戊子: "霹雳火", 己丑: "霹雳火", 庚寅: "松柏木", 辛卯: "松柏木",
  壬辰: "长流水", 癸巳: "长流水", 甲午: "砂中金", 乙未: "砂中金",
  丙申: "山下火", 丁酉: "山下火", 戊戌: "平地木", 己亥: "平地木",
  庚子: "壁上土", 辛丑: "壁上土", 壬寅: "金箔金", 癸卯: "金箔金",
  甲辰: "覆灯火", 乙巳: "覆灯火", 丙午: "天河水", 丁未: "天河水",
  戊申: "大驿土", 己酉: "大驿土", 庚戌: "钗钏金", 辛亥: "钗钏金",
  壬子: "桑柘木", 癸丑: "桑柘木", 甲寅: "大溪水", 乙卯: "大溪水",
  丙辰: "沙中土", 丁巳: "沙中土", 戊午: "天上火", 己未: "天上火",
  庚申: "石榴木", 辛酉: "石榴木", 壬戌: "大海水", 癸亥: "大海水",
};

export const JIE_QI_NAMES = [
  "小寒", "大寒", "立春", "雨水", "惊蛰", "春分",
  "清明", "谷雨", "立夏", "小满", "芒种", "夏至",
  "小暑", "大暑", "立秋", "处暑", "白露", "秋分",
  "寒露", "霜降", "立冬", "小雪", "大雪", "冬至",
];

export const JIE_QI_ANGLES: Record<string, number> = {
  春分: 0, 清明: 15, 谷雨: 30, 立夏: 45, 小满: 60, 芒种: 75,
  夏至: 90, 小暑: 105, 大暑: 120, 立秋: 135, 处暑: 150, 白露: 165,
  秋分: 180, 寒露: 195, 霜降: 210, 立冬: 225, 小雪: 240, 大雪: 255,
  冬至: 270, 小寒: 285, 大寒: 300, 立春: 315, 雨水: 330, 惊蛰: 345,
};

/** 已废弃：节气时刻必须来自瑞士星历，禁止任何近似生成。 */
export function calculateSolarTermDate(_year: number, _termIdx: number): Date {
  return offlineTechniqueUnavailable(
    "fenzhi.solar-term-time",
    "节气时刻需要瑞士星历求根，本模块不再提供近似生成"
  );
}

/** 已废弃：24 节气表必须来自真实星历，禁止任何近似生成。 */
export function generate24SolarTerms(_year: number): SolarTermItem[] {
  return offlineTechniqueUnavailable(
    "fenzhi.24-terms",
    "24 节气表需要瑞士星历，请使用原生 Rust 通道或正式后端"
  );
}
