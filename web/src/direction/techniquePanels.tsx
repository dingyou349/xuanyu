/**
 * Technique Panels (星运进阶技法子面板集中导出)
 *
 * 模块化拆分结构：
 * - panels/progressionPanels.tsx: 次限推运、赤纬推运、吠陀月宿大运、界运法、年龄推进点
 * - panels/ephemerisReturnPanels.tsx: 精密星历表、回归轴时间线
 * - panels/chronocratorPanels.tsx: 行星弧、十年大运、行星年龄、129年系统、Balbillus、三分主星
 */

export type { SubPanelProps } from './panels/progressionPanels';

export {
  SecondaryProgressionPanel,
  DistributionsPanel,
  AgePointPanel,
} from './panels/progressionPanels';

export {
  EphemerisPanel,
  ReturnTimelinePanel,
} from './panels/ephemerisReturnPanels';

// Real native Swiss sky coordinates; former fake eight-star wheel and
// hard-coded RAMC / latitude mock are not exported as technique results.
// Former fixed Persian year catalogue (panels/primaryDirectionPanels) had no
// consumer and was removed; the same applies to the former fixed harmonic
// example table, which is no longer exported from chronocratorPanels.
export {PrimaryDirChartPanel, PrimaryDirSpherePanel} from './AstroPrimarySkyOriginalPanels';

// chronocratorPanels.tsx（行星弧/十年大运/行星年龄/129年系统/Balbillus/三分主星）
// 整文件已删除：内容均为固定示例数据且全仓无消费方；对应真实实现见
// AstroPlanetaryArcNativePanel / AstroDecennialsOriginalPanel /
// AstroClassicalTimeLordsOriginalPanels 等原生面板。
